#!/usr/bin/env node
/**
 * studio/server.mjs
 * Zero-dependency Local & Wi-Fi LAN Web Studio for Explainer Video (AGY auto-mode).
 * Serves on 0.0.0.0:4321 so phones/laptops on the same Wi-Fi can create, preview, edit,
 * render, and download TED-Ed editorial paper-cut videos without touching a terminal.
 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  validateKichBan,
  kichBanToCaptions,
  computeThoiGian,
  applyThoiGianToCaptions,
  rebuildVoiceWavFromThoiGian,
  syncTimingIntoHtml,
  hashKichBanDialogue,
  captureShotSheets,
  normalizeEventsFile,
} from "./pipeline.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(__dirname, "public");
const PROJECTS_DIR = path.join(REPO_ROOT, "projects");
const OUT_DIR = path.join(REPO_ROOT, "out");
const STYLES_DIR = path.join(REPO_ROOT, "styles");
const VOICES_DIR = path.join(__dirname, "voices");
const TTS_OUT_DIR = path.join(OUT_DIR, "tts");
const TTS_HISTORY_FILE = path.join(TTS_OUT_DIR, "history.json");
const TTS_TMP_DIR = path.join(__dirname, ".tts-tmp");
const TTS_WORKER = path.join(__dirname, "tts-worker.py");
const TTS_TEXT_WORKER = path.join(__dirname, "tts-text-worker.py");
const PREP_REF_SCRIPT = path.join(__dirname, "prep-ref.py");
const MIX_MASTER = path.join(REPO_ROOT, "core", "audio", "mix_master.py");
const READCHECK = path.join(REPO_ROOT, "core", "render", "readcheck.mjs");
const RENDER_VIDEO = path.join(REPO_ROOT, "core", "render", "render-video.mjs");

const PORT = Number(process.env.STUDIO_PORT || process.env.PORT || 4321);
const HOST = process.env.STUDIO_HOST || "0.0.0.0";

fs.mkdirSync(PROJECTS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(VOICES_DIR, { recursive: true });
fs.mkdirSync(TTS_OUT_DIR, { recursive: true });
fs.mkdirSync(TTS_TMP_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".srt": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,60}$/;
const RESERVED_OUT_DIRS = new Set(["tts"]);
const VOICE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,60}$/i;
const TTS_REF_ID_RE = /^[a-z0-9][a-z0-9_-]{0,40}$/i;
const TTS_HIST_ID_RE = /^tts-[a-z0-9-]+$/i;
const ALLOWED_AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".ogg"]);
const MAX_UPLOAD_REF_BYTES = 20 * 1024 * 1024;
const TTS_TMP_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const VOICE_LABELS = {
  nam: "Nam (mặc định)",
  nu: "Nữ (mặc định)",
  "voice-anhkhoi-kechuyen": "Anh Khôi (kể chuyện)",
  "voice-duyphuong-mientrung": "Duy Phương (miền Trung)",
  "voice-manhdung-tintuc": "Mạnh Dũng (tin tức)",
  "voice-minhquan-podcast": "Minh Quân (podcast)",
  "voice-minhthu-podcast": "Minh Thư (podcast)",
  "voice-vietbach-treem": "Việt Bách (trẻ em)",
};
const _voiceDurCache = new Map();
const FALLBACK_MODELS = [
  { id: "gemini-helium-medium", label: "Gemini Helium (Medium) · Cân bằng, nhanh" },
  { id: "gemini-helium-high", label: "Gemini Helium (High) · Đẹp, kỹ hơn" },
  { id: "gemini-helium-low", label: "Gemini Helium (Low) · Siêu nhanh" },
  { id: "gemini-4-hydrogen-medium", label: "Gemini Hydrogen (Medium) · Ổn định" },
  { id: "gemini-4-hydrogen-high", label: "Gemini Hydrogen (High) · Kỹ, sâu" },
];

function resolvePythonBin() {
  for (const bin of process.platform === "win32" ? ["python", "python3", "py"] : ["python3", "python"]) {
    const r = spawnSync(bin, ["-c", "import sys; assert sys.version_info[0]>=3"], { stdio: "ignore", windowsHide: true });
    if (r.status === 0) return bin;
  }
  return process.platform === "win32" ? "python" : "python3";
}
const PYTHON_BIN = resolvePythonBin();

function resolveAgyBin() {
  if (process.env.AGY_BIN && fs.existsSync(process.env.AGY_BIN)) return process.env.AGY_BIN;
  const check = spawnSync(process.platform === "win32" ? "where" : "which", ["agy"], { encoding: "utf8", windowsHide: true });
  if (check.status === 0 && check.stdout.trim()) return check.stdout.trim().split(/\r?\n/)[0].trim();
  const winDefault = path.join(os.homedir(), "AppData", "Local", "agy", "bin", "agy.exe");
  if (fs.existsSync(winDefault)) return winDefault;
  return "agy";
}
const AGY_BIN = resolveAgyBin();

let _cachedModels = null;
let _modelsFetchedAt = 0;
let _modelsInFlight = null;
function parseModelsOutput(text) {
  const parsed = [];
  for (const ln of String(text || "").split(/\r?\n/)) {
    const m = ln.trim().match(/^([a-z0-9][a-z0-9._-]+)\t+(.+)$/i);
    if (m) parsed.push({ id: m[1].trim(), label: m[2].trim() });
  }
  return parsed;
}

function getModelsAsync({ force = false } = {}) {
  if (!force && _cachedModels && Date.now() - _modelsFetchedAt < 5 * 60 * 1000) {
    return Promise.resolve(_cachedModels);
  }
  if (_modelsInFlight) return _modelsInFlight;
  _modelsInFlight = new Promise((resolve) => {
    const child = spawn(AGY_BIN, ["models"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => { try { child.kill("SIGTERM"); } catch {} }, 10000);
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.on("error", () => {
      clearTimeout(timer);
      _modelsInFlight = null;
      resolve(_cachedModels || FALLBACK_MODELS);
    });
    child.on("close", () => {
      clearTimeout(timer);
      _modelsInFlight = null;
      const parsed = parseModelsOutput(`${stdout}\n${stderr}`);
      if (parsed.length > 0) {
        _cachedModels = parsed;
        _modelsFetchedAt = Date.now();
        return resolve(parsed);
      }
      resolve(_cachedModels || FALLBACK_MODELS);
    });
  });
  return _modelsInFlight;
}

function readDotEnvMap() {
  const map = {};
  const envPath = path.join(REPO_ROOT, ".env");
  if (!fs.existsSync(envPath)) return map;
  try {
    const lines = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
    for (const raw of lines) {
      const ln = raw.trim();
      if (!ln || ln.startsWith("#") || !ln.includes("=")) continue;
      const idx = ln.indexOf("=");
      const k = ln.slice(0, idx).trim();
      const v = ln.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
      if (k) map[k] = v;
    }
  } catch {}
  return map;
}

function checkOmniVoiceHealth() {
  const fileEnv = readDotEnvMap();
  const pick = (k, def) => (process.env[k] || fileEnv[k] || def).trim();
  const resolveCfgPath = (raw, def) => {
    const p = raw || def;
    return path.isAbsolute(p) ? p : path.join(REPO_ROOT, p);
  };
  const ovDir = resolveCfgPath(pick("OMNIVOICE_DIR", ""), "E:\\Coding\\tool-create-audio-video-sach\\omnivoice_vulkan");
  const device = pick("OMNIVOICE_DEVICE", "Vulkan0");
  const binExt = process.platform === "win32" ? ".exe" : "";
  const required = [
    resolveCfgPath(pick("OMNIVOICE_SERVER_BIN", ""), path.join(ovDir, "bin", `tts-server${binExt}`)),
    resolveCfgPath(pick("OMNIVOICE_TTS_BIN", ""), path.join(ovDir, "bin", `omnivoice-tts${binExt}`)),
    resolveCfgPath(pick("OMNIVOICE_MODEL_PATH", ""), path.join(ovDir, "models", "omnivoice-base-Q8_0.gguf")),
    resolveCfgPath(pick("OMNIVOICE_CODEC_PATH", ""), path.join(ovDir, "models", "omnivoice-tokenizer-Q8_0.gguf")),
    resolveCfgPath(pick("OMNIVOICE_REF_NAM", ""), path.join(REPO_ROOT, "studio", "voices", "nam.wav")),
    resolveCfgPath(pick("OMNIVOICE_REF_NU", ""), path.join(REPO_ROOT, "studio", "voices", "nu.wav")),
  ];
  const namWav = required[4];
  const nuWav = required[5];
  required.push(namWav.replace(/\.[^.]+$/, ".txt"), nuWav.replace(/\.[^.]+$/, ".txt"));
  const missing = required.filter((p) => !fs.existsSync(p));
  return {
    ok: missing.length === 0,
    dir: ovDir,
    device,
    missing,
  };
}

function getLanUrls() {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const family = net.family === "IPv4" || net.family === 4;
      if (family && !net.internal && !net.address.startsWith("169.254.")) {
        urls.push({ iface: name, ip: net.address, url: `http://${net.address}:${PORT}` });
      }
    }
  }
  return urls;
}

let _cachedUsage = null;
let _usageFetchedAt = 0;
let _usageInFlight = null;
function parseAgyUsageJson(raw) {
  const data = JSON.parse(raw);
  const groupsRaw = data && data.command && data.command.data && Array.isArray(data.command.data.groups)
    ? data.command.data.groups
    : [];
  const groups = groupsRaw.map((g) => ({
    name: g.name || "Models",
    description: g.description || "",
    buckets: (Array.isArray(g.buckets) ? g.buckets : []).map((b) => {
      const frac = typeof b.remaining_fraction === "number" ? Math.max(0, Math.min(1, b.remaining_fraction)) : null;
      return {
        id: b.id || "",
        name: b.name || b.window || "Limit",
        window: b.window || "",
        remainingFraction: frac,
        remainingPct: frac !== null ? Math.round(frac * 1000) / 10 : null,
        resetTime: b.reset_time || null,
        description: b.description || "",
      };
    }),
  }));
  return {
    ok: groups.length > 0,
    fetchedAt: new Date().toISOString(),
    groups,
    note: "AGY trả về % hạn mức còn lại (không công bố số token tuyệt đối còn lại).",
  };
}

function getAgyUsageAsync({ force = false } = {}) {
  if (!force && _cachedUsage && Date.now() - _usageFetchedAt < 60 * 1000) {
    return Promise.resolve(_cachedUsage);
  }
  if (_usageInFlight && !force) return _usageInFlight;
  _usageInFlight = new Promise((resolve) => {
    const child = spawn(AGY_BIN, ["usage", "--json"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => { try { child.kill("SIGTERM"); } catch {} }, 10000);
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.on("error", (err) => {
      clearTimeout(timer);
      _usageInFlight = null;
      resolve({ ok: false, fetchedAt: new Date().toISOString(), groups: [], error: err.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      _usageInFlight = null;
      if (code === 0 && stdout.trim()) {
        try {
          const parsed = parseAgyUsageJson(stdout.trim());
          _cachedUsage = parsed;
          _usageFetchedAt = Date.now();
          return resolve(parsed);
        } catch {}
      }
      resolve({ ok: false, fetchedAt: new Date().toISOString(), groups: [], error: (stderr || stdout || "Không đọc được hạn mức AGY.").trim().slice(0, 180) });
    });
  });
  return _usageInFlight;
}

function countStyleItems(styleDir) {
  try {
    const dm = path.join(styleDir, "items", "DANH-MUC.md");
    if (!fs.existsSync(dm)) return 0;
    const text = fs.readFileSync(dm, "utf8");
    const m = text.match(/(\d+)\s+item\b/i);
    if (m) return Number(m[1]);
    return (text.match(/^\| `[a-zA-Z0-9_]+`/gm) || []).length;
  } catch { return 0; }
}

function getStyles() {
  const out = [];
  if (!fs.existsSync(STYLES_DIR)) return out;
  for (const entry of fs.readdirSync(STYLES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const styleDir = path.join(STYLES_DIR, entry.name);
    const sj = path.join(styleDir, "style.json");
    if (!fs.existsSync(sj)) continue;
    const hasItems = fs.existsSync(path.join(styleDir, "items", "item.js"));
    const itemCount = hasItems ? countStyleItems(styleDir) : 0;
    try {
      const data = JSON.parse(fs.readFileSync(sj, "utf8"));
      out.push({
        id: entry.name,
        name: data.title || data.name || data.titleEn || entry.name,
        description: data.bestFor || data.description || "Phong cách minh hoạ giấy cắt",
        bgm: data.bgm || "editorial_pulse",
        hasItems,
        itemCount,
      });
    } catch {
      out.push({ id: entry.name, name: entry.name, description: "", bgm: "editorial_pulse", hasItems, itemCount });
    }
  }
  return out;
}

function safeSlug(raw) {
  const folded = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return folded || `video-${Date.now().toString(36)}`;
}

function ensureUniqueSlug(base) {
  let slug = safeSlug(base);
  if (!RESERVED_OUT_DIRS.has(slug) && !fs.existsSync(path.join(PROJECTS_DIR, slug)) && !fs.existsSync(path.join(OUT_DIR, slug))) return slug;
  for (let i = 2; i < 999; i++) {
    const cand = `${slug.slice(0, 32)}-${i}`;
    if (!RESERVED_OUT_DIRS.has(cand) && !fs.existsSync(path.join(PROJECTS_DIR, cand)) && !fs.existsSync(path.join(OUT_DIR, cand))) return cand;
  }
  return `${slug.slice(0, 26)}-${Date.now().toString(36)}`;
}

function assertInside(baseDir, targetPath) {
  const base = path.resolve(baseDir);
  const full = path.resolve(targetPath);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error("Đường dẫn không hợp lệ.");
  }
  return full;
}

function dirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += dirSizeBytes(p);
    else {
      try { total += fs.statSync(p).size; } catch {}
    }
  }
  return total;
}

function readJsonSafe(file, fallback = null) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

const LOG_FILE_NAME = "studio-log.txt";
const MAX_LOG_FILE_LINE_CHARS = 20000;

function fmtLogTimestamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function getProjectLogPath(slug) {
  if (!slug || !SLUG_RE.test(slug)) return null;
  try {
    return assertInside(PROJECTS_DIR, path.join(PROJECTS_DIR, slug, LOG_FILE_NAME));
  } catch {
    return null;
  }
}

function appendProjectLog(slug, line, { raw = false } = {}) {
  const logPath = getProjectLogPath(slug);
  if (!logPath) return;
  const text = String(line ?? "");
  if (!raw && !text.trim()) return;
  try {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    if (raw) {
      fs.appendFileSync(logPath, text.endsWith("\n") ? text : `${text}\n`, "utf8");
    } else {
      const clipped = text.length > MAX_LOG_FILE_LINE_CHARS
        ? `${text.slice(0, MAX_LOG_FILE_LINE_CHARS)} ...[truncated ${text.length - MAX_LOG_FILE_LINE_CHARS} chars]`
        : text;
      const ts = fmtLogTimestamp();
      const lines = clipped.replace(/\r\n/g, "\n").split("\n").map((ln) => `[${ts}] ${ln}`);
      fs.appendFileSync(logPath, `${lines.join("\n")}\n`, "utf8");
    }
  } catch {}
}

function writeJobRunStartLog(job) {
  if (!job || !job.slug) return;
  const meta = readJsonSafe(path.join(PROJECTS_DIR, job.slug, "project.json"), {});
  const cfg = job.payload || {};
  const aspect = cfg.aspect || meta.aspect || "-";
  const style = cfg.style || meta.style || "-";
  const loai = cfg.loaiVideo || meta.loaiVideo || "-";
  const durStr = cfg.durationMode === "auto" ? "auto" : (cfg.duration || meta.duration ? `${cfg.duration || meta.duration}s` : "-");
  const voice = cfg.voiceMode || meta.voiceMode || "-";
  const bgm = cfg.bgm || meta.bgm || "-";
  const quality = cfg.quality || meta.quality || "1080p";
  const autoApprove = cfg.autoApprove !== undefined ? (cfg.autoApprove !== false) : (meta.autoApprove !== false);
  const aiReview = cfg.aiReview !== undefined ? (cfg.aiReview !== false) : (meta.aiReview !== false);
  const autoRender = cfg.autoRender !== undefined ? (cfg.autoRender === true) : (meta.autoRender === true);
  const subtitles = cfg.subtitles !== undefined ? (cfg.subtitles !== false) : (meta.subtitles !== false);
  const models = meta.models || {};
  const mScript = cfg.modelScript || models.script || cfg.model || meta.model || "-";
  const mBuild = cfg.modelBuild || models.build || cfg.model || meta.model || "-";
  const mReview = cfg.modelReview || models.review || mBuild;
  const header = [
    "",
    "=".repeat(80),
    `[${fmtLogTimestamp()}] RUN START | job=${job.id} | type=${job.type} | slug=${job.slug} | startFrom=${job.startFrom || "-"}`,
    `  title      : ${job.title || meta.title || job.slug}`,
    `  aspect     : ${aspect} | style=${style} | loai=${loai}`,
    `  duration   : ${durStr} | voice=${voice} | bgm=${bgm} | quality=${quality}`,
    `  options    : autoApprove=${autoApprove} | aiReview=${aiReview} | autoRender=${autoRender} | subtitles=${subtitles}`,
    `  models     : script=${mScript} | build=${mBuild} | review=${mReview}`,
  ];
  const userPrompt = String(cfg.prompt || "").trim();
  if (userPrompt) header.push(`  prompt     : ${userPrompt.replace(/\r?\n/g, " \\n ")}`);
  const feedback = String(cfg.feedback || "").trim();
  if (feedback) header.push(`  feedback   : ${feedback.replace(/\r?\n/g, " \\n ")}`);
  header.push("=".repeat(80));
  appendProjectLog(job.slug, header.join("\n"), { raw: true });
}

function writeJobRunEndLog(job) {
  if (!job || !job.slug || job._runLogClosed) return;
  job._runLogClosed = true;
  const totalSec = ((job.totalDurationMs || (job._startMs > 0 ? Date.now() - job._startMs : 0)) / 1000).toFixed(1);
  const stageStr = (job.stages || [])
    .map((s) => `${s.id}=${s.status}(${((s.durationMs || 0) / 1000).toFixed(1)}s)`)
    .join(" | ") || "-";
  const u = job.usage;
  const tokStr = u && u.totalTokens
    ? `total=${u.totalTokens} (in=${u.inputTokens || 0}, out=${u.outputTokens || 0}, think=${u.thinkingTokens || 0}, cache=${u.cacheReadTokens || 0}, turns=${u.numTurns || 0})`
    : "0";
  const qBuckets = job.quotaAfter && job.quotaAfter.ok
    ? job.quotaAfter.groups.flatMap((g) => g.buckets || []).map((b) => `${b.window || b.name}=${b.remainingPct}%`).join(" | ")
    : "-";
  const issues = Array.isArray(job.remainingErrors) ? job.remainingErrors : [];
  const footer = [
    "-".repeat(80),
    `[${fmtLogTimestamp()}] RUN END | job=${job.id} | type=${job.type} | status=${job.status} | total=${totalSec}s | failedStage=${job.failedStage || "-"}`,
    `  stages     : ${stageStr}`,
    `  tokens     : ${tokStr}`,
    `  quota      : ${qBuckets || "-"}`,
    `  issues     : ${issues.length}${issues.length ? ` -> ${issues.join(" || ")}` : ""}`,
    `  error      : ${job.error || "-"}`,
    "=".repeat(80),
  ];
  appendProjectLog(job.slug, footer.join("\n"), { raw: true });
}

function detectAspectFromHtml(htmlPath) {
  try {
    if (!fs.existsSync(htmlPath)) return "16:9";
    const s = fs.readFileSync(htmlPath, "utf8");
    if (/aspect\s*[:=]\s*['"]9:16['"]|1080\s*[×x]\s*1920|9x16/i.test(s)) return "9:16";
    return "16:9";
  } catch {
    return "16:9";
  }
}

function detectTitleFromHtml(htmlPath, fallback) {
  try {
    if (!fs.existsSync(htmlPath)) return fallback;
    const s = fs.readFileSync(htmlPath, "utf8");
    const m = s.match(/<title>([^<]+)<\/title>/i);
    if (m && m[1].trim()) return m[1].trim();
  } catch {}
  return fallback;
}

function listVersions(slug) {
  const vDir = path.join(PROJECTS_DIR, slug, "versions");
  if (!fs.existsSync(vDir)) return [];
  return fs
    .readdirSync(vDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const meta = readJsonSafe(path.join(vDir, d.name, "meta.json"), {});
      return { id: d.name, createdAt: meta.createdAt || null, note: meta.note || d.name };
    })
    .sort((a, b) => (b.id > a.id ? 1 : -1));
}

function snapshotProject(slug, note = "Trước khi chỉnh sửa") {
  const projDir = path.join(PROJECTS_DIR, slug);
  if (!fs.existsSync(projDir)) return null;
  const vDir = path.join(projDir, "versions");
  fs.mkdirSync(vDir, { recursive: true });
  const existing = fs.readdirSync(vDir, { withFileTypes: true }).filter((d) => d.isDirectory()).length;
  const id = `v${String(existing + 1).padStart(2, "0")}-${Date.now().toString(36)}`;
  const dest = path.join(vDir, id);
  fs.mkdirSync(dest, { recursive: true });
  for (const name of ["index.html", "captions.json", "events.json", "project.json"]) {
    const src = path.join(projDir, name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, name));
  }
  writeJson(path.join(dest, "meta.json"), { id, note, createdAt: new Date().toISOString() });
  return id;
}

function inspectProject(slug) {
  if (!SLUG_RE.test(slug)) return null;
  const projDir = path.join(PROJECTS_DIR, slug);
  const outDir = path.join(OUT_DIR, slug);
  const hasProj = fs.existsSync(projDir);
  const hasOut = fs.existsSync(outDir);
  if (!hasProj && !hasOut) return null;

  const meta = readJsonSafe(path.join(projDir, "project.json"), {});
  const cap = readJsonSafe(path.join(projDir, "captions.json"), null);
  const kichBan = readJsonSafe(path.join(projDir, "kich-ban.json"), null);
  const thoiGian = readJsonSafe(path.join(projDir, "thoi-gian.json"), null);
  const chamDiem = readJsonSafe(path.join(projDir, "cham-diem.json"), null);
  const jobState = readJsonSafe(path.join(projDir, "job-state.json"), null);
  const qaDir = path.join(projDir, "qa-sheets");
  const qaSheets = fs.existsSync(qaDir)
    ? fs.readdirSync(qaDir).filter((f) => /^sheet-\d+\.png$/i.test(f)).sort().map((f) => ({
        name: f,
        url: `/projects/${slug}/qa-sheets/${f}`,
      }))
    : [];
  const htmlPath = path.join(projDir, "index.html");
  const hasHtml = fs.existsSync(htmlPath);
  const mixPath = path.join(projDir, "mix.wav");
  const voicePath = path.join(projDir, "voice.wav");
  const hasMix = fs.existsSync(mixPath);
  const hasVoice = fs.existsSync(voicePath);
  const hasAudio = hasMix || hasVoice;
  const audioUrl = hasMix ? `/projects/${slug}/mix.wav` : hasVoice ? `/projects/${slug}/voice.wav` : null;
  const logPath = path.join(projDir, LOG_FILE_NAME);
  const hasLog = fs.existsSync(logPath);
  let logSizeBytes = 0;
  if (hasLog) { try { logSizeBytes = fs.statSync(logPath).size; } catch {} }

  let mp4File = null, posterFile = null, srtFile = null;
  if (hasOut) {
    for (const f of fs.readdirSync(outDir)) {
      if (f.endsWith(".mp4") && !mp4File) mp4File = f;
      else if (f.endsWith(".webp") && !posterFile) posterFile = f;
      else if (f.endsWith(".srt") && !srtFile) srtFile = f;
    }
  }

  let mtime = 0;
  for (const p of [htmlPath, mp4File ? path.join(outDir, mp4File) : null, kichBan ? path.join(projDir, "kich-ban.json") : null, hasProj ? projDir : outDir]) {
    if (p && fs.existsSync(p)) {
      try { mtime = Math.max(mtime, fs.statSync(p).mtimeMs); } catch {}
    }
  }

  const aspect = meta.aspect || (kichBan && kichBan.khungHinh) || (mp4File && /9x16/i.test(mp4File) ? "9:16" : detectAspectFromHtml(htmlPath));
  const title = meta.title || (kichBan && kichBan.ten) || detectTitleFromHtml(htmlPath, slug);
  const duration = Number(meta.duration || (thoiGian && thoiGian.tongThoiLuong) || (cap && cap.duration) || (kichBan && kichBan.thoiLuongMucTieu) || 0) || null;
  const versions = hasProj ? listVersions(slug) : [];
  const activeJob = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
  const waitingJob = Array.from(jobs.values()).find((j) => j.slug === slug && j.status === "waiting_approval");

  return {
    slug,
    title,
    style: meta.style || "giay-cat-day-hoc",
    aspect,
    duration,
    model: meta.model || null,
    models: meta.models || null,
    loaiVideo: meta.loaiVideo || (kichBan && kichBan.loaiVideo) || "khoi-dong",
    voiceMode: meta.voiceMode || (hasAudio ? "doi-thoai" : "none"),
    bgm: meta.bgm || "editorial_pulse",
    preset: meta.preset || "tu-do",
    prompt: meta.prompt || "",
    hasHtml,
    hasAudio,
    audioUrl,
    hasLog,
    logUrl: hasLog ? `/projects/${slug}/${LOG_FILE_NAME}` : null,
    logSizeBytes,
    hasMp4: !!mp4File,
    hasPoster: !!posterFile,
    hasSrt: !!srtFile,
    hasKichBan: !!kichBan,
    hasThoiGian: !!thoiGian,
    hasChamDiem: !!chamDiem,
    scriptApproved: !!meta.scriptApproved,
    qaSheets,
    chamDiem,
    kichBan,
    thoiGian,
    sourceSlug: meta.sourceSlug || null,
    htmlUrl: hasHtml ? `/projects/${slug}/index.html?aspect=${encodeURIComponent(aspect)}` : null,
    mp4Url: mp4File ? `/out/${slug}/${mp4File}` : null,
    mp4Name: mp4File,
    posterUrl: posterFile ? `/out/${slug}/${posterFile}` : null,
    srtUrl: srtFile ? `/out/${slug}/${srtFile}` : null,
    srtName: srtFile,
    sizeBytes: dirSizeBytes(projDir) + dirSizeBytes(outDir),
    outSizeBytes: dirSizeBytes(outDir),
    hasConversation: !!meta.conversationId,
    versions,
    createdAt: meta.createdAt || new Date(mtime || Date.now()).toISOString(),
    updatedAt: meta.updatedAt || new Date(mtime || Date.now()).toISOString(),
    busyJobId: activeJob ? activeJob.id : null,
    waitingJobId: waitingJob ? waitingJob.id : null,
    jobStatus: activeJob ? activeJob.status : waitingJob ? "waiting_approval" : (jobState && jobState.status) || null,
    stats: meta.stats || null,
    captions: cap,
  };
}

function listProjects() {
  const slugs = new Set();
  for (const dir of [PROJECTS_DIR, OUT_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || !SLUG_RE.test(e.name)) continue;
      if (dir === OUT_DIR && RESERVED_OUT_DIRS.has(e.name)) continue;
      slugs.add(e.name);
    }
  }
  return Array.from(slugs)
    .map(inspectProject)
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

// --- SEQUENTIAL JOB QUEUE ---
const jobs = new Map();
const queue = [];
let runningJobId = null;

function makeStageDefs(type) {
  if (type === "tts") {
    return [{ id: "tts", label: "Đọc văn bản → MP3" }];
  }
  if (type === "create" || type === "rewrite" || type === "build_approved" || type === "clone_aspect") {
    return [
      { id: "kich-ban", label: "Kịch bản" },
      { id: "cho-duyet", label: "Chờ duyệt" },
      { id: "giong-doc", label: "Giọng đọc" },
      { id: "dung-hinh", label: "Dựng hình" },
      { id: "kiem-tra", label: "Kiểm tra JS" },
      { id: "ai-xem-hinh", label: "AI xem lại hình" },
      { id: "tron-am", label: "Trộn âm" },
      { id: "render", label: "Xuất MP4" },
    ];
  }
  if (type === "audio") {
    return [
      { id: "giong-doc", label: "Cập nhật giọng & thời gian" },
      { id: "tron-am", label: "Trộn âm" },
    ];
  }
  if (type === "edit") {
    return [
      { id: "backup", label: "Sao lưu bản cũ" },
      { id: "agy", label: "AGY chỉnh sửa HTML" },
      { id: "giong-doc", label: "Giọng đọc & thời gian" },
      { id: "kiem-tra", label: "Kiểm tra JS" },
      { id: "ai-xem-hinh", label: "AI xem lại hình" },
      { id: "tron-am", label: "Trộn âm" },
      { id: "render", label: "Xuất MP4" },
    ];
  }
  return [{ id: "render", label: "Xuất MP4" }];
}

function setStageLabel(job, id, label) {
  const s = (job.stages || []).find((x) => x.id === id);
  if (s) s.label = label;
}

function persistJobState(job) {
  if (!job || !job.slug || !SLUG_RE.test(job.slug)) return;
  const projDir = path.join(PROJECTS_DIR, job.slug);
  if (!fs.existsSync(projDir)) return;
  try {
    writeJson(path.join(projDir, "job-state.json"), {
      id: job.id,
      type: job.type,
      slug: job.slug,
      title: job.title,
      status: job.status,
      step: job.step,
      progress: job.progress,
      error: job.error,
      failedStage: job.failedStage || null,
      reviewRound: job.reviewRound || 0,
      remainingErrors: job.remainingErrors || [],
      payload: job.payload,
      logs: (job.logs || []).slice(-120),
      startedAt: job.startedAt,
      endedAt: job.endedAt,
      totalDurationMs: job.totalDurationMs || 0,
      stages: serializeStages(job.stages),
      usage: job.usage || null,
      quotaAfter: job.quotaAfter || null,
      dismissedAt: job.dismissedAt || null,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    });
  } catch {}
}

const STALE_FINISHED_JOB_MS = 2 * 60 * 60 * 1000;

function loadPersistedJobs() {
  if (!fs.existsSync(PROJECTS_DIR)) return;
  const now = Date.now();
  for (const e of fs.readdirSync(PROJECTS_DIR, { withFileTypes: true })) {
    if (!e.isDirectory() || !SLUG_RE.test(e.name)) continue;
    const st = readJsonSafe(path.join(PROJECTS_DIR, e.name, "job-state.json"), null);
    if (!st || !st.id) continue;
    const isStaleRun = st.status === "running" || st.status === "queued";
    const status = isStaleRun ? "error" : st.status;
    let dismissedAt = st.dismissedAt || null;
    if (!dismissedAt && (status === "done" || status === "cancelled")) {
      const refMs = Date.parse(st.endedAt || st.updatedAt || st.createdAt || "") || 0;
      if (refMs > 0 && now - refMs > STALE_FINISHED_JOB_MS) {
        dismissedAt = new Date(now).toISOString();
      }
    }
    const job = {
      ...st,
      status,
      dismissedAt,
      error: isStaleRun ? "Server bị tắt giữa chừng — bấm Chạy lại từ bước đang dừng." : (st.error || null),
      step: isStaleRun ? "Tạm dừng do server khởi động lại." : (st.step || ""),
      logs: Array.isArray(st.logs) ? st.logs : [],
      stages: Array.isArray(st.stages) ? st.stages.map((s) => ({ ...s, _startMs: 0, status: s.status === "running" ? "error" : s.status })) : [],
      cancelled: false,
      _child: null,
      _startMs: 0,
      result: st.status === "done" || st.status === "waiting_approval" ? { project: inspectProject(e.name) } : null,
    };
    jobs.set(job.id, job);
  }
}

function initJobStages(job) {
  job.stages = makeStageDefs(job.type).map((s) => ({
    id: s.id,
    label: s.label,
    status: "pending", // pending | running | done | skipped | error | cancelled
    startedAt: null,
    endedAt: null,
    durationMs: 0,
    tokens: 0,
    _startMs: 0,
  }));
}

function startStage(job, id) {
  const s = (job.stages || []).find((x) => x.id === id);
  if (!s) return;
  s.status = "running";
  s.startedAt = new Date().toISOString();
  s._startMs = Date.now();
  s.endedAt = null;
  s.durationMs = 0;
  s.tokens = 0;
  job.updatedAt = s.startedAt;
  appendProjectLog(job.slug, `[STAGE] START ${s.id} (${s.label})`);
  persistJobState(job);
}

function endStage(job, id, status = "done", { tokens = null } = {}) {
  const s = (job.stages || []).find((x) => x.id === id);
  if (!s) return;
  if (s._startMs > 0) s.durationMs = Math.max(0, Date.now() - s._startMs);
  s._startMs = 0;
  s.status = status;
  if (typeof tokens === "number" && tokens >= 0) s.tokens = tokens;
  s.endedAt = new Date().toISOString();
  job.updatedAt = s.endedAt;
  const tokStr = s.tokens ? ` · ${s.tokens} tok` : "";
  appendProjectLog(job.slug, `[STAGE] END ${s.id} (${s.label}) -> ${status} (${(s.durationMs / 1000).toFixed(2)}s${tokStr})`);
  persistJobState(job);
}

function closeOpenStages(job, status = "cancelled") {
  const now = Date.now();
  const iso = new Date(now).toISOString();
  for (const s of job.stages || []) {
    if (s.status === "running") {
      s.durationMs = s._startMs > 0 ? Math.max(0, now - s._startMs) : s.durationMs;
      s._startMs = 0;
      s.status = status;
      s.endedAt = iso;
    } else if (s.status === "pending" && status !== "done") {
      s.status = status === "cancelled" ? "skipped" : "skipped";
    }
  }
}

function serializeStages(stages) {
  return (stages || []).map((s) => ({
    id: s.id,
    label: s.label,
    status: s.status,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    durationMs: s.durationMs || 0,
    tokens: s.tokens || 0,
  }));
}

function makeJob({ type, slug, title, payload, startFrom = null, existingJob = null }) {
  const id = existingJob ? existingJob.id : `job-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const job = existingJob || {
    id,
    type,
    slug,
    title: title || slug,
    status: "queued",
    step: "Đang xếp hàng chờ xử lý...",
    progress: 5,
    logs: [],
    error: null,
    failedStage: null,
    reviewRound: 0,
    remainingErrors: [],
    result: null,
    cancelled: false,
    _child: null,
    _startMs: 0,
    startedAt: null,
    endedAt: null,
    totalDurationMs: 0,
    stages: [],
    usage: null,
    quotaAfter: null,
    payload,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  job.type = type;
  if (title) job.title = title;
  if (payload) job.payload = payload;
  job.startFrom = startFrom || null;
  job.cancelled = false;
  job.dismissedAt = null;
  job.error = null;
  job.failedStage = null;
  job.status = "queued";
  job.step = "Đang xếp hàng chờ xử lý...";
  if (!existingJob || !Array.isArray(job.stages) || !job.stages.length) initJobStages(job);
  jobs.set(id, job);
  if (!queue.includes(id)) queue.push(id);
  persistJobState(job);
  processQueue();
  return job;
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === "win32") {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } else {
      try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
    }
  } catch {}
}

function cancelJob(id) {
  const job = jobs.get(id);
  if (!job) return null;
  if (job.status === "done" || job.status === "error" || job.status === "cancelled") {
    return job;
  }
  job.cancelled = true;
  const qi = queue.indexOf(id);
  if (qi >= 0) queue.splice(qi, 1);
  if (job._child) {
    killProcessTree(job._child);
    job._child = null;
  }
  job.status = "cancelled";
  job.step = "Đã dừng hoàn toàn tiến trình.";
  closeOpenStages(job, "cancelled");
  if (job._startMs > 0) {
    job.totalDurationMs = Math.max(0, Date.now() - job._startMs);
    job._startMs = 0;
  }
  job.endedAt = new Date().toISOString();
  job.updatedAt = job.endedAt;
  pushLog(job, "CANCELLED: Người dùng đã dừng tiến trình này.");
  if (runningJobId !== id) {
    writeJobRunEndLog(job);
  }
  persistJobState(job);
  if (runningJobId === id) {
    runningJobId = null;
    processQueue();
  }
  return job;
}

function pushLog(job, line, fileLine = null) {
  const clean = String(line || "").trim();
  const full = fileLine !== null ? String(fileLine || "").trim() : clean;
  if (!clean && !full) return;
  if (clean) {
    job.logs.push(clean.slice(0, 400));
    if (job.logs.length > 300) job.logs.splice(0, job.logs.length - 300);
  }
  if (job && job.slug && full) {
    appendProjectLog(job.slug, full);
  }
  job.updatedAt = new Date().toISOString();
}

function setStep(job, step, progress) {
  job.step = step;
  if (typeof progress === "number") job.progress = Math.max(0, Math.min(100, Math.round(progress)));
  job.updatedAt = new Date().toISOString();
}

function serializeJob(job) {
  if (!job) return null;
  const qPos = job.status === "queued" ? queue.indexOf(job.id) + 1 : 0;
  const liveTotalMs = job.status === "running" && job._startMs > 0
    ? Math.max(0, Date.now() - job._startMs)
    : (job.totalDurationMs || 0);
  const logPath = getProjectLogPath(job.slug);
  const hasLog = !!(logPath && fs.existsSync(logPath));
  return {
    id: job.id,
    type: job.type,
    slug: job.slug,
    title: job.title,
    status: job.status,
    step: job.step,
    progress: job.progress,
    queuePosition: qPos,
    logs: job.logs.slice(-200),
    hasLog,
    logUrl: hasLog ? `/projects/${job.slug}/${LOG_FILE_NAME}` : null,
    error: job.error,
    failedStage: job.failedStage || null,
    reviewRound: job.reviewRound || 0,
    remainingErrors: job.remainingErrors || [],
    result: job.result,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
    totalDurationMs: liveTotalMs,
    stages: serializeStages(job.stages),
    usage: job.usage || null,
    quotaAfter: job.quotaAfter || null,
    dismissedAt: job.dismissedAt || null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

function runCommand(cmd, args, { cwd = REPO_ROOT, onLine = null, onChild = null, timeoutMs = 10 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    if (onChild) onChild(child);
    let stdout = "";
    let stderr = "";
    let bufOut = "";
    let bufErr = "";
    let killed = false;
    const timer = timeoutMs > 0 ? setTimeout(() => {
      killed = true;
      child.kill("SIGTERM");
    }, timeoutMs) : null;

    const feed = (chunk, isErr) => {
      const text = chunk.toString("utf8");
      if (isErr) { stderr += text; bufErr += text; }
      else { stdout += text; bufOut += text; }
      const b = isErr ? bufErr : bufOut;
      const lines = b.split(/\r?\n/);
      const rem = lines.pop();
      if (isErr) bufErr = rem; else bufOut = rem;
      for (const ln of lines) {
        if (onLine && ln.trim()) onLine(ln, isErr);
      }
    };
    child.stdout.on("data", (d) => feed(d, false));
    child.stderr.on("data", (d) => feed(d, true));
    child.on("error", (err) => { if (onChild) onChild(null); if (timer) clearTimeout(timer); reject(err); });
    child.on("close", (code) => {
      if (onChild) onChild(null);
      if (timer) clearTimeout(timer);
      if (bufOut.trim() && onLine) onLine(bufOut, false);
      if (bufErr.trim() && onLine) onLine(bufErr, true);
      if (killed) reject(new Error(`Quá thời gian chờ (${Math.round(timeoutMs / 1000)}s).`));
      else resolve({ code, stdout, stderr });
    });
  });
}

function runAgyPrompt(promptText, { model, conversationId = null, job }) {
  const args = [
    "--print", promptText,
    "--mode", "accept-edits",
    "--dangerously-skip-permissions",
    "--output-format", "stream-json",
    "--print-timeout", "540s",
  ];
  if (model) args.push("--model", model);
  if (conversationId) args.push("--conversation", conversationId);

  let foundConvId = conversationId || null;
  let lastAssistantText = "";
  let capturedUsage = null;
  let usedReadFile = false;
  let usedReadFileOnImage = false;
  const textBuffers = new Map();
  const seenSteps = new Set();

  appendProjectLog(job.slug, `[AGY] Gửi prompt (${promptText.length} ký tự) | model=${model || "default"} | conv=${conversationId || "new"}`);

  return runCommand(AGY_BIN, args, {
    cwd: REPO_ROOT,
    timeoutMs: 10 * 60 * 1000,
    onChild: (ch) => { job._child = ch; },
    onLine: (ln, isErr) => {
      if (isErr) {
        pushLog(job, `[AGY stderr] ${ln}`);
        return;
      }
      // Parse real AGY stream-json NDJSON events (`init`, `step_update`, `result`)
      try {
        const ev = JSON.parse(ln);
        const evKind = ev.event || ev.type || "";
        const su = ev.step_update || null;
        const resObj = (ev.result && typeof ev.result === "object") ? ev.result : null;

        const cid =
          ev.conversation_id ||
          ev.conversationId ||
          ev.session_id ||
          (su && (su.conversation_id || su.conversationId)) ||
          (resObj && (resObj.conversation_id || resObj.conversationId));
        if (cid && !foundConvId) foundConvId = String(cid);

        if (evKind === "init") {
          const mdl = (ev.init && ev.init.model) || model || "default";
          pushLog(job, `[AGY] Khởi tạo phiên (${mdl}) · id=${String(foundConvId || "").slice(0, 8)}`);
          setStep(job, `AGY đã khởi động (${mdl})...`, Math.max(job.progress, 18));
        } else if (evKind === "step_update" && su) {
          const stepType = su.step_type || "step";
          const sIdx = su.step_index ?? 0;
          const stepKey = `${sIdx}:${stepType}`;
          if (stepType === "user_input") return;

          if (su.text_delta) {
            textBuffers.set(sIdx, (textBuffers.get(sIdx) || "") + su.text_delta);
          }

          if (stepType === "agent_response") {
            if (su.state === "ACTIVE" && !seenSteps.has(stepKey)) {
              seenSteps.add(stepKey);
              pushLog(job, `[AGY] Bước ${sIdx}: đang suy nghĩ & viết nội dung...`);
              setStep(job, "AGY đang suy nghĩ & viết kịch bản...", Math.min(58, Math.max(job.progress + 3, 22)));
            } else if (su.state === "DONE") {
              const full = (textBuffers.get(sIdx) || "").trim();
              if (full) {
                lastAssistantText = full;
                const snippet = full.replace(/\s+/g, " ").slice(0, 200);
                pushLog(job, `[AGY] Phản hồi: ${snippet}${full.length > 200 ? "…" : ""}`, `[AGY] Phản hồi (bước ${sIdx}): ${full}`);
              } else if (su.duration_seconds) {
                pushLog(job, `[AGY] Bước ${sIdx} xong (${Number(su.duration_seconds).toFixed(1)}s)`);
              }
            }
          } else {
            // Tool call or internal step (write_to_file, replace_file_content, view_file, run_command, ...)
            const toolDetail = su.tool_name || su.name || stepType;
            const targetHint = (su.args && (su.args.Path || su.args.path || su.args.TargetFile || su.args.CommandLine)) || su.summary || "";
            if (/read_file|view_file/i.test(String(toolDetail))) {
              usedReadFile = true;
              const rawBlob = `${targetHint} ${JSON.stringify(su)}`;
              if (/\.(png|jpe?g|webp)/i.test(rawBlob)) usedReadFileOnImage = true;
            }
            if (su.state === "ACTIVE" && !seenSteps.has(stepKey)) {
              seenSteps.add(stepKey);
              const shortHint = targetHint ? ` → ${String(targetHint).slice(0, 90)}` : "";
              const fullHint = targetHint ? ` → ${String(targetHint)}` : "";
              pushLog(job, `[AGY] Gọi công cụ: ${toolDetail}${shortHint}`, `[AGY] Gọi công cụ: ${toolDetail}${fullHint}`);
              setStep(job, `AGY đang thao tác: ${toolDetail}...`, Math.min(62, Math.max(job.progress + 3, 25)));
            } else if (su.state === "DONE") {
              const dur = su.duration_seconds ? ` (${Number(su.duration_seconds).toFixed(1)}s)` : "";
              pushLog(job, `[AGY] Xong ${toolDetail}${dur}`);
            }
          }
        } else if (evKind === "result" && resObj) {
          if (resObj.response) lastAssistantText = String(resObj.response).trim();
          const u = resObj.usage && typeof resObj.usage === "object" ? resObj.usage : null;
          if (u) {
            const inputTokens = Number(u.input_tokens || 0);
            const outputTokens = Number(u.output_tokens || 0);
            const thinkingTokens = Number(u.thinking_tokens || 0);
            const cacheReadTokens = Number(u.cache_read_tokens || 0);
            const totalTokens = Number(u.total_tokens || (inputTokens + outputTokens + thinkingTokens));
            capturedUsage = {
              inputTokens,
              outputTokens,
              thinkingTokens,
              cacheReadTokens,
              totalTokens,
              numTurns: Number(resObj.num_turns || 0),
              durationSeconds: Number(resObj.duration_seconds || 0),
              model: model || null,
            };
          }
          const dur = resObj.duration_seconds ? `${Number(resObj.duration_seconds).toFixed(1)}s` : "";
          const tok = capturedUsage && capturedUsage.totalTokens ? `${capturedUsage.totalTokens.toLocaleString("en-US")} tokens` : "";
          const metaStr = [resObj.status || "OK", dur, tok].filter(Boolean).join(" · ");
          pushLog(job, `[AGY] Hoàn tất (${metaStr})`);
          if (capturedUsage) {
            appendProjectLog(
              job.slug,
              `[AGY usage] model=${capturedUsage.model || "-"} | in=${capturedUsage.inputTokens} | out=${capturedUsage.outputTokens} | think=${capturedUsage.thinkingTokens} | cache=${capturedUsage.cacheReadTokens} | total=${capturedUsage.totalTokens} | turns=${capturedUsage.numTurns} | dur=${capturedUsage.durationSeconds}s`
            );
          }
          if (lastAssistantText) {
            pushLog(job, `[AGY] Tóm tắt: ${lastAssistantText.replace(/\s+/g, " ").slice(0, 220)}`, `[AGY] Tóm tắt: ${lastAssistantText}`);
          }
        } else if (typeof ev.result === "string" && ev.result.trim()) {
          lastAssistantText = ev.result;
          pushLog(job, `[AGY] ${ev.result.slice(0, 180)}`, `[AGY] ${ev.result}`);
        } else if (evKind) {
          pushLog(job, `[AGY] ${evKind}`);
        }
      } catch {
        pushLog(job, `[AGY] ${ln.slice(0, 200)}`, `[AGY] ${ln}`);
      }
    },
  }).then((res) => {
    appendProjectLog(job.slug, `[AGY] Process exit code=${res.code} | conv=${foundConvId || "-"} | readFile=${usedReadFile} | readImage=${usedReadFileOnImage}`);
    return { ...res, conversationId: foundConvId, lastText: lastAssistantText, usage: capturedUsage, usedReadFile, usedReadFileOnImage };
  });
}

function mergeUsage(prev, next) {
  if (!next) return prev || null;
  if (!prev) return { ...next };
  return {
    inputTokens: (prev.inputTokens || 0) + (next.inputTokens || 0),
    outputTokens: (prev.outputTokens || 0) + (next.outputTokens || 0),
    thinkingTokens: (prev.thinkingTokens || 0) + (next.thinkingTokens || 0),
    cacheReadTokens: (prev.cacheReadTokens || 0) + (next.cacheReadTokens || 0),
    totalTokens: (prev.totalTokens || 0) + (next.totalTokens || 0),
    numTurns: (prev.numTurns || 0) + (next.numTurns || 0),
    durationSeconds: Number(((prev.durationSeconds || 0) + (next.durationSeconds || 0)).toFixed(2)),
    model: next.model || prev.model || null,
  };
}

function buildScriptPrompt(slug, cfg, { feedback = "", validationErrors = [], prevKichBan = null } = {}) {
  const styleDir = `styles/${cfg.style || "giay-cat-day-hoc"}`;
  const durLine = cfg.durationMode === "auto"
    ? "Tự quyết định thời lượng hợp lý (thường 20–45 giây, tối đa 60 giây)."
    : `Khoảng ${cfg.duration} giây (đặt \`thoiLuongMucTieu: ${cfg.duration}\`).`;
  const voiceInfo = cfg.voiceMode === "none"
    ? "KHÔNG giọng đọc -> đặt `loiThoai: []` và `cauThoai: []` cho mọi cú máy."
    : cfg.voiceMode === "nam"
      ? "1 giọng Nam (`nguoiNoi: \"nam\"`)."
      : cfg.voiceMode === "nu"
        ? "1 giọng Nữ (`nguoiNoi: \"nu\"`)."
        : "Hội thoại 2 nhân vật (`nguoiNoi: \"nam\"` hoặc `\"nu\"`).";
  const loaiHint = cfg.loaiVideo === "ke-chuyen"
    ? "ke-chuyen (mở đầu -> biến cố -> cao trào -> kết)"
    : "khoi-dong (tình huống liền mạch dẫn thẳng vào bài học, câu cuối nối vào bài)";

  const extraBlocks = [];
  if (prevKichBan) {
    extraBlocks.push(`BẢN KỊCH BẢN HIỆN TẠI:\n\`\`\`json\n${JSON.stringify(prevKichBan, null, 2)}\n\`\`\``);
  }
  if (feedback) {
    extraBlocks.push(`GÓP Ý CẦN VIẾT LẠI CỦA NGƯỜI DÙNG (BẮT BUỘC LÀM THEO):\n"""\n${feedback}\n"""`);
  }
  if (validationErrors && validationErrors.length) {
    extraBlocks.push(`CÁC LỖI CẤU TRÚC CẦN SỬA NGAY:\n- ${validationErrors.join("\n- ")}`);
  }

  return `Bạn là biên kịch video giáo dục tiểu học của Explainer Video Studio tại ${REPO_ROOT}.
NHIỆM VỤ DUY NHẤT: viết file \`projects/${slug}/kich-ban.json\`.
TUYỆT ĐỐI KHÔNG viết \`index.html\`, KHÔNG viết code JS/CSS, KHÔNG chạy TTS, KHÔNG render MP4.

THÔNG TIN ĐẦU VÀO:
- Ý tưởng người dùng:
"""
${cfg.prompt}
"""
- Tên video gợi ý: ${cfg.title || "(tự đặt ngắn gọn)"}
- Loại video: ${loaiHint}
- Khung hình: ${cfg.aspect}
- Thời lượng mục tiêu: ${durLine}
- Giọng đọc: ${voiceInfo}
- Phong cách: ${cfg.style}

QUY TRÌNH BẮT BUỘC:
1. ĐỌC \`.agents/skills/viet-kich-ban/SKILL.md\` (quy tắc viết & cấu trúc JSON chuẩn).
2. ĐỌC \`${styleDir}/items/DANH-MUC.md\` để biết chính xác đạo cụ nào đã có (ưu tiên \`chuan.js\`), đạo cụ nào cần ghi vào \`daoCu.conThieu\`.
3. Ghi đúng 1 file JSON UTF-8 tại \`projects/${slug}/kich-ban.json\`.
${extraBlocks.length ? "\n" + extraBlocks.join("\n\n") + "\n" : ""}
4. Trả lời ngắn gọn 1–2 dòng tiếng Việt gồm tên kịch bản và số cú máy.`;
}

function buildBuildPrompt(slug, cfg, kb, thoiGian) {
  const isPortrait = cfg.aspect === "9:16";
  const W = isPortrait ? 1080 : 1920;
  const H = isPortrait ? 1920 : 1080;
  const styleDir = `styles/${cfg.style || "giay-cat-day-hoc"}`;
  const missingProps = (kb && kb.daoCu && Array.isArray(kb.daoCu.conThieu) && kb.daoCu.conThieu.length)
    ? `- Đạo cụ còn thiếu cần bổ sung vào \`${styleDir}/items/chuan.js\` theo đúng quy ước cm (UNITS_PER_CM = 216/125 = 1.728, gốc (0,0) chạm mặt đặt, kieu, diemCam, doDayNet) trước khi dựng cảnh: ${kb.daoCu.conThieu.join(", ")}.`
    : "- Mọi đạo cụ đều đã có hoặc dùng được từ `chuan.js`/`item.js`; không vẽ tạm đồ vật rời ngoài thư viện.";
  const aspectRuleLine = isPortrait
    ? `- Lưu ý khung dọc 9:16: KHÔNG cắt 2 bên hay thu nhỏ khung ngang, KHÔNG ép dùng \`Scenes.*\` hay \`Shots.lopHoc.*\`/\`Shots.duongDiHoc.*\` (vốn cố định 16:9). **RIÊNG 6 góc cận tổng quát mới** (\`Shots.canNuaNguoi\`, \`Shots.canHaiNguoi\`, \`Shots.quaVai\`, \`Shots.canTay\`, \`Shots.tuTrenXuong\`, \`Shots.satDat\`) và \`Shots.drawCloseupPortrait\` chạy được cả 9:16. Các góc còn lại tự dựng dọc bằng \`Chuan.*\` và \`Items.*\` theo \`${styleDir}/STYLE.md\`.`
    : `- Lưu ý khung ngang 16:9: ưu tiên \`Chuan.*\` (đạo cụ & lớp học chuẩn cm), kết hợp \`Shots.*\`/\`Scenes.*\` khi phù hợp.`;

  const angleMapBlock = `- Ánh xạ \`gocMay\` → hàm trong \`shots.js\` (gọi đúng góc đã duyệt):
  \`can-nua-nguoi\` → \`Shots.canNuaNguoi\` | \`can-hai-nguoi\` → \`Shots.canHaiNguoi\` | \`qua-vai\` → \`Shots.quaVai\` | \`can-tay\` → \`Shots.canTay\` | \`tu-tren-xuong\` → \`Shots.tuTrenXuong\` | \`sat-dat\` → \`Shots.satDat\` | \`can-mat\` → \`Shots.drawCloseupPortrait\` (tối đa 1 lần/video).
- Khi 1 hoặc 2 học sinh ngồi sau bàn: luôn gọi \`Chuan.ngoiSauBan(...)\` hoặc \`Chuan.banHoc(...)\` (tránh tự vẽ mặt bàn rời thiếu nền gỗ) và **bắt buộc truyền \`hanhDong: "ngoi"\`, \`tayTrenBan: true\`** khi gọi \`Items.banNam\`/\`Items.banNu\`.
- Khi gọi \`Chuan.ve(...)\` tự do ngoài \`datLen\`/\`cam\`, hãy truyền \`matDat: <y mặt đặt>\` hoặc \`dangBay: true\` để kiểm tra tự động không báo nhầm vật lơ lửng.`;

  return `Bạn là đạo diễn & lập trình viên motion-graphics của repo Explainer Video tại ${REPO_ROOT}.
Hãy DỰNG HÌNH file \`projects/${slug}/index.html\` và \`projects/${slug}/events.json\` theo đúng kịch bản ĐÃ DUYỆT và mốc thời gian giọng đọc THẬT.

THÔNG TIN LẦN CHẠY:
- Khung hình: ${cfg.aspect} (${W}x${H})
- Phụ đề: ${cfg.subtitles !== false ? "BẬT — gọi DUY NHẤT `Items.kit.drawSubtitle(c, { speaker, text, W: st.W, H: st.H, isPortrait: st.isPortrait })` ngoài camera." : "TẮT — KHÔNG vẽ phụ đề."}
- Nhạc nền: ${cfg.bgm || "editorial_pulse"}
- TUYỆT ĐỐI KHÔNG sửa \`kich-ban.json\`, \`thoi-gian.json\`, \`captions.json\`, \`voice.wav\`, \`mix.wav\`.
- KHÔNG chạy render MP4, KHÔNG chạy TTS, KHÔNG chạy mix_master.

1. ĐỌC ĐỦ các file sau TRƯỚC khi viết code (KHÔNG cần đọc hết \`item.js\`):
   - \`${styleDir}/STYLE.md\` *(nguồn quy tắc dựng hình DUY NHẤT)*
   - \`${styleDir}/items/KY-THUAT.md\`
   - \`${styleDir}/items/DANH-MUC.md\`
   - \`${styleDir}/items/canh-mau-2.html\` *(cảnh mẫu chính & mức chất lượng tối thiểu)*
   - \`projects/${slug}/kich-ban.json\` *(đủ mọi cú máy, góc máy, hành động & tương tác đã duyệt)*
   - \`projects/${slug}/thoi-gian.json\` *(mốc thời gian thật đã đo từ OmniVoice TTS)*
${aspectRuleLine}
${angleMapBlock}
${missingProps}
- Ưu tiên dùng hàm chuyển động trong \`ChuyenDong\` (\`chuyenTuThe\`, \`chuoiTuThe\`, \`diBo\`, \`voiLay\`, \`datXuong\`, \`duaCho\`, \`roiNay\`, \`songDong\`, \`nhinTheo\`, \`mayQuay\`) thay vì tự nội suy tay.

2. CÁCH LẤY MỐC THỜI GIAN ĐỘNG (BẮT BUỘC — KHÔNG GHI SỐ GIÂY CỨNG):
   - Nhúng marker chính xác để backend tự cập nhật lại khi lời thoại thay đổi:
     \`\`\`js
     /*STUDIO_TIMING_START*/
     const THOI_GIAN = /* copy nguyên nội dung thoi-gian.json */;
     const DUR = ${thoiGian.tongThoiLuong};
     /*STUDIO_TIMING_END*/
     \`\`\`
   - Tự viết 2 hàm nhỏ tra cứu theo MÃ:
     \`const shotOf = (ma) => THOI_GIAN.cuMay.find((m) => m.ma === ma) || THOI_GIAN.cuMay[0];\`
     \`const activeShot = (t) => THOI_GIAN.cuMay.find((m) => t >= m.batDau && t < m.ketThuc) || THOI_GIAN.cuMay[THOI_GIAN.cuMay.length - 1];\`
     \`const activeCue = (t) => THOI_GIAN.thuTuCau.map((id) => THOI_GIAN.cau[id]).find((q) => q && t >= q.batDau && t <= q.ketThuc + 0.14) || null;\`
   - Mọi điểm cắt cú máy, tiến độ hành động (\`(t - sh.batDau) / sh.thoiLuong\`), lúc nhân vật nhép miệng (\`cue.nguoiNoi\`), phụ đề (\`cue.noiDung\`), và \`DUR\` đều phải lấy từ \`THOI_GIAN\` theo MÃ — **cấm ghi số giây cứng** như \`if (t < 3.5)\` hay \`CUTS = [0, 3.2, 6.8]\`!

3. File \`projects/${slug}/index.html\` phải có:
   - \`<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>\`
   - Nạp đủ 5 script trong \`<head>\`:
     \`<script src="/${styleDir}/items/item.js"></script>\`
     \`<script src="/${styleDir}/items/chuan.js"></script>\`
     \`<script src="/${styleDir}/items/chuyen-dong.js"></script>\`
     \`<script src="/${styleDir}/items/shots.js"></script>\`
     \`<script src="/${styleDir}/items/scenes.js"></script>\`
   - Import \`ExplainerStage\` từ \`/core/runtime/stage.js\`, \`lerp, smoothstep, createRng\` từ \`/core/runtime/motion.js\`.
   - **Đúng API (CẤM bịa hàm khác):**
     - Vòng lặp vẽ dùng \`stage.start((t, st) => { ... })\` — **KHÔNG** có \`stage.render(...)\` hay \`stage.onFrame(...)\`!
     - Phủ ngoài camera dùng \`Items.kit.withScreenOverlay((sc) => { ... })\` — chỉ **1 tham số** là callback, **KHÔNG** truyền \`(c, () => ...)\`!
     - Vẽ hình chữ nhật bo góc dùng \`Items.kit.roundRect(...)\` (không có \`K.rect\`); khôi phục canvas dùng \`c.restore()\` (không có \`K.restore()\`).
   - File phải tự chạy độc lập (không \`fetch\` JSON ngoài!).
4. Tạo \`projects/${slug}/events.json\`: mảng JSON các hiệu ứng SFX gắn mốc thật từ \`thoi-gian.json\`, **bắt buộc dùng khóa \`"t"\`** (KHÔNG dùng \`"time"\`), ví dụ \`[{"t": 0.4, "sfx": "pop", "gain": 0.45}]\`. Các tên SFX hợp lệ: \`paper_flip\`, \`marker\`, \`whoosh\`, \`pop\`, \`click\`, \`keystroke\`, \`riser\`, \`sub_drop\`, \`chime\`, \`radar_ping\`, \`data_tick\`, \`glitch\`, \`shutter\`, \`stamp\`.
5. Trả lời ngắn gọn 2 dòng tiếng Việt gồm tiêu đề và số cú máy đã dựng.`;
}

