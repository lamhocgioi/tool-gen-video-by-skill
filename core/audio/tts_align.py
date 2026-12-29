#!/usr/bin/env python3
"""
explainer-video · core/audio/tts_align.py
Local OmniVoice GGUF Q8_0 + Vulkan TTS & sentence-aligned captions generator.
Zero cloud API, zero `edge-tts` dependency. Errors clearly if `omnivoice_vulkan/` is missing
or GPU/Vulkan initialization fails (supports `OMNIVOICE_DEVICE=CPU` in `.env`).
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import omnivoice_engine as ov


def format_srt_time(sec: float) -> str:
    ms_total = max(0, int(round(sec * 1000)))
    hrs = ms_total // 3600000
    rem = ms_total % 3600000
    mins = rem // 60000
    rem %= 60000
    secs = rem // 1000
    ms = rem % 1000
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def write_srt(cues: list[dict], srt_path: str | Path) -> None:
    lines = []
    for idx, c in enumerate(cues, 1):
        lines.append(str(idx))
        lines.append(f"{format_srt_time(c['start'])} --> {format_srt_time(c['end'])}")
        lines.append(c["text"])
        lines.append("")
    out = Path(srt_path).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")


def split_clauses(text: str, max_chars: int = 200) -> list[str]:
    """Split script into natural spoken clauses without breaking short sentences."""
    raw_lines = [ln.strip() for ln in text.replace("\r\n", "\n").split("\n") if ln.strip()]
    clauses: list[str] = []
    for ln in raw_lines:
        parts = re.split(r"(?<=[.!?。！？])\s+", ln)
        buf = ""
        for p in parts:
            p = p.strip()
            if not p:
                continue
            if not buf:
                buf = p
            elif len(buf) + 1 + len(p) <= max_chars:
                buf = f"{buf} {p}"
            else:
                clauses.append(buf)
                buf = p
        if buf:
            clauses.append(buf)
    return clauses or [text.strip()]


def generate_voiceover(
    text: str,
    out_wav: str,
    out_json: str | None = None,
    out_srt: str | None = None,
    lang: str = "vi",
    voice: str | None = None,
    gap_sec: float = 0.28,
) -> dict:
    cfg = ov.get_omnivoice_config()
    voice_key = voice or lang or "nam"
    vid, ref_audio, ref_txt = ov.resolve_ref_audio(voice_key, cfg)
    clauses = split_clauses(text)

    out_wav_path = Path(out_wav).resolve()
    out_wav_path.parent.mkdir(parents=True, exist_ok=True)

    cues: list[dict] = []
    with tempfile.TemporaryDirectory(prefix="ov_align_") as td:
        tmp_dir = Path(td)
        norm_parts: list[Path] = []
        engine = ov.OmniVoiceVulkanEngine(cfg)
        try:
            engine.register_voice(vid, ref_audio, ref_txt)
            for idx, clause in enumerate(clauses):
                raw_wav = tmp_dir / f"raw_{idx}.wav"
                norm_wav = tmp_dir / f"norm_{idx}.wav"
                engine.synthesize_to_wav(text=clause, voice_id=vid, output_path=raw_wav)
                subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-v",
                        "error",
                        "-i",
                        str(raw_wav),
                        "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                        "-ar",
                        "48000",
                        "-ac",
                        "2",
                        str(norm_wav),
                    ],
                    check=True,
                )
                norm_parts.append(norm_wav)
        finally:
            engine.close()

        cursor = 0.10
        inputs: list[str] = []
        filter_parts: list[str] = []
        for idx, (clause, part) in enumerate(zip(clauses, norm_parts)):
            dur = ov.probe_duration(part)
            st = round(cursor, 3)
            en = round(cursor + dur, 3)
            delay_ms = int(round(st * 1000))
            inputs.extend(["-i", str(part)])
            filter_parts.append(f"[{idx}:a]adelay={delay_ms}|{delay_ms}[a{idx}]")
            cues.append({"start": st, "end": en, "text": clause})
            cursor = en + (gap_sec if idx < len(norm_parts) - 1 else 0.0)

        total_dur = round(cursor + 0.18, 3)
        labels = "".join(f"[a{i}]" for i in range(len(norm_parts)))
        fc = (
            ";".join(filter_parts)
            + f";{labels}amix=inputs={len(norm_parts)}:normalize=0:dropout_transition=0,apad=whole_dur={total_dur}[outa]"
        )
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
                "2",
                "-c:a",
                "pcm_s16le",
                str(out_wav_path),
            ],
            check=True,
        )

    payload = {
        "engine": "omnivoice-vulkan",
        "device": cfg["device"],
        "voice": f"omnivoice-{vid}",
        "duration": total_dur,
        "cues": cues,
        "words": [],
    }
    if out_json:
        jp = Path(out_json).resolve()
        jp.parent.mkdir(parents=True, exist_ok=True)
        jp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    if out_srt and cues:
        write_srt(cues, out_srt)
    return payload


def main() -> None:
    p = argparse.ArgumentParser(description="Generate local OmniVoice GGUF Q8_0 + Vulkan voiceover + aligned captions")
    p.add_argument("--text", help="Narration script text")
    p.add_argument("--script-file", help="Path to text file containing narration")
    p.add_argument("--lang", default="vi", help="Voice preset key: vi/nam or vi-female/nu")
    p.add_argument("--voice", default=None, help="Override voice: 'nam', 'nu', or path to ref WAV/MP3 (+ sibling .txt)")
    p.add_argument("--gap", type=float, default=0.28, help="Silence gap between clauses in seconds")
    p.add_argument("--out-wav", required=True, help="Output 48kHz stereo WAV path")
    p.add_argument("--out-json", default=None, help="Output aligned captions JSON path")
    p.add_argument("--out-srt", default=None, help="Output SRT subtitle path")
    args = p.parse_args()

    text = args.text
    if args.script_file:
        text = Path(args.script_file).read_text(encoding="utf-8-sig").strip()
    if not text:
        raise SystemExit("Provide --text or --script-file")

    try:
        res = generate_voiceover(
            text=text,
            out_wav=args.out_wav,
            out_json=args.out_json,
            out_srt=args.out_srt,
            lang=args.lang,
            voice=args.voice,
            gap_sec=args.gap,
        )
        print(
            json.dumps(
                {
                    "ok": True,
                    "engine": res["engine"],
                    "device": res["device"],
                    "voice": res["voice"],
                    "duration": res["duration"],
                    "cues": len(res["cues"]),
                },
                ensure_ascii=False,
            )
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
