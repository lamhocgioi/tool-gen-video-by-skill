/**
 * studio/pipeline.mjs
 * Shared validation, timing calculation (`thoi-gian.json`), HTML timing injection,
 * voice WAV re-alignment to `thoi-gian.json`, and multi-shot QA sheet capture helpers.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const VALID_ANGLES = new Set([
  "toan", "trung", "can-mat", "can-do-vat",
  "can-nua-nguoi", "can-hai-nguoi", "qua-vai", "can-tay", "tu-tren-xuong", "sat-dat",
]);
const VALID_VIDEO_TYPES = new Set(["khoi-dong", "ke-chuyen"]);
const VALID_SPEAKERS = new Set(["nam", "nu"]);
const VALID_ASPECTS = new Set(["16:9", "9:16"]);

function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function round3(n) { return Math.round((Number(n) || 0) * 1000) / 1000; }

export function fmtSrtTime(sec) {
  const ms = Math.max(0, Math.round((Number(sec) || 0) * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

export function validateKichBan(kb, { voiceMode = "doi-thoai" } = {}) {
  const errors = [];
  if (!kb || typeof kb !== "object" || Array.isArray(kb)) {
    return { ok: false, errors: ["kich-ban.json phải là một object JSON."] };
  }
  if (!String(kb.ten || "").trim()) errors.push("Thiếu trường `ten` (tên video).");
  if (!VALID_VIDEO_TYPES.has(kb.loaiVideo)) {
    errors.push("`loaiVideo` phải là `khoi-dong` hoặc `ke-chuyen`.");
  }
  if (!VALID_ASPECTS.has(kb.khungHinh)) {
    errors.push("`khungHinh` phải là `16:9` hoặc `9:16`.");
  }
  const dur = Number(kb.thoiLuongMucTieu);
  if (!Number.isFinite(dur) || dur < 8 || dur > 120) {
    errors.push("`thoiLuongMucTieu` phải là số từ 8 đến 120 giây.");
  }
  if (!Array.isArray(kb.loiThoai)) {
    errors.push("Thiếu mảng `loiThoai`.");
  }
  if (!Array.isArray(kb.cuMay) || kb.cuMay.length < 2) {
    errors.push("`cuMay` phải là mảng có ít nhất 2 cú máy.");
  }

  const cueIds = new Set();
  const usedCueIds = new Set();
  if (Array.isArray(kb.loiThoai)) {
    kb.loiThoai.forEach((c, i) => {
      if (!c || typeof c !== "object") {
        errors.push(`loiThoai[${i}] không hợp lệ.`);
        return;
      }
      const ma = String(c.ma || "").trim();
      if (!ma) errors.push(`loiThoai[${i}] thiếu mã \`ma\`.`);
      else if (cueIds.has(ma)) errors.push(`Mã câu thoại bị trùng: \`${ma}\`.`);
      else cueIds.add(ma);

      if (!VALID_SPEAKERS.has(c.nguoiNoi)) {
        errors.push(`loiThoai[${i}] (\`${ma}\`): \`nguoiNoi\` phải là \`nam\` hoặc \`nu\`.`);
      }
      if (!String(c.noiDung || "").trim()) {
        errors.push(`loiThoai[${i}] (\`${ma}\`): thiếu \`noiDung\`.`);
      }
    });
  }
  if (voiceMode !== "none" && Array.isArray(kb.loiThoai) && kb.loiThoai.length === 0) {
    errors.push("Video có bật giọng đọc nên `loiThoai` không được rỗng.");
  }

  const shotIds = new Set();
  if (Array.isArray(kb.cuMay)) {
    let prevAngle = null;
    let canMatCount = 0;
    kb.cuMay.forEach((m, i) => {
      if (!m || typeof m !== "object") {
        errors.push(`cuMay[${i}] không hợp lệ.`);
        return;
      }
      const ma = String(m.ma || "").trim();
      if (!ma) errors.push(`cuMay[${i}] thiếu mã \`ma\`.`);
      else if (shotIds.has(ma)) errors.push(`Mã cú máy bị trùng: \`${ma}\`.`);
      else shotIds.add(ma);

      if (!VALID_ANGLES.has(m.gocMay)) {
        errors.push(`cuMay[${i}] (\`${ma}\`): \`gocMay\` không hợp lệ (nhận: ${Array.from(VALID_ANGLES).join(" | ")}).`);
      } else {
        if (m.gocMay === "can-mat") canMatCount++;
        if (prevAngle && m.gocMay === prevAngle) {
          errors.push(`Hai cú máy liền nhau (${kb.cuMay[i - 1].ma} và ${ma}) bị trùng góc máy \`${m.gocMay}\`.`);
        }
      }
      prevAngle = m.gocMay;

      for (const f of ["diaDiem", "thayGi", "hanhDong"]) {
        if (!String(m[f] || "").trim()) errors.push(`cuMay[${i}] (\`${ma}\`): thiếu \`${f}\`.`);
      }
      const minD = Number(m.thoiLuongToiThieu);
      if (!Number.isFinite(minD) || minD < 0.8 || minD > 30) {
        errors.push(`cuMay[${i}] (\`${ma}\`): \`thoiLuongToiThieu\` phải từ 0.8 đến 30 giây.`);
      }
      if (!Array.isArray(m.cauThoai)) {
        errors.push(`cuMay[${i}] (\`${ma}\`): \`cauThoai\` phải là mảng.`);
      } else {
        m.cauThoai.forEach((cid) => {
          const id = String(cid || "").trim();
          if (!cueIds.has(id)) errors.push(`cuMay[${i}] (\`${ma}\`) tham chiếu mã câu không tồn tại: \`${id}\`.`);
          else if (usedCueIds.has(id)) errors.push(`Mã câu thoại \`${id}\` bị gán vào nhiều cú máy.`);
          else usedCueIds.add(id);
        });
      }
    });
    if (canMatCount > 1) {
      errors.push(`Góc \`can-mat\` chỉ dùng tối đa 1 lần mỗi video khi cảm xúc mạnh (hiện có ${canMatCount} lần).`);
    }
  }

  for (const id of cueIds) {
    if (!usedCueIds.has(id)) errors.push(`Câu thoại \`${id}\` chưa được gắn vào cú máy nào.`);
  }

  if (!kb.daoCu || typeof kb.daoCu !== "object" || !Array.isArray(kb.daoCu.daCo) || !Array.isArray(kb.daoCu.conThieu)) {
    errors.push("`daoCu` phải có dạng `{ daCo: [...], conThieu: [...] }`.");
  }

  return { ok: errors.length === 0, errors };
}

export function kichBanToCaptions(kb, existingCap = null) {
  const existingMap = new Map();
  if (existingCap && Array.isArray(existingCap.cues)) {
    for (const c of existingCap.cues) {
      if (c && c.ma) existingMap.set(c.ma, c);
    }
  }
  const cueToShot = new Map();
  for (const m of kb.cuMay || []) {
    for (const cid of m.cauThoai || []) cueToShot.set(cid, m.ma);
  }
  const cues = (kb.loiThoai || []).map((c) => {
    const prev = existingMap.get(c.ma);
    const sameText = prev && String(prev.text || "").trim() === String(c.noiDung || "").trim() && prev.speaker === c.nguoiNoi;
    return {
      ma: c.ma,
      maCuMay: cueToShot.get(c.ma) || null,
      speaker: c.nguoiNoi,
      text: String(c.noiDung || "").trim(),
      bubble: String(c.noiDung || "").trim(),
      gap: 0.34,
      start: sameText && typeof prev.start === "number" ? prev.start : 0,
      end: sameText && typeof prev.end === "number" ? prev.end : 0,
      duration: sameText && typeof prev.duration === "number" ? prev.duration : undefined,
      voice: sameText && prev.voice ? prev.voice : undefined,
    };
  });
  return {
    title: kb.ten || "Video",
    targetDuration: Number(kb.thoiLuongMucTieu || 30),
    duration: Number(existingCap?.duration || kb.thoiLuongMucTieu || 30),
    cues,
  };
}

export function computeThoiGian(kb, capData, { voiceMode = "doi-thoai" } = {}) {
  const capByMa = new Map();
  const capByIdx = [];
  if (capData && Array.isArray(capData.cues)) {
    capData.cues.forEach((c, idx) => {
      if (c && c.ma) capByMa.set(c.ma, c);
      capByIdx[idx] = c;
    });
  }
  const loiByMa = new Map();
  (kb.loiThoai || []).forEach((c, idx) => {
    loiByMa.set(c.ma, { ...c, _idx: idx });
  });

  const cauOut = {};
  const cuMayOut = [];
  const thuTuCau = [];
  const thuTuCuMay = [];

  let cursor = 0;
  const shots = kb.cuMay || [];
  shots.forEach((shot, sIdx) => {
    const shotStart = round3(cursor);
    const leadIn = sIdx === 0 ? 0.40 : 0.24;
    let cueCursor = shotStart + leadIn;
    const shotCues = Array.isArray(shot.cauThoai) ? shot.cauThoai : [];
    let speechEnd = shotStart;

    shotCues.forEach((cid, ci) => {
      const loi = loiByMa.get(cid);
      if (!loi) return;
      const cap = capByMa.get(cid) || capByIdx[loi._idx] || null;
      const measured = cap
        ? (typeof cap.duration === "number" && cap.duration > 0.1
          ? cap.duration
          : (typeof cap.end === "number" && typeof cap.start === "number" && cap.end > cap.start
            ? cap.end - cap.start
            : 0))
        : 0;
      const wordEst = Math.max(1.2, String(loi.noiDung || "").trim().split(/\s+/).length * 0.34);
      const dur = voiceMode === "none" ? 0 : round3(measured > 0.1 ? measured : wordEst);
      const st = round3(cueCursor);
      const en = round3(st + dur);
      cauOut[cid] = {
        ma: cid,
        nguoiNoi: loi.nguoiNoi,
        noiDung: String(loi.noiDung || "").trim(),
        batDau: st,
        ketThuc: en,
        thoiLuong: dur,
        maCuMay: shot.ma,
      };
      thuTuCau.push(cid);
      speechEnd = en;
      cueCursor = en + (ci < shotCues.length - 1 ? 0.34 : 0.32);
    });

    const minDur = Math.max(0.8, Number(shot.thoiLuongToiThieu || 2.0));
    const tailPad = shotCues.length > 0 ? 0.32 : 0;
    const endBySpeech = shotCues.length > 0 ? speechEnd + tailPad : shotStart;
    let shotEnd = Math.max(endBySpeech, shotStart + minDur);
    if (sIdx === shots.length - 1) shotEnd = Math.max(shotEnd, speechEnd + 0.85);
    shotEnd = round3(shotEnd);

    cuMayOut.push({
      ma: shot.ma,
      gocMay: shot.gocMay,
      diaDiem: shot.diaDiem,
      batDau: shotStart,
      ketThuc: shotEnd,
      thoiLuong: round3(shotEnd - shotStart),
      cauThoai: [...shotCues],
    });
    thuTuCuMay.push(shot.ma);
    cursor = shotEnd;
  });

  return {
    ten: kb.ten || "Video",
    loaiVideo: kb.loaiVideo || "khoi-dong",
    khungHinh: kb.khungHinh || "16:9",
    tongThoiLuong: round2(Math.max(1, cursor)),
    cau: cauOut,
    cuMay: cuMayOut,
    thuTuCau,
    thuTuCuMay,
  };
}

export function applyThoiGianToCaptions(capData, thoiGian) {
  if (!capData || !Array.isArray(capData.cues) || !thoiGian) return capData;
  const cues = capData.cues.map((c) => {
    const t = c.ma ? thoiGian.cau[c.ma] : null;
    if (!t) return c;
    return {
      ...c,
      speaker: t.nguoiNoi,
      text: t.noiDung,
      bubble: t.noiDung,
      maCuMay: t.maCuMay,
      start: t.batDau,
      end: t.ketThuc,
      duration: t.thoiLuong,
    };
  });
  return {
    ...capData,
    duration: thoiGian.tongThoiLuong,
    cues,
  };
}

export function rebuildVoiceWavFromThoiGian(projDir, outDir, thoiGian, { voiceMode = "doi-thoai" } = {}) {
  const capPath = path.join(projDir, "captions.json");
  const cacheDir = path.join(projDir, "tts_clips");
  const capData = JSON.parse(fs.readFileSync(capPath, "utf8").replace(/^\uFEFF/, ""));
  const cues = capData.cues || [];
  if (voiceMode === "none" || !cues.length) return { ok: true, hasVoice: false };

  const inputs = [];
  const filterParts = [];
  const normFiles = [];
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const normWav = path.join(cacheDir, `norm-${i}.wav`);
    if (!fs.existsSync(normWav)) {
      return { ok: false, error: `Thiếu file norm-${i}.wav trong tts_clips/.` };
    }
    const tg = c.ma ? thoiGian.cau[c.ma] : null;
    const startSec = tg ? tg.batDau : Number(c.start || 0);
    const delayMs = Math.max(0, Math.round(startSec * 1000));
    inputs.push("-i", normWav);
    filterParts.push(`[${normFiles.length}:a]adelay=${delayMs}|${delayMs}[a${normFiles.length}]`);
    normFiles.push(normWav);
  }
  const totalDur = Number(thoiGian.tongThoiLuong || 15);
  const labels = normFiles.map((_, i) => `[a${i}]`).join("");
  const fc = `${filterParts.join(";")};${labels}amix=inputs=${normFiles.length}:normalize=0:dropout_transition=0,apad=whole_dur=${totalDur}[outa]`;
  const voiceWav = path.join(projDir, "voice.wav");
  const r = spawnSync("ffmpeg", [
    "-y", "-v", "error", ...inputs,
    "-filter_complex", fc,
    "-map", "[outa]", "-t", String(totalDur),
    "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le",
    voiceWav,
  ], { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) {
    return { ok: false, error: (r.stderr || "ffmpeg align thất bại").slice(0, 300) };
  }

  // Write SRT matching exact thoi-gian.json timestamps
  fs.mkdirSync(outDir, { recursive: true });
  const slug = path.basename(projDir);
  const srtPath = path.join(outDir, `${slug}.srt`);
  const blocks = cues.map((c, idx) => {
    const tg = (c.ma && thoiGian.cau[c.ma]) || { batDau: c.start, ketThuc: c.end, nguoiNoi: c.speaker, noiDung: c.text };
    const prefix = voiceMode === "doi-thoai"
      ? (tg.nguoiNoi === "nu" ? "Bạn nữ: " : "Bạn nam: ")
      : "";
    return `${idx + 1}\n${fmtSrtTime(tg.batDau)} --> ${fmtSrtTime(tg.ketThuc)}\n${prefix}${tg.noiDung}\n`;
  });
  fs.writeFileSync(srtPath, blocks.join("\n"), "utf8");
  return { ok: true, hasVoice: true, voiceWav, srtPath, duration: totalDur };
}

export function syncTimingIntoHtml(htmlPath, thoiGian, capData) {
  if (!fs.existsSync(htmlPath)) return false;
  let html = fs.readFileSync(htmlPath, "utf8");
  let replaced = false;

  if (thoiGian) {
    const startT = "/*STUDIO_TIMING_START*/";
    const endT = "/*STUDIO_TIMING_END*/";
    const jsonStr = JSON.stringify(thoiGian, null, 2);
    const block = `${startT}\nconst THOI_GIAN = ${jsonStr};\nconst DUR = ${Number(thoiGian.tongThoiLuong || 15)};\n${endT}`;
    if (html.includes(startT) && html.includes(endT)) {
      html = html.replace(/\/\*STUDIO_TIMING_START\*\/[\s\S]*?\/\*STUDIO_TIMING_END\*\//, block);
      replaced = true;
    }
  }

  if (capData && Array.isArray(capData.cues)) {
    const startC = "/*STUDIO_CUES_START*/";
    const endC = "/*STUDIO_CUES_END*/";
    const cuesJs = JSON.stringify(capData.cues.map((c) => ({
      ma: c.ma || undefined,
      maCuMay: c.maCuMay || undefined,
      speaker: c.speaker || "nam",
      start: c.start,
      end: c.end,
      bubble: c.bubble || c.text,
      caption: c.text,
      text: c.text,
    })), null, 2);
    const durVal = Number((thoiGian && thoiGian.tongThoiLuong) || capData.duration || 15);
    if (html.includes(startC) && html.includes(endC)) {
      const re = /\/\*STUDIO_CUES_START\*\/[\s\S]*?\/\*STUDIO_CUES_END\*\//;
      html = html.replace(re, `${startC}\nconst CUES = ${cuesJs};\nconst DUR = ${durVal};\n${endC}`);
      replaced = true;
    } else if (!replaced && /const\s+CUES\s*=\s*\[[\s\S]*?\];/.test(html)) {
      html = html.replace(/const\s+CUES\s*=\s*\[[\s\S]*?\];/, `const CUES = ${cuesJs};`);
      html = html.replace(/const\s+DUR\s*=\s*[0-9.]+\s*;/, `const DUR = ${durVal};`);
      replaced = true;
    }
  }

  if (replaced) fs.writeFileSync(htmlPath, html, "utf8");
  return replaced;
}