function buildReviewAndFixPrompt(slug, cfg, kb, thoiGian, sheet, warnings = [], jsErrors = []) {
  const styleDir = `styles/${cfg.style || "giay-cat-day-hoc"}`;
  const shotSummary = (kb && Array.isArray(kb.cuMay) ? kb.cuMay : (thoiGian?.cuMay || []))
    .map((m) => `- ${m.ma} (${m.gocMay}): ${m.hanhDong || ""} | tương tác: ${m.tuongTac || "không"}`)
    .join("\n");
  return `Bạn là đạo diễn kiểm tra & sửa hình ảnh của Explainer Video Studio tại ${REPO_ROOT}.
LƯỢT DUY NHẤT: dùng công cụ \`read_file\` MỞ ẢNH GHÉP bên dưới (mỗi cú máy 2 thời điểm: +0.3s và giữa cú máy, có ghi mã cú máy), đối chiếu cảnh báo tự động, rồi **sửa luôn tối đa 4 lỗi nặng nhất** trong \`projects/${slug}/index.html\`.

ẢNH GHÉP:
- ${sheet.absPath}

CẢNH BÁO TỰ ĐỘNG TỪ SCRIPT (không tốn token):
${warnings.length ? warnings.map((w) => `- ${w}`).join("\n") : "- Không có cảnh báo."}
${jsErrors.length ? `\nLỖI JAVASCRIPT HIỆN CÓ:\n- ${jsErrors.join("\n- ")}\n` : ""}
DANH SÁCH CÚ MÁY ĐÃ DUYỆT:
${shotSummary}

CHÚ Ý KHI XEM & SỬA:
1. Nếu model/công cụ **KHÔNG mở được ảnh**, TUYỆT ĐỐI không đoán và không coi là đạt — giữ nguyên \`index.html\`, ghi \`{ "daKiemTra": false, "khongXemDuocAnh": true, "datTatCa": false, "nhanXet": "Model không mở được ảnh.", "anhDaXem": [], "loiDaSua": [], "cuMay": [] }\` vào \`projects/${slug}/cham-diem.json\` rồi dừng.
2. Khi mở được ảnh: kiểm tra hở nền/mép đen, cảnh trống, vật lơ lửng/sai tỉ lệ, tay chạm vật, khuỷu/gối gập ngược, cắt mặt/tay/phụ đề, hai cú liền nhau trùng góc.
3. CHỈ sửa **tối đa 4 lỗi nặng nhất** trực tiếp trong \`projects/${slug}/index.html\` (tuân thủ \`${styleDir}/STYLE.md\`, ưu tiên \`Chuan.*\` & \`ChuyenDong.*\`, giữ nguyên \`/*STUDIO_TIMING_START*/.../*STUDIO_TIMING_END*/\`, \`kich-ban.json\`, \`thoi-gian.json\`, \`captions.json\`, không chạy TTS/mix/render).
4. Ghi kết quả vào \`projects/${slug}/cham-diem.json\` chuẩn UTF-8:
\`\`\`json
{
  "kieu": "ai-1-anh",
  "daKiemTra": true,
  "khongXemDuocAnh": false,
  "datTatCa": true,
  "nhanXet": "Tóm tắt ngắn gọn tiếng Việt.",
  "anhDaXem": [${JSON.stringify(sheet.name)}],
  "loiDaSua": ["m8: lấp dải đen hở nền"],
  "cuMay": [
    { "ma": "m1", "dat": true, "loi": [] }
  ]
}
\`\`\`
Trả lời ngắn gọn 1–2 dòng tiếng Việt: đã mở ảnh chưa, đã sửa lỗi nào (tối đa 4).`;
}

