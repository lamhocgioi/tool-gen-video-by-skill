#!/usr/bin/env python3
"""
studio/tts-worker.py
Cache-aware multi-speaker Vietnamese neural TTS synthesizer for Explainer Video Studio.
Reads `projects/<slug>/captions.json`, caches individual line MP3s by SHA-1(voice + text)
so editing 1 dialogue line only re-fetches that single line, handles Edge TTS 1006 drops
with retries, uses safe bidirectional silence trimming (zero mid-sentence chopping!),
and outputs `voice.wav`, updated `captions.json`, and `out/<slug>/<slug>.srt`.
"""

import argparse
import asyncio
import hashlib
import json
import os
import subprocess
import sys

VOICE_MAP = {
    "nam": "vi-VN-NamMinhNeural",
    "nu": "vi-VN-HoaiMyNeural",
}


def probe_dur(p: str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            p,
        ],
        text=True,
    ).strip()
    return float(out)


def fmt_srt(sec: float) -> str:
    ms = max(0, int(round(sec * 1000)))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def resolve_voice(speaker: str, voice_mode: str, explicit_voice: str = "") -> str:
    if explicit_voice:
        return explicit_voice
    if voice_mode == "nam":
        return VOICE_MAP["nam"]
    if voice_mode == "nu":
        return VOICE_MAP["nu"]
    # 'doi-thoai' / auto per speaker
    sp = (speaker or "nam").lower()
    if sp in ("nu", "nữ", "female", "co", "cô", "cogiao", "b"):
        return VOICE_MAP["nu"]
    return VOICE_MAP["nam"]


async def fetch_one(idx: int, text: str, voice: str, cache_dir: str) -> str:
    import edge_tts

    key = hashlib.sha1(f"{voice}::{text}".encode("utf-8")).hexdigest()[:16]
    mp3 = os.path.join(cache_dir, f"{key}.mp3")
    if os.path.exists(mp3) and os.path.getsize(mp3) > 1500:
        print(f"TTS line {idx} cache hit ({key})", flush=True)
        return mp3

    last_err = None
    variants = [text, text.replace("!", "."), text.replace("!", ".").replace(",", "")]
    for attempt in range(1, 14):
        try:
            txt = variants[0] if attempt <= 6 else variants[min(attempt - 6, len(variants) - 1)]
            comm = edge_tts.Communicate(txt, voice=voice)
            await comm.save(mp3)
            if os.path.exists(mp3) and os.path.getsize(mp3) > 1500:
                print(f"TTS line {idx} OK (try {attempt}, {os.path.getsize(mp3)}B) [{voice}]", flush=True)
                return mp3
        except Exception as e:
            last_err = e
            print(f"TTS line {idx} retry {attempt}: {type(e).__name__}", flush=True)
            await asyncio.sleep(0.45 + min(1.5, attempt * 0.12))
    raise RuntimeError(f"Edge TTS failed on line {idx}: {last_err}")


async def run_job(args):
    proj_dir = os.path.abspath(args.project_dir)
    out_dir = os.path.abspath(args.out_dir)
    cap_path = os.path.join(proj_dir, "captions.json")
    if not os.path.exists(cap_path):
        print(json.dumps({"ok": False, "error": "captions.json not found"}), flush=True)
        sys.exit(1)

    with open(cap_path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)

    cues = data.get("cues") or []
    if not cues:
        print(json.dumps({"ok": True, "duration": float(data.get("duration", 15)), "cues": [], "hasVoice": False}), flush=True)
        return

    cache_dir = os.path.join(proj_dir, "tts_clips")
    os.makedirs(cache_dir, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)

    resolved_items = []
    for i, c in enumerate(cues):
        txt = str(c.get("text") or "").strip()
        if not txt:
            continue
        voice = resolve_voice(c.get("speaker", "nam"), args.voice_mode, c.get("voice", ""))
        resolved_items.append((i, c, txt, voice))

    if not resolved_items:
        print(json.dumps({"ok": True, "duration": float(data.get("duration", 15)), "cues": [], "hasVoice": False}), flush=True)
        return

    mp3s = await asyncio.gather(*(fetch_one(i, txt, voice, cache_dir) for (i, _, txt, voice) in resolved_items))

    cursor = 0.45
    updated_cues = []
    inputs = []
    filter_parts = []
    for k, ((orig_i, orig_c, txt, voice), mp3) in enumerate(zip(resolved_items, mp3s)):
        wav = os.path.join(cache_dir, f"norm-{k}.wav")
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                mp3,
                "-af",
                "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                "-ar",
                "48000",
                "-ac",
                "1",
                wav,
            ],
            check=True,
        )
        dur = probe_dur(wav)
        gap = float(orig_c.get("gap", 0.38))
        st = round(cursor, 3)
        en = round(cursor + dur, 3)
        delay_ms = int(round(st * 1000))
        inputs.extend(["-i", wav])
        filter_parts.append(f"[{k}:a]adelay={delay_ms}|{delay_ms}[a{k}]")

        nc = dict(orig_c)
        nc["voice"] = voice
        nc["start"] = st
        nc["end"] = en
        nc["duration"] = round(dur, 3)
        updated_cues.append(nc)
        cursor = en + gap

    min_dur = float(args.min_duration or data.get("targetDuration") or 0)
    total_dur = round(max(min_dur, cursor + 0.55), 2)
    labels = "".join(f"[a{k}]" for k in range(len(resolved_items)))
    fc = ";".join(filter_parts) + f";{labels}amix=inputs={len(resolved_items)}:normalize=0:dropout_transition=0,apad=whole_dur={total_dur}[outa]"

    voice_wav = os.path.join(proj_dir, "voice.wav")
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
            voice_wav,
        ],
        check=True,
    )

    data["duration"] = total_dur
    data["cues"] = updated_cues
    with open(cap_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    slug = os.path.basename(proj_dir)
    srt_path = os.path.join(out_dir, f"{slug}.srt")
    srt_blocks = []
    for idx, c in enumerate(updated_cues, 1):
        sp_raw = str(c.get("speaker") or "").lower()
        prefix = ""
        if args.voice_mode == "doi-thoai":
            prefix = "Bạn nữ: " if sp_raw in ("nu", "nữ", "female", "co", "cô", "cogiao", "b") else "Bạn nam: "
        srt_blocks.append(f"{idx}\n{fmt_srt(c['start'])} --> {fmt_srt(c['end'])}\n{prefix}{c['text']}\n")
    with open(srt_path, "w", encoding="utf-8") as f:
        f.write("\n".join(srt_blocks))

    print(
        json.dumps(
            {"ok": True, "duration": total_dur, "cueCount": len(updated_cues), "hasVoice": True, "voiceWav": voice_wav, "srt": srt_path},
            ensure_ascii=False,
        ),
        flush=True,
    )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--project-dir", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--voice-mode", default="doi-thoai", choices=["nam", "nu", "doi-thoai"])
    p.add_argument("--min-duration", type=float, default=0)
    args = p.parse_args()
    asyncio.run(run_job(args))


if __name__ == "__main__":
    main()
