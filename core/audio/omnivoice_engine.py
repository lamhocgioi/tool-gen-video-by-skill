#!/usr/bin/env python3
"""
core/audio/omnivoice_engine.py
Zero-dependency client & lifecycle manager for local OmniVoice GGUF Q8_0 + Vulkan (`omnivoice.cpp`).
Shares the existing `omnivoice_vulkan/` runtime via `OMNIVOICE_DIR` in `.env` (no duplicate 1GB copy).
Supports registering multiple reference voices (e.g., `nam` and `nu`) once into VRAM for fast dialogue synthesis.
"""

from __future__ import annotations

import atexit
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
from typing import Any
import urllib.error
import urllib.request

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OMNIVOICE_DIR = Path(r"E:\Coding\tool-create-audio-video-sach\omnivoice_vulkan")
DEFAULT_DEVICE = "Vulkan0"
DEFAULT_LANG = "Vietnamese"
DEFAULT_STEPS = 32
DEFAULT_SEED = 42

DEFAULT_VOICE_REFS = {
    "nam": REPO_ROOT / "studio" / "voices" / "nam.wav",
    "nu": REPO_ROOT / "studio" / "voices" / "nu.wav",
}


def load_repo_env(env_path: Path | None = None) -> None:
    """Minimal .env loader (stdlib only, does not override already-set environment vars)."""
    path = env_path or (REPO_ROOT / ".env")
    if not path.is_file():
        return
    try:
        for raw_line in path.read_text(encoding="utf-8-sig").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


def _resolve_path(raw: str | None, fallback: Path) -> Path:
    if not raw or not raw.strip():
        return fallback
    p = Path(raw.strip())
    return p if p.is_absolute() else (REPO_ROOT / p)


def get_omnivoice_config() -> dict[str, Any]:
    load_repo_env()
    ov_dir = _resolve_path(os.environ.get("OMNIVOICE_DIR"), DEFAULT_OMNIVOICE_DIR)
    bin_ext = ".exe" if os.name == "nt" else ""
    server_bin = _resolve_path(
        os.environ.get("OMNIVOICE_SERVER_BIN"),
        ov_dir / "bin" / f"tts-server{bin_ext}",
    )
    tts_bin = _resolve_path(
        os.environ.get("OMNIVOICE_TTS_BIN"),
        ov_dir / "bin" / f"omnivoice-tts{bin_ext}",
    )
    model_path = _resolve_path(
        os.environ.get("OMNIVOICE_MODEL_PATH"),
        ov_dir / "models" / "omnivoice-base-Q8_0.gguf",
    )
    codec_path = _resolve_path(
        os.environ.get("OMNIVOICE_CODEC_PATH"),
        ov_dir / "models" / "omnivoice-tokenizer-Q8_0.gguf",
    )
    device = (os.environ.get("OMNIVOICE_DEVICE") or DEFAULT_DEVICE).strip()
    lang = (os.environ.get("OMNIVOICE_LANG") or DEFAULT_LANG).strip()
    try:
        steps = int(os.environ.get("OMNIVOICE_STEPS") or DEFAULT_STEPS)
    except ValueError:
        steps = DEFAULT_STEPS
    try:
        seed = int(os.environ.get("OMNIVOICE_SEED") or DEFAULT_SEED)
    except ValueError:
        seed = DEFAULT_SEED
    ref_nam = _resolve_path(os.environ.get("OMNIVOICE_REF_NAM"), DEFAULT_VOICE_REFS["nam"])
    ref_nu = _resolve_path(os.environ.get("OMNIVOICE_REF_NU"), DEFAULT_VOICE_REFS["nu"])
    return {
        "dir": ov_dir,
        "server_bin": server_bin,
        "tts_bin": tts_bin,
        "model_path": model_path,
        "codec_path": codec_path,
        "device": device,
        "lang": lang,
        "steps": steps,
        "seed": seed,
        "refs": {"nam": ref_nam, "nu": ref_nu},
    }