function buildEditPrompt(slug, promptText, meta, hasConv) {
  const styleId = meta.style || "giay-cat-day-hoc";
  const styleDir = `styles/${styleId}`;
  const intro = hasConv
    ? `Tiếp tục chỉnh sửa dự án \`projects/${slug}/\` theo yêu cầu mới của người dùng (vẫn tuân thủ \`${styleDir}/STYLE.md\`):`
    : `Bạn đang chỉnh sửa MỘT DỰ ÁN VIDEO CÓ SẴN tại \`${REPO_ROOT}/projects/${slug}/\`. Hãy đọc \`projects/${slug}/index.html\`, \`projects/${slug}/captions.json\` (nếu có), \`${styleDir}/STYLE.md\`, và \`${styleDir}/items/DANH-MUC.md\` trước khi sửa.`;
  return `${intro}

YÊU CẦU CHỈNH SỬA CỦA NGƯỜI DÙNG:
"""
${promptText}
"""

QUY TẮC RIÊNG KHI SỬA:
- CHỈ sửa các file bên trong \`projects/${slug}/\` (\`index.html\`, \`captions.json\`, \`events.json\`, và \`kich-ban.json\` nếu dự án có file này và lời thoại thay đổi). Không đụng vào file khác trong repo.
- Không chạy render MP4, không chạy TTS, không chạy mix_master — backend sẽ tự làm sau.
- Mọi quy tắc dựng hình, góc máy, diễn xuất, vật lý, ưu tiên đạo cụ chuẩn cm \`chuan.js\` và chuyển động \`chuyen-dong.js\` (nạp \`chuan.js\` và \`chuyen-dong.js\` sau \`item.js\` cho cả 16:9 và 9:16), khung dọc 9:16, không hiện nhãn góc máy và phụ đề dùng chung \`Items.kit.drawSubtitle\` đều tuân theo \`${styleDir}/STYLE.md\`.
- Nếu dự án có \`THOI_GIAN\` (\`/*STUDIO_TIMING_START*/.../*STUDIO_TIMING_END*/\`), giữ nguyên tra cứu theo mã cú máy/mã câu — không ghi số giây cứng.
- Nếu người dùng CHỈ sửa hình/màu/bố cục/bối cảnh/chữ trên bảng/hành động nhân vật, hãy GIỮ NGUYÊN \`captions.json\` và lời thoại trong \`kich-ban.json\` để backend tái dùng file giọng đọc cũ cho nhanh!
- Trả lời ngắn gọn 2 dòng tiếng Việt: đã sửa gì, và có thay đổi lời thoại hay không.`;
}

