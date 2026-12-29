#!/usr/bin/env python3
"""
studio/tts-worker.py
Cache-aware multi-speaker Vietnamese TTS synthesizer powered by local OmniVoice GGUF Q8_0 + Vulkan.
Reads `projects/<slug>/captions.json`, caches raw 24kHz WAV clips by SHA-1(engine + ref + text + seed)
so editing 1 dialogue line only re-synthesizes that line, keeps `tts-server.exe` resident in VRAM with
all required voices registered once, trims outer silence safely, and outputs `voice.wav`, updated
`captions.json`, and `out/<slug>/<slug>.srt`.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT / "core" / "audio") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "core" / "audio"))

import omnivoice_engine as ov


def fmt_srt(sec: float) -> str:
    ms = max(0, int(round(sec * 1000)))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def resolve_voice_key(speaker: str, voice_mode: str, explicit_voice: str = "") -> str:
    exp = (explicit_voice or "").strip()
    # Ignore legacy edge-tts identifiers left inside older captions.json files
    if exp and not exp.endswith("Neural"):
        return exp
    if voice_mode == "nam":
        return "nam"
    if voice_mode == "nu":
        return "nu"
    sp = (speaker or "nam").lower()
    if sp in ("nu", "nữ", "female", "co", "cô", "cogiao", "b"):
        return "nu"
    return "nam"


def run_job(args: argparse.Namespace) -> None:
    proj_dir = Path(args.project_dir).resolve()
    out_dir = Path(args.out_dir).resolve()
    cap_path = proj_dir / "captions.json"
    if not cap_path.is_file():
        print(json.dumps({"ok": False, "error": "captions.json not found"}, ensure_ascii=False), flush=True)
        sys.exit(1)

    data = json.loads(cap_path.read_text(encoding="utf-8-sig"))
    cues = data.get("cues") or []
    if not cues:
        print(
            json.dumps(
                {"ok": True, "engine": "omnivoice-vulkan", "duration": float(data.get("duration", 15)), "cues": [], "hasVoice": False},
                ensure_ascii=False,
            ),
            flush=True,
        )
        return

    cfg = ov.get_omnivoice_config()
    cache_dir = proj_dir / "tts_clips"
    cache_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    # Resolve voices & compute cache keys BEFORE starting GPU server (instant hit if all cached!)
    items = []
    missing_voices: dict[str, tuple[Path, Path]] = {}
    for i, c in enumerate(cues):
        txt = str(c.get("text") or "").strip()
        if not txt:
            continue
        vkey = resolve_voice_key(c.get("speaker", "nam"), args.voice_mode, str(c.get("voice") or ""))
        vid, ref_audio, ref_txt = ov.resolve_ref_audio(vkey, cfg)
        fp = ov.ref_fingerprint(ref_audio, ref_txt)
        line_seed = cfg["seed"]
        cache_key = hashlib.sha1(
            f"omnivoice-q8::{vid}::{fp}::{cfg['lang']}::{cfg['steps']}::{line_seed}::{txt}".encode("utf-8")
        ).hexdigest()[:16]
        clip_wav = cache_dir / f"ov-{cache_key}.wav"
        is_cached = clip_wav.is_file() and clip_wav.stat().st_size > 1500
        if not is_cached:
            missing_voices[vid] = (ref_audio, ref_txt)
        items.append((i, c, txt, vid, clip_wav, is_cached))

    if not items:
        print(
            json.dumps(
                {"ok": True, "engine": "omnivoice-vulkan", "duration": float(data.get("duration", 15)), "cues": [], "hasVoice": False},
                ensure_ascii=False,
            ),
            flush=True,
        )
        return

    if missing_voices:
        engine = ov.OmniVoiceVulkanEngine(cfg)
        try:
            for vid, (ref_audio, ref_txt) in missing_voices.items():
                engine.register_voice(vid, ref_audio, ref_txt)
            for (orig_i, _, txt, vid, clip_wav, is_cached) in items:
                if is_cached:
                    print(f"TTS line {orig_i} cache hit ({clip_wav.stem}) [{vid}]", flush=True)
                    continue
                t0 = time.perf_counter()
                dur = engine.synthesize_to_wav(text=txt, voice_id=vid, output_path=clip_wav)
                elapsed = time.perf_counter() - t0
                rtf = elapsed / dur if dur > 0 else 0.0
                print(
                    f"TTS line {orig_i} OK ({dur:.2f}s audio | {elapsed:.1f}s | RTF={rtf:.2f}) [{vid}]",
                    flush=True,
                )
        finally:
            engine.close()
    else:
        for (orig_i, _, _, vid, clip_wav, _) in items:
            print(f"TTS line {orig_i} cache hit ({clip_wav.stem}) [{vid}]", flush=True)

    cursor = 0.45
    updated_cues = []
    inputs = []
    filter_parts = []
    for k, (orig_i, orig_c, txt, vid, clip_wav, _) in enumerate(items):
        wav = cache_dir / f"norm-{k}.wav"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(clip_wav),
                "-af",
                "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                "-ar",
                "48000",
                "-ac",
                "1",
                str(wav),
            ],
            check=True,
        )
        dur = ov.probe_duration(wav)
        gap = float(orig_c.get("gap", 0.38))
        st = round(cursor, 3)
        en = round(cursor + dur, 3)
        delay_ms = int(round(st * 1000))
        inputs.extend(["-i", str(wav)])
        filter_parts.append(f"[{k}:a]adelay={delay_ms}|{delay_ms}[a{k}]")

        nc = dict(orig_c)
        nc["voice"] = f"omnivoice-{vid}"
        nc["start"] = st
        nc["end"] = en
        nc["duration"] = round(dur, 3)
        updated_cues.append(nc)
        cursor = en + gap

    min_dur = float(args.min_duration or data.get("targetDuration") or 0)
    total_dur = round(max(min_dur, cursor + 0.55), 2)
    labels = "".join(f"[a{k}]" for k in range(len(items)))
    fc = (
        ";".join(filter_parts)
        + f";{labels}amix=inputs={len(items)}:normalize=0:dropout_transition=0,apad=whole_dur={total_dur}[outa]"
    )

    voice_wav = proj_dir / "voice.wav"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            *inputs,
            "-filter_complex",
            fc,
            "-map",
            "[outa]",
            "-t",
            str(total_dur),
            "-ar",
            "48000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(voice_wav),
        ],
        check=True,
    )

    data["engine"] = "omnivoice-vulkan"
    data["duration"] = total_dur
    data["cues"] = updated_cues
    cap_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    slug = proj_dir.name
    srt_path = out_dir / f"{slug}.srt"
    srt_blocks = []
    for idx, c in enumerate(updated_cues, 1):
        sp_raw = str(c.get("speaker") or "").lower()
        prefix = ""
        if args.voice_mode == "doi-thoai":
            prefix = "Bạn nữ: " if sp_raw in ("nu", "nữ", "female", "co", "cô", "cogiao", "b") else "Bạn nam: "
        srt_blocks.append(f"{idx}\n{fmt_srt(c['start'])} --> {fmt_srt(c['end'])}\n{prefix}{c['text']}\n")
    srt_path.write_text("\n".join(srt_blocks), encoding="utf-8")

    print(
        json.dumps(
            {
                "ok": True,
                "engine": "omnivoice-vulkan",
                "device": cfg["device"],
                "duration": total_dur,
                "cueCount": len(updated_cues),
                "hasVoice": True,
                "voiceWav": str(voice_wav),
                "srt": str(srt_path),
            },
            ensure_ascii=False,
        ),
        flush=True,
    )


def main() -> None:
    p = argparse.ArgumentParser(description="OmniVoice GGUF Q8_0 + Vulkan multi-speaker TTS worker")
    p.add_argument("--project-dir", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--voice-mode", default="doi-thoai", choices=["nam", "nu", "doi-thoai"])
    p.add_argument("--min-duration", type=float, default=0)
    args = p.parse_args()
    try:
        run_job(args)
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr, flush=True)
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