def resolve_ref_audio(voice_key: str, cfg: dict[str, Any] | None = None) -> tuple[str, Path, Path]:
    """Return `(voice_id, ref_audio_path, ref_text_path)` for `nam`, `nu`, or an explicit path."""
    c = cfg or get_omnivoice_config()
    raw = (voice_key or "nam").strip()
    low = raw.lower()
    if low.startswith("omnivoice-"):
        low = low[len("omnivoice-"):]
    if low in ("nu", "nữ", "female", "co", "cô", "cogiao", "b", "vi-female", "en-female"):
        vid = "nu"
        ref = c["refs"]["nu"]
    elif low in ("nam", "male", "thay", "thầy", "thaygiao", "a", "vi", "en"):
        vid = "nam"
        ref = c["refs"]["nam"]
    else:
        cand = Path(raw)
        if not cand.is_absolute():
            cand = REPO_ROOT / cand
        if cand.is_file():
            vid = hashlib.sha1(str(cand.resolve()).encode("utf-8")).hexdigest()[:8]
            ref = cand
        else:
            raise RuntimeError(
                f"Không tìm thấy giọng mẫu '{voice_key}'. "
                "Hãy dùng 'nam', 'nu', hoặc đường dẫn file .wav/.mp3 kèm file .txt cùng tên."
            )
    if not ref.is_file():
        raise RuntimeError(
            f"Thiếu file giọng mẫu OmniVoice: '{ref}'. "
            "Kiểm tra `studio/voices/nam.wav`, `studio/voices/nu.wav` hoặc biến `OMNIVOICE_REF_NAM` / `OMNIVOICE_REF_NU` trong `.env`."
        )
    txt_path = ref.with_suffix(".txt")
    if not txt_path.is_file():
        raise RuntimeError(
            f"Thiếu file transcript cạnh giọng mẫu: '{txt_path}'. "
            "OmniVoice cần file .txt ghi đúng nội dung câu nói trong file giọng mẫu."
        )
    return vid, ref, txt_path


def ref_fingerprint(ref_audio: Path, ref_text_path: Path) -> str:
    """Stable fingerprint so replacing studio/voices/{nam,nu}.wav automatically invalidates cached clips."""
    st_a = ref_audio.stat()
    st_t = ref_text_path.stat()
    txt = ref_text_path.read_text(encoding="utf-8-sig").strip()
    raw = f"{ref_audio.resolve()}|{st_a.st_size}|{int(st_a.st_mtime)}|{st_t.st_size}|{txt}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _tail_log(fh: Any, max_chars: int = 1200) -> str:
    try:
        fh.flush()
        fh.seek(0)
        text = fh.read().decode("utf-8", errors="replace").strip()
        return text[-max_chars:] if len(text) > max_chars else text
    except Exception:
        return ""