function syncCuesIntoHtml(htmlPath, capData) {
  return syncTimingIntoHtml(htmlPath, null, capData);
}

function hashCaptionsText(capData) {
  if (!capData || !Array.isArray(capData.cues)) return "";
  return crypto
    .createHash("sha1")
    .update(JSON.stringify(capData.cues.map((c) => [c.speaker || "", c.text || ""])))
    .digest("hex");
}

async function runMixStage(projDir, { duration, bgm, job }) {
  const eventsPath = path.join(projDir, "events.json");
  if (!fs.existsSync(eventsPath)) writeJson(eventsPath, []);
  const norm = normalizeEventsFile(eventsPath);
  if (norm.convertedCount > 0) {
    pushLog(job, `[Mix] Đã tự đổi ${norm.convertedCount} khóa "time" -> "t" trong events.json.`);
  }
  if (norm.parseError) {
    pushLog(job, "[Mix WARN] Không đọc được JSON trong events.json — bỏ qua SFX.");
  }

  const voicePath = path.join(projDir, "voice.wav");
  const hasVoice = fs.existsSync(voicePath);
  const mixWav = path.join(projDir, "mix.wav");
  const mixArgs = [
    MIX_MASTER,
    "--duration", String(duration || 15),
    "--bgm", bgm || "editorial_pulse",
    "--events-json", eventsPath,
    "--out", mixWav,
  ];
  if (hasVoice) mixArgs.push("--voice", voicePath);

  setStep(job, "Đang trộn giọng đọc, nhạc nền & hiệu ứng âm thanh...", 86);
  let lastJson = null;
  const mr = await runCommand(PYTHON_BIN, mixArgs, {
    onChild: (ch) => { job._child = ch; },
    onLine: (ln) => {
      pushLog(job, `[Mix] ${ln}`);
      try {
        const j = JSON.parse(ln.trim());
        if (j && typeof j.sfxCount === "number") lastJson = j;
      } catch {}
    },
    timeoutMs: 90 * 1000,
  });
  if (job.cancelled) throw new Error("CANCELLED");

  const sfxCount = lastJson ? Number(lastJson.sfxCount || 0) : 0;
  if (mr.code !== 0) {
    pushLog(job, "[Mix WARN] Trộn âm thanh gặp cảnh báo nhẹ.");
  }
  if (norm.count > 0 && sfxCount === 0) {
    pushLog(job, `[Mix WARN] events.json có ${norm.count} hiệu ứng nhưng sfxCount = 0! Kiểm tra khóa "t" và tên sfx.`);
  } else {
    pushLog(job, `[Mix] Đã trộn xong: sfxCount=${sfxCount}/${norm.count} · bgm=${bgm || "editorial_pulse"} · voice=${hasVoice}.`);
  }
  return { mixWav, sfxCount, eventsCount: norm.count, hasVoice };
}

async function runVoiceStageForKichBan(projDir, outDir, kb, { voiceMode, job }) {
  const capPath = path.join(projDir, "captions.json");
  const tgPath = path.join(projDir, "thoi-gian.json");
  const prevCap = readJsonSafe(capPath, null);
  const newCap = kichBanToCaptions(kb, prevCap);
  writeJson(capPath, newCap);

  const hasCues = Array.isArray(newCap.cues) && newCap.cues.some((c) => String(c.text || "").trim());
  let voiceWav = null;
  let thoiGian = null;

  if (voiceMode !== "none" && hasCues) {
    setStep(job, "Đang tạo giọng đọc tiếng Việt (OmniVoice GGUF Q8 + Vulkan)...", 34);
    const args = [TTS_WORKER, "--project-dir", projDir, "--out-dir", outDir, "--voice-mode", voiceMode];
    const r = await runCommand(PYTHON_BIN, args, {
      onChild: (ch) => { job._child = ch; },
      onLine: (ln) => pushLog(job, `[TTS] ${ln}`),
      timeoutMs: 360 * 1000,
    });
    if (job.cancelled) throw new Error("CANCELLED");
    if (r.code !== 0) {
      const errDetail = (r.stderr || r.stdout || "").trim().slice(-400);
      throw new Error(`Tạo giọng đọc OmniVoice thất bại: ${errDetail || "Kiểm tra OMNIVOICE_DIR trong .env."}`);
    }
    const measuredCap = readJsonSafe(capPath, newCap);
    thoiGian = computeThoiGian(kb, measuredCap, { voiceMode });
    writeJson(tgPath, thoiGian);
    const alignedCap = applyThoiGianToCaptions(measuredCap, thoiGian);
    writeJson(capPath, alignedCap);

    const alignRes = rebuildVoiceWavFromThoiGian(projDir, outDir, thoiGian, { voiceMode });
    if (alignRes.ok && alignRes.hasVoice) {
      voiceWav = alignRes.voiceWav;
      pushLog(job, `[Timing] Đã khớp voice.wav & SRT theo thoi-gian.json (${thoiGian.tongThoiLuong}s, ${thoiGian.cuMay.length} cú máy).`);
    } else if (!alignRes.ok) {
      pushLog(job, `[Timing WARN] ${alignRes.error}`);
      voiceWav = fs.existsSync(path.join(projDir, "voice.wav")) ? path.join(projDir, "voice.wav") : null;
    }
  } else {
    thoiGian = computeThoiGian(kb, newCap, { voiceMode: "none" });
    writeJson(tgPath, thoiGian);
    writeJson(capPath, applyThoiGianToCaptions(newCap, thoiGian));
  }

  const htmlPath = path.join(projDir, "index.html");
  if (fs.existsSync(htmlPath)) {
    syncTimingIntoHtml(htmlPath, thoiGian, readJsonSafe(capPath, null));
  }
  return { thoiGian, duration: thoiGian.tongThoiLuong, hasVoice: !!(voiceWav && fs.existsSync(voiceWav)) };
}

function isJsErrorIssue(s) {
  return /JS pageerror|READY timeout|TypeError|ReferenceError|SyntaxError/i.test(String(s || ""));
}

async function runAutoScriptCheck(slug, aspect, job, { modelBuild = null, cfg = null } = {}) {
  const projDir = path.join(PROJECTS_DIR, slug);
  const htmlPath = path.join(projDir, "index.html");
  const cdPath = path.join(projDir, "cham-diem.json");
  const aspKey = aspect || "16:9";
  setStageLabel(job, "kiem-tra", "Kiểm tra JS");

  let rc = await runReadcheckSafe(`projects/${slug}/index.html`, aspKey, job);
  let aspInfo = (rc && rc.aspects && rc.aspects[aspKey]) || {};
  let issues = Array.isArray(aspInfo.issues) ? aspInfo.issues.map(String) : [];
  let warnings = Array.isArray(aspInfo.warnings) ? aspInfo.warnings.map(String) : [];
  let shotChecks = Array.isArray(aspInfo.shotChecks) ? aspInfo.shotChecks : [];
  let passed = !!(rc && rc.passed && issues.length === 0);

  // Chỉ tốn token khi thực sự có lỗi JS crash (bình thường 0 token AI!)
  let jsIssues = issues.filter(isJsErrorIssue);
  if (!passed && jsIssues.length && modelBuild && fs.existsSync(htmlPath)) {
    pushLog(job, `[QA script] Phát hiện lỗi JS (${jsIssues[0]}) -> nhờ AGY sửa 1 lần...`);
    setStep(job, "AGY đang sửa lỗi JavaScript phát hiện bởi readcheck...", 72);
    const fixPrompt = `File \`projects/${slug}/index.html\` bị lỗi JavaScript khi chạy readcheck (${aspKey}):
- ${jsIssues.join("\n- ")}

Hãy CHỈ sửa đúng các lỗi JavaScript này trong \`projects/${slug}/index.html\` (lưu ý: dùng \`stage.start((t, st) => ...)\`, \`K.withScreenOverlay((sc) => ...)\` 1 tham số, \`K.roundRect\`, \`c.restore()\`). Không sửa file khác, không chạy render hay TTS. Trả lời 1 dòng ngắn gọn.`;
    const fixRes = await runAgyPrompt(fixPrompt, { model: modelBuild, job });
    if (job.cancelled) throw new Error("CANCELLED");
    if (fixRes.usage) job.usage = mergeUsage(job.usage, fixRes.usage);
    const tg = readJsonSafe(path.join(projDir, "thoi-gian.json"), null);
    if (tg) syncTimingIntoHtml(htmlPath, tg, readJsonSafe(path.join(projDir, "captions.json"), null));
    rc = await runReadcheckSafe(`projects/${slug}/index.html`, aspKey, job);
    aspInfo = (rc && rc.aspects && rc.aspects[aspKey]) || {};
    issues = Array.isArray(aspInfo.issues) ? aspInfo.issues.map(String) : [];
    warnings = Array.isArray(aspInfo.warnings) ? aspInfo.warnings.map(String) : [];
    shotChecks = Array.isArray(aspInfo.shotChecks) ? aspInfo.shotChecks : [];
    jsIssues = issues.filter(isJsErrorIssue);
    passed = !!(rc && rc.passed && issues.length === 0);
  }

  job.reviewRound = 0;
  const combinedWarnings = [...issues, ...warnings];
  job.remainingErrors = combinedWarnings;

  const summary = {
    vong: 0,
    kieu: "readcheck",
    daKiemTra: true,
    trangThai: passed ? "dat" : "con-loi",
    datTatCa: passed && warnings.length === 0,
    nhanXet: combinedWarnings.length === 0
      ? `Kiểm tra JS đạt, không có cảnh báo (0 token AI · minPixelStd=${aspInfo.minPixelStd ?? "?"} · maxMotionDiff=${aspInfo.maxMotionDiff ?? "?"}).`
      : `Kiểm tra JS ${passed ? "đạt" : "có lỗi"} · ${warnings.length} cảnh báo hình (hở nền / trống cảnh / lơ lửng)${issues.length ? ` · ${issues.length} lỗi readcheck` : ""}.`,
    anhDaXem: [],
    cuMay: shotChecks.map((sc) => ({
      ma: sc.ma,
      dat: !(sc.issues && sc.issues.length),
      loi: (sc.issues || []).map((x) => x.moTa),
    })),
    warnings,
    readcheck: rc,
  };
  writeJson(cdPath, summary);
  appendProjectLog(
    slug,
    `[QA summary] aspect=${aspKey} | passed=${passed} | jsErrors=${jsIssues.length} | warnings=${warnings.length} | minPixelStd=${aspInfo.minPixelStd ?? "?"} | maxMotionDiff=${aspInfo.maxMotionDiff ?? "?"}`
  );
  if (warnings.length) pushLog(job, `[QA cảnh báo] ${warnings.slice(0, 6).join(" | ")}${warnings.length > 6 ? ` (+${warnings.length - 6})` : ""}`);
  pushLog(job, `[QA script] ${passed ? "ĐẠT" : "CÓ LỖI JS"} · ${warnings.length} cảnh báo.`);
  void cfg;
  return { chamDiem: summary, sheets: [], jsErrors: jsIssues, issues, warnings, shotChecks, readcheck: rc };
}