export function hashKichBanDialogue(kb) {
  if (!kb || !Array.isArray(kb.loiThoai)) return "";
  return crypto.createHash("sha1").update(JSON.stringify(
    kb.loiThoai.map((c) => [c.ma || "", c.nguoiNoi || "", String(c.noiDung || "").trim()])
  )).digest("hex");
}

function findChromeExecutable() {
  const candidates = process.platform === "win32"
    ? [
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
      ]
    : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((p) => fs.existsSync(p)) || undefined;
}

export function normalizeEventsFile(eventsPath) {
  if (!eventsPath || !fs.existsSync(eventsPath)) {
    return { count: 0, convertedCount: 0, events: [] };
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(eventsPath, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return { count: 0, convertedCount: 0, events: [], parseError: true };
  }
  const isWrapped = !Array.isArray(raw) && raw && typeof raw === "object" && Array.isArray(raw.events);
  const arr = Array.isArray(raw) ? raw : (isWrapped ? raw.events : []);
  let convertedCount = 0;
  const normalized = arr.map((ev) => {
    if (!ev || typeof ev !== "object") return ev;
    if (ev.t === undefined && ev.time !== undefined) {
      const next = { ...ev, t: Number(ev.time) || 0 };
      delete next.time;
      convertedCount++;
      return next;
    }
    return ev;
  });
  if (convertedCount > 0) {
    fs.writeFileSync(eventsPath, JSON.stringify(isWrapped ? { ...raw, events: normalized } : normalized, null, 2), "utf8");
  }
  return { count: normalized.length, convertedCount, events: normalized };
}

// Capture 2 frames per shot (start + 0.3s, midpoint) and stitch into readable sheet PNG(s).
export async function captureShotSheets({ slug, aspect = "16:9", thoiGian, projDir, port, singleSheet = false }) {
  const { chromium } = require("playwright-core");
  const qaDir = path.join(projDir, "qa-sheets");
  fs.rmSync(qaDir, { recursive: true, force: true });
  fs.mkdirSync(qaDir, { recursive: true });

  const isPortrait = aspect === "9:16";
  const viewW = isPortrait ? 1080 : 1920;
  const viewH = isPortrait ? 1920 : 1080;
  const exe = findChromeExecutable();
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: true });

  const jsErrors = [];
  const badResp = [];
  const sheets = [];

  try {
    const page = await browser.newPage({ viewport: { width: viewW, height: viewH } });
    page.on("pageerror", (e) => jsErrors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") jsErrors.push(`console.error: ${m.text()}`);
    });
    page.on("response", (r) => {
      if (r.status() >= 400 && !r.url().includes("favicon")) badResp.push(`${r.status()} ${r.url()}`);
    });

    const url = `http://127.0.0.1:${port}/projects/${slug}/index.html?aspect=${encodeURIComponent(aspect)}&capture=1&_qa=${Date.now()}`;
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    try {
      await page.waitForFunction(() => window.READY === true && typeof window.seekTo === "function", null, { timeout: 15000 });
    } catch (e) {
      if (!jsErrors.length) jsErrors.push(e.message);
      return { ok: false, sheets: [], jsErrors, badResp };
    }

    const dur = await page.evaluate(() => Number(window.DUR || 15));
    let shotList = [];
    if (thoiGian && Array.isArray(thoiGian.cuMay) && thoiGian.cuMay.length) {
      shotList = thoiGian.cuMay.map((m) => ({
        ma: m.ma,
        gocMay: m.gocMay,
        batDau: Number(m.batDau || 0),
        ketThuc: Number(m.ketThuc || dur),
      }));
    } else {
      // Legacy project without thoi-gian.json: sample 4 evenly spaced pairs
      const n = 4;
      for (let i = 0; i < n; i++) {
        const s0 = (i / n) * dur;
        const s1 = ((i + 1) / n) * dur;
        shotList.push({ ma: `m${i + 1}`, gocMay: "auto", batDau: round2(s0), ketThuc: round2(s1) });
      }
    }

    const frames = [];
    for (const sh of shotList) {
      const len = Math.max(0.2, sh.ketThuc - sh.batDau);
      const tStart = Math.min(Math.max(sh.batDau, sh.batDau + 0.3), sh.ketThuc - 0.08);
      const tMid = sh.batDau + len * 0.5;
      for (const [kind, tt] of [["+0.3s", tStart], ["giua", tMid]]) {
        const tClamped = Math.max(0, Math.min(dur - 0.02, Number(tt.toFixed(2))));
        const evalRes = await page.evaluate(async (sec) => {
          try {
            window.seekTo(sec);
          } catch (e) {
            return { err: e && e.message ? e.message : String(e), dataUrl: null };
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const cv = document.querySelector("canvas");
          return { err: null, dataUrl: cv ? cv.toDataURL("image/png") : null };
        }, tClamped);
        if (evalRes.err) {
          jsErrors.push(`t=${tClamped}s (${sh.ma}): ${evalRes.err}`);
          return { ok: false, sheets: [], jsErrors, badResp };
        }
        let dataUrl = evalRes.dataUrl;
        if (!dataUrl) {
          const buf = await page.screenshot({ type: "png" });
          dataUrl = `data:image/png;base64,${buf.toString("base64")}`;
        }
        frames.push({
          ma: sh.ma,
          gocMay: sh.gocMay,
          kind,
          t: tClamped,
          label: `${sh.ma} (${sh.gocMay}) · ${tClamped.toFixed(2)}s · ${kind}`,
          dataUrl,
        });
      }
    }

    // Single combined sheet (Mục 4) or multi-sheet fallback.
    const framesPerSheet = singleSheet ? Math.max(1, frames.length) : (isPortrait ? 3 : 4) * 2;
    for (let sIdx = 0; sIdx * framesPerSheet < frames.length; sIdx++) {
      const chunk = frames.slice(sIdx * framesPerSheet, (sIdx + 1) * framesPerSheet);
      const cols = singleSheet
        ? (isPortrait ? (chunk.length <= 8 ? 4 : 6) : (chunk.length <= 8 ? 2 : 4))
        : (isPortrait ? 3 : 2);
      const tileW = singleSheet
        ? (isPortrait ? (cols >= 6 ? 250 : 300) : (cols >= 4 ? 460 : 600))
        : (isPortrait ? 340 : 640);
      const tileH = singleSheet
        ? Math.round(isPortrait ? (tileW * 16 / 9) : (tileW * 9 / 16))
        : (isPortrait ? 604 : 360);
      const sheetUrl = await page.evaluate(async ({ items, cols: colN, tw, th, title }) => {
        const rows = Math.ceil(items.length / colN);
        const pad = 16, gap = 14, lblH = 30, headH = 44;
        const cv = document.createElement("canvas");
        cv.width = pad * 2 + colN * tw + (colN - 1) * gap;
        cv.height = headH + pad + rows * (th + lblH) + (rows - 1) * gap + pad;
        const c = cv.getContext("2d");
        c.fillStyle = "#F3EAD4";
        c.fillRect(0, 0, cv.width, cv.height);
        c.fillStyle = "#272849";
        c.font = '800 22px Inter, "Segoe UI", Arial, sans-serif';
        c.textBaseline = "middle";
        c.fillText(title, pad, headH * 0.54);
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const img = new Image();
          await new Promise((res) => { img.onload = res; img.onerror = res; img.src = it.dataUrl; });
          const col = i % colN;
          const row = Math.floor(i / colN);
          const x = pad + col * (tw + gap);
          const y = headH + pad + row * (th + lblH + gap);
          c.drawImage(img, x, y, tw, th);
          c.strokeStyle = "#38282B";
          c.lineWidth = 2;
          c.strokeRect(x, y, tw, th);
          c.fillStyle = "#38282B";
          c.font = '800 16px Inter, "Segoe UI", Arial, sans-serif';
          c.fillText(it.label, x + 4, y + th + 16);
        }
        return cv.toDataURL("image/png");
      }, {
        items: chunk,
        cols,
        tw: tileW,
        th: tileH,
        title: singleSheet
          ? `Ảnh ghép kiểm tra cú máy — ${slug} (${aspect} · ${shotList.length} cú máy)`
          : `Ảnh kiểm tra cú máy — ${slug} (${aspect}) · Tờ ${sIdx + 1}`,
      });
      const fileName = `sheet-${sIdx + 1}.png`;
      const absPath = path.join(qaDir, fileName);
      fs.writeFileSync(absPath, Buffer.from(sheetUrl.split(",")[1], "base64"));
      sheets.push({ name: fileName, absPath, relUrl: `/projects/${slug}/qa-sheets/${fileName}` });
    }
  } finally {
    await browser.close();
  }

  return { ok: true, sheets, jsErrors, badResp };
}
