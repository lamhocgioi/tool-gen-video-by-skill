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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(__dirname, "public");
const PROJECTS_DIR = path.join(REPO_ROOT, "projects");
const OUT_DIR = path.join(REPO_ROOT, "out");
const STYLES_DIR = path.join(REPO_ROOT, "styles");
const TTS_WORKER = path.join(__dirname, "tts-worker.py");
const MIX_MASTER = path.join(REPO_ROOT, "core", "audio", "mix_master.py");
const READCHECK = path.join(REPO_ROOT, "core", "render", "readcheck.mjs");
const RENDER_VIDEO = path.join(REPO_ROOT, "core", "render", "render-video.mjs");

const PORT = Number(process.env.STUDIO_PORT || process.env.PORT || 4321);
const HOST = process.env.STUDIO_HOST || "0.0.0.0";

fs.mkdirSync(PROJECTS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  ".srt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,60}$/;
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
  if (!fs.existsSync(path.join(PROJECTS_DIR, slug)) && !fs.existsSync(path.join(OUT_DIR, slug))) return slug;
  for (let i = 2; i < 999; i++) {
    const cand = `${slug.slice(0, 32)}-${i}`;
    if (!fs.existsSync(path.join(PROJECTS_DIR, cand)) && !fs.existsSync(path.join(OUT_DIR, cand))) return cand;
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
  const htmlPath = path.join(projDir, "index.html");
  const hasHtml = fs.existsSync(htmlPath);
  const mixPath = path.join(projDir, "mix.wav");
  const voicePath = path.join(projDir, "voice.wav");
  const hasMix = fs.existsSync(mixPath);
  const hasVoice = fs.existsSync(voicePath);
  const hasAudio = hasMix || hasVoice;
  const audioUrl = hasMix ? `/projects/${slug}/mix.wav` : hasVoice ? `/projects/${slug}/voice.wav` : null;

  let mp4File = null, posterFile = null, srtFile = null;
  if (hasOut) {
    for (const f of fs.readdirSync(outDir)) {
      if (f.endsWith(".mp4") && !mp4File) mp4File = f;
      else if (f.endsWith(".webp") && !posterFile) posterFile = f;
      else if (f.endsWith(".srt") && !srtFile) srtFile = f;
    }
  }

  let mtime = 0;
  for (const p of [htmlPath, mp4File ? path.join(outDir, mp4File) : null, hasProj ? projDir : outDir]) {
    if (p && fs.existsSync(p)) {
      try { mtime = Math.max(mtime, fs.statSync(p).mtimeMs); } catch {}
    }
  }

  const aspect = meta.aspect || (mp4File && /9x16/i.test(mp4File) ? "9:16" : detectAspectFromHtml(htmlPath));
  const title = meta.title || detectTitleFromHtml(htmlPath, slug);
  const duration = Number(meta.duration || (cap && cap.duration) || 0) || null;
  const versions = hasProj ? listVersions(slug) : [];
  const activeJob = Array.from(jobs.values()).find((j) => j.slug === slug && (j.status === "queued" || j.status === "running"));

  return {
    slug,
    title,
    style: meta.style || "giay-cat-day-hoc",
    aspect,
    duration,
    model: meta.model || null,
    voiceMode: meta.voiceMode || (hasAudio ? "doi-thoai" : "none"),
    bgm: meta.bgm || "editorial_pulse",
    preset: meta.preset || "tu-do",
    prompt: meta.prompt || "",
    hasHtml,
    hasAudio,
    audioUrl,
    hasMp4: !!mp4File,
    hasPoster: !!posterFile,
    hasSrt: !!srtFile,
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
    stats: meta.stats || null,
    captions: cap,
  };
}

function listProjects() {
  const slugs = new Set();
  for (const dir of [PROJECTS_DIR, OUT_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory() && SLUG_RE.test(e.name)) slugs.add(e.name);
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
  if (type === "create") {
    return [
      { id: "agy", label: "AGY dựng kịch bản & HTML" },
      { id: "tts", label: "Tạo giọng đọc TTS" },
      { id: "mix", label: "Trộn nhạc nền & SFX" },
      { id: "qa", label: "Kiểm tra bố cục (QA)" },
    ];
  }
  if (type === "edit") {
    return [
      { id: "backup", label: "Sao lưu bản cũ" },
      { id: "agy", label: "AGY chỉnh sửa HTML" },
      { id: "tts", label: "Cập nhật giọng đọc TTS" },
      { id: "mix", label: "Trộn lại nhạc & SFX" },
      { id: "qa", label: "Kiểm tra bố cục (QA)" },
    ];
  }
  return [{ id: "render", label: "Ghi khung hình & nén MP4" }];
}

function initJobStages(job) {
  job.stages = makeStageDefs(job.type).map((s) => ({
    id: s.id,
    label: s.label,
    status: "pending", // pending | running | done | skipped | error | cancelled
    startedAt: null,
    endedAt: null,
    durationMs: 0,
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
  job.updatedAt = s.startedAt;
}

function endStage(job, id, status = "done") {
  const s = (job.stages || []).find((x) => x.id === id);
  if (!s) return;
  if (s._startMs > 0) s.durationMs = Math.max(0, Date.now() - s._startMs);
  s._startMs = 0;
  s.status = status;
  s.endedAt = new Date().toISOString();
  job.updatedAt = s.endedAt;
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
  }));
}

function makeJob({ type, slug, title, payload }) {
  const id = `job-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const job = {
    id,
    type, // 'create' | 'edit' | 'render'
    slug,
    title: title || slug,
    status: "queued", // 'queued' | 'running' | 'done' | 'error' | 'cancelled'
    step: "Đang xếp hàng chờ xử lý...",
    progress: 5,
    logs: [],
    error: null,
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
  initJobStages(job);
  jobs.set(id, job);
  queue.push(id);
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
  if (runningJobId === id) {
    runningJobId = null;
    processQueue();
  }
  return job;
}

function pushLog(job, line) {
  const clean = String(line || "").trim();
  if (!clean) return;
  job.logs.push(clean.slice(0, 400));
  if (job.logs.length > 300) job.logs.splice(0, job.logs.length - 300);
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
    error: job.error,
    result: job.result,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
    totalDurationMs: liveTotalMs,
    stages: serializeStages(job.stages),
    usage: job.usage || null,
    quotaAfter: job.quotaAfter || null,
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
  const textBuffers = new Map();
  const seenSteps = new Set();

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
                pushLog(job, `[AGY] Phản hồi: ${snippet}${full.length > 200 ? "…" : ""}`);
              } else if (su.duration_seconds) {
                pushLog(job, `[AGY] Bước ${sIdx} xong (${Number(su.duration_seconds).toFixed(1)}s)`);
              }
            }
          } else {
            // Tool call or internal step (write_to_file, replace_file_content, view_file, run_command, ...)
            const toolDetail = su.tool_name || su.name || stepType;
            const targetHint = (su.args && (su.args.Path || su.args.path || su.args.TargetFile || su.args.CommandLine)) || su.summary || "";
            if (su.state === "ACTIVE" && !seenSteps.has(stepKey)) {
              seenSteps.add(stepKey);
              const shortHint = targetHint ? ` → ${String(targetHint).slice(0, 90)}` : "";
              pushLog(job, `[AGY] Gọi công cụ: ${toolDetail}${shortHint}`);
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
          if (lastAssistantText) {
            pushLog(job, `[AGY] Tóm tắt: ${lastAssistantText.replace(/\s+/g, " ").slice(0, 220)}`);
          }
        } else if (typeof ev.result === "string" && ev.result.trim()) {
          lastAssistantText = ev.result;
          pushLog(job, `[AGY] ${ev.result.slice(0, 180)}`);
        } else if (evKind) {
          pushLog(job, `[AGY] ${evKind}`);
        }
      } catch {
        pushLog(job, `[AGY] ${ln.slice(0, 200)}`);
      }
    },
  }).then((res) => ({ ...res, conversationId: foundConvId, lastText: lastAssistantText, usage: capturedUsage }));
}

function buildCreatePrompt(slug, cfg) {
  const isPortrait = cfg.aspect === "9:16";
  const W = isPortrait ? 1080 : 1920;
  const H = isPortrait ? 1920 : 1080;
  const durLine = cfg.durationMode === "auto"
    ? "Tự quyết định thời lượng hợp lý theo kịch bản (thường 15s–45s, tối đa 60s)."
    : `Thời lượng mục tiêu chính xác khoảng ${cfg.duration} giây.`;
  const voiceInfo = cfg.voiceMode === "none"
    ? "Người dùng chọn KHÔNG có giọng đọc (chỉ hình ảnh, chữ trên màn hình và nhạc nền/SFX). Đặt `cues: []` trong captions.json."
    : cfg.voiceMode === "nam"
      ? "Chế độ giọng đọc: 1 giọng Nam (OmniVoice local, `speaker: \"nam\"`). Viết lời thoại tự nhiên, ngắn gọn."
      : cfg.voiceMode === "nu"
        ? "Chế độ giọng đọc: 1 giọng Nữ (OmniVoice local, `speaker: \"nu\"`). Viết lời thoại tự nhiên, ngắn gọn."
        : "Chế độ giọng đọc: Hội thoại 2 nhân vật (OmniVoice local, `speaker: \"nam\"` cho bạn nam/thầy, `speaker: \"nu\"` cho bạn nữ/cô). Viết đối thoại sinh động, ngắn gọn.";

  const presetMap = {
    "cau-do": "Ưu tiên bố cục câu đố trắc nghiệm (`Scenes.cauDo` nếu khung ngang 16:9, hoặc thiết kế dọc tương đương).",
    "tinh-huong": "Ưu tiên bố cục tình huống 2 nhân vật trò chuyện (`Scenes.tinhHuong` nếu 16:9, hoặc dọc tương đương).",
    "dem-nhanh": "Ưu tiên bố cục đếm nhanh / phép tính trực quan (`Scenes.demNhanh`).",
    "dung-sai": "Ưu tiên bố cục Đúng / Sai có đếm ngược (`Scenes.dungSai`).",
    "van-dong": "Ưu tiên bố cục vận động đầu giờ (`Scenes.vanDong`).",
    "tu-do": "Chọn bố cục phù hợp nhất với nội dung kịch bản.",
  };

  return `Bạn là đạo diễn & lập trình viên motion-graphics của repo Explainer Video tại ${REPO_ROOT}.
Hãy TẠO MỚI một dự án video hoàn chỉnh tại thư mục \`projects/${slug}/\` với style \`${cfg.style}\`.

THÔNG TIN NGƯỜI DÙNG CHỌN:
- Chế độ nội dung: ${cfg.inputMode === "script" ? "Dựng đúng theo kịch bản người dùng cung cấp" : "Từ ý tưởng ngắn, hãy sáng tạo kịch bản hoàn chỉnh, logic, sinh động"}
- Nội dung đầu vào:
"""
${cfg.prompt}
"""
- Kiểu khung hình: ${cfg.aspect} (${W}x${H})
- Thời lượng: ${durLine}
- Mẫu cảnh gợi ý: ${presetMap[cfg.preset] || presetMap["tu-do"]}
- Giọng đọc: ${voiceInfo}
- Phụ đề cuối màn hình: ${cfg.subtitles ? "BẬT thanh phụ đề tiếng Việt sạch đẹp ở vùng an toàn đáy." : "KHÔNG vẽ thanh phụ đề dưới đáy (vẫn giữ bong bóng thoại/chữ chính nếu cần)."}
- Nhạc nền: ${cfg.bgm}

QUY TRÌNH BẮT BUỘC (KHÔNG chạy render MP4, KHÔNG chạy TTS, KHÔNG chạy mix_master — backend sẽ tự chạy sau khi bạn tạo file!):
1. Đọc \`styles/${cfg.style}/items/DANH-MUC.md\` (KHÔNG đọc toàn bộ item.js). Nếu cần xem mẫu tích hợp thực tế với stage.js + 9:16, xem nhanh \`projects/san-truong-15s/index.html\`.
2. Tạo 3 file sau trong \`projects/${slug}/\`:
   - \`index.html\`: dùng \`<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>\`, nạp \`/styles/${cfg.style}/items/item.js\`${!isPortrait ? ` và \`/styles/${cfg.style}/items/scenes.js\`` : ""}, import \`ExplainerStage\` từ \`/core/runtime/stage.js\`, \`lerp, smoothstep, createRng\` từ \`/core/runtime/motion.js\`.
   - \`captions.json\`: JSON chuẩn UTF-8:
     \`{ "title": "...", "targetDuration": <số giây>, "duration": <số giây>, "cues": [{ "speaker": "nam"|"nu", "text": "câu đọc ngắn gọn tiếng Việt", "bubble": "câu hiển thị có \\n cân dòng", "gap": 0.38, "start": <ước lượng>, "end": <ước lượng> }] }\`
   - \`events.json\`: mảng SFX chuẩn: \`[{ "t": 0.4, "sfx": "whoosh", "gain": 0.45 }, ...]\` (dùng các cue hợp lệ: paper_flip, marker, whoosh, pop, click, keystroke, riser, sub_drop, chime, radar_ping, data_tick, glitch, shutter, stamp).
3. QUY CHUẨN CHẤT LƯỢNG BẮT BUỘC:
   - Hàm vẽ thuần theo \`t\` (tuyệt đối KHÔNG dùng \`Math.random\`, \`Date.now\`, \`setTimeout\`).
   - Phối màu giấy cắt TED-Ed, dùng \`Items.kit.washBackdrop\`, \`drawSoftCloud\`, \`drawBreeze\`, \`drawScallopedCrown\`, \`drawWoodGrain\` để nền có chiều sâu màu nước, KHÔNG viền đen dày lên nền/mây/tường.
   - **KHÔNG vẽ bong bóng thoại (\`bongBongThoai\`) hay bong bóng suy nghĩ (\`bongBongSuyNghi\`) cho lời thoại**: giữ khung hình sạch, thoáng, nghệ thuật. Lời thoại chỉ hiển thị ở thanh phụ đề (subtitle) bên dưới cùng!
   - **Chuẩn thanh phụ đề không bao giờ tràn/đè chữ**: tính động chiều cao \`const boxH = 88 + lines.length * lh;\`, đặt \`boxBottom = H - (isPortrait ? 88 : 48);\`, \`boxY = boxBottom - boxH;\`, nhãn tên người nói đặt trên đỉnh trong hộp \`boxY + 18\` (cao \`38px\`), và dòng chữ đầu tiên bắt đầu ở \`boxY + 76 + lh * 0.42\` (cách nhãn tối thiểu \`20px\`).
   - **Tính hợp lý vật lý & giải phẫu nhân vật (CỰC KỲ QUAN TRỌNG)**:
     - Mọi hành động ngồi (\`ngoi\`, \`goPhim\`) PHẢI có ghế ngồi ngay dưới hông nhân vật và bàn/bàn phím ngay trước tầm tay (ưu tiên gọi sẵn \`Items.hsNgoiMay(x, y, { s, gioiTinh, noiDung, bieuCam, noi })\` khi cần cảnh học sinh ngồi gõ máy tính!). Tuyệt đối KHÔNG để nhân vật ngồi lơ lửng giữa không khí hay gõ vào khoảng trống dưới gầm bàn.
     - Không vẽ các ngón tay rời rạc trôi lơ lửng trên bàn phím. Nếu cần minh hoạ bàn phím/phím F-J, vẽ dạng khung thẻ minh hoạ gọn gàng ở phía trên không đè lên nhân vật.
     - Giữ \`bongDen\` (bóng đèn ý tưởng) ngay cạnh đầu nhân vật đang nghĩ, \`phaoGiay\` ở khoảng trần/trời trống (không đè bảng ghim, cửa sổ hay cờ).
   - Chữ tiếng Việt dùng font \`Inter, "Segoe UI", Arial, sans-serif\` hoặc \`Cambria, "Palatino Linotype", serif\` (TUYỆT ĐỐI KHÔNG dùng \`Georgia\`). Ngắt dòng cân đối, không để 1 từ lẻ loi rớt xuống dòng.
   - Nói tới vật gì (táo, sách, đồng hồ, ghế đá...) PHẢI hiện vật đó đúng cảnh.
   - Giữ \`Items.kit.applyPaperGrain(c, W, H, 0.36, 0.14)\` MỘT LẦN ngoài \`st.useCamera(...)\` (truyền \`vanGiay: false\` nếu dùng \`Scenes.*\`).
   - Chuyển động mượt (đi bộ, chỉ tay, vẫy tay, reo mừng, camera pan/zoom nhẹ, lá/mây trôi). Không để khung hình tĩnh.
   - Đăng ký chữ/nhãn chính bằng \`st.drawText\` / \`st.drawChip\` trong vùng an toàn để \`readcheck.mjs\` kiểm tra.
   - Để backend tự sync timestamp thật của TTS một cách chắc chắn, hãy bọc block CUES bằng đúng comment marker:
     \`/*STUDIO_CUES_START*/\` ... \`const CUES = [...]; const DUR = ...;\` ... \`/*STUDIO_CUES_END*/\`
4. Sau khi ghi xong 3 file, trả lời ngắn gọn 2–3 dòng tiếng Việt gồm tiêu đề và tóm tắt các cảnh đã tạo.`;
}

function buildEditPrompt(slug, promptText, meta, hasConv) {
  const intro = hasConv
    ? `Tiếp tục chỉnh sửa dự án \`projects/${slug}/\` theo yêu cầu mới của người dùng:`
    : `Bạn đang chỉnh sửa MỘT DỰ ÁN VIDEO CÓ SẴN tại \`${REPO_ROOT}/projects/${slug}/\`. Hãy đọc \`projects/${slug}/index.html\`, \`projects/${slug}/captions.json\` (nếu có), và \`styles/${meta.style || "giay-cat-day-hoc"}/items/DANH-MUC.md\` trước khi sửa.`;
  return `${intro}

YÊU CẦU CHỈNH SỬA CỦA NGƯỜI DÙNG:
"""
${promptText}
"""

QUY TẮC BẮT BUỘC:
- CHỈ sửa các file bên trong \`projects/${slug}/\` (\`index.html\`, \`captions.json\`, \`events.json\`). Không đụng vào file khác trong repo.
- Không chạy render MP4, không chạy TTS, không chạy mix_master — backend sẽ tự làm sau.
- Giữ nguyên chất lượng TED-Ed editorial paper-cut, font tiếng Việt an toàn (không dùng Georgia), hàm thuần theo \`t\` (không Math.random/Date.now), \`applyPaperGrain\` đặt ngoài \`st.useCamera\`.
- Không dùng \`bongBongThoai\` / \`bongBongSuyNghi\` cho lời thoại (chỉ dùng thanh subtitle dưới đáy, chiều cao động \`boxH = 88 + lines.length * lh\`, nhãn tên không đè chữ).
- Đảm bảo vật lý hợp lý: nếu nhân vật ngồi hoặc gõ phím (\`ngoi\`/\`goPhim\`) phải có ghế và bàn đúng tầm tay (ưu tiên \`Items.hsNgoiMay\`), không để nhân vật ngồi lơ lửng hay gõ vào khoảng trống.
- Nếu người dùng có sửa lời thoại / thêm hoặc bớt cảnh có thoại, hãy cập nhật CẢ \`captions.json\` (giữ đúng format \`{ title, targetDuration, duration, cues: [{ speaker, text, bubble, gap, start, end }] }\`) lẫn \`CUES\` trong \`index.html\`.
- Nếu người dùng CHỈ sửa hình/màu/bố cục/bối cảnh/chữ trên bảng/hành động nhân vật, hãy GIỮ NGUYÊN \`captions.json\` (không đổi \`text\` từng câu) để backend tái dùng file giọng đọc cũ cho nhanh!
- Trả lời ngắn gọn 2 dòng tiếng Việt: đã sửa gì, và có thay đổi lời thoại hay không.`;
}

function syncCuesIntoHtml(htmlPath, capData) {
  if (!fs.existsSync(htmlPath) || !capData || !Array.isArray(capData.cues)) return false;
  let html = fs.readFileSync(htmlPath, "utf8");
  const startMark = "/*STUDIO_CUES_START*/";
  const endMark = "/*STUDIO_CUES_END*/";
  const cuesJs = JSON.stringify(capData.cues.map((c) => ({
    speaker: c.speaker || "nam",
    start: c.start,
    end: c.end,
    bubble: c.bubble || c.text,
    caption: c.text,
    text: c.text,
  })), null, 2);
  const durVal = Number(capData.duration || 15);
  let replaced = false;
  if (html.includes(startMark) && html.includes(endMark)) {
    const re = /\/\*STUDIO_CUES_START\*\/[\s\S]*?\/\*STUDIO_CUES_END\*\//;
    html = html.replace(re, `${startMark}\nconst CUES = ${cuesJs};\nconst DUR = ${durVal};\n${endMark}`);
    replaced = true;
  } else if (/const\s+CUES\s*=\s*\[[\s\S]*?\];/.test(html)) {
    html = html.replace(/const\s+CUES\s*=\s*\[[\s\S]*?\];/, `const CUES = ${cuesJs};`);
    html = html.replace(/const\s+DUR\s*=\s*[0-9.]+\s*;/, `const DUR = ${durVal};`);
    replaced = true;
  }
  if (replaced) fs.writeFileSync(htmlPath, html, "utf8");
  return replaced;
}

function hashCaptionsText(capData) {
  if (!capData || !Array.isArray(capData.cues)) return "";
  return crypto
    .createHash("sha1")
    .update(JSON.stringify(capData.cues.map((c) => [c.speaker || "", c.text || ""])))
    .digest("hex");
}

async function runAudioPipeline(projDir, outDir, { voiceMode, bgm, minDuration, job }) {
  const capPath = path.join(projDir, "captions.json");
  const capData = readJsonSafe(capPath, null);
  let finalDur = Number(minDuration || (capData && (capData.duration || capData.targetDuration)) || 15);
  const hasCues = !!(capData && Array.isArray(capData.cues) && capData.cues.some((c) => String(c.text || "").trim()));

  let voiceWav = null;
  if (voiceMode !== "none" && hasCues) {
    startStage(job, "tts");
    setStep(job, "Đang tạo giọng đọc tiếng Việt (OmniVoice GGUF Q8 + Vulkan)...", 68);
    const args = [TTS_WORKER, "--project-dir", projDir, "--out-dir", outDir, "--voice-mode", voiceMode];
    if (minDuration) args.push("--min-duration", String(minDuration));
    const r = await runCommand(PYTHON_BIN, args, {
      onChild: (ch) => { job._child = ch; },
      onLine: (ln) => pushLog(job, `[TTS] ${ln}`),
      timeoutMs: 300 * 1000,
    });
    if (job.cancelled) { endStage(job, "tts", "cancelled"); throw new Error("CANCELLED"); }
    if (r.code !== 0) {
      endStage(job, "tts", "error");
      const errDetail = (r.stderr || r.stdout || "").trim().slice(-400);
      throw new Error(`Tạo giọng đọc OmniVoice thất bại: ${errDetail || "Kiểm tra OMNIVOICE_DIR và Vulkan/CPU trong .env."}`);
    } else {
      endStage(job, "tts", "done");
      const updated = readJsonSafe(capPath, null);
      if (updated) {
        finalDur = Number(updated.duration || finalDur);
        voiceWav = path.join(projDir, "voice.wav");
        syncCuesIntoHtml(path.join(projDir, "index.html"), updated);
      }
    }
  } else {
    endStage(job, "tts", "skipped");
  }

  // Mix SFX + BGM (+ voice if available) at -14 LUFS
  startStage(job, "mix");
  setStep(job, "Đang trộn nhạc nền & hiệu ứng âm thanh...", 80);
  const eventsPath = path.join(projDir, "events.json");
  if (!fs.existsSync(eventsPath)) writeJson(eventsPath, []);
  const mixWav = path.join(projDir, "mix.wav");
  const mixArgs = [
    MIX_MASTER,
    "--duration", String(finalDur),
    "--bgm", bgm || "editorial_pulse",
    "--events-json", eventsPath,
    "--out", mixWav,
  ];
  if (voiceWav && fs.existsSync(voiceWav)) mixArgs.push("--voice", voiceWav);
  const mr = await runCommand(PYTHON_BIN, mixArgs, {
    onChild: (ch) => { job._child = ch; },
    onLine: (ln) => pushLog(job, `[Mix] ${ln}`),
    timeoutMs: 90 * 1000,
  });
  if (job.cancelled) { endStage(job, "mix", "cancelled"); throw new Error("CANCELLED"); }
  if (mr.code !== 0) {
    endStage(job, "mix", "error");
    pushLog(job, "Cảnh báo: Trộn âm thanh gặp lỗi nhẹ.");
  } else {
    endStage(job, "mix", "done");
  }

  return { duration: finalDur, hasVoice: !!(voiceWav && fs.existsSync(voiceWav)) };
}

async function runReadcheckSafe(htmlRelPath, aspect, job) {
  startStage(job, "qa");
  setStep(job, "Đang tự kiểm tra chữ & bố cục (readcheck)...", 90);
  const r = await runCommand(process.execPath, [READCHECK, htmlRelPath, "--aspect", aspect], {
    onChild: (ch) => { job._child = ch; },
    onLine: (ln) => pushLog(job, `[QA] ${ln}`),
    timeoutMs: 90 * 1000,
  });
  if (job.cancelled) { endStage(job, "qa", "cancelled"); throw new Error("CANCELLED"); }
  endStage(job, "qa", r.code === 0 ? "done" : "error");
  try {
    const parsed = JSON.parse(r.stdout.trim());
    return parsed;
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

async function executeJob(job) {
  job.status = "running";
  job._startMs = Date.now();
  job.startedAt = new Date(job._startMs).toISOString();
  job.updatedAt = job.startedAt;
  runningJobId = job.id;
  try {
    if (job.type === "create") {
      const cfg = job.payload;
      const slug = job.slug;
      const projDir = path.join(PROJECTS_DIR, slug);
      const outDir = path.join(OUT_DIR, slug);
      fs.mkdirSync(projDir, { recursive: true });
      fs.mkdirSync(outDir, { recursive: true });

      const meta = {
        slug,
        title: cfg.title || cfg.prompt.slice(0, 48).trim(),
        style: cfg.style,
        aspect: cfg.aspect,
        duration: cfg.durationMode === "auto" ? null : Number(cfg.duration),
        model: cfg.model,
        voiceMode: cfg.voiceMode,
        bgm: cfg.bgm,
        preset: cfg.preset,
        subtitles: !!cfg.subtitles,
        prompt: cfg.prompt,
        inputMode: cfg.inputMode,
        conversationId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      writeJson(path.join(projDir, "project.json"), meta);

      startStage(job, "agy");
      setStep(job, "AGY đang viết kịch bản & dựng file HTML...", 16);
      const agyRes = await runAgyPrompt(buildCreatePrompt(slug, cfg), { model: cfg.model, job });
      if (job.cancelled) { endStage(job, "agy", "cancelled"); throw new Error("CANCELLED"); }
      if (agyRes.usage) job.usage = agyRes.usage;
      if (agyRes.conversationId) meta.conversationId = agyRes.conversationId;
      if (!fs.existsSync(path.join(projDir, "index.html"))) {
        endStage(job, "agy", "error");
        throw new Error("AGY chưa tạo được file index.html. Vui lòng xem log chi tiết và thử lại.");
      }
      endStage(job, "agy", "done");

      const audioRes = await runAudioPipeline(projDir, outDir, {
        voiceMode: cfg.voiceMode,
        bgm: cfg.bgm,
        minDuration: cfg.durationMode === "auto" ? 0 : Number(cfg.duration || 0),
        job,
      });
      meta.duration = audioRes.duration;
      meta.title = detectTitleFromHtml(path.join(projDir, "index.html"), meta.title);

      const qa = await runReadcheckSafe(`projects/${slug}/index.html`, cfg.aspect, job);
      job.quotaAfter = await getAgyUsageAsync({ force: true });
      finalizeJobTiming(job);
      meta.stats = {
        totalDurationMs: job.totalDurationMs,
        stages: serializeStages(job.stages),
        usage: job.usage,
        quotaAfter: job.quotaAfter,
        updatedAt: job.endedAt,
      };
      meta.updatedAt = job.endedAt;
      writeJson(path.join(projDir, "project.json"), meta);

      setStep(job, "Hoàn tất! Đã sẵn sàng xem trước HTML.", 100);
      job.status = "done";
      job.result = { project: inspectProject(slug), qa, aiSummary: agyRes.lastText };
    } else if (job.type === "edit") {
      const { slug, prompt, model } = job.payload;
      const projDir = path.join(PROJECTS_DIR, slug);
      const outDir = path.join(OUT_DIR, slug);
      if (!fs.existsSync(path.join(projDir, "index.html"))) {
        throw new Error("Project này không có file index.html để chỉnh sửa.");
      }
      const meta = readJsonSafe(path.join(projDir, "project.json"), {
        slug,
        title: detectTitleFromHtml(path.join(projDir, "index.html"), slug),
        style: "giay-cat-day-hoc",
        aspect: detectAspectFromHtml(path.join(projDir, "index.html")),
        voiceMode: fs.existsSync(path.join(projDir, "voice.wav")) ? "doi-thoai" : "none",
        bgm: "editorial_pulse",
      });

      startStage(job, "backup");
      setStep(job, "Đang sao lưu bản trước (để có thể Undo)...", 10);
      const snapId = snapshotProject(slug, prompt.slice(0, 80));
      const beforeCapHash = hashCaptionsText(readJsonSafe(path.join(projDir, "captions.json"), null));
      endStage(job, "backup", "done");

      startStage(job, "agy");
      setStep(job, "AGY đang chỉnh sửa video theo yêu cầu...", 24);
      const useConv = meta.conversationId || null;
      const agyRes = await runAgyPrompt(buildEditPrompt(slug, prompt, meta, !!useConv), {
        model: model || meta.model || "gemini-helium-medium",
        conversationId: useConv,
        job,
      });
      if (job.cancelled) { endStage(job, "agy", "cancelled"); throw new Error("CANCELLED"); }
      if (agyRes.usage) job.usage = agyRes.usage;
      if (agyRes.conversationId) meta.conversationId = agyRes.conversationId;
      endStage(job, "agy", "done");

      const afterCap = readJsonSafe(path.join(projDir, "captions.json"), null);
      const afterCapHash = hashCaptionsText(afterCap);
      const cuesChanged = beforeCapHash !== afterCapHash;
      pushLog(job, cuesChanged ? "Lời thoại đã đổi -> tạo lại TTS cho câu mới (cache giữ câu cũ)." : "Lời thoại giữ nguyên -> bỏ qua tạo lại TTS.");

      if (cuesChanged && meta.voiceMode !== "none") {
        const audioRes = await runAudioPipeline(projDir, outDir, {
          voiceMode: meta.voiceMode || "doi-thoai",
          bgm: meta.bgm || "editorial_pulse",
          minDuration: 0,
          job,
        });
        meta.duration = audioRes.duration;
      } else {
        endStage(job, "tts", "skipped");
        endStage(job, "mix", "skipped");
      }

      meta.title = detectTitleFromHtml(path.join(projDir, "index.html"), meta.title);
      const qa = await runReadcheckSafe(`projects/${slug}/index.html`, meta.aspect || "16:9", job);
      job.quotaAfter = await getAgyUsageAsync({ force: true });
      finalizeJobTiming(job);
      const prevTokens = (meta.stats && meta.stats.usage && meta.stats.usage.totalTokens) || 0;
      const cumTokens = ((meta.stats && meta.stats.cumulativeTokens) || prevTokens) + ((job.usage && job.usage.totalTokens) || 0);
      meta.stats = {
        ...(meta.stats || {}),
        totalDurationMs: job.totalDurationMs,
        stages: serializeStages(job.stages),
        usage: job.usage || (meta.stats && meta.stats.usage) || null,
        cumulativeTokens: cumTokens,
        quotaAfter: job.quotaAfter,
        updatedAt: job.endedAt,
      };
      meta.updatedAt = job.endedAt;
      writeJson(path.join(projDir, "project.json"), meta);

      setStep(job, "Chỉnh sửa xong! Xem trước bản mới bên dưới.", 100);
      job.status = "done";
      job.result = { project: inspectProject(slug), qa, snapId, cuesChanged, aiSummary: agyRes.lastText };
    } else if (job.type === "render") {
      const { slug, quality } = job.payload;
      const projDir = path.join(PROJECTS_DIR, slug);
      const outDir = path.join(OUT_DIR, slug);
      const htmlPath = path.join(projDir, "index.html");
      if (!fs.existsSync(htmlPath)) throw new Error("Không tìm thấy file index.html để xuất MP4.");
      fs.mkdirSync(outDir, { recursive: true });

      const meta = readJsonSafe(path.join(projDir, "project.json"), {});
      const aspect = meta.aspect || detectAspectFromHtml(htmlPath);
      const aspectTag = aspect.replace(":", "x");
      const outMp4 = path.join(outDir, `${slug}-${aspectTag}.mp4`);
      const outPoster = path.join(outDir, `${slug}-poster.webp`);
      const fps = quality === "720p" ? "24" : "30";
      const scale = quality === "720p" ? "0.6667" : "1";
      const mixWav = path.join(projDir, "mix.wav");
      const voiceWav = path.join(projDir, "voice.wav");

      startStage(job, "render");
      setStep(job, `Đang xuất video MP4 (${quality === "720p" ? "720p · 24fps" : "1080p · 30fps"})...`, 20);
      const args = [
        RENDER_VIDEO,
        `projects/${slug}/index.html`,
        "--aspect", aspect,
        "--fps", fps,
        "--scale", scale,
        "--out", outMp4,
        "--poster", outPoster,
      ];
      if (meta.duration) args.push("--duration", String(meta.duration));
      if (fs.existsSync(mixWav)) args.push("--audio", mixWav);
      else if (fs.existsSync(voiceWav)) args.push("--audio", voiceWav);

      const rr = await runCommand(process.execPath, args, {
        onChild: (ch) => { job._child = ch; },
        onLine: (ln) => {
          pushLog(job, `[Render] ${ln}`);
          if (/frame|captur/i.test(ln)) setStep(job, "Đang ghi khung hình & nén MP4...", Math.min(92, job.progress + 3));
        },
        timeoutMs: 12 * 60 * 1000,
      });
      if (job.cancelled) { endStage(job, "render", "cancelled"); throw new Error("CANCELLED"); }
      if (rr.code !== 0 || !fs.existsSync(outMp4)) {
        endStage(job, "render", "error");
        throw new Error("Xuất MP4 thất bại. Xem log để biết chi tiết.");
      }
      endStage(job, "render", "done");

      finalizeJobTiming(job);
      meta.stats = {
        ...(meta.stats || {}),
        lastRenderMs: job.totalDurationMs,
        updatedAt: job.endedAt,
      };
      meta.updatedAt = job.endedAt;
      writeJson(path.join(projDir, "project.json"), meta);
      setStep(job, "Xuất MP4 hoàn tất! Sẵn sàng tải xuống.", 100);
      job.status = "done";
      job.result = { project: inspectProject(slug) };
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
      job.step = `Lỗi: ${job.error}`;
      pushLog(job, `ERROR: ${job.error}`);
    }
    finalizeJobTiming(job);
  } finally {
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
  if (ext === ".html" || ext === ".json" || ext === ".js") {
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
      });
    }

    if (pathname === "/api/projects" && method === "GET") {
      return sendJson(res, 200, { projects: listProjects() });
    }

    const projMatch = pathname.match(/^\/api\/projects\/([a-z0-9-]+)$/);
    if (projMatch && method === "GET") {
      const p = inspectProject(projMatch[1]);
      if (!p) return sendJson(res, 404, { error: "Không tìm thấy project." });
      return sendJson(res, 200, { project: p });
    }

    if (projMatch && method === "DELETE") {
      const slug = projMatch[1];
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
      const list = Array.from(jobs.values())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20)
        .map(serializeJob);
      return sendJson(res, 200, { jobs: list, queueLength: queue.length, runningJobId });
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
      if (prompt.length < 5) return sendJson(res, 400, { error: "Hãy nhập ý tưởng hoặc kịch bản ít nhất 5 ký tự." });
      const title = String(body.title || "").trim() || prompt.slice(0, 48).trim();
      const slug = ensureUniqueSlug(body.slug || title);
      const cfg = {
        title,
        prompt,
        inputMode: body.inputMode === "script" ? "script" : "idea",
        style: getStyles().some((s) => s.id === body.style) ? body.style : "giay-cat-day-hoc",
        aspect: body.aspect === "9:16" ? "9:16" : "16:9",
        durationMode: body.durationMode === "fixed" ? "fixed" : "auto",
        duration: Math.max(8, Math.min(120, Number(body.duration) || 30)),
        model: String(body.model || "gemini-helium-medium"),
        voiceMode: ["doi-thoai", "nam", "nu", "none"].includes(body.voiceMode) ? body.voiceMode : "doi-thoai",
        bgm: ["editorial_pulse", "minimal_pad", "none"].includes(body.bgm) ? body.bgm : "editorial_pulse",
        preset: String(body.preset || "tu-do"),
        subtitles: body.subtitles !== false,
      };
      const job = makeJob({ type: "create", slug, title, payload: cfg });
      return sendJson(res, 202, { job: serializeJob(job) });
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
      const job = makeJob({
        type: "edit",
        slug,
        title: `Sửa: ${meta.title || slug}`,
        payload: { slug, prompt, model: body.model || meta.model || "gemini-helium-medium" },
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