async function runAiReviewAndFixOnce({ slug, cfg, kb, thoiGian, modelReview, qaRes, job }) {
  const projDir = path.join(PROJECTS_DIR, slug);
  const htmlPath = path.join(projDir, "index.html");
  const backupHtmlPath = path.join(projDir, ".index-before-review.html");
  const cdPath = path.join(projDir, "cham-diem.json");
  const aspect = cfg.aspect || "16:9";
  const beforeJsCount = (qaRes && Array.isArray(qaRes.jsErrors) ? qaRes.jsErrors.length : 0);
  const beforeWarnings = (qaRes && Array.isArray(qaRes.warnings) ? qaRes.warnings : []);

  setStep(job, "Đang ghép 1 ảnh kiểm tra (2 thời điểm/cú máy)...", 76);
  const capRes = await captureShotSheets({
    slug, aspect, thoiGian, projDir, port: PORT, singleSheet: true,
  });
  if (job.cancelled) throw new Error("CANCELLED");
  if (!capRes.ok || !capRes.sheets.length) {
    pushLog(job, `[AI Review WARN] Không chụp được ảnh ghép (${(capRes.jsErrors || []).join(" | ") || "lỗi không rõ"}). Bỏ qua lượt xem ảnh.`);
    return { skipped: true, tokens: 0, chamDiem: qaRes && qaRes.chamDiem, warningsAfter: beforeWarnings, warningsBefore: beforeWarnings };
  }
  const sheet = capRes.sheets[0];
  fs.copyFileSync(htmlPath, backupHtmlPath);

  let tokens = 0;
  let restored = false;
  let finalWarnings = beforeWarnings;
  let finalJsErrors = qaRes ? qaRes.jsErrors : [];
  let modelCouldView = true;
  let cdAfter = null;

  try {
    setStep(job, "AI đang mở 1 ảnh ghép xem lại & sửa tối đa 4 lỗi nặng nhất...", 79);
    const agyRes = await runAgyPrompt(
      buildReviewAndFixPrompt(slug, cfg, kb, thoiGian, sheet, beforeWarnings, finalJsErrors),
      { model: modelReview, job }
    );
    if (job.cancelled) throw new Error("CANCELLED");
    if (agyRes.usage) {
      job.usage = mergeUsage(job.usage, agyRes.usage);
      tokens = Number(agyRes.usage.totalTokens || 0);
    }

    const rawCd = readJsonSafe(cdPath, null);
    const cdReportsViewed = !!(rawCd && rawCd.daKiemTra === true && rawCd.khongXemDuocAnh !== true && Array.isArray(rawCd.anhDaXem) && rawCd.anhDaXem.length > 0);
    // AGY stream-json không luôn gửi kèm `args.Path` cho `read_file`; chấp nhận nếu tool read_file thực sự được gọi
    // VÀ `cham-diem.json` xác nhận đã xem đúng tên ảnh ghép (khongXemDuocAnh !== true).
    modelCouldView = !!(agyRes.usedReadFileOnImage || (agyRes.usedReadFile && cdReportsViewed));
    if (!modelCouldView) {
      pushLog(job, "[AI Review WARN] Model không mở được ảnh ghép — KHÔNG coi là đạt.");
    }

    // Đồng bộ lại THOI_GIAN marker nếu có (không làm mất mốc từ giọng đọc)
    if (thoiGian) syncTimingIntoHtml(htmlPath, thoiGian, readJsonSafe(path.join(projDir, "captions.json"), null));

    // Chạy lại kiểm tra JS sau khi sửa (0 token AI)
    setStep(job, "Đang kiểm tra lại JavaScript sau khi AI sửa...", 83);
    let rcAfter = await runReadcheckSafe(`projects/${slug}/index.html`, aspect, job);
    let aspAfter = (rcAfter && rcAfter.aspects && rcAfter.aspects[aspect]) || {};
    let issuesAfter = Array.isArray(aspAfter.issues) ? aspAfter.issues.map(String) : [];
    let jsAfter = issuesAfter.filter(isJsErrorIssue);

    if (jsAfter.length > beforeJsCount || (jsAfter.length > 0 && beforeJsCount === 0)) {
      fs.copyFileSync(backupHtmlPath, htmlPath);
      restored = true;
      pushLog(job, `[AI Review] Bản sửa phát sinh lỗi JS (${jsAfter[0]}) -> đã khôi phục index.html trước khi sửa (không gọi AI thêm lần nữa).`);
      rcAfter = await runReadcheckSafe(`projects/${slug}/index.html`, aspect, job);
      aspAfter = (rcAfter && rcAfter.aspects && rcAfter.aspects[aspect]) || {};
      issuesAfter = Array.isArray(aspAfter.issues) ? aspAfter.issues.map(String) : [];
      jsAfter = issuesAfter.filter(isJsErrorIssue);
    }

    finalJsErrors = jsAfter;
    finalWarnings = Array.isArray(aspAfter.warnings) ? aspAfter.warnings.map(String) : [];
    const shotChecksAfter = Array.isArray(aspAfter.shotChecks) ? aspAfter.shotChecks : [];
    const fixedList = (rawCd && Array.isArray(rawCd.loiDaSua)) ? rawCd.loiDaSua.slice(0, 4) : [];

    cdAfter = {
      vong: 1,
      kieu: "ai-1-anh",
      daKiemTra: modelCouldView,
      khongXemDuocAnh: !modelCouldView,
      daKhoiPhuc: restored,
      trangThai: !modelCouldView ? "chua-kiem-tra" : (finalJsErrors.length === 0 && !restored && (rawCd ? rawCd.datTatCa !== false : finalWarnings.length === 0) ? "dat" : "con-loi"),
      datTatCa: modelCouldView && !restored && finalJsErrors.length === 0 && (rawCd ? rawCd.datTatCa !== false : finalWarnings.length === 0),
      nhanXet: !modelCouldView
        ? "Model không mở được ảnh ghép — chưa kiểm tra hình."
        : restored
          ? `Bản sửa phát sinh lỗi JS nên đã khôi phục bản trước. (${finalWarnings.length} cảnh báo)`
          : `${rawCd && rawCd.nhanXet ? rawCd.nhanXet : "AI đã xem 1 ảnh ghép."}${fixedList.length ? ` Đã sửa: ${fixedList.join("; ")}.` : ""}`,
      anhDaXem: modelCouldView ? [sheet.name] : [],
      loiDaSua: restored ? [] : fixedList,
      tokens,
      warningsBefore: beforeWarnings,
      warningsAfter: finalWarnings,
      cuMay: (rawCd && Array.isArray(rawCd.cuMay) && rawCd.cuMay.length)
        ? rawCd.cuMay
        : shotChecksAfter.map((sc) => ({ ma: sc.ma, dat: !(sc.issues && sc.issues.length), loi: (sc.issues || []).map((x) => x.moTa) })),
      warnings: finalWarnings,
      readcheck: rcAfter,
    };
    writeJson(cdPath, cdAfter);
    job.reviewRound = 1;
    job.remainingErrors = [...finalJsErrors, ...finalWarnings];
    pushLog(job, `[AI Review] ${cdAfter.nhanXet} (${tokens.toLocaleString("en-US")} tok · cảnh báo: ${beforeWarnings.length} -> ${finalWarnings.length})`);
  } finally {
    try { if (fs.existsSync(backupHtmlPath)) fs.unlinkSync(backupHtmlPath); } catch {}
  }

  return { skipped: false, tokens, restored, modelCouldView, chamDiem: cdAfter, warningsBefore: beforeWarnings, warningsAfter: finalWarnings };
}

async function renderProjectMp4(slug, quality, job) {
  const projDir = path.join(PROJECTS_DIR, slug);
  const outDir = path.join(OUT_DIR, slug);
  const htmlPath = path.join(projDir, "index.html");
  if (!fs.existsSync(htmlPath)) throw new Error("Không tìm thấy file index.html để xuất MP4.");
  fs.mkdirSync(outDir, { recursive: true });

  const meta = readJsonSafe(path.join(projDir, "project.json"), {});
  const tg = readJsonSafe(path.join(projDir, "thoi-gian.json"), null);
  const aspect = meta.aspect || detectAspectFromHtml(htmlPath);
  const aspectTag = aspect.replace(":", "x");
  const outMp4 = path.join(outDir, `${slug}-${aspectTag}.mp4`);
  const outPoster = path.join(outDir, `${slug}-poster.webp`);
  const fps = quality === "720p" ? "24" : "30";
  const scale = quality === "720p" ? "0.6667" : "1";
  const mixWav = path.join(projDir, "mix.wav");
  const voiceWav = path.join(projDir, "voice.wav");
  const dur = (tg && tg.tongThoiLuong) || meta.duration || null;

  const args = [
    RENDER_VIDEO,
    `projects/${slug}/index.html`,
    "--aspect", aspect,
    "--fps", fps,
    "--scale", scale,
    "--out", outMp4,
    "--poster", outPoster,
  ];
  if (dur) args.push("--duration", String(dur));
  if (fs.existsSync(mixWav)) args.push("--audio", mixWav);
  else if (fs.existsSync(voiceWav)) args.push("--audio", voiceWav);

  const rr = await runCommand(process.execPath, args, {
    onChild: (ch) => { job._child = ch; },
    onLine: (ln) => {
      pushLog(job, `[Render] ${ln}`);
      if (/frame|captur/i.test(ln)) setStep(job, "Đang ghi khung hình & nén MP4...", Math.min(98, Math.max(job.progress, 90) + 1));
    },
    timeoutMs: 12 * 60 * 1000,
  });
  if (job.cancelled) throw new Error("CANCELLED");
  if (rr.code !== 0 || !fs.existsSync(outMp4)) {
    throw new Error("Xuất MP4 thất bại. Xem log để biết chi tiết.");
  }
  return { outMp4, outPoster };
}

async function runVoiceOnlyPipeline(projDir, outDir, { voiceMode, minDuration, job }) {
  const capPath = path.join(projDir, "captions.json");
  const capData = readJsonSafe(capPath, null);
  let finalDur = Number(minDuration || (capData && (capData.duration || capData.targetDuration)) || 15);
  const hasCues = !!(capData && Array.isArray(capData.cues) && capData.cues.some((c) => String(c.text || "").trim()));

  let voiceWav = null;
  if (voiceMode !== "none" && hasCues) {
    setStep(job, "Đang tạo giọng đọc tiếng Việt (OmniVoice GGUF Q8 + Vulkan)...", 68);
    const args = [TTS_WORKER, "--project-dir", projDir, "--out-dir", outDir, "--voice-mode", voiceMode];
    if (minDuration) args.push("--min-duration", String(minDuration));
    const r = await runCommand(PYTHON_BIN, args, {
      onChild: (ch) => { job._child = ch; },
      onLine: (ln) => pushLog(job, `[TTS] ${ln}`),
      timeoutMs: 300 * 1000,
    });
    if (job.cancelled) throw new Error("CANCELLED");
    if (r.code !== 0) {
      const errDetail = (r.stderr || r.stdout || "").trim().slice(-400);
      throw new Error(`Tạo giọng đọc OmniVoice thất bại: ${errDetail || "Kiểm tra OMNIVOICE_DIR và Vulkan/CPU trong .env."}`);
    }
    const updated = readJsonSafe(capPath, null);
    if (updated) {
      finalDur = Number(updated.duration || finalDur);
      voiceWav = path.join(projDir, "voice.wav");
      syncCuesIntoHtml(path.join(projDir, "index.html"), updated);
    }
  }
  return { duration: finalDur, hasVoice: !!(voiceWav && fs.existsSync(voiceWav)) };
}

async function runReadcheckSafe(htmlRelPath, aspect, job) {
  setStep(job, "Đang tự kiểm tra chữ & bố cục (readcheck)...", 88);
  const r = await runCommand(process.execPath, [READCHECK, htmlRelPath, "--aspect", aspect], {
    onChild: (ch) => { job._child = ch; },
    onLine: (ln) => pushLog(job, `[QA] ${ln}`),
    timeoutMs: 90 * 1000,
  });
  if (job.cancelled) throw new Error("CANCELLED");
  try {
    return JSON.parse(r.stdout.trim());
  } catch {
    return { passed: r.code === 0, raw: r.stdout.slice(0, 300) };
  }
}

function finalizeJobTiming(job) {
  if (job._startMs > 0) {
    job.totalDurationMs = Math.max(0, Date.now() - job._startMs);
    job._startMs = 0;
  }
  job.endedAt = new Date().toISOString();
  job.updatedAt = job.endedAt;
}

async function runApprovedBuildPipeline({ slug, projDir, outDir, meta, kb, cfg, modelBuild, modelReview, job, shouldRun }) {
  // STEP 3: Voice + exact thoi-gian.json (KHÔNG trộn âm ở đây vì events.json chưa được tạo!)
  let thoiGian = readJsonSafe(path.join(projDir, "thoi-gian.json"), null);
  if (job.type !== "clone_aspect" && (shouldRun("giong-doc") || !thoiGian)) {
    job.failedStage = "giong-doc";
    startStage(job, "giong-doc");
    const aud = await runVoiceStageForKichBan(projDir, outDir, kb, {
      voiceMode: cfg.voiceMode,
      job,
    });
    thoiGian = aud.thoiGian;
    meta.duration = aud.duration;
    endStage(job, "giong-doc", "done");
  } else if (thoiGian) {
    meta.duration = thoiGian.tongThoiLuong;
  }

  // STEP 4: Build index.html + events.json strictly from approved kich-ban.json + thoi-gian.json
  const htmlPath = path.join(projDir, "index.html");
  if (shouldRun("dung-hinh") || !fs.existsSync(htmlPath)) {
    job.failedStage = "dung-hinh";
    startStage(job, "dung-hinh");
    setStep(job, `AGY đang dựng hình HTML (${cfg.aspect})...`, 52);
    const buildRes = await runAgyPrompt(buildBuildPrompt(slug, cfg, kb, thoiGian), {
      model: modelBuild,
      job,
    });
    if (job.cancelled) { endStage(job, "dung-hinh", "cancelled"); throw new Error("CANCELLED"); }
    if (buildRes.usage) job.usage = mergeUsage(job.usage, buildRes.usage);
    if (buildRes.conversationId) meta.conversationId = buildRes.conversationId;
    if (!fs.existsSync(htmlPath)) {
      endStage(job, "dung-hinh", "error");
      throw new Error("AGY chưa tạo được file index.html.");
    }
    syncTimingIntoHtml(htmlPath, thoiGian, readJsonSafe(path.join(projDir, "captions.json"), null));
    endStage(job, "dung-hinh", "done", { tokens: buildRes.usage ? buildRes.usage.totalTokens : 0 });
  }

  // STEP 5: Automated JS check + Mục 3 warnings (0 AI tokens normally!)
  let qaReview = null;
  if (shouldRun("kiem-tra")) {
    job.failedStage = "kiem-tra";
    startStage(job, "kiem-tra");
    qaReview = await runAutoScriptCheck(slug, cfg.aspect, job, { modelBuild, cfg });
    endStage(job, "kiem-tra", "done");
  }

  // STEP 6: Optional AI single-sheet review + fix up to 4 severe issues (EXACTLY 1 AI call!)
  const aiReviewEnabled = cfg.aiReview !== false;
  if (shouldRun("ai-xem-hinh") && aiReviewEnabled) {
    job.failedStage = "ai-xem-hinh";
    startStage(job, "ai-xem-hinh");
    const revRes = await runAiReviewAndFixOnce({
      slug, cfg, kb, thoiGian, modelReview: modelReview || modelBuild, qaRes: qaReview, job,
    });
    if (revRes && revRes.chamDiem) qaReview = { ...(qaReview || {}), chamDiem: revRes.chamDiem };
    endStage(job, "ai-xem-hinh", revRes && revRes.skipped ? "skipped" : "done", { tokens: (revRes && revRes.tokens) || 0 });
  } else {
    endStage(job, "ai-xem-hinh", "skipped");
  }

  // STEP 7: Mix voice + BGM + SFX from events.json (ALWAYS runs even when autoRender=false so HTML preview has full sound!)
  let mixInfo = null;
  const mixWavPath = path.join(projDir, "mix.wav");
  if (shouldRun("tron-am") || !fs.existsSync(mixWavPath)) {
    job.failedStage = "tron-am";
    startStage(job, "tron-am");
    mixInfo = await runMixStage(projDir, {
      duration: (thoiGian && thoiGian.tongThoiLuong) || meta.duration || 15,
      bgm: cfg.bgm,
      job,
    });
    endStage(job, "tron-am", "done");
  }

  // STEP 8: Render final MP4 + poster (only when autoRender is ON or retrying from render stage)
  const shouldRender = cfg.autoRender === true || job.startFrom === "render";
  if (shouldRender) {
    job.failedStage = "render";
    startStage(job, "render");
    setStep(job, `Đang xuất video MP4 (${cfg.aspect})...`, 92);
    await renderProjectMp4(slug, cfg.quality, job);
    endStage(job, "render", "done");
  } else {
    endStage(job, "render", "skipped");
  }

  job.quotaAfter = await getAgyUsageAsync({ force: true });
  job.failedStage = null;
  finalizeJobTiming(job);
  meta.stats = {
    totalDurationMs: job.totalDurationMs,
    stages: serializeStages(job.stages),
    usage: job.usage,
    quotaAfter: job.quotaAfter,
    sfxCount: mixInfo ? mixInfo.sfxCount : (meta.stats && meta.stats.sfxCount),
    remainingErrors: job.remainingErrors || [],
    updatedAt: job.endedAt,
  };
  meta.updatedAt = job.endedAt;
  writeJson(path.join(projDir, "project.json"), meta);

  setStep(
    job,
    shouldRender
      ? "Hoàn tất! Video MP4 đã sẵn sàng."
      : "Hoàn tất bản xem trước HTML! Xem/sửa xong rồi bấm Xuất MP4.",
    100
  );
  job.status = "done";
  job.result = { project: inspectProject(slug), chamDiem: qaReview && qaReview.chamDiem, sfxCount: mixInfo ? mixInfo.sfxCount : null };
  persistJobState(job);
}

