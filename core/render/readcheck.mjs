#!/usr/bin/env node
/**
 * explainer-video · core/render/readcheck.mjs
 * Automated Visual QA Gate:
 * 1. Verifies text bounding boxes stay inside viewport bounds (no clipped edges) on BOTH 16:9 and 9:16.
 * 2. Detects accidental text-on-text overlap collisions.
 * 3. Verifies frame motion variance (catches blank/black renders and frozen slideshows).
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startStaticServer, REPO_ROOT, isDirectCliRun, resolvePythonBin } from "./server.mjs";
import { launchHeadlessBrowser, resolveTargetUrl } from "./browser.mjs";

function overlapMetrics(a, b) {
  const ix0 = Math.max(a.x0, b.x0);
  const iy0 = Math.max(a.y0, b.y0);
  const ix1 = Math.min(a.x1, b.x1);
  const iy1 = Math.min(a.y1, b.y1);
  const iw = Math.max(0, ix1 - ix0);
  const ih = Math.max(0, iy1 - iy0);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = Math.max(1, (a.x1 - a.x0) * (a.y1 - a.y0));
  const areaB = Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
  return inter / Math.min(areaA, areaB);
}

function loadShotsForTarget(target, dur) {
  try {
    const absTarget = path.isAbsolute(target) ? target : path.join(REPO_ROOT, target);
    const tgPath = path.join(path.dirname(absTarget), "thoi-gian.json");
    if (fs.existsSync(tgPath)) {
      const tg = JSON.parse(fs.readFileSync(tgPath, "utf8").replace(/^\uFEFF/, ""));
      if (tg && Array.isArray(tg.cuMay) && tg.cuMay.length) {
        return tg.cuMay.map((m) => ({
          ma: String(m.ma),
          gocMay: String(m.gocMay || "auto"),
          batDau: Number(m.batDau || 0),
          ketThuc: Number(m.ketThuc || dur),
        }));
      }
    }
  } catch {}
  const n = 4;
  const fallback = [];
  for (let i = 0; i < n; i++) {
    fallback.push({
      ma: `m${i + 1}`,
      gocMay: "auto",
      batDau: Number(((i / n) * dur).toFixed(2)),
      ketThuc: Number((((i + 1) / n) * dur).toFixed(2)),
    });
  }
  return fallback;
}

export async function runReadcheck({
  target,
  aspects = ["16:9", "9:16"],
  samples = 8,
  shots = null,
  browserInstance = null,
} = {}) {
  const resolved = resolveTargetUrl(target, "", REPO_ROOT);
  const srv = await startStaticServer({ rootDir: REPO_ROOT, extraMount: resolved.extraMount });
  const ownBrowser = !browserInstance;
  const browser = browserInstance || (await launchHeadlessBrowser());

  const report = {
    target,
    passed: true,
    aspects: {},
  };

  try {
    for (const aspect of aspects) {
      const baseW = aspect === "9:16" ? 1080 : 1920;
      const baseH = aspect === "9:16" ? 1920 : 1080;
      const context = await browser.newContext({ viewport: { width: baseW, height: baseH }, deviceScaleFactor: 0.5 });
      const page = await context.newPage();

      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error") pageErrors.push(m.text()); });

      const extraQ = resolved.extraQuery ? `&${resolved.extraQuery}` : "";
      const url = `${srv.baseUrl}${resolved.urlPath}?aspect=${encodeURIComponent(aspect)}&capture=1${extraQ}`;
      await page.goto(url, { waitUntil: "networkidle", timeout: 25000 });
      try {
        await page.waitForFunction(() => window.READY === true && typeof window.__EXPLAINER_READCHECK__ === "function", null, {
          timeout: 12000,
        });
      } catch (err) {
        const jsMsgs = pageErrors.length
          ? pageErrors.map((m) => `JS pageerror: ${m}`)
          : [`READY timeout: ${err.message}`];
        report.passed = false;
        report.aspects[aspect] = {
          passed: false,
          duration: 0,
          minPixelStd: 0,
          maxMotionDiff: 0,
          issues: jsMsgs,
        };
        await context.close();
        continue;
      }

      const dur = await page.evaluate(() => Number(window.DUR || 12));
      const issues = [];
      const warnings = [];
      const shotChecks = [];
      if (pageErrors.length) {
        issues.push(...pageErrors.map((m) => `JS pageerror: ${m}`));
      }

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "readcheck-"));
      const shotPaths = [];

      for (let i = 0; i < samples; i++) {
        const t = Number((((i + 0.45) / samples) * dur).toFixed(2));
        const snap = await page.evaluate((sec) => window.__EXPLAINER_READCHECK__(sec), t);

        const edgePad = 14;
        for (const box of snap.texts) {
          if (box.alpha < 0.45) continue;
          if (box.x0 < edgePad || box.x1 > snap.width - edgePad || box.y0 < edgePad || box.y1 > snap.height - edgePad) {
            issues.push(
              `[t=${t}s ${aspect}] Text out of frame bounds: "${box.text.slice(0, 32)}" (${box.x0},${box.y0})-(${box.x1},${box.y1}) vs ${snap.width}x${snap.height}`
            );
          }
        }

        for (let a = 0; a < snap.texts.length; a++) {
          for (let b = a + 1; b < snap.texts.length; b++) {
            const ta = snap.texts[a];
            const tb = snap.texts[b];
            if (ta.alpha < 0.55 || tb.alpha < 0.55) continue;
            if (ta.role === "stamp" || tb.role === "stamp") continue;
            const ratio = overlapMetrics(ta, tb);
            if (ratio > 0.32) {
              issues.push(
                `[t=${t}s ${aspect}] Text collision (${Math.round(ratio * 100)}%): "${ta.text.slice(0, 24)}" overlaps "${tb.text.slice(0, 24)}"`
              );
            }
          }
        }

        if (i === 1 || i === Math.floor(samples / 2) || i === samples - 1) {
          const p = path.join(tmpDir, `s_${i}.jpg`);
          fs.writeFileSync(p, await page.screenshot({ type: "jpeg", quality: 75 }));
          shotPaths.push(p);
        }
      }

      // Kiểm tra 3 thời điểm mỗi cú máy (không tốn token AI, CHỈ cảnh báo — không chặn video):
      // 1) hở nền (vùng chưa vẽ / dải đen sát mép > 0.5%)
      // 2) cảnh trống (vùng giữa khung gần như không có nét vẽ)
      // 3) vật lơ lửng (đạo cụ Chuan vẽ tự do bằng `C.ve` không chạm mặt đặt và không khai báo `dangBay`)
      const activeShots = (Array.isArray(shots) && shots.length ? shots : loadShotsForTarget(target, dur));
      await page.evaluate(() => { window.__CHUAN_AUDIT_ENABLED__ = true; });
      for (const sh of activeShots) {
        const len = Math.max(0.15, sh.ketThuc - sh.batDau);
        const t1 = Math.min(sh.ketThuc - 0.05, sh.batDau + Math.min(0.3, len * 0.25));
        const t2 = sh.batDau + len * 0.5;
        const t3 = Math.max(sh.batDau + 0.05, sh.ketThuc - Math.min(0.3, len * 0.25));
        const sampleTimes = Array.from(new Set([t1, t2, t3].map((x) => Math.max(0, Math.min(dur - 0.02, Number(x.toFixed(2)))))));
        const shotIssues = [];
        const seenKinds = new Set();
        const statsList = [];

        for (const tt of sampleTimes) {
          const probe = await page.evaluate(async (sec) => {
            if (window.Chuan && typeof window.Chuan.resetAudit === "function") window.Chuan.resetAudit();
            try {
              window.__EXPLAINER_READCHECK__(sec);
            } catch (err) {
              return { jsErr: err && err.message ? err.message : String(err) };
            }
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const cv = document.querySelector("canvas");
            if (!cv) return { missingCanvas: true };
            const isPort = cv.height > cv.width;
            const w = isPort ? 180 : 320;
            const h = isPort ? 320 : 180;
            const off = document.createElement("canvas");
            off.width = w; off.height = h;
            const c = off.getContext("2d", { willReadFrequently: true });
            c.drawImage(cv, 0, 0, w, h);
            const data = c.getImageData(0, 0, w, h).data;
            const lum = (x, y) => {
              const i = (y * w + x) * 4;
              return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            };

            let transp = 0, edgeTot = 0, edgeGap = 0, edgeDark = 0;
            const total = w * h;
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
                const isGap = a < 245;
                const isBlack = r < 18 && g < 18 && b < 18;
                const isEdge = x < 8 || x >= w - 8 || y < 8 || y >= h - 8;
                if (isGap) transp++;
                if (isEdge) {
                  edgeTot++;
                  if (isGap) edgeGap++;
                  if (isBlack) edgeDark++;
                }
              }
            }

            // Vùng giữa khung (trên phụ đề) đo mật độ nét vẽ
            const x0 = Math.floor(w * 0.14), x1 = Math.floor(w * 0.86);
            const y0 = Math.floor(h * 0.12), y1 = Math.floor(h * 0.72);
            let gradSum = 0, strongEdges = 0, cnt = 0;
            for (let y = y0; y < y1; y++) {
              for (let x = x0; x < x1; x++) {
                const l = lum(x, y);
                const g = Math.abs(lum(x + 1, y) - l) + Math.abs(lum(x, y + 1) - l);
                gradSum += g;
                if (g > 24) strongEdges++;
                cnt++;
              }
            }

            // Kiểm tra vật vẽ tự do bằng Chuan.ve(...) VÀ vật đặt bằng datLen(...) thiếu mặt bàn thật phía dưới
            const audit = window.Chuan && typeof window.Chuan.getAudit === "function"
              ? window.Chuan.getAudit()
              : { items: [], surfaces: [], banHocCount: 0 };
            const scaleX = w / (cv.width / (window.STAGE && window.STAGE.scale ? window.STAGE.scale : 1));
            const scaleY = h / (cv.height / (window.STAGE && window.STAGE.scale ? window.STAGE.scale : 1));
            const logicalW = isPort ? 675 : 1200;
            const logicalH = isPort ? 1200 : 675;
            const rgbAt = (x, y) => {
              const cx = Math.max(0, Math.min(w - 1, Math.round(x)));
              const cy = Math.max(0, Math.min(h - 1, Math.round(y)));
              const i = (cy * w + cx) * 4;
              return [data[i], data[i + 1], data[i + 2]];
            };
            const colorDist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
            const isWoodLike = (rgb) => (rgb[0] - rgb[1] > 30 && rgb[1] - rgb[2] > 28);
            const floating = [];
            for (const it of audit.items || []) {
              if (it.kieu === "datLen" && !it.dangBay && (audit.banHocCount || 0) === 0) {
                const refBackY = typeof it.banBackTopY === "number" ? it.banBackTopY : null;
                if (refBackY === null || refBackY < 24 || refBackY > logicalH) continue;
                const px = (it.x / logicalW) * w;
                const py = (it.groundY / logicalH) * h;
                const under = rgbAt(px, py + 2);
                const wallY = Math.max(4, Math.round(((refBackY - 14) / logicalH) * h));
                const wallLeft = rgbAt(Math.max(6, Math.round(w * 0.08)), wallY);
                const wallRight = rgbAt(Math.min(w - 7, Math.round(w * 0.92)), wallY);
                if (!isWoodLike(wallLeft) && colorDist(under, wallLeft) < 28 && colorDist(under, wallRight) < 28) {
                  floating.push({ ten: it.ten, x: Math.round(it.x), y: Math.round(it.y), missingTable: true });
                }
                continue;
              }
              if (it.kieu !== "ve" || it.dangBay) continue;
              const tol = Math.max(8, (it.tiLe || 4) * 1.4);
              let grounded = false;
              if (it.matDat !== null && Math.abs(it.y - it.matDat) <= tol) grounded = true;
              if (!grounded) {
                for (const sf of audit.surfaces || []) {
                  if (Math.abs(it.y - sf.floorY) <= tol) { grounded = true; break; }
                  if (it.x >= sf.cx - sf.halfW - 12 && it.x <= sf.cx + sf.halfW + 12) {
                    if (it.y >= sf.backTopY - tol && it.y <= sf.frontTopY + tol) { grounded = true; break; }
                  }
                }
              }
              if (!grounded) {
                // Kiểm tra pixel ngay dưới chân món vẽ tự do: nếu trên dưới giống hệt màu nền phẳng -> nghi lơ lửng
                const px = Math.max(2, Math.min(w - 3, Math.round((it.x / logicalW) * w)));
                const py = Math.max(2, Math.min(h - 4, Math.round((it.y / logicalH) * h)));
                const lBelow = lum(px, Math.min(h - 1, py + 3));
                const lBelow2 = lum(px, Math.min(h - 1, py + 7));
                const lSide = lum(Math.max(0, px - 16), Math.min(h - 1, py + 3));
                const hasSurfaceEdge = Math.abs(lBelow - lBelow2) > 10 || Math.abs(lBelow - lSide) > 14;
                if (!hasSurfaceEdge) {
                  floating.push({ ten: it.ten, x: Math.round(it.x), y: Math.round(it.y), coMatDat: false });
                }
              }
            }
            void scaleX; void scaleY;
            return {
              transpPct: Number(((transp / total) * 100).toFixed(2)),
              edgeGapPct: Number(((edgeGap / Math.max(1, edgeTot)) * 100).toFixed(2)),
              edgeDarkPct: Number(((edgeDark / Math.max(1, edgeTot)) * 100).toFixed(2)),
              gradMean: Number((gradSum / Math.max(1, cnt)).toFixed(2)),
              strongEdgePct: Number(((strongEdges / Math.max(1, cnt)) * 100).toFixed(2)),
              floating,
              auditCount: (audit.items || []).length,
            };
          }, tt);

          if (probe.jsErr) {
            issues.push(`JS pageerror [t=${tt}s ${sh.ma}]: ${probe.jsErr}`);
            continue;
          }
          if (probe.missingCanvas) continue;
          statsList.push({ t: tt, ...probe });

          if (probe.transpPct > 0.5 || probe.edgeGapPct > 0.5 || probe.edgeDarkPct > 0.5) {
            const key = `ho-nen`;
            if (!seenKinds.has(key)) {
              seenKinds.add(key);
              const detail = `chưa vẽ ${probe.transpPct}%, mép hở ${probe.edgeGapPct}%, mép đen ${probe.edgeDarkPct}%`;
              shotIssues.push({ loai: "ho-nen", t: tt, moTa: `Hở nền tại ${tt.toFixed(2)}s (${detail})` });
            }
          }
          if (probe.strongEdgePct < 2.0 && probe.gradMean < 3.6) {
            const key = `trong-canh`;
            if (!seenKinds.has(key)) {
              seenKinds.add(key);
              shotIssues.push({ loai: "trong-canh", t: tt, moTa: `Cảnh trống vùng giữa tại ${tt.toFixed(2)}s (nét mạnh ${probe.strongEdgePct}%, grad ${probe.gradMean})` });
            }
          }
          for (const fl of probe.floating || []) {
            const key = fl.missingTable ? `mat-ban-thieu:${fl.ten}` : `lo-lung:${fl.ten}`;
            if (!seenKinds.has(key)) {
              seenKinds.add(key);
              if (fl.missingTable) {
                shotIssues.push({ loai: "mat-ban-thieu", t: tt, moTa: `Đồ đặt bằng datLen "${fl.ten}" tại (${fl.x}, ${fl.y}) lúc ${tt.toFixed(2)}s không thấy mặt bàn bên dưới (màu trùng nền tường — kiểm tra Chuan.banHoc / backTopY)` });
              } else {
                shotIssues.push({ loai: "lo-lung", t: tt, moTa: `Vật vẽ tự do "${fl.ten}" nghi lơ lửng tại (${fl.x}, ${fl.y}) lúc ${tt.toFixed(2)}s (chưa dùng datLen/cam/matDat/dangBay)` });
              }
            }
          }
        }

        shotChecks.push({ ma: sh.ma, gocMay: sh.gocMay, times: sampleTimes, stats: statsList, issues: shotIssues });
        for (const it of shotIssues) {
          warnings.push(`[${sh.ma} · ${it.loai}] ${it.moTa}`);
        }
      }
      await page.evaluate(() => { window.__CHUAN_AUDIT_ENABLED__ = false; });

      // Check image variance & motion delta via Python + Pillow/NumPy
      const visualStats = checkImageMotionAndContrast(shotPaths);
      fs.rmSync(tmpDir, { recursive: true, force: true });

      if (visualStats.minStd < 4.5) {
        issues.push(`[${aspect}] Blank or near-uniform frame detected (pixel std=${visualStats.minStd.toFixed(2)})`);
      }
      if (visualStats.maxDiff < 1.2) {
        issues.push(`[${aspect}] Frozen/static output detected across timeline (motion diff=${visualStats.maxDiff.toFixed(2)})`);
      }

      const aspectPassed = issues.length === 0;
      if (!aspectPassed) report.passed = false;

      report.aspects[aspect] = {
        passed: aspectPassed,
        duration: dur,
        minPixelStd: Number(visualStats.minStd.toFixed(2)),
        maxMotionDiff: Number(visualStats.maxDiff.toFixed(2)),
        issues,
        warnings,
        shotChecks,
      };

      await context.close();
    }

    return report;
  } finally {
    if (ownBrowser) await browser.close();
    await srv.close();
  }
}

function checkImageMotionAndContrast(paths) {
  const py = `
import json, sys
import numpy as np
from PIL import Image

paths = sys.argv[1:]
arrs = [np.asarray(Image.open(p).convert("L"), dtype=np.float32) for p in paths]
stds = [float(a.std()) for a in arrs]
diffs = [float(np.abs(arrs[i+1] - arrs[i]).mean()) for i in range(len(arrs)-1)] if len(arrs) > 1 else [10.0]
print(json.dumps({"minStd": min(stds) if stds else 0.0, "maxDiff": max(diffs) if diffs else 0.0}))
`;
  const out = execFileSync(resolvePythonBin({ imaging: true }), ["-c", py, ...paths], { encoding: "utf-8" });
  return JSON.parse(out.trim());
}

if (isDirectCliRun(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error("Usage: node core/render/readcheck.mjs <style-or-html> [--aspect 16:9|9:16|both]");
    process.exit(1);
  }
  const target = args[0];
  const aspectIdx = args.indexOf("--aspect");
  const aspectOpt = aspectIdx >= 0 ? args[aspectIdx + 1] : "both";
  const aspects = aspectOpt === "both" ? ["16:9", "9:16"] : [aspectOpt];

  runReadcheck({ target, aspects })
    .then((rep) => {
      console.log(JSON.stringify(rep, null, 2));
      if (!rep.passed) process.exit(1);
    })
    .catch((err) => {
      console.error("Readcheck error:", err.message);
      process.exit(1);
    });
}
