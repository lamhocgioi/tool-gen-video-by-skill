#!/usr/bin/env python3
"""
studio/tts-text-worker.py
Standalone Vietnamese Text-to-MP3 worker powered by local OmniVoice GGUF Q8_0 + Vulkan.
Splits long text cleanly along paragraphs & punctuation, registers one reference voice
once in VRAM, synthesizes chunks sequentially with live progress JSON, concatenates
with natural pauses, applies optional speed adjustment & -14 LUFS loudness norm, and
exports a crisp 192 kbps MP3.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT / "core" / "audio") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "core" / "audio"))

import omnivoice_engine as ov


def split_long_sentence(sent: str, max_chars: int = 220) -> list[str]:
    s = sent.strip()
    if len(s) <= max_chars:
        return [s] if s else []
    # Split on clause punctuation first
    parts = re.split(r"(?<=[,;:])\s+", s)
    chunks: list[str] = []
    cur = ""
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if len(cur) + len(p) + 1 <= max_chars:
            cur = f"{cur} {p}".strip()
        else:
            if cur:
                chunks.append(cur)
            if len(p) <= max_chars:
                cur = p
            else:
                # Last resort: split by whitespace
                words = p.split()
                cur = ""
                for w in words:
                    if len(cur) + len(w) + 1 <= max_chars:
                        cur = f"{cur} {w}".strip()
                    else:
                        if cur:
                            chunks.append(cur)
                        cur = w
    if cur:
        chunks.append(cur)
    return chunks


def split_text_to_chunks(text: str, max_chars: int = 220) -> list[tuple[str, str]]:
    """Return list of `(chunk_text, gap_kind)` where `gap_kind` is 'sentence' | 'paragraph' | 'end'."""
    raw = str(text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not raw:
        return []
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", raw) if p.strip()]
    out: list[tuple[str, str]] = []
    for p_idx, para in enumerate(paragraphs):
        lines = [ln.strip() for ln in para.split("\n") if ln.strip()]
        para_chunks: list[str] = []
        for l_idx, ln in enumerate(lines):
            sents = [x.strip() for x in re.split(r"(?<=[.!?…])\s+", ln) if x.strip()]
            for sent in sents:
                para_chunks.extend(split_long_sentence(sent, max_chars=max_chars))
            if l_idx < len(lines) - 1 and para_chunks:
                # Keep newline pause natural
                pass
        for c_idx, ch in enumerate(para_chunks):
            if c_idx < len(para_chunks) - 1:
                kind = "sentence"
            elif p_idx < len(paragraphs) - 1:
                kind = "paragraph"
            else:
                kind = "end"
            out.append((ch, kind))
    return out


def make_silence_wav(path: Path, seconds: float) -> None:
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono",
            "-t", f"{max(0.05, seconds):.3f}",
            "-c:a", "pcm_s16le", str(path),
        ],
        check=True,
    )


def normalize_chunk(src_wav: Path, dst_wav: Path, speed: float = 1.0) -> float:
    af_parts = [
        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
    ]
    sp = max(0.7, min(1.4, float(speed or 1.0)))
    if abs(sp - 1.0) >= 0.02:
        af_parts.append(f"atempo={sp:.3f}")
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", str(src_wav),
            "-af", ",".join(af_parts),
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le",
            str(dst_wav),
        ],
        check=True,
    )
    return ov.probe_duration(dst_wav)


def main() -> None:
    p = argparse.ArgumentParser(description="Convert Vietnamese text to MP3 via OmniVoice GGUF Q8_0 + Vulkan")
    p.add_argument("--text-file", required=True)
    p.add_argument("--ref-audio", required=True)
    p.add_argument("--ref-text-file", required=True)
    p.add_argument("--out-mp3", required=True)
    p.add_argument("--voice-id", default="custom")
    p.add_argument("--speed", type=float, default=1.0)
    p.add_argument("--gap-sentence", type=float, default=0.28)
    p.add_argument("--gap-paragraph", type=float, default=0.55)
    p.add_argument("--max-chars", type=int, default=220)
    args = p.parse_args()

    tmp_dir = Path(tempfile.mkdtemp(prefix="ov_tts_mp3_"))
    try:
        text = Path(args.text_file).read_text(encoding="utf-8-sig").strip()
        chunks = split_text_to_chunks(text, max_chars=max(80, int(args.max_chars)))
        if not chunks:
            raise RuntimeError("Văn bản trống, không có câu nào để đọc.")

        ref_audio = Path(args.ref_audio).resolve()
        ref_txt = Path(args.ref_text_file).resolve()
        if not ref_audio.is_file():
            raise RuntimeError(f"Không tìm thấy giọng mẫu: {ref_audio}")
        if not ref_txt.is_file() or not ref_txt.read_text(encoding="utf-8-sig").strip():
            raise RuntimeError("Thiếu nội dung transcript (chữ mẫu) của giọng tham chiếu.")

        print(json.dumps({"event": "start", "total": len(chunks)}, ensure_ascii=False), flush=True)

        cfg = ov.get_omnivoice_config()
        engine = ov.OmniVoiceVulkanEngine(cfg)
        concat_files: list[Path] = []
        sil_sent = tmp_dir / "sil_sent.wav"
        sil_para = tmp_dir / "sil_para.wav"
        make_silence_wav(sil_sent, float(args.gap_sentence))
        make_silence_wav(sil_para, float(args.gap_paragraph))

        try:
            safe_vid = re.sub(r"[^a-zA-Z0-9_-]", "", args.voice_id)[:20] or "tts"
            engine.register_voice(safe_vid, ref_audio, ref_txt)

            for idx, (chunk_txt, gap_kind) in enumerate(chunks, 1):
                t0 = time.perf_counter()
                raw_wav = tmp_dir / f"raw_{idx:03d}.wav"
                norm_wav = tmp_dir / f"norm_{idx:03d}.wav"
                engine.synthesize_to_wav(text=chunk_txt, voice_id=safe_vid, output_path=raw_wav)
                dur = normalize_chunk(raw_wav, norm_wav, speed=args.speed)
                elapsed = time.perf_counter() - t0
                concat_files.append(norm_wav)
                if gap_kind == "sentence":
                    concat_files.append(sil_sent)
                elif gap_kind == "paragraph":
                    concat_files.append(sil_para)
                print(
                    json.dumps(
                        {
                            "event": "progress",
                            "done": idx,
                            "total": len(chunks),
                            "chunkDur": round(dur, 2),
                            "elapsed": round(elapsed, 2),
                            "preview": chunk_txt[:60],
                        },
                        ensure_ascii=False,
                    ),
                    flush=True,
                )
        finally:
            engine.close()

        list_file = tmp_dir / "concat.txt"
        lines = [f"file '{str(f).replace(chr(39), chr(39) + chr(92) + chr(39) + chr(39))}'" for f in concat_files]
        list_file.write_text("\n".join(lines), encoding="utf-8")

        merged_wav = tmp_dir / "merged.wav"
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-f", "concat", "-safe", "0", "-i", str(list_file),
                "-c", "copy", str(merged_wav),
            ],
            check=True,
        )

        out_mp3 = Path(args.out_mp3).resolve()
        out_mp3.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(merged_wav),
                "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
                "-ar", "44100", "-ac", "1",
                "-c:a", "libmp3lame", "-b:a", "192k",
                str(out_mp3),
            ],
            check=True,
        )
        final_dur = ov.probe_duration(out_mp3)
        print(
            json.dumps(
                {
                    "ok": True,
                    "event": "done",
                    "outMp3": str(out_mp3),
                    "duration": round(final_dur, 2),
                    "chunks": len(chunks),
                    "sizeBytes": out_mp3.stat().st_size,
                },
                ensure_ascii=False,
            ),
            flush=True,
        )
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), flush=True)
        sys.exit(1)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