async function executeJob(job) {
  job.status = "running";
  job._runLogClosed = false;
  job._startMs = Date.now();
  job.startedAt = job.startedAt || new Date(job._startMs).toISOString();
  job.updatedAt = new Date(job._startMs).toISOString();
  runningJobId = job.id;
  writeJobRunStartLog(job);
  persistJobState(job);

  const stageOrder = ["kich-ban", "cho-duyet", "giong-doc", "dung-hinh", "kiem-tra", "ai-xem-hinh", "tron-am", "render"];
  const startFromIdx = job.startFrom ? stageOrder.indexOf(job.startFrom) : -1;
  const shouldRun = (stageId) => startFromIdx < 0 || stageOrder.indexOf(stageId) >= startFromIdx;

  try {
    if (job.type === "tts") {
      const cfg = job.payload || {};
      const outId = job.id.replace(/^job-/, "tts-");
      const safeTitle = String(cfg.title || "audio")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/gi, "d")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 32) || "audio";
      const fileName = `${outId}-${safeTitle}.mp3`;
      const outMp3 = assertInside(TTS_OUT_DIR, path.join(TTS_OUT_DIR, fileName));
      const tmpTextFile = path.join(TTS_TMP_DIR, `${outId}-text.txt`);
      const tmpRefTxtFile = cfg.voiceMode === "upload" ? path.join(TTS_TMP_DIR, `${outId}-ref.txt`) : null;

      let refAudioPath;
      let refTextPath;
      let voiceLabel = cfg.voiceLabel || cfg.voiceId || "Giọng mẫu";
      if (cfg.voiceMode === "upload") {
        refAudioPath = assertInside(TTS_TMP_DIR, path.join(TTS_TMP_DIR, `${cfg.refId}.wav`));
        if (!fs.existsSync(refAudioPath)) throw new Error("File giọng mẫu đã tải lên không còn tồn tại (hoặc đã hết hạn). Hãy tải lại.");
        fs.writeFileSync(tmpRefTxtFile, String(cfg.refTranscript || "").trim(), "utf8");
        refTextPath = tmpRefTxtFile;
      } else {
        refAudioPath = assertInside(VOICES_DIR, path.join(VOICES_DIR, `${cfg.voiceId}.wav`));
        refTextPath = assertInside(VOICES_DIR, path.join(VOICES_DIR, `${cfg.voiceId}.txt`));
        if (!fs.existsSync(refAudioPath) || !fs.existsSync(refTextPath)) {
          throw new Error(`Không tìm thấy giọng mẫu "${cfg.voiceId}" trong studio/voices/.`);
        }
      }

      fs.writeFileSync(tmpTextFile, String(cfg.text || ""), "utf8");
      job.failedStage = "tts";
      startStage(job, "tts");
      setStep(job, "Đang nạp OmniVoice và tách đoạn văn bản...", 6);

      let finalInfo = null;
      try {
        const res = await runCommand(
          PYTHON_BIN,
          [
            TTS_TEXT_WORKER,
            "--text-file", tmpTextFile,
            "--ref-audio", refAudioPath,
            "--ref-text-file", refTextPath,
            "--out-mp3", outMp3,
            "--voice-id", cfg.voiceMode === "upload" ? "upload" : cfg.voiceId,
            "--speed", String(cfg.speed || 1.0),
            "--gap-sentence", String(cfg.gapSentence || 0.28),
            "--gap-paragraph", String(cfg.gapParagraph || 0.55),
          ],
          {
            timeoutMs: 15 * 60 * 1000,
            onChild: (ch) => { job._child = ch; },
            onLine: (ln) => {
              const t = ln.trim();
              if (!t) return;
              if (t.startsWith("{")) {
                try {
                  const ev = JSON.parse(t);
                  if (ev.event === "start") {
                    setStep(job, `Đã tách ${ev.total} đoạn · đang nạp OmniVoice (lần đầu ~10-20s)...`, 10);
                    pushLog(job, `Tách thành ${ev.total} đoạn văn bản.`);
                    return;
                  }
                  if (ev.event === "progress") {
                    const pct = Math.round(12 + (ev.done / Math.max(1, ev.total)) * 82);
                    setStep(job, `Đang đọc đoạn ${ev.done}/${ev.total} (${ev.chunkDur}s audio)...`, pct);
                    pushLog(job, `[${ev.done}/${ev.total}] ${ev.chunkDur}s (${ev.elapsed}s xử lý): ${ev.preview}`);
                    return;
                  }
                  if (ev.event === "done") {
                    finalInfo = ev;
                    return;
                  }
                  if (ev.ok === false && ev.error) {
                    pushLog(job, `ERROR: ${ev.error}`);
                    return;
                  }
                } catch {}
              }
              pushLog(job, t);
            },
          }
        );
        if (job.cancelled) throw new Error("CANCELLED");
        if (res.code !== 0 || !fs.existsSync(outMp3)) {
          throw new Error(finalInfo && finalInfo.error ? finalInfo.error : `OmniVoice chuyển đổi thất bại (mã ${res.code}).`);
        }
      } catch (err) {
        try { if (fs.existsSync(outMp3)) fs.unlinkSync(outMp3); } catch {}
        throw err;
      } finally {
        try { if (fs.existsSync(tmpTextFile)) fs.unlinkSync(tmpTextFile); } catch {}
        try { if (tmpRefTxtFile && fs.existsSync(tmpRefTxtFile)) fs.unlinkSync(tmpRefTxtFile); } catch {}
      }

      endStage(job, "tts", "done");
      finalizeJobTiming(job);
      const st = fs.statSync(outMp3);
      const cleanSnippet = String(cfg.text || "").replace(/\s+/g, " ").trim().slice(0, 140);
      const record = {
        id: outId,
        title: String(cfg.title || cleanSnippet.slice(0, 56) || "File âm thanh").trim(),
        textSnippet: cleanSnippet,
        voiceLabel,
        speed: Number(cfg.speed || 1.0),
        duration: finalInfo && typeof finalInfo.duration === "number" ? finalInfo.duration : probeAudioDurationCached(outMp3),
        chunks: finalInfo && finalInfo.chunks ? finalInfo.chunks : 1,
        sizeBytes: st.size,
        fileName,
        url: `/out/tts/${fileName}`,
        createdAt: job.endedAt,
      };
      const hist = readTtsHistory();
      hist.unshift(record);
      writeTtsHistory(hist.slice(0, 80));

      job.failedStage = null;
      setStep(job, "Đã tạo xong file MP3! Sẵn sàng nghe và tải xuống.", 100);
      job.status = "done";
      job.result = { tts: record };
      return;
    }

    const slug = job.slug;
    const projDir = path.join(PROJECTS_DIR, slug);
    const outDir = path.join(OUT_DIR, slug);

    if (job.type === "create" || job.type === "rewrite") {
      const cfg = job.payload;
      fs.mkdirSync(projDir, { recursive: true });
      fs.mkdirSync(outDir, { recursive: true });

      const kbPath = path.join(projDir, "kich-ban.json");
      const prevKb = job.type === "rewrite" ? readJsonSafe(kbPath, null) : null;
      const meta = readJsonSafe(path.join(projDir, "project.json"), {
        slug,
        title: cfg.title || cfg.prompt.slice(0, 48).trim(),
        style: cfg.style || "giay-cat-day-hoc",
        aspect: cfg.aspect || "16:9",
        loaiVideo: cfg.loaiVideo || "khoi-dong",
        duration: cfg.durationMode === "auto" ? null : Number(cfg.duration),
        model: cfg.modelScript || cfg.model || "gemini-helium-medium",
        models: {
          script: cfg.modelScript || cfg.model || "gemini-helium-medium",
          build: cfg.modelBuild || cfg.model || "gemini-helium-medium",
          review: cfg.modelReview || cfg.model || "gemini-helium-medium",
        },
        voiceMode: cfg.voiceMode || "doi-thoai",
        bgm: cfg.bgm || "editorial_pulse",
        preset: cfg.preset || "tu-do",
        subtitles: cfg.subtitles !== false,
        autoApprove: cfg.autoApprove !== false,
        aiReview: cfg.aiReview !== false,
        autoRender: cfg.autoRender === true,
        prompt: cfg.prompt,
        scriptApproved: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      meta.autoApprove = cfg.autoApprove !== false;
      meta.aiReview = cfg.aiReview !== false;
      meta.autoRender = cfg.autoRender === true;
      meta.updatedAt = new Date().toISOString();
      writeJson(path.join(projDir, "project.json"), meta);

      const modelScript = (meta.models && meta.models.script) || cfg.modelScript || cfg.model || "gemini-helium-medium";
      job.failedStage = "kich-ban";
      startStage(job, "kich-ban");
      setStep(job, job.type === "rewrite" ? "AGY đang viết lại kịch bản theo góp ý..." : "AGY đang viết kich-ban.json...", 12);

      let agyRes = await runAgyPrompt(buildScriptPrompt(slug, cfg, { feedback: cfg.feedback || "", prevKichBan: prevKb }), {
        model: modelScript,
        job,
      });
      if (job.cancelled) { endStage(job, "kich-ban", "cancelled"); throw new Error("CANCELLED"); }
      if (agyRes.usage) job.usage = mergeUsage(job.usage, agyRes.usage);

      let kb = readJsonSafe(kbPath, null);
      let check = validateKichBan(kb, { voiceMode: meta.voiceMode });
      if (!check.ok) {
        pushLog(job, `[Script] Kịch bản chưa đạt (${check.errors.join(" | ")}) -> yêu cầu AGY sửa 1 lần...`);
        setStep(job, "AGY đang sửa cấu trúc kich-ban.json (lần 1/1)...", 16);
        const fixRes = await runAgyPrompt(buildScriptPrompt(slug, cfg, {
          feedback: cfg.feedback || "",
          validationErrors: check.errors,
          prevKichBan: kb,
        }), { model: modelScript, job });
        if (job.cancelled) { endStage(job, "kich-ban", "cancelled"); throw new Error("CANCELLED"); }
        if (fixRes.usage) job.usage = mergeUsage(job.usage, fixRes.usage);
        kb = readJsonSafe(kbPath, null);
        check = validateKichBan(kb, { voiceMode: meta.voiceMode });
        if (!check.ok) {
          endStage(job, "kich-ban", "error");
          throw new Error(`kich-ban.json sai cấu trúc sau 2 lần: ${check.errors.join("; ")}`);
        }
      }

      endStage(job, "kich-ban", "done", { tokens: job.usage ? job.usage.totalTokens : 0 });
      meta.title = kb.ten || meta.title;
      meta.aspect = kb.khungHinh || meta.aspect;
      meta.loaiVideo = kb.loaiVideo || meta.loaiVideo;
      meta.duration = kb.thoiLuongMucTieu || meta.duration;
      meta.updatedAt = new Date().toISOString();

      // Chế độ mặc định: TỰ ĐỘNG duyệt kịch bản khi tạo mới (riêng rewrite luôn dừng cho người dùng xem!)
      const shouldAutoApprove = job.type === "create" && cfg.autoApprove !== false;
      if (!shouldAutoApprove) {
        startStage(job, "cho-duyet");
        meta.scriptApproved = false;
        meta.stats = {
          ...(meta.stats || {}),
          stages: serializeStages(job.stages),
          usage: job.usage,
          updatedAt: meta.updatedAt,
        };
        writeJson(path.join(projDir, "project.json"), meta);

        // Pause cleanly & release queue lock! Survives Studio restart via job-state.json.
        job.title = meta.title;
        job.status = "waiting_approval";
        job.failedStage = null;
        job.progress = 20;
        job.step = "Chờ bạn duyệt kịch bản (chỉnh sửa trực tiếp rồi bấm Dựng video).";
        if (job._startMs > 0) { job.totalDurationMs = Math.max(job.totalDurationMs || 0, Date.now() - job._startMs); job._startMs = 0; }
        job.updatedAt = new Date().toISOString();
        job.result = { project: inspectProject(slug) };
        persistJobState(job);
        return;
      }

      // Tự động duyệt & chạy thẳng tới Giọng đọc → Dựng hình → Kiểm tra hình → Xuất MP4!
      pushLog(job, "[Script] Chế độ tự động: tự duyệt kịch bản và tiếp tục dựng video.");
      endStage(job, "cho-duyet", "skipped");
      meta.scriptApproved = true;
      writeJson(path.join(projDir, "project.json"), meta);
      job.title = meta.title;
      job.type = "build_approved";
      const modelBuildAuto = cfg.modelBuild || (meta.models && meta.models.build) || modelScript;
      const modelReviewAuto = cfg.modelReview || (meta.models && meta.models.review) || modelBuildAuto;
      await runApprovedBuildPipeline({ slug, projDir, outDir, meta, kb, cfg, modelBuild: modelBuildAuto, modelReview: modelReviewAuto, job, shouldRun: () => true });
      return;
    }

    if (job.type === "build_approved" || job.type === "clone_aspect") {
      const meta = readJsonSafe(path.join(projDir, "project.json"), {});
      const kb = readJsonSafe(path.join(projDir, "kich-ban.json"), null);
      if (!kb) throw new Error("Không tìm thấy kich-ban.json để dựng video.");
      const cfg = {
        style: meta.style || "giay-cat-day-hoc",
        aspect: meta.aspect || kb.khungHinh || "16:9",
        voiceMode: meta.voiceMode || "doi-thoai",
        bgm: meta.bgm || "editorial_pulse",
        subtitles: meta.subtitles !== false,
        aiReview: (job.payload && job.payload.aiReview !== undefined) ? job.payload.aiReview !== false : meta.aiReview !== false,
        autoRender: (job.payload && job.payload.autoRender !== undefined) ? job.payload.autoRender === true : meta.autoRender === true,
        quality: (job.payload && job.payload.quality) || meta.quality || "1080p",
      };
      const models = meta.models || {};
      const modelBuild = (job.payload && job.payload.modelBuild) || models.build || meta.model || "gemini-helium-medium";
      const modelReview = (job.payload && job.payload.modelReview) || models.review || modelBuild;
      meta.models = { ...(meta.models || {}), build: modelBuild, review: modelReview };
      meta.scriptApproved = true;

      if (job.type === "clone_aspect") {
        endStage(job, "kich-ban", "done", { tokens: job.usage ? job.usage.totalTokens : 0 });
        endStage(job, "cho-duyet", "done");
        endStage(job, "giong-doc", "done");
      } else {
        endStage(job, "cho-duyet", "done");
      }

      await runApprovedBuildPipeline({ slug, projDir, outDir, meta, kb, cfg, modelBuild, modelReview, job, shouldRun });
      return;
    }

    if (job.type === "audio") {
      const meta = readJsonSafe(path.join(projDir, "project.json"), {});
      const kb = readJsonSafe(path.join(projDir, "kich-ban.json"), null);
      if (!kb) throw new Error("Project này chưa có kich-ban.json để cập nhật theo mã.");
      job.failedStage = "giong-doc";
      startStage(job, "giong-doc");
      const aud = await runVoiceStageForKichBan(projDir, outDir, kb, {
        voiceMode: meta.voiceMode || "doi-thoai",
        job,
      });
      endStage(job, "giong-doc", "done");
      startStage(job, "tron-am");
      await runMixStage(projDir, {
        duration: aud.duration,
        bgm: meta.bgm || "editorial_pulse",
        job,
      });
      endStage(job, "tron-am", "done");
      finalizeJobTiming(job);
      meta.duration = aud.duration;
      meta.updatedAt = job.endedAt;
      writeJson(path.join(projDir, "project.json"), meta);
      setStep(job, `Đã cập nhật giọng đọc & mốc thời gian (${aud.duration}s).`, 100);
      job.status = "done";
      job.failedStage = null;
      job.result = { project: inspectProject(slug), thoiGian: aud.thoiGian };
      persistJobState(job);
      return;
    }

    if (job.type === "edit") {
      const { slug: eSlug, prompt, model, modelReview, aiReview: eAiReview } = job.payload;
      const eProjDir = path.join(PROJECTS_DIR, eSlug);
      const eOutDir = path.join(OUT_DIR, eSlug);
      if (!fs.existsSync(path.join(eProjDir, "index.html"))) {
        throw new Error("Project này không có file index.html để chỉnh sửa.");
      }
      const meta = readJsonSafe(path.join(eProjDir, "project.json"), {
        slug: eSlug,
        title: detectTitleFromHtml(path.join(eProjDir, "index.html"), eSlug),
        style: "giay-cat-day-hoc",
        aspect: detectAspectFromHtml(path.join(eProjDir, "index.html")),
        voiceMode: fs.existsSync(path.join(eProjDir, "voice.wav")) ? "doi-thoai" : "none",
        bgm: "editorial_pulse",
      });

      job.failedStage = "backup";
      startStage(job, "backup");
      setStep(job, "Đang sao lưu bản trước (để có thể Undo)...", 10);
      const snapId = snapshotProject(eSlug, prompt.slice(0, 80));
      const beforeCapHash = hashCaptionsText(readJsonSafe(path.join(eProjDir, "captions.json"), null));
      const beforeKbHash = hashKichBanDialogue(readJsonSafe(path.join(eProjDir, "kich-ban.json"), null));
      endStage(job, "backup", "done");

      job.failedStage = "agy";
      startStage(job, "agy");
      setStep(job, "AGY đang chỉnh sửa video theo yêu cầu...", 24);
      const useConv = meta.conversationId || null;
      const agyRes = await runAgyPrompt(buildEditPrompt(eSlug, prompt, meta, !!useConv), {
        model: model || (meta.models && meta.models.build) || meta.model || "gemini-helium-medium",
        conversationId: useConv,
        job,
      });
      if (job.cancelled) { endStage(job, "agy", "cancelled"); throw new Error("CANCELLED"); }
      if (agyRes.usage) job.usage = mergeUsage(job.usage, agyRes.usage);
      if (agyRes.conversationId) meta.conversationId = agyRes.conversationId;
      endStage(job, "agy", "done");

      const afterKb = readJsonSafe(path.join(eProjDir, "kich-ban.json"), null);
      const afterCapHash = hashCaptionsText(readJsonSafe(path.join(eProjDir, "captions.json"), null));
      const afterKbHash = hashKichBanDialogue(afterKb);
      const cuesChanged = beforeCapHash !== afterCapHash || beforeKbHash !== afterKbHash;
      pushLog(job, cuesChanged ? "Lời thoại đã đổi -> tạo lại TTS & khớp thời gian." : "Lời thoại giữ nguyên -> bỏ qua tạo lại TTS.");

      if (cuesChanged && meta.voiceMode !== "none") {
        job.failedStage = "giong-doc";
        startStage(job, "giong-doc");
        if (afterKb) {
          const aud = await runVoiceStageForKichBan(eProjDir, eOutDir, afterKb, {
            voiceMode: meta.voiceMode || "doi-thoai",
            job,
          });
          meta.duration = aud.duration;
        } else {
          const aud = await runVoiceOnlyPipeline(eProjDir, eOutDir, {
            voiceMode: meta.voiceMode || "doi-thoai",
            minDuration: 0,
            job,
          });
          meta.duration = aud.duration;
        }
        endStage(job, "giong-doc", "done");
      } else {
        endStage(job, "giong-doc", "skipped");
      }

      // Automated JS check + Mục 3 warnings (0 AI tokens normally!)
      job.failedStage = "kiem-tra";
      startStage(job, "kiem-tra");
      let qaRev = await runAutoScriptCheck(eSlug, meta.aspect || "16:9", job, { modelBuild: model || (meta.models && meta.models.build) || meta.model });
      endStage(job, "kiem-tra", "done");

      // Optional single-pass AI review + fix (EXACTLY 1 AI call!)
      const doAiReview = eAiReview !== undefined ? eAiReview !== false : (meta.aiReview !== false);
      const editThoiGian = readJsonSafe(path.join(eProjDir, "thoi-gian.json"), null);
      const editCfg = { style: meta.style || "giay-cat-day-hoc", aspect: meta.aspect || "16:9", aiReview: doAiReview };
      if (doAiReview) {
        job.failedStage = "ai-xem-hinh";
        startStage(job, "ai-xem-hinh");
        const revRes = await runAiReviewAndFixOnce({
          slug: eSlug, cfg: editCfg, kb: afterKb, thoiGian: editThoiGian, modelReview: modelReview || model || (meta.models && meta.models.review) || meta.model, qaRes: qaRev, job,
        });
        if (revRes && revRes.chamDiem) qaRev = { ...qaRev, chamDiem: revRes.chamDiem };
        endStage(job, "ai-xem-hinh", revRes && revRes.skipped ? "skipped" : "done", { tokens: (revRes && revRes.tokens) || 0 });
      } else {
        endStage(job, "ai-xem-hinh", "skipped");
      }

      // Always remix audio AFTER edits/review so updated events.json SFX are included!
      job.failedStage = "tron-am";
      startStage(job, "tron-am");
      const editDur = (editThoiGian && editThoiGian.tongThoiLuong) || meta.duration || 15;
      const editMix = await runMixStage(eProjDir, {
        duration: editDur,
        bgm: meta.bgm || "editorial_pulse",
        job,
      });
      endStage(job, "tron-am", "done");

      meta.title = detectTitleFromHtml(path.join(eProjDir, "index.html"), meta.title);
      const hasExistingMp4 = fs.existsSync(eOutDir) && fs.readdirSync(eOutDir).some((f) => f.endsWith(".mp4"));
      if (hasExistingMp4) {
        job.failedStage = "render";
        startStage(job, "render");
        setStep(job, "Đang xuất lại MP4 sau khi sửa...", 90);
        await renderProjectMp4(eSlug, meta.quality || "1080p", job);
        endStage(job, "render", "done");
      } else {
        endStage(job, "render", "skipped");
      }

      job.quotaAfter = await getAgyUsageAsync({ force: true });
      job.failedStage = null;
      finalizeJobTiming(job);
      meta.stats = {
        ...(meta.stats || {}),
        totalDurationMs: job.totalDurationMs,
        stages: serializeStages(job.stages),
        usage: job.usage || (meta.stats && meta.stats.usage) || null,
        quotaAfter: job.quotaAfter,
        sfxCount: editMix ? editMix.sfxCount : (meta.stats && meta.stats.sfxCount),
        remainingErrors: job.remainingErrors || [],
        updatedAt: job.endedAt,
      };
      meta.updatedAt = job.endedAt;
      writeJson(path.join(eProjDir, "project.json"), meta);

      setStep(job, "Chỉnh sửa & kiểm tra xong!", 100);
      job.status = "done";
      job.result = { project: inspectProject(eSlug), chamDiem: qaRev.chamDiem, snapId, cuesChanged };
      persistJobState(job);
      return;
    }

    if (job.type === "render") {
      const { slug: rSlug, quality } = job.payload;
      const rProjDir = path.join(PROJECTS_DIR, rSlug);
      const rMeta = readJsonSafe(path.join(rProjDir, "project.json"), {});
      if (!fs.existsSync(path.join(rProjDir, "mix.wav")) && fs.existsSync(path.join(rProjDir, "events.json"))) {
        await runMixStage(rProjDir, {
          duration: rMeta.duration || 15,
          bgm: rMeta.bgm || "editorial_pulse",
          job,
        });
      }
      job.failedStage = "render";
      startStage(job, "render");
      setStep(job, `Đang xuất video MP4 (${quality === "720p" ? "720p · 24fps" : "1080p · 30fps"})...`, 20);
      await renderProjectMp4(rSlug, quality, job);
      endStage(job, "render", "done");

      finalizeJobTiming(job);
      const meta = readJsonSafe(path.join(rProjDir, "project.json"), {});
      meta.stats = { ...(meta.stats || {}), lastRenderMs: job.totalDurationMs, updatedAt: job.endedAt };
      meta.updatedAt = job.endedAt;
      writeJson(path.join(rProjDir, "project.json"), meta);
      job.failedStage = null;
      setStep(job, "Xuất MP4 hoàn tất! Sẵn sàng tải xuống.", 100);
      job.status = "done";
      job.result = { project: inspectProject(rSlug) };
      persistJobState(job);
    }
  } catch (err) {
    if (job.cancelled || err.message === "CANCELLED") {
      closeOpenStages(job, "cancelled");
      job.status = "cancelled";
      job.step = "Đã dừng hoàn toàn tiến trình.";
    } else {
      closeOpenStages(job, "error");
      job.status = "error";
      job.error = err.message || String(err);
      job.step = `Lỗi ở bước "${job.failedStage || "xử lý"}": ${job.error}`;
      pushLog(job, `ERROR: ${job.error}`, `ERROR: ${err && err.stack ? err.stack : job.error}`);
    }
    finalizeJobTiming(job);
    persistJobState(job);
  } finally {
    writeJobRunEndLog(job);
    job._child = null;
    if (runningJobId === job.id) runningJobId = null;
    processQueue();
  }
}