def probe_duration(path: Path | str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def _convert_ref_24k_mono(src: Path, dst: Path) -> None:
    res = subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(dst)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg chuyển đổi giọng mẫu '{src}' thất bại: {res.stderr.strip()}")


def validate_runtime(cfg: dict[str, Any]) -> None:
    missing = [str(p) for p in (cfg["server_bin"], cfg["tts_bin"], cfg["model_path"], cfg["codec_path"]) if not p.is_file()]
    if missing:
        raise RuntimeError(
            "Không tìm thấy bộ OmniVoice GGUF Q8_0 + Vulkan:\n- "
            + "\n- ".join(missing)
            + "\nHãy kiểm tra biến `OMNIVOICE_DIR` trong `.env` (mặc định: "
            + str(DEFAULT_OMNIVOICE_DIR)
            + ")."
        )


class OmniVoiceVulkanEngine:
    """Manages one resident `tts-server.exe` process with one or more cloned voices loaded in VRAM."""

    def __init__(self, cfg: dict[str, Any] | None = None) -> None:
        self.cfg = cfg or get_omnivoice_config()
        validate_runtime(self.cfg)
        self.server_bin: Path = self.cfg["server_bin"]
        self.tts_bin: Path = self.cfg["tts_bin"]
        self.model_path: Path = self.cfg["model_path"]
        self.codec_path: Path = self.cfg["codec_path"]
        self.device: str = self.cfg["device"]
        self.lang: str = self.cfg["lang"]
        self.default_steps: int = self.cfg["steps"]
        self.default_seed: int = self.cfg["seed"]

        self._closed = False
        self._proc: subprocess.Popen[bytes] | None = None
        self._log_file = tempfile.TemporaryFile()
        self._tmp_dir = Path(tempfile.mkdtemp(prefix="omnivoice_vk_"))
        self.port = _find_free_port()
        self.base_url = f"http://127.0.0.1:{self.port}"
        self._voices: dict[str, tuple[Path, Path]] = {}

        atexit.register(self.close)
        try:
            self._start_server()
        except Exception:
            self.close()
            raise

    def _start_server(self) -> None:
        cmd = [
            str(self.server_bin),
            "--model", str(self.model_path),
            "--codec", str(self.codec_path),
            "--device", self.device,
            "--host", "127.0.0.1",
            "--port", str(self.port),
            "--lang", self.lang,
        ]
        print(
            f"[OmniVoice] Khởi động {self.model_path.name} trên {self.device} (port={self.port})...",
            flush=True,
        )
        t0 = time.perf_counter()
        self._proc = subprocess.Popen(
            cmd,
            stdout=self._log_file,
            stderr=subprocess.STDOUT,
            cwd=str(self.server_bin.parent),
        )
        deadline = time.perf_counter() + 75.0
        health_url = f"{self.base_url}/health"
        while time.perf_counter() < deadline:
            if self._proc.poll() is not None:
                detail = _tail_log(self._log_file)
                hint = (
                    " (Gợi ý: nếu GPU AMD/Vulkan lỗi, đặt OMNIVOICE_DEVICE=CPU trong .env)"
                    if "vulkan" in self.device.lower()
                    else ""
                )
                raise RuntimeError(
                    f"`tts-server` thoát sớm (code {self._proc.returncode}){hint}:\n{detail}"
                )
            try:
                with urllib.request.urlopen(health_url, timeout=1.0) as resp:
                    if resp.status == 200:
                        print(f"[OmniVoice] Sẵn sàng sau {time.perf_counter() - t0:.1f}s ({self.device}).", flush=True)
                        return
            except (urllib.error.URLError, OSError):
                time.sleep(0.25)
        detail = _tail_log(self._log_file)
        raise RuntimeError(f"Quá thời gian chờ OmniVoice server khởi động:\n{detail}")

    def register_voice(self, voice_id: str, ref_audio: Path, ref_text_path: Path) -> None:
        if voice_id in self._voices:
            return
        ref_text = ref_text_path.read_text(encoding="utf-8-sig").strip()
        if not ref_text:
            raise RuntimeError(f"File transcript rỗng: '{ref_text_path}'")
        norm_wav = self._tmp_dir / f"ref_{voice_id}.wav"
        _convert_ref_24k_mono(ref_audio, norm_wav)
        wav_b64 = base64.b64encode(norm_wav.read_bytes()).decode("ascii")
        payload = json.dumps({"name": voice_id, "ref_text": ref_text, "wav_b64": wav_b64}).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base_url}/v1/audio/voices",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        t0 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=120.0) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}: {resp.read().decode('utf-8', 'replace')}")
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"Đăng ký giọng '{voice_id}' thất bại: {err_body}") from exc
        self._voices[voice_id] = (norm_wav, ref_text_path)
        print(f"[OmniVoice] Đã nạp giọng mẫu '{voice_id}' ({ref_audio.name}) trong {time.perf_counter() - t0:.1f}s.", flush=True)

    def synthesize_to_wav(
        self,
        text: str,
        voice_id: str,
        output_path: Path,
        steps: int | None = None,
        seed: int | None = None,
    ) -> float:
        eff_steps = self.default_steps if steps is None else int(steps)
        eff_seed = self.default_seed if seed is None else int(seed)
        if voice_id not in self._voices:
            raise RuntimeError(f"Giọng '{voice_id}' chưa được đăng ký vào OmniVoice server.")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        if eff_steps == 32:
            payload = json.dumps(
                {
                    "input": text,
                    "voice": voice_id,
                    "language": self.lang,
                    "response_format": "wav",
                    "seed": eff_seed,
                }
            ).encode("utf-8")
            req = urllib.request.Request(
                f"{self.base_url}/v1/audio/speech",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=300.0) as resp:
                    wav_bytes = resp.read()
            except urllib.error.HTTPError as exc:
                err_body = exc.read().decode("utf-8", errors="replace")
                raise RuntimeError(f"OmniVoice server lỗi khi đọc câu: {err_body}") from exc
            except (urllib.error.URLError, OSError) as exc:
                detail = _tail_log(self._log_file)
                raise RuntimeError(f"Mất kết nối tới OmniVoice server: {exc}\n{detail}") from exc
            output_path.write_bytes(wav_bytes)
        else:
            norm_wav, ref_text_path = self._voices[voice_id]
            cmd = [
                str(self.tts_bin),
                "--device", self.device,
                "--model", str(self.model_path),
                "--codec", str(self.codec_path),
                "--ref-wav", str(norm_wav),
                "--ref-text", str(ref_text_path),
                "--lang", self.lang,
                "--steps", str(eff_steps),
                "--seed", str(eff_seed),
                "-o", str(output_path),
            ]
            res = subprocess.run(
                cmd,
                input=text.encode("utf-8"),
                capture_output=True,
                check=False,
                cwd=str(self.tts_bin.parent),
            )
            if res.returncode != 0:
                err = res.stderr.decode("utf-8", errors="replace").strip()
                raise RuntimeError(f"`omnivoice-tts` lỗi (code {res.returncode}): {err[-1200:]}")

        if not output_path.is_file() or output_path.stat().st_size <= 1024:
            raise RuntimeError(f"OmniVoice tạo file WAV rỗng hoặc quá nhỏ: '{output_path}'")
        return probe_duration(output_path)

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        if self._proc is not None and self._proc.poll() is None:
            self._proc.terminate()
            try:
                self._proc.wait(timeout=5.0)
            except subprocess.TimeoutExpired:
                self._proc.kill()
                try:
                    self._proc.wait(timeout=5.0)
                except subprocess.TimeoutExpired:
                    pass
        self._proc = None
        try:
            self._log_file.close()
        except Exception:
            pass
        shutil.rmtree(self._tmp_dir, ignore_errors=True)
