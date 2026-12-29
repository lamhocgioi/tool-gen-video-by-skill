import asyncio
import json
import os
import subprocess
import edge_tts

OUT_PROJ = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(OUT_PROJ, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "out", "san-truong-15s")
TMP_DIR = os.path.join(OUT_PROJ, "tts_clips")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

LINES = [
    {
        "speaker": "nam",
        "voice": "vi-VN-NamMinhNeural",
        "text": "Này, giờ ra chơi hôm nay trời mát ghê!",
        "bubble": "Này, giờ ra chơi hôm nay\ntrời mát ghê!",
        "start_pad": 0.45,
        "end_gap": 0.42,
    },
    {
        "speaker": "nu",
        "voice": "vi-VN-HoaiMyNeural",
        "text": "Ừ, ra ghế đá dưới tán cây ôn bài đi!",
        "bubble": "Ừ, ra ghế đá dưới\ntán cây ôn bài đi!",
        "start_pad": 0.0,
        "end_gap": 0.42,
    },
    {
        "speaker": "nam",
        "voice": "vi-VN-NamMinhNeural",
        "text": "Khoan đã! Mình có mang táo nè, chia đôi nhé!",
        "bubble": "Khoan đã! Mình có mang\ntáo nè, chia đôi nhé!",
        "start_pad": 0.0,
        "end_gap": 0.38,
    },
    {
        "speaker": "nu",
        "voice": "vi-VN-HoaiMyNeural",
        "text": "Tuyệt quá! Vừa học vừa ăn là nhất luôn!",
        "bubble": "Tuyệt quá! Vừa học\nvừa ăn là nhất luôn!",
        "start_pad": 0.0,
        "end_gap": 0.70,
    },
]

def probe_dur(p):
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", p
    ], text=True).strip()
    return float(out)

def fmt_srt(sec):
    ms = max(0, int(round(sec * 1000)))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

async def fetch_one(i, item):
    mp3 = os.path.join(TMP_DIR, f"line-{i}.mp3")
    if os.path.exists(mp3) and os.path.getsize(mp3) > 2000:
        print(f"Line {i} cached ({os.path.getsize(mp3)}B)", flush=True)
        return mp3
    # Fire quick retries until Edge TTS completes WebSocket (handles intermittent 1006 cleanly)
    for attempt in range(1, 16):
        try:
            comm = edge_tts.Communicate(item["text"], voice=item["voice"])
            await comm.save(mp3)
            if os.path.exists(mp3) and os.path.getsize(mp3) > 2000:
                print(f"Line {i} OK on try {attempt} ({os.path.getsize(mp3)}B) [{item['voice']}]", flush=True)
                return mp3
        except Exception as e:
            print(f"Line {i} try {attempt} drop: {type(e).__name__}", flush=True)
            await asyncio.sleep(0.45)
    raise RuntimeError(f"Line {i} failed after 15 tries")

async def gen_all():
    # Fetch all 4 lines concurrently (respects gentle backoff)
    mp3s = await asyncio.gather(*(fetch_one(i, it) for i, it in enumerate(LINES)))

    cursor = 0.0
    cues = []
    inputs = []
    filter_parts = []
    for i, (item, mp3) in enumerate(zip(LINES, mp3s)):
        wav = os.path.join(TMP_DIR, f"line-{i}.wav")
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", mp3,
            "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
            "-ar", "48000", "-ac", "1", wav
        ], check=True)
        dur = probe_dur(wav)
        if item["start_pad"] > 0:
            cursor += item["start_pad"]
        start = round(cursor, 3)
        end = round(cursor + dur, 3)
        delay_ms = int(round(start * 1000))
        inputs.extend(["-i", wav])
        filter_parts.append(f"[{i}:a]adelay={delay_ms}|{delay_ms}[a{i}]")
        cues.append({
            "speaker": item["speaker"],
            "voice": item["voice"],
            "start": start,
            "end": end,
            "duration": round(dur, 3),
            "text": item["text"],
            "bubble": item["bubble"],
        })
        cursor = end + item["end_gap"]

    total_dur = round(max(15.0, cursor), 2)
    mix_labels = "".join(f"[a{k}]" for k in range(len(LINES)))
    fc = ";".join(filter_parts) + f";{mix_labels}amix=inputs={len(LINES)}:normalize=0:dropout_transition=0,apad=whole_dur={total_dur}[outa]"

    out_wav = os.path.join(OUT_PROJ, "voice.wav")
    subprocess.run([
        "ffmpeg", "-y", "-v", "error",
        *inputs,
        "-filter_complex", fc,
        "-map", "[outa]", "-t", str(total_dur),
        "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", out_wav
    ], check=True)

    meta = {"duration": total_dur, "cues": cues}
    with open(os.path.join(OUT_PROJ, "captions.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    srt_lines = []
    for k, c in enumerate(cues, 1):
        prefix = "Bạn nam: " if c["speaker"] == "nam" else "Bạn nữ: "
        srt_lines.append(f"{k}\n{fmt_srt(c['start'])} --> {fmt_srt(c['end'])}\n{prefix}{c['text']}\n")
    with open(os.path.join(OUT_DIR, "san-truong-15s.srt"), "w", encoding="utf-8") as f:
        f.write("\n".join(srt_lines))

    print("=== DONE ===", flush=True)
    print(json.dumps(meta, ensure_ascii=False, indent=2), flush=True)

if __name__ == "__main__":
    asyncio.run(gen_all())