function processQueue() {
  if (runningJobId || queue.length === 0) return;
  const nextId = queue.shift();
  const job = jobs.get(nextId);
  if (job && job.status === "queued") executeJob(job);
}

// --- HTTP HELPERS ---
function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function readBodyJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk.toString("utf8");
      if (raw.length > 1_000_000) {
        reject(new Error("Payload quá lớn."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error("JSON không hợp lệ.")); }
    });
    req.on("error", reject);
  });
}

function readRawBinaryToFile(req, destPath, maxBytes = MAX_UPLOAD_REF_BYTES) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    let total = 0;
    let finished = false;
    const out = fs.createWriteStream(destPath);
    const fail = (err) => {
      if (finished) return;
      finished = true;
      out.destroy();
      try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch {}
      reject(err);
    };
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        fail(new Error(`File vượt quá giới hạn ${Math.round(maxBytes / (1024 * 1024))} MB.`));
        req.destroy();
        return;
      }
      if (!out.write(chunk)) {
        req.pause();
        out.once("drain", () => req.resume());
      }
    });
    req.on("end", () => {
      if (finished) return;
      out.end(() => {
        if (finished) return;
        finished = true;
        if (total === 0) {
          try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch {}
          return reject(new Error("File tải lên rỗng."));
        }
        resolve(total);
      });
    });
    req.on("error", fail);
    out.on("error", fail);
  });
}

function purgeOldTtsTmp() {
  if (!fs.existsSync(TTS_TMP_DIR)) return;
  const cutoff = Date.now() - TTS_TMP_MAX_AGE_MS;
  for (const name of fs.readdirSync(TTS_TMP_DIR)) {
    const p = path.join(TTS_TMP_DIR, name);
    try {
      const st = fs.statSync(p);
      if (st.isFile() && st.mtimeMs < cutoff) fs.unlinkSync(p);
    } catch {}
  }
}

function probeAudioDurationCached(filePath) {
  try {
    const st = fs.statSync(filePath);
    const key = `${filePath}|${st.size}|${Math.round(st.mtimeMs)}`;
    if (_voiceDurCache.has(key)) return _voiceDurCache.get(key);
    const r = spawnSync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", filePath,
    ], { encoding: "utf8", windowsHide: true, timeout: 5000 });
    const val = r.status === 0 ? Math.round(parseFloat(r.stdout.trim()) * 100) / 100 : 0;
    const dur = Number.isFinite(val) ? val : 0;
    _voiceDurCache.set(key, dur);
    return dur;
  } catch {
    return 0;
  }
}

