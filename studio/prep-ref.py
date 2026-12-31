#!/usr/bin/env python3
"""
studio/prep-ref.py
Prepares a clean ~7s 24kHz mono WAV reference clip + Vietnamese transcript for OmniVoice cloning.
- `--mode best`: picks the cleanest ~7s contiguous speech window aligned to Whisper word/segment boundaries.
- `--mode upload`: trims 1s..8s (or 0s..end if <8s); falls back to `--mode best` if 1s..8s is mostly silent.
Uses cached local `faster-whisper` (`large-v3-turbo` -> `small` fallback) with zero network requirement.
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave
import numpy as np

MODEL_CANDIDATES = [
    "deepdml/faster-whisper-large-v3-turbo-ct2",
    "large-v3-turbo",
    "small",
]


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def to_24k_mono(src: Path, dst: Path, start: float | None = None, duration: float | None = None) -> None:
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    if start is not None and start > 0:
        cmd += ["-ss", f"{start:.3f}"]
    cmd += ["-i", str(src)]
    if duration is not None and duration > 0:
        cmd += ["-t", f"{duration:.3f}"]
    cmd += ["-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(dst)]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg cắt audio thất bại: {res.stderr.strip()}")


def rms_dbfs(wav_path: Path) -> float:
    with wave.open(str(wav_path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    if not raw:
        return -100.0
    arr = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
    rms = float(np.sqrt(np.mean(arr * arr))) if len(arr) else 0.0
    if rms <= 1e-8:
        return -100.0
    return 20.0 * math.log10(rms)


def load_whisper():
    from faster_whisper import WhisperModel
    env_model = (os.environ.get("STUDIO_WHISPER_MODEL") or "").strip()
    cands = [env_model] + MODEL_CANDIDATES if env_model else MODEL_CANDIDATES
    last_err = None
    for name in cands:
        try:
            # Prefer CPU int8 so we never fight OmniVoice/AMD Vulkan GPU VRAM!
            return WhisperModel(name, device="cpu", compute_type="int8", local_files_only=True)
        except Exception as exc:
            last_err = exc
    for name in ("small", "base"):
        try:
            return WhisperModel(name, device="cpu", compute_type="int8")
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Không nạp được model faster-whisper: {last_err}")


def pick_best_window(words: list[dict], total_dur: float, target_dur: float = 7.0) -> tuple[float, float, str]:
    """Choose the cleanest contiguous window of words (5.2..7.5s) ending cleanly on punctuation/pause."""
    if not words:
        st = 1.0 if total_dur >= 8.2 else 0.0
        en = min(total_dur, st + target_dur)
        return st, en, ""

    best = None
    n = len(words)
    for i in range(n):
        w0 = words[i]
        # Prefer starting right after a sentence/pause boundary
        prev_gap = (w0["start"] - words[i - 1]["end"]) if i > 0 else 1.5
        prev_punct = words[i - 1]["word"].strip().endswith((".", "!", "?", "…")) if i > 0 else True
        start_bonus = (2.4 if prev_punct else 0.0) + min(1.5, prev_gap * 2.0)

        for j in range(i, n):
            span = words[j]["end"] - w0["start"]
            if span < 4.5:
                continue
            if span > 7.6:
                break
            next_gap = (words[j + 1]["start"] - words[j]["end"]) if j + 1 < n else 1.5
            w_end_txt = words[j]["word"].strip()
            end_punct = 3.0 if w_end_txt.endswith((".", "!", "?", "…")) else (1.4 if w_end_txt.endswith((",", ";", ":")) else 0.0)
            # Active speech density inside window
            speech_sum = sum(max(0.0, words[k]["end"] - words[k]["start"]) for k in range(i, j + 1))
            density = speech_sum / max(0.5, span)
            len_score = -abs(span - target_dur) * 0.9
            gap_score = min(1.6, next_gap * 2.0)
            # Penalize very long internal pauses (> 0.9s)
            max_pause = 0.0
            for k in range(i, j):
                p = words[k + 1]["start"] - words[k]["end"]
                if p > max_pause:
                    max_pause = p
            pause_pen = -max(0.0, max_pause - 0.85) * 3.0

            score = start_bonus + end_punct + gap_score + density * 2.8 + len_score + pause_pen
            if best is None or score > best[0]:
                st = max(0.0, w0["start"] - 0.10)
                en = min(total_dur, words[j]["end"] + 0.15)
                txt = "".join(words[k]["word"] for k in range(i, j + 1)).strip()
                best = (score, st, en, txt)

    if best is None:
        # Fallback: take first ~7s of words
        st = max(0.0, words[0]["start"] - 0.08)
        picked = [w for w in words if w["end"] - st <= 7.4] or words[:1]
        en = min(total_dur, picked[-1]["end"] + 0.12)
        txt = "".join(w["word"] for w in picked).strip()
        return st, en, txt
    return best[1], best[2], best[3]


def transcribe_words(model, wav_path: Path) -> tuple[list[dict], str]:
    segs, _ = model.transcribe(
        str(wav_path),
        language="vi",
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 250},
        beam_size=5,
    )
    words = []
    texts = []
    for seg in segs:
        if seg.text and seg.text.strip():
            texts.append(seg.text.strip())
        for w in (seg.words or []):
            if w.word:
                words.append({"start": float(w.start), "end": float(w.end), "word": w.word})
    return words, " ".join(texts).strip()


def transcribe_clip(model, wav_path: Path) -> str:
    segs, _ = model.transcribe(
        str(wav_path),
        language="vi",
        vad_filter=False,
        beam_size=5,
    )
    return " ".join(seg.text.strip() for seg in segs if seg.text and seg.text.strip()).strip()


def prep_ref(
    src: Path,
    out_wav: Path,
    out_txt: Path | None = None,
    mode: str = "upload",
    target_dur: float = 7.0,
    model=None,
) -> dict:
    src = src.resolve()
    if not src.is_file():
        raise RuntimeError(f"Không tìm thấy file audio: {src}")
    total_dur = probe_duration(src)
    if total_dur < 0.8:
        raise RuntimeError("File audio quá ngắn (dưới 0.8 giây).")

    if model is None:
        model = load_whisper()

    out_wav.parent.mkdir(parents=True, exist_ok=True)
    used_fallback = False

    if mode == "upload":
        if total_dur >= 8.0:
            st, dur = 1.0, 7.0
        else:
            st, dur = 0.0, min(7.0, total_dur)
        to_24k_mono(src, out_wav, start=st, duration=dur)
        db = rms_dbfs(out_wav)
        if db < -42.0 and total_dur > 2.5:
            # 1s..8s was nearly silent — switch cleanly to best active speech window!
            mode = "best"
            used_fallback = True
        else:
            en = min(total_dur, st + dur)
            transcript = transcribe_clip(model, out_wav)
            if out_txt:
                out_txt.write_text(transcript, encoding="utf-8")
            return {
                "ok": True,
                "wavPath": str(out_wav),
                "txtPath": str(out_txt) if out_txt else None,
                "sourceDuration": round(total_dur, 2),
                "startSec": round(st, 2),
                "endSec": round(en, 2),
                "duration": round(probe_duration(out_wav), 2),
                "rmsDb": round(db, 1),
                "usedFallback": used_fallback,
                "transcript": transcript,
            }

    # `mode == "best"`: transcribe full audio into 24k mono temp, choose cleanest ~7s window aligned to word boundaries
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        full_wav = Path(tf.name)
    try:
        to_24k_mono(src, full_wav)
        words, full_text = transcribe_words(model, full_wav)
        st, en, win_text = pick_best_window(words, total_dur, target_dur=target_dur)
        dur = max(0.8, min(7.8, en - st))
        to_24k_mono(src, out_wav, start=st, duration=dur)
        # Re-transcribe the exact cut clip so ref_text matches the audio 100%!
        exact_text = transcribe_clip(model, out_wav) or win_text or full_text
        db = rms_dbfs(out_wav)
        if out_txt:
            out_txt.write_text(exact_text, encoding="utf-8")
        return {
            "ok": True,
            "wavPath": str(out_wav),
            "txtPath": str(out_txt) if out_txt else None,
            "sourceDuration": round(total_dur, 2),
            "startSec": round(st, 2),
            "endSec": round(st + dur, 2),
            "duration": round(probe_duration(out_wav), 2),
            "rmsDb": round(db, 1),
            "usedFallback": used_fallback,
            "transcript": exact_text,
        }
    finally:
        try:
            if full_wav.exists():
                full_wav.unlink()
        except OSError:
            pass


def main() -> None:
    p = argparse.ArgumentParser(description="Prepare clean 7s reference clip + Vietnamese transcript")
    p.add_argument("--input", required=True, help="Source audio file (.mp3/.wav/.m4a/.ogg)")
    p.add_argument("--out-wav", required=True, help="Output 24kHz mono WAV path")
    p.add_argument("--out-txt", default="", help="Optional output transcript .txt path")
    p.add_argument("--mode", choices=["upload", "best"], default="upload")
    p.add_argument("--target-dur", type=float, default=7.0)
    args = p.parse_args()
    try:
        res = prep_ref(
            src=Path(args.input),
            out_wav=Path(args.out_wav),
            out_txt=Path(args.out_txt) if args.out_txt else None,
            mode=args.mode,
            target_dur=args.target_dur,
        )
        print(json.dumps(res, ensure_ascii=False), flush=True)
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