function formatVoiceLabel(id) {
  if (VOICE_LABELS[id]) return VOICE_LABELS[id];
  return id.replace(/^voice-/i, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function listVoices() {
  if (!fs.existsSync(VOICES_DIR)) return [];
  const items = [];
  for (const name of fs.readdirSync(VOICES_DIR)) {
    if (!name.toLowerCase().endsWith(".wav")) continue;
    const id = name.slice(0, -4);
    if (!VOICE_ID_RE.test(id)) continue;
    const wavPath = path.join(VOICES_DIR, name);
    const txtPath = path.join(VOICES_DIR, `${id}.txt`);
    const st = fs.statSync(wavPath);
    const transcript = fs.existsSync(txtPath)
      ? fs.readFileSync(txtPath, "utf8").replace(/^\uFEFF/, "").trim()
      : "";
    items.push({
      id,
      label: formatVoiceLabel(id),
      wavFile: name,
      previewUrl: `/voices/${encodeURIComponent(name)}?v=${Math.round(st.mtimeMs)}`,
      duration: probeAudioDurationCached(wavPath),
      transcript,
      sizeBytes: st.size,
      updatedAt: st.mtime.toISOString(),
    });
  }
  const order = (v) => (v.id === "nam" ? 0 : v.id === "nu" ? 1 : 2);
  items.sort((a, b) => order(a) - order(b) || a.label.localeCompare(b.label, "vi"));
  return items;
}

function readTtsHistory() {
  const arr = readJsonSafe(TTS_HISTORY_FILE, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((it) => it && it.fileName && fs.existsSync(path.join(TTS_OUT_DIR, path.basename(it.fileName))));
}

function writeTtsHistory(list) {
  writeJson(TTS_HISTORY_FILE, Array.isArray(list) ? list : []);
}

function serveFile(req, res, filePath, { download = false } = {}) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const ct = MIME[ext] || "application/octet-stream";
  const headers = { "Content-Type": ct, "Accept-Ranges": "bytes" };
  if (download) {
    headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(path.basename(filePath))}"`;
  }
  if (ext === ".html" || ext === ".json" || ext === ".js" || ext === ".txt" || ext === ".log") {
    headers["Cache-Control"] = "no-store";
  }

  const range = req.headers.range;
  if (range && (ext === ".mp4" || ext === ".wav" || ext === ".mp3")) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Content-Length": end - start + 1,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }
  res.writeHead(200, { ...headers, "Content-Length": stat.size });
  fs.createReadStream(filePath).pipe(res);
}

// --- HTTP SERVER ---
const server = http.createServer(async (req, res) => {
  try {
    const parsed = new URL(req.url || "/", `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(parsed.pathname);
    const method = req.method || "GET";

    // API routes
    if (pathname === "/api/usage" && method === "GET") {
      const force = parsed.searchParams.get("refresh") === "1";
      const usage = await getAgyUsageAsync({ force });
      return sendJson(res, 200, { usage });
    }

    if (pathname === "/api/info" && method === "GET") {
      const [models, usage] = await Promise.all([
        getModelsAsync({ force: false }),
        getAgyUsageAsync({ force: false }),
      ]);
      return sendJson(res, 200, {
        port: PORT,
        localhostUrl: `http://localhost:${PORT}`,
        lanUrls: getLanUrls(),
        styles: getStyles(),
        models,
        usage,
        omniVoice: _omniHealth,
        queueLength: queue.length,
        runningJobId,
        voices: [
          { id: "doi-thoai", label: "Hội thoại 2 người (OmniVoice)" },
          { id: "nu", label: "1 giọng Nữ (OmniVoice)" },
          { id: "nam", label: "1 giọng Nam (OmniVoice)" },
          { id: "none", label: "Không giọng đọc" },
        ],
        bgms: [
          { id: "editorial_pulse", label: "Vui tươi nhẹ nhàng" },
          { id: "minimal_pad", label: "Êm dịu kể chuyện" },
          { id: "none", label: "Không nhạc nền" },
        ],
        presets: [
          { id: "tu-do", label: "Tự do theo nội dung" },
          { id: "tinh-huong", label: "Tình huống 2 bạn trò chuyện" },
          { id: "cau-do", label: "Câu đố trắc nghiệm A/B/C/D" },
          { id: "dem-nhanh", label: "Đếm nhanh / Phép tính" },
          { id: "dung-sai", label: "Đúng hay Sai?" },
          { id: "van-dong", label: "Vận động đầu giờ" },
        ],
        videoTypes: [
          { id: "khoi-dong", label: "Khởi động tiết học" },
          { id: "ke-chuyen", label: "Kể chuyện (mở → biến cố → cao trào → kết)" },
        ],
      });
    }

    if (pathname === "/api/projects" && method === "GET") {
      return sendJson(res, 200, { projects: listProjects() });
    }

    // --- Tab 4: Text -> MP3 (OmniVoice) API ---
    if (pathname === "/api/voices" && method === "GET") {
      return sendJson(res, 200, { voices: listVoices() });
    }

    const voiceTxtMatch = pathname.match(/^\/api\/voices\/([a-z0-9_-]+)\/transcript$/i);
    if (voiceTxtMatch && method === "PUT") {
      const vid = voiceTxtMatch[1];
      if (!VOICE_ID_RE.test(vid)) return sendJson(res, 400, { error: "Mã giọng không hợp lệ." });
      const wavPath = assertInside(VOICES_DIR, path.join(VOICES_DIR, `${vid}.wav`));
      if (!fs.existsSync(wavPath)) return sendJson(res, 404, { error: "Không tìm thấy giọng mẫu này." });
      const body = await readBodyJson(req);
      const transcript = String(body.transcript || "").trim();
      if (!transcript) return sendJson(res, 400, { error: "Transcript không được để trống." });
      if (transcript.length > 2000) return sendJson(res, 400, { error: "Transcript quá dài (tối đa 2000 ký tự)." });
      const txtPath = assertInside(VOICES_DIR, path.join(VOICES_DIR, `${vid}.txt`));
      fs.writeFileSync(txtPath, transcript, "utf8");
      const updated = listVoices().find((v) => v.id === vid);
      return sendJson(res, 200, { ok: true, voice: updated });
    }

    if (pathname === "/api/tts/upload-ref" && method === "POST") {
      const origName = String(parsed.searchParams.get("name") || "sample.mp3");
      const ext = path.extname(origName).toLowerCase();
      if (!ALLOWED_AUDIO_EXTS.has(ext)) {
        return sendJson(res, 400, { error: "Chỉ hỗ trợ file .mp3, .wav, .m4a hoặc .ogg." });
      }
      const refId = `ref-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
      const srcPath = assertInside(TTS_TMP_DIR, path.join(TTS_TMP_DIR, `${refId}-src${ext}`));
      const outWav = assertInside(TTS_TMP_DIR, path.join(TTS_TMP_DIR, `${refId}.wav`));
      const outTxt = assertInside(TTS_TMP_DIR, path.join(TTS_TMP_DIR, `${refId}.txt`));
      await readRawBinaryToFile(req, srcPath, MAX_UPLOAD_REF_BYTES);
      try {
        const resPrep = await runCommand(
          PYTHON_BIN,
          [PREP_REF_SCRIPT, "--input", srcPath, "--out-wav", outWav, "--out-txt", outTxt, "--mode", "upload", "--target-dur", "7.0"],
          { timeoutMs: 3 * 60 * 1000 }
        );
        if (resPrep.code !== 0) {
          throw new Error((resPrep.stderr || resPrep.stdout || "Không cắt/nhận diện được file audio.").trim().slice(0, 400));
        }
        const jsonLine = String(resPrep.stdout || "").trim().split(/\r?\n/).reverse().find((ln) => ln.trim().startsWith("{"));
        const info = jsonLine ? JSON.parse(jsonLine) : {};
        if (!info.ok || !fs.existsSync(outWav)) {
          throw new Error(info.error || "Không tạo được đoạn audio mẫu 7 giây.");
        }
        return sendJson(res, 200, {
          ok: true,
          refId,
          previewUrl: `/tts-tmp/${refId}.wav`,
          duration: info.duration,
          sourceDuration: info.sourceDuration,
          startSec: info.startSec,
          endSec: info.endSec,
          rmsDb: info.rmsDb,
          usedFallback: !!info.usedFallback,
          transcript: info.transcript || "",
        });
      } finally {
        try { if (fs.existsSync(srcPath)) fs.unlinkSync(srcPath); } catch {}
      }
    }

    if (pathname === "/api/tts/generate" && method === "POST") {
      const body = await readBodyJson(req);
      const text = String(body.text || "").trim();
      if (!text) return sendJson(res, 400, { error: "Hãy nhập văn bản cần chuyển thành giọng nói." });
      if (text.length > 20000) return sendJson(res, 400, { error: "Văn bản tối đa 20.000 ký tự mỗi lần tạo." });
      const voiceMode = body.voiceMode === "upload" ? "upload" : "builtin";
      const speed = Math.max(0.85, Math.min(1.25, Number(body.speed) || 1.0));
      const gapSentence = Math.max(0.05, Math.min(2.0, Number(body.gapSentence) || 0.28));
      const gapParagraph = Math.max(0.1, Math.min(3.0, Number(body.gapParagraph) || 0.55));
      const title = String(body.title || "").trim() || text.replace(/\s+/g, " ").slice(0, 56).trim();

      const payload = { title, text, voiceMode, speed, gapSentence, gapParagraph };
      if (voiceMode === "upload") {
        const refId = String(body.refId || "");
        if (!TTS_REF_ID_RE.test(refId)) return sendJson(res, 400, { error: "Hãy tải file giọng mẫu lên trước." });
        const wavPath = assertInside(TTS_TMP_DIR, path.join(TTS_TMP_DIR, `${refId}.wav`));
        if (!fs.existsSync(wavPath)) return sendJson(res, 404, { error: "Giọng mẫu tạm không còn tồn tại, hãy tải lại." });
        let refTranscript = String(body.refTranscript || "").trim();
        if (!refTranscript) {
          const savedTxt = path.join(TTS_TMP_DIR, `${refId}.txt`);
          if (fs.existsSync(savedTxt)) refTranscript = fs.readFileSync(savedTxt, "utf8").trim();
        }
        if (!refTranscript) return sendJson(res, 400, { error: "Cần có transcript (chữ khớp với đoạn 7s) để OmniVoice nhân bản giọng." });
        payload.refId = refId;
        payload.refTranscript = refTranscript;
        payload.voiceLabel = "Giọng tải lên (7s)";
      } else {
        const voiceId = String(body.voiceId || "");
        if (!VOICE_ID_RE.test(voiceId)) return sendJson(res, 400, { error: "Giọng đọc không hợp lệ." });
        const v = listVoices().find((x) => x.id === voiceId);
        if (!v) return sendJson(res, 404, { error: "Không tìm thấy giọng mẫu đã chọn." });
        if (!v.transcript) return sendJson(res, 400, { error: `Giọng "${v.label}" đang thiếu transcript (.txt). Hãy bổ sung trước.` });
        payload.voiceId = voiceId;
        payload.voiceLabel = v.label;
      }

      const job = makeJob({ type: "tts", slug: null, title: `MP3: ${title}`, payload });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    if (pathname === "/api/tts/history" && method === "GET") {
      return sendJson(res, 200, { items: readTtsHistory() });
    }

    const ttsHistDel = pathname.match(/^\/api\/tts\/history\/(tts-[a-z0-9-]+)$/i);
    if (ttsHistDel && method === "DELETE") {
      const id = ttsHistDel[1];
      if (!TTS_HIST_ID_RE.test(id)) return sendJson(res, 400, { error: "Mã lịch sử không hợp lệ." });
      const hist = readTtsHistory();
      const idx = hist.findIndex((it) => it.id === id);
      if (idx < 0) return sendJson(res, 404, { error: "Không tìm thấy file âm thanh này." });
      const [removed] = hist.splice(idx, 1);
      if (removed && removed.fileName) {
        try {
          const fp = assertInside(TTS_OUT_DIR, path.join(TTS_OUT_DIR, path.basename(removed.fileName)));
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        } catch {}
      }
      writeTtsHistory(hist);
      return sendJson(res, 200, { ok: true, id });
    }

    const projMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)$/);
    if (projMatch && method === "GET") {
      if (RESERVED_OUT_DIRS.has(projMatch[1])) return sendJson(res, 404, { error: "Không tìm thấy project." });
      const p = inspectProject(projMatch[1]);
      if (!p) return sendJson(res, 404, { error: "Không tìm thấy project." });
      return sendJson(res, 200, { project: p });
    }

    if (projMatch && method === "DELETE") {
      const slug = projMatch[1];
      if (RESERVED_OUT_DIRS.has(slug)) return sendJson(res, 400, { error: "Thư mục này dùng cho tab Văn bản → MP3, hãy xoá từng file ở tab đó." });
      const scope = parsed.searchParams.get("scope") === "out" ? "out" : "all";
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project này đang chạy tác vụ, chưa thể xoá." });

      const outTarget = assertInside(OUT_DIR, path.join(OUT_DIR, slug));
      const projTarget = assertInside(PROJECTS_DIR, path.join(PROJECTS_DIR, slug));
      if (fs.existsSync(outTarget)) fs.rmSync(outTarget, { recursive: true, force: true });
      if (scope === "all" && fs.existsSync(projTarget)) fs.rmSync(projTarget, { recursive: true, force: true });
      return sendJson(res, 200, { ok: true, slug, scope });
    }

    const restoreMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/restore$/);
    if (restoreMatch && method === "POST") {
      const slug = restoreMatch[1];
      const body = await readBodyJson(req);
      const versionId = String(body.versionId || "");
      if (!/^v\d+-[a-z0-9]+$/i.test(versionId)) return sendJson(res, 400, { error: "Mã phiên bản không hợp lệ." });
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project đang chạy tác vụ." });

      const projDir = assertInside(PROJECTS_DIR, path.join(PROJECTS_DIR, slug));
      const srcDir = assertInside(path.join(projDir, "versions"), path.join(projDir, "versions", versionId));
      if (!fs.existsSync(srcDir)) return sendJson(res, 404, { error: "Không tìm thấy bản sao lưu này." });

      for (const name of ["index.html", "captions.json", "events.json", "project.json"]) {
        const s = path.join(srcDir, name);
        if (fs.existsSync(s)) fs.copyFileSync(s, path.join(projDir, name));
      }
      return sendJson(res, 200, { ok: true, project: inspectProject(slug) });
    }

    if (pathname === "/api/jobs" && method === "GET") {
      const includeDismissed = parsed.searchParams.get("includeDismissed") === "1";
      const list = Array.from(jobs.values())
        .filter((j) => includeDismissed || !j.dismissedAt || j.status === "running" || j.status === "queued" || j.status === "waiting_approval")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20)
        .map(serializeJob);
      return sendJson(res, 200, { jobs: list, queueLength: queue.length, runningJobId });
    }

    if (pathname === "/api/jobs/clear-finished" && method === "POST") {
      const nowIso = new Date().toISOString();
      let clearedCount = 0;
      for (const j of jobs.values()) {
        if ((j.status === "done" || j.status === "error" || j.status === "cancelled") && !j.dismissedAt) {
          j.dismissedAt = nowIso;
          j.updatedAt = nowIso;
          persistJobState(j);
          clearedCount++;
        }
      }
      return sendJson(res, 200, { ok: true, clearedCount });
    }

    const dismissMatch = pathname.match(/^\/api\/jobs\/([a-z0-9-]+)\/dismiss$/);
    if (dismissMatch && method === "POST") {
      const job = jobs.get(dismissMatch[1]);
      if (!job) return sendJson(res, 404, { error: "Không tìm thấy tác vụ." });
      if (job.status === "running" || job.status === "queued" || job.status === "waiting_approval") {
        return sendJson(res, 409, { error: "Tác vụ đang hoạt động, hãy dừng hoặc duyệt trước khi ẩn." });
      }
      job.dismissedAt = new Date().toISOString();
      job.updatedAt = job.dismissedAt;
      persistJobState(job);
      return sendJson(res, 200, { ok: true, job: serializeJob(job) });
    }

    const cancelMatch = pathname.match(/^\/api\/jobs\/([a-z0-9-]+)\/cancel$/);
    if (cancelMatch && method === "POST") {
      const job = cancelJob(cancelMatch[1]);
      if (!job) return sendJson(res, 404, { error: "Không tìm thấy tác vụ để dừng." });
      return sendJson(res, 200, { ok: true, job: serializeJob(job) });
    }

    const jobMatch = pathname.match(/^\/api\/jobs\/([a-z0-9-]+)$/);
    if (jobMatch && method === "GET") {
      const job = jobs.get(jobMatch[1]);
      if (!job) return sendJson(res, 404, { error: "Không tìm thấy tác vụ." });
      return sendJson(res, 200, { job: serializeJob(job) });
    }

    if (pathname === "/api/jobs/create" && method === "POST") {
      const body = await readBodyJson(req);
      const prompt = String(body.prompt || "").trim();
      if (prompt.length < 5) return sendJson(res, 400, { error: "Hãy nhập ý tưởng ít nhất 5 ký tự." });
      const title = String(body.title || "").trim() || prompt.slice(0, 48).trim();
      const slug = ensureUniqueSlug(body.slug || title);
      const defModel = String(body.model || body.modelScript || "gemini-helium-medium");
      const cfg = {
        title,
        prompt,
        loaiVideo: body.loaiVideo === "ke-chuyen" ? "ke-chuyen" : "khoi-dong",
        style: getStyles().some((s) => s.id === body.style) ? body.style : "giay-cat-day-hoc",
        aspect: body.aspect === "9:16" ? "9:16" : "16:9",
        durationMode: body.durationMode === "fixed" ? "fixed" : "auto",
        duration: Math.max(8, Math.min(120, Number(body.duration) || 30)),
        model: defModel,
        modelScript: String(body.modelScript || defModel),
        modelBuild: String(body.modelBuild || defModel),
        modelReview: String(body.modelReview || defModel),
        voiceMode: ["doi-thoai", "nam", "nu", "none"].includes(body.voiceMode) ? body.voiceMode : "doi-thoai",
        bgm: ["editorial_pulse", "minimal_pad", "none"].includes(body.bgm) ? body.bgm : "editorial_pulse",
        preset: String(body.preset || "tu-do"),
        subtitles: body.subtitles !== false,
        autoApprove: body.autoApprove !== false,
        aiReview: body.aiReview !== false,
        autoRender: body.autoRender === true,
        quality: body.quality === "720p" ? "720p" : "1080p",
      };
      const job = makeJob({ type: "create", slug, title, payload: cfg });
      return sendJson(res, 202, { job: serializeJob(job), slug });
    }

    const kbMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/kich-ban$/);
    if (kbMatch && method === "GET") {
      const slug = kbMatch[1];
      const kbPath = path.join(PROJECTS_DIR, slug, "kich-ban.json");
      const kb = readJsonSafe(kbPath, null);
      if (!kb) return sendJson(res, 404, { error: "Project này chưa có kich-ban.json." });
      return sendJson(res, 200, { kichBan: kb, thoiGian: readJsonSafe(path.join(PROJECTS_DIR, slug, "thoi-gian.json"), null) });
    }

    if (kbMatch && method === "PUT") {
      const slug = kbMatch[1];
      const projDir = path.join(PROJECTS_DIR, slug);
      if (!fs.existsSync(projDir)) return sendJson(res, 404, { error: "Không tìm thấy project." });
      const body = await readBodyJson(req);
      const kb = body.kichBan || body;
      const meta = readJsonSafe(path.join(projDir, "project.json"), {});
      const chk = validateKichBan(kb, { voiceMode: meta.voiceMode || "doi-thoai" });
      if (!chk.ok) return sendJson(res, 400, { error: chk.errors.join(" | "), errors: chk.errors });
      writeJson(path.join(projDir, "kich-ban.json"), kb);
      meta.title = kb.ten || meta.title;
      meta.aspect = kb.khungHinh || meta.aspect;
      meta.loaiVideo = kb.loaiVideo || meta.loaiVideo;
      meta.duration = kb.thoiLuongMucTieu || meta.duration;
      meta.updatedAt = new Date().toISOString();
      writeJson(path.join(projDir, "project.json"), meta);
      return sendJson(res, 200, { ok: true, kichBan: kb, project: inspectProject(slug) });
    }

    const rewriteMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/kich-ban\/rewrite$/);
    if (rewriteMatch && method === "POST") {
      const slug = rewriteMatch[1];
      const projDir = path.join(PROJECTS_DIR, slug);
      const meta = readJsonSafe(path.join(projDir, "project.json"), null);
      if (!meta) return sendJson(res, 404, { error: "Không tìm thấy project." });
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project đang chạy tác vụ khác." });
      const body = await readBodyJson(req);
      const feedback = String(body.feedback || "").trim();
      const existing = Array.from(jobs.values()).find((j) => j.slug === slug && j.status === "waiting_approval") || null;
      const modelScript = String(body.modelScript || (meta.models && meta.models.script) || meta.model || "gemini-helium-medium");
      meta.models = { ...(meta.models || {}), script: modelScript };
      writeJson(path.join(projDir, "project.json"), meta);
      const cfg = {
        ...meta,
        modelScript,
        modelBuild: (meta.models && meta.models.build) || meta.model,
        modelReview: (meta.models && meta.models.review) || meta.model,
        feedback,
        durationMode: "fixed",
        duration: Number(meta.duration || 30),
      };
      if (existing) initJobStages(existing);
      const job = makeJob({ type: "rewrite", slug, title: meta.title || slug, payload: cfg, existingJob: existing });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    const approveMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/approve$/);
    if (approveMatch && method === "POST") {
      const slug = approveMatch[1];
      const projDir = path.join(PROJECTS_DIR, slug);
      const meta = readJsonSafe(path.join(projDir, "project.json"), null);
      const kb = readJsonSafe(path.join(projDir, "kich-ban.json"), null);
      if (!meta || !kb) return sendJson(res, 404, { error: "Không tìm thấy kich-ban.json để duyệt." });
      const body = await readBodyJson(req);
      const chk = validateKichBan(kb, { voiceMode: meta.voiceMode || "doi-thoai" });
      if (!chk.ok) return sendJson(res, 400, { error: chk.errors.join(" | "), errors: chk.errors });
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project đang chạy tác vụ khác." });
      const modelBuild = String(body.modelBuild || (meta.models && meta.models.build) || meta.model || "gemini-helium-medium");
      const modelReview = String(body.modelReview || (meta.models && meta.models.review) || modelBuild);
      const quality = body.quality === "720p" ? "720p" : (meta.quality || "1080p");
      const autoRender = body.autoRender !== undefined ? body.autoRender === true : meta.autoRender === true;
      const aiReview = body.aiReview !== undefined ? body.aiReview !== false : (meta.aiReview !== false);
      meta.models = { ...(meta.models || {}), build: modelBuild, review: modelReview };
      meta.quality = quality;
      meta.autoRender = autoRender;
      meta.aiReview = aiReview;
      meta.scriptApproved = true;
      writeJson(path.join(projDir, "project.json"), meta);
      const existing = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "waiting_approval" || j.status === "error" || j.status === "cancelled")) || null;
      const job = makeJob({
        type: "build_approved",
        slug,
        title: meta.title || slug,
        payload: { modelBuild, modelReview, quality, autoRender, aiReview },
        startFrom: "giong-doc",
        existingJob: existing,
      });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    const retryMatch = pathname.match(/^\/api\/jobs\/([a-z0-9-]+)\/retry$/);
    if (retryMatch && method === "POST") {
      const oldJob = jobs.get(retryMatch[1]);
      if (!oldJob) return sendJson(res, 404, { error: "Không tìm thấy tác vụ để chạy lại." });
      if (oldJob.status === "running" || oldJob.status === "queued") return sendJson(res, 409, { error: "Tác vụ đang chạy." });
      const body = await readBodyJson(req);
      const fromStep = String(body.fromStep || oldJob.failedStage || "").trim() || null;
      const meta = readJsonSafe(path.join(PROJECTS_DIR, oldJob.slug, "project.json"), {});
      const hasKb = fs.existsSync(path.join(PROJECTS_DIR, oldJob.slug, "kich-ban.json"));
      const nextType = fromStep === "kich-ban"
        ? "create"
        : fromStep === "render"
          ? "render"
          : (hasKb ? "build_approved" : oldJob.type);
      const nextPayload = nextType === "render"
        ? { slug: oldJob.slug, quality: body.quality || meta.quality || "1080p" }
        : { ...(oldJob.payload || {}), modelBuild: body.modelBuild || (meta.models && meta.models.build) || meta.model, modelReview: body.modelReview || (meta.models && meta.models.review) || meta.model };
      const job = makeJob({
        type: nextType,
        slug: oldJob.slug,
        title: oldJob.title,
        payload: nextPayload,
        startFrom: fromStep,
        existingJob: oldJob,
      });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    const cloneAspectMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/clone-aspect$/);
    if (cloneAspectMatch && method === "POST") {
      const srcSlug = cloneAspectMatch[1];
      const srcDir = path.join(PROJECTS_DIR, srcSlug);
      const srcMeta = readJsonSafe(path.join(srcDir, "project.json"), null);
      const srcKb = readJsonSafe(path.join(srcDir, "kich-ban.json"), null);
      const srcTg = readJsonSafe(path.join(srcDir, "thoi-gian.json"), null);
      if (!srcMeta || !srcKb || !srcTg) {
        return sendJson(res, 400, { error: "Cần project đã có kich-ban.json và thoi-gian.json để tạo bản khung kia." });
      }
      const body = await readBodyJson(req);
      const targetAspect = (body.targetAspect === "16:9" || body.targetAspect === "9:16")
        ? body.targetAspect
        : (srcMeta.aspect === "9:16" ? "16:9" : "9:16");
      const tag = targetAspect.replace(":", "x");
      const newSlug = ensureUniqueSlug(`${srcSlug.replace(/-(16x9|9x16)$/i, "")}-${tag}`);
      const newDir = path.join(PROJECTS_DIR, newSlug);
      const newOut = path.join(OUT_DIR, newSlug);
      fs.mkdirSync(newDir, { recursive: true });
      fs.mkdirSync(newOut, { recursive: true });

      // Reuse approved script + exact OmniVoice audio + thoi-gian.json!
      for (const f of ["kich-ban.json", "captions.json", "thoi-gian.json", "voice.wav", "mix.wav", "events.json"]) {
        const sp = path.join(srcDir, f);
        if (fs.existsSync(sp)) fs.copyFileSync(sp, path.join(newDir, f));
      }
      const srcClips = path.join(srcDir, "tts_clips");
      if (fs.existsSync(srcClips)) fs.cpSync(srcClips, path.join(newDir, "tts_clips"), { recursive: true });
      const srcSrt = path.join(OUT_DIR, srcSlug, `${srcSlug}.srt`);
      if (fs.existsSync(srcSrt)) fs.copyFileSync(srcSrt, path.join(newOut, `${newSlug}.srt`));

      const newKb = { ...srcKb, khungHinh: targetAspect };
      const newTg = { ...srcTg, khungHinh: targetAspect };
      writeJson(path.join(newDir, "kich-ban.json"), newKb);
      writeJson(path.join(newDir, "thoi-gian.json"), newTg);
      const modelBuild = String(body.modelBuild || (srcMeta.models && srcMeta.models.build) || srcMeta.model || "gemini-helium-medium");
      const modelReview = String(body.modelReview || (srcMeta.models && srcMeta.models.review) || modelBuild);
      const newMeta = {
        ...srcMeta,
        slug: newSlug,
        title: `${srcMeta.title} (${targetAspect})`,
        aspect: targetAspect,
        sourceSlug: srcSlug,
        scriptApproved: true,
        aiReview: body.aiReview !== undefined ? body.aiReview !== false : (srcMeta.aiReview !== false),
        autoRender: body.autoRender === true,
        conversationId: null,
        models: { ...(srcMeta.models || {}), build: modelBuild, review: modelReview },
        stats: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      writeJson(path.join(newDir, "project.json"), newMeta);

      const job = makeJob({
        type: "clone_aspect",
        slug: newSlug,
        title: newMeta.title,
        payload: { modelBuild, modelReview, quality: body.quality || srcMeta.quality || "1080p", autoRender: body.autoRender === true, aiReview: newMeta.aiReview },
        startFrom: "dung-hinh",
      });
      return sendJson(res, 202, { job: serializeJob(job), slug: newSlug });
    }

    const rebuildAudioMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/rebuild-audio$/);
    if (rebuildAudioMatch && method === "POST") {
      const slug = rebuildAudioMatch[1];
      const projDir = path.join(PROJECTS_DIR, slug);
      if (!fs.existsSync(path.join(projDir, "kich-ban.json"))) {
        return sendJson(res, 404, { error: "Project chưa có kich-ban.json." });
      }
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project đang chạy tác vụ khác." });
      const meta = readJsonSafe(path.join(projDir, "project.json"), {});
      const job = makeJob({
        type: "audio",
        slug,
        title: `Cập nhật giọng: ${meta.title || slug}`,
        payload: { slug },
      });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    const cloneMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)\/clone$/);
    if (cloneMatch && method === "POST") {
      const srcSlug = cloneMatch[1];
      const srcDir = path.join(PROJECTS_DIR, srcSlug);
      if (!fs.existsSync(srcDir)) return sendJson(res, 404, { error: "Không tìm thấy project để sao chép." });
      const newSlug = ensureUniqueSlug(`${srcSlug}-copy`);
      const newDir = path.join(PROJECTS_DIR, newSlug);
      fs.cpSync(srcDir, newDir, { recursive: true });
      const meta = readJsonSafe(path.join(newDir, "project.json"), {});
      meta.slug = newSlug;
      meta.title = `${meta.title || srcSlug} (bản sao)`;
      meta.createdAt = new Date().toISOString();
      meta.updatedAt = meta.createdAt;
      writeJson(path.join(newDir, "project.json"), meta);
      return sendJson(res, 201, { ok: true, slug: newSlug, project: inspectProject(newSlug) });
    }

    if (pathname === "/api/jobs/edit" && method === "POST") {
      const body = await readBodyJson(req);
      const slug = String(body.slug || "");
      const prompt = String(body.prompt || "").trim();
      if (!SLUG_RE.test(slug) || !fs.existsSync(path.join(PROJECTS_DIR, slug, "index.html"))) {
        return sendJson(res, 404, { error: "Không tìm thấy project HTML để sửa." });
      }
      if (prompt.length < 3) return sendJson(res, 400, { error: "Hãy nhập yêu cầu chỉnh sửa cụ thể hơn." });
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project này đang chạy tác vụ khác, chờ xong hãy sửa tiếp." });
      const meta = readJsonSafe(path.join(PROJECTS_DIR, slug, "project.json"), {});
      const modelBuild = body.modelBuild || body.model || (meta.models && meta.models.build) || meta.model || "gemini-helium-medium";
      const modelReview = body.modelReview || (meta.models && meta.models.review) || modelBuild;
      const aiReview = body.aiReview !== undefined ? body.aiReview !== false : (meta.aiReview !== false);
      const job = makeJob({
        type: "edit",
        slug,
        title: `Sửa: ${meta.title || slug}`,
        payload: { slug, prompt, model: modelBuild, modelReview, aiReview },
      });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    if (pathname === "/api/jobs/render" && method === "POST") {
      const body = await readBodyJson(req);
      const slug = String(body.slug || "");
      const quality = body.quality === "720p" ? "720p" : "1080p";
      if (!SLUG_RE.test(slug) || !fs.existsSync(path.join(PROJECTS_DIR, slug, "index.html"))) {
        return sendJson(res, 404, { error: "Không tìm thấy project HTML để xuất MP4." });
      }
      const busy = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));
      if (busy) return sendJson(res, 409, { error: "Project này đang chạy tác vụ khác." });
      const meta = readJsonSafe(path.join(PROJECTS_DIR, slug, "project.json"), {});
      const job = makeJob({
        type: "render",
        slug,
        title: `Xuất MP4: ${meta.title || slug}`,
        payload: { slug, quality },
      });
      return sendJson(res, 202, { job: serializeJob(job) });
    }

    if (pathname.startsWith("/api/")) {
      return sendJson(res, 404, { error: "API không tồn tại hoặc đường dẫn không hợp lệ." });
    }

    // Download endpoint (`?dl=1`)
    const isDownload = parsed.searchParams.get("dl") === "1";

    // Static mounts for built-in voice previews & temporary trimmed upload refs
    if (pathname.startsWith("/voices/")) {
      const name = path.basename(pathname.slice("/voices/".length));
      const ext = path.extname(name).toLowerCase();
      if (ext !== ".wav" && ext !== ".txt") return sendJson(res, 403, { error: "Forbidden" });
      const target = assertInside(VOICES_DIR, path.join(VOICES_DIR, name));
      return serveFile(req, res, target, { download: isDownload });
    }
    if (pathname.startsWith("/tts-tmp/")) {
      const name = path.basename(pathname.slice("/tts-tmp/".length));
      if (path.extname(name).toLowerCase() !== ".wav") return sendJson(res, 403, { error: "Forbidden" });
      const target = assertInside(TTS_TMP_DIR, path.join(TTS_TMP_DIR, name));
      return serveFile(req, res, target, { download: isDownload });
    }

    // Static mounts shared with ExplainerStage preview
    if (pathname.startsWith("/node_modules/three/") || pathname.startsWith("/core/runtime/") || pathname.startsWith("/styles/") || pathname.startsWith("/projects/") || pathname.startsWith("/out/")) {
      const target = assertInside(REPO_ROOT, path.join(REPO_ROOT, pathname.slice(1)));
      return serveFile(req, res, target, { download: isDownload });
    }

    // Studio frontend static files
    const rel = pathname === "/" ? "index.html" : pathname.slice(1);
    const pubTarget = assertInside(PUBLIC_DIR, path.join(PUBLIC_DIR, rel));
    if (fs.existsSync(pubTarget) && !fs.statSync(pubTarget).isDirectory()) {
      return serveFile(req, res, pubTarget);
    }
    return serveFile(req, res, path.join(PUBLIC_DIR, "index.html"));
  } catch (err) {
    return sendJson(res, 500, { error: err.message || "Lỗi máy chủ." });
  }
});

let _omniHealth = { ok: false, dir: "", device: "Vulkan0", missing: [] };

async function boot() {
  const t0 = Date.now();
  purgeOldTtsTmp();
  loadPersistedJobs();
  console.log("Đang nạp trước thông tin AGY & kiểm tra OmniVoice...");
  _omniHealth = checkOmniVoiceHealth();
  const [models, usage] = await Promise.all([
    getModelsAsync({ force: true }),
    getAgyUsageAsync({ force: true }),
  ]);
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const buckets = (usage && usage.ok ? usage.groups.flatMap((g) => g.buckets || []) : [])
    .map((b) => `${b.window}: ${b.remainingPct}%`).join(" · ");

  server.listen(PORT, HOST, () => {
    console.log("=========================================================");
    console.log("  EXPLAINER VIDEO STUDIO (Giấy Cắt · Dạy Học)");
    console.log("=========================================================");
    console.log(`  Sẵn sàng sau    : ${elapsed}s (mở trình duyệt không bị khựng)`);
    console.log(`  Máy này (Local) : http://localhost:${PORT}`);
    const lans = getLanUrls();
    if (lans.length) {
      for (const u of lans) console.log(`  Cùng Wi-Fi/LAN  : ${u.url}  (${u.iface})`);
    } else {
      console.log("  Cùng Wi-Fi/LAN  : (chưa phát hiện IPv4 nội bộ)");
    }
    console.log(`  AGY CLI         : ${AGY_BIN} (${models.length} models${buckets ? ` | còn ${buckets}` : ""})`);
    if (_omniHealth.ok) {
      console.log(`  OmniVoice TTS   : Sẵn sàng (${_omniHealth.device} · nạp theo nhu cầu để tiết kiệm VRAM)`);
    } else {
      console.log(`  OmniVoice TTS   : CẢNH BÁO thiếu ${_omniHealth.missing.length} file:`);
      for (const m of _omniHealth.missing) console.log(`                    - ${m}`);
    }
    console.log(`  Python TTS/Mix  : ${PYTHON_BIN}`);
    console.log("  Nhấn Ctrl+C để dừng.");
    console.log("=========================================================");
  });
}

boot();
