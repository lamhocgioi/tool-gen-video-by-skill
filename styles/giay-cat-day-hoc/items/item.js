/*
 * styles/giay-cat-day-hoc/items/item.js
 * Pure Canvas 2D Cutout Item Library for TED-Ed Editorial Cutout Style (1200 x 675, 16:9).
 * Loaded via plain <script src="..."></script>. Exposes global `Items` and `Items.kit`.
 * Deterministic pure function of `t`: NO Math.random, NO Date, NO setTimeout.
 * Zero gradients on objects: flat pigment + second cut darker shape for shadow.
 */
(function (global) {
  "use strict";

  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const BASE_W = 1200;
  const BASE_H = 675;

  // Authentic palette sampled from giay-cat-day-hoc STYLE.md + demo/index.html + neutrals
  const PAL = {
    ink: "#38282B",
    espresso: "#321F19",
    navy: "#272849",
    navySoft: "#3E4368",
    milk: "#FFF5D8",
    paper: "#F7ECD0",
    cream: "#F2E2BA",
    sage: "#A5AF9D",
    sageDark: "#7D8B73",
    olive: "#5C6D45",
    oliveDark: "#425231",
    oliveLight: "#8EA16A",
    celadon: "#86AEA2",
    teal: "#5FB7A5",
    tealDark: "#3C8E7D",
    peach: "#F4AC9C",
    peachLight: "#F9CEC2",
    terra: "#D76343",
    terraDark: "#AA4830",
    red: "#D44738",
    redDark: "#A33128",
    powder: "#B5DAE3",
    powderDark: "#85B1BD",
    straw: "#DACD7E",
    strawDark: "#B8AB5F",
    gold: "#F3AF45",
    goldDark: "#CE8A29",
    coatBlue: "#5A8CB9",
    coatBlueDark: "#3C678F",
    skin: "#F8D2BA",
    skinShade: "#E7AF91",
    skinWarm: "#E8B088",
    skinWarmShade: "#CE916B",
    hairBrown: "#573226",
    hairDark: "#38282B",
    hairLight: "#7B4A36",
    wood: "#8D5E44",
    woodDark: "#694330",
    woodLight: "#B3805B",
    slate: "#4C6353",
    slateDark: "#364A3D",
    slateFrame: "#7C523B",
    grayLight: "#DCD9D0",
    gray: "#A9A59B",
    grayDark: "#6E6A63",
    white: "#FEFAF0",
    // Editorial colored ink tones (matching demo/index.html material linework!)
    appleRed: "#C55551",
    appleShade: "#A13E3C",
    appleHi: "#E5947E",
  };

  // Colored editorial ink tones per material (reserving #38282B for hero eyes & key accents!)
  const INK = {
    hero: "#38282B",
    soft: "#574640",
    wood: "#4C372B",
    foliage: "#3E5236",
    terra: "#783E35",
    blue: "#345776",
    apple: "#4D362E",
    slate: "#2F4136",
    cream: "#8E7E66",
    ui: "#55423C",
    cheek: "#CB846E",
  };

  // Subtle contour scale mirrors demo/index.html (`w * 0.91`) -> crisp editorial ink, never clunky black pipes
  const INK_SCALE = 0.74;

  // Safe Vietnamese fonts (NEVER Georgia — breaks stacked Vietnamese diacritics on Windows!)
  const FONT_SERIF = 'Cambria, "Palatino Linotype", "Times New Roman", serif';
  const FONT_SANS = 'Inter, "Segoe UI", Arial, sans-serif';

  // Deterministic math & seeded PRNG (no Math.random / Date / setTimeout)
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smoothstep = (e0, e1, x) => {
    const u = clamp((x - e0) / (e1 - e0 || 1e-9), 0, 1);
    return u * u * (3 - 2 * u);
  };

  function hashSeed(seed) {
    if (typeof seed === "number") return seed >>> 0;
    let h = 2166136261 >>> 0;
    const s = String(seed);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rng(seed) {
    let a = hashSeed(seed);
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(ix, iy, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function noise2D(x, y, seed = 7) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);
    return (lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2) - 1;
  }

  // Analytical 2-bone Inverse Kinematics solver (elbow / knee computed from hand / foot target)
  function solveIK(ax, ay, bx, by, len1, len2, bendDir = 1) {
    const dx = bx - ax;
    const dy = by - ay;
    const maxReach = Math.max(0.001, (len1 + len2) * 0.999);
    const minReach = Math.max(0.001, Math.abs(len1 - len2) + 0.001);
    const rawDist = Math.hypot(dx, dy) || 0.001;
    const dist = clamp(rawDist, minReach, maxReach);
    const baseAngle = Math.atan2(dy, dx);
    const cosA = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
    const offset = Math.acos(cosA);
    const angle = baseAngle + bendDir * offset;
    const jx = ax + Math.cos(angle) * len1;
    const jy = ay + Math.sin(angle) * len1;
    const scale = rawDist > maxReach ? maxReach / rawDist : 1;
    const ex = ax + dx * scale;
    const ey = ay + dy * scale;
    return { jx, jy, ex, ey };
  }

  // Active frame state
  let _ctx = null;
  let _t = 0;
  let _activeScale = 1;
  let _camZoom = 1;
  let _strokeComp = true;

  function ensureCtx() {
    if (!_ctx) {
      throw new Error("Hãy gọi Items.begin(ctx, t) trước khi vẽ item.");
    }
    return _ctx;
  }

  // Screen-space stroke compensation so outlines stay visually uniform across item scales & camera zoom
  function inkWidth(lw, applyInkScale = false) {
    if (!lw || lw <= 0) return 0;
    const base = (applyInkScale && lw <= 3.6) ? lw * INK_SCALE : lw;
    if (!_strokeComp || lw > 3.6) return base;
    const denom = clamp(Math.abs(_activeScale * _camZoom), 0.58, 3.5);
    return base / denom;
  }

  // Curated 3-5 dominant color harmonies per shot (matching demo/index.html & Vietnamese primary school scenes)
  const SHOT_PALETTES = {
    lopHoc: { wall: "#F1E3C1", shade: "#D6C68E", board: "#4C6353", wood: "#8D5E44", accent: "#D44738" },
    sanTruong: { sky: "#A4B8B0", hill: "#AEB888", ground: "#DDD1B0", roof: "#C65F46", foliage: "#6E854A" },
    duongDiHoc: { sky: "#A4B09F", farHill: "#B3BC96", midTree: "#7A9257", road: "#E7DAC0", accent: "#D44738" },
    hoangHon: { sky: "#F09585", mid: "#D67D64", far: "#E7987D", deep: "#A24F4B", sun: "#FFCF89" },
    canMat: { washA: "#DCE6DF", washB: "#C2D3C8", warm: "#F8D2BA", accent: "#F3AF45", ink: "#38282B" },
    canDoVat: { desk: "#C99666", deskShade: "#9C6E48", cream: "#FFF5D8", hero: "#C55551", leaf: "#759049" },
  };

  // Spring & cubic Bézier easing helpers (deterministic pure functions, matching demo/index.html)
  function spring(dt, opts = {}) {
    if (dt <= 0) return 0;
    const stiffness = opts.stiffness ?? 176;
    const damping = opts.damping ?? 12;
    const w0 = Math.sqrt(stiffness);
    const zeta = damping / (2 * w0);
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * dt) * (Math.cos(wd * dt) + ((zeta * w0) / wd) * Math.sin(wd * dt));
    }
    return 1 - Math.exp(-w0 * dt) * (1 + w0 * dt);
  }

  function cubicBezier(points, u) {
    const t = clamp(u, 0, 1);
    const mt = 1 - t;
    const [p0, p1, p2, p3] = points;
    return [
      mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
      mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
    ];
  }

  // Ground-locked walk/run cycle driven strictly by world distance `dist` (ZERO foot slip!)
  function walkCycle(dist, opts = {}) {
    const s = opts.s ?? 1;
    const run = !!opts.run;
    const strideLocal = opts.strideLocal ?? (run ? 50 : 36);
    const stepLiftLocal = opts.stepLiftLocal ?? (run ? 22 : 12);
    const S = Math.max(1, strideLocal * Math.abs(s));
    const idx = Math.floor(dist / S);
    const frac = (dist / S) - idx;
    const u = smoothstep(0, 1, frac);
    const even = ((idx % 2) + 2) % 2 === 0;
    const stanceX = (0.5 - frac) * strideLocal;
    const swingX = (lerp(-0.5, 1.5, u) - frac) * strideLocal;
    const swingY = -8 - Math.sin(PI * frac) * stepLiftLocal;
    const swingAng = Math.sin(TAU * frac) * (run ? 0.22 : 0.14);
    // Contact = lower hip (gentle knee bend), passing = higher hip
    const hipY = (run ? -89 : -91) - Math.sin(PI * frac) * (run ? 9 : 4);
    const armSwing = (even ? 1 : -1) * (frac - 0.5) * 2 * (run ? 28 : 21);
    const armLift = Math.sin(PI * frac) * (run ? 8 : 4);
    return {
      idx,
      frac,
      hipX: 0,
      hipY,
      torsoLean: run ? 0.22 : 0.08,
      headTilt: (run ? -0.08 : -0.02) + Math.sin(PI * frac) * 0.015,
      headOffsetY: (run ? -4 : -2) - Math.sin(PI * frac) * 2,
      lFoot: even ? [swingX, swingY] : [stanceX, -8],
      rFoot: even ? [stanceX, -8] : [swingX, swingY],
      showFootAngleL: even ? swingAng : 0,
      showFootAngleR: even ? 0 : swingAng,
      lHand: [run ? 14 + armSwing : armSwing, (run ? -120 : -97) - armLift],
      rHand: [run ? 14 - armSwing : -armSwing, (run ? -120 : -97) - armLift],
      elbowBendL: 1,
      elbowBendR: 1,
      kneeBend: -1,
      plantedFoot: even ? "r" : "l",
      scarfWave: Math.sin((dist / S) * PI) * (run ? 14 : 7),
    };
  }

  // Shared shot choreography helper: derives staggered reactions from a single event timestamp
  function eventPulse(t, start, dur = 0.5, lag = 0) {
    const dt = t - (start + lag);
    if (dt <= 0) return 0;
    if (dt >= dur) return 1;
    return smoothstep(0, dur, dt);
  }

  function cutShot(t, cuts) {
    let index = 0;
    for (let i = 0; i < cuts.length; i++) {
      if (cuts[i] <= t) index = i;
    }
    const start = cuts[index] ?? 0;
    const end = index + 1 < cuts.length ? cuts[index + 1] : start;
    return { index, local: Math.max(0, t - start), start, end, duration: Math.max(0, end - start) };
  }

  // Coordinate conversions between character/prop local frame and world frame (1200x675)
  function localToWorldPt(lx, ly, x, y, s = 1, flip = false, rot = 0) {
    const sx = lx * s * (flip ? -1 : 1);
    const sy = ly * s;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    return [x + sx * cs - sy * sn, y + sx * sn + sy * cs];
  }

  function worldToLocalPt(wx, wy, x, y, s = 1, flip = false, rot = 0) {
    const dx = wx - x;
    const dy = wy - y;
    const cs = Math.cos(-rot);
    const sn = Math.sin(-rot);
    const rx = dx * cs - dy * sn;
    const ry = dx * sn + dy * cs;
    const divX = s * (flip ? -1 : 1) || 1;
    const divY = s || 1;
    return [rx / divX, ry / divY];
  }

  // Layered camera with per-layer parallax (pan x/y + gentler zoom on far layers, stronger on front)
  function withCamera(cam, drawFn, opts = {}) {
    const c = ensureCtx();
    const cx = cam?.x ?? 0;
    const cy = cam?.y ?? 0;
    const zoom = cam?.zoom ?? 1;
    const pivotX = cam?.pivotX ?? BASE_W * 0.5;
    const pivotY = cam?.pivotY ?? BASE_H * 0.5;
    const p = opts.parallax ?? 1;
    const zp = opts.zoomParallax ?? clamp(lerp(0.28, 1.15, clamp(p / 1.4, 0, 1)), 0.15, 1.25);
    const effZoom = lerp(1, zoom, opts.exactZoom ? 1 : zp);
    const prevCamZoom = _camZoom;
    c.save();
    c.translate(pivotX - cx * p, pivotY - cy * p);
    c.scale(effZoom, effZoom);
    c.translate(-pivotX, -pivotY);
    _camZoom = prevCamZoom * Math.abs(effZoom);
    drawFn(c);
    _camZoom = prevCamZoom;
    c.restore();
  }

  // Render far -> mid -> main -> front planes cleanly with distinct parallax multipliers
  function drawLayers(cam, layers, multipliers = {}) {
    const m = {
      far: multipliers.far ?? 0.14,
      mid: multipliers.mid ?? 0.44,
      main: multipliers.main ?? 1.0,
      front: multipliers.front ?? 1.42,
    };
    const order = ["far", "mid", "main", "front"];
    for (const key of order) {
      const fn = layers && layers[key];
      if (typeof fn !== "function") continue;
      withCamera(cam, (c) => fn(c, cam, key), {
        parallax: m[key],
        zoomParallax: key === "far" ? 0.25 : key === "mid" ? 0.55 : key === "main" ? 1.0 : 1.16,
      });
    }
  }

  // Screen-space overlay outside camera (HUD, text, countdowns, answer cards, paper grain)
  function withScreenOverlay(drawFn) {
    const c = ensureCtx();
    const prevZoom = _camZoom;
    const prevScale = _activeScale;
    _camZoom = 1;
    _activeScale = 1;
    c.save();
    drawFn(c);
    c.restore();
    _camZoom = prevZoom;
    _activeScale = prevScale;
  }

  // Stationary paper texture cache (1200x675 fixed grain + short fibers)
  let _paperGrainCanvas = null;
  let _paperPoolsCanvas = null;

  function getPaperGrain() {
    if (_paperGrainCanvas) return _paperGrainCanvas;
    if (typeof document === "undefined") return null;
    const cv = document.createElement("canvas");
    cv.width = BASE_W;
    cv.height = BASE_H;
    const g = cv.getContext("2d");
    const r = rng(912);
    const img = g.createImageData(BASE_W, BASE_H);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (r() + r() - 1) * 13;
      const light = v > 0;
      img.data[i] = light ? 255 : 56;
      img.data[i + 1] = light ? 248 : 40;
      img.data[i + 2] = light ? 216 : 43;
      img.data[i + 3] = Math.abs(v);
    }
    g.putImageData(img, 0, 0);
    // Short paper fibers
    for (let j = 0; j < 4200; j++) {
      g.fillStyle = r() < 0.5 ? "rgba(255,250,224,0.08)" : "rgba(56,40,43,0.07)";
      g.beginPath();
      g.ellipse(r() * BASE_W, r() * BASE_H, 0.5 + r() * 2.2, 0.25 + r() * 0.38, r() * PI, 0, TAU);
      g.fill();
    }
    _paperGrainCanvas = cv;
    return cv;
  }

  function getPaperPools() {
    if (_paperPoolsCanvas) return _paperPoolsCanvas;
    if (typeof document === "undefined") return null;
    const cv = document.createElement("canvas");
    const pw = 640, ph = 360;
    cv.width = pw;
    cv.height = ph;
    const g = cv.getContext("2d");
    const img = g.createImageData(pw, ph);
    for (let y = 0, i = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++, i += 4) {
        const a = noise2D(x / 32, y / 26, 7);
        const b = noise2D(x / 9, y / 11, 61);
        const stain = noise2D((x + a * 10 + b * 2) / 59, (y + b * 5) / 51, 2);
        const fine = noise2D(x / 3, y / 3, 88);
        // Multi-octave watercolor bloom with soft darker drying-rim ring (matches demo/index.html!)
        const v = 25 * stain + 13 * a + 7 * b + 6 * fine - 10 * Math.exp(-Math.abs(stain - 0.3) * 24);
        const light = v > 0;
        img.data[i] = light ? 255 : 58;
        img.data[i + 1] = light ? 250 : 45;
        img.data[i + 2] = light ? 216 : 51;
        img.data[i + 3] = Math.min(255, Math.abs(v));
      }
    }
    g.putImageData(img, 0, 0);
    _paperPoolsCanvas = cv;
    return cv;
  }

  // Drawing primitives (flat fill + colored editorial outline + round caps/joins, ZERO gradients on objects!)
  function paintPath(c, p, fill, stroke = PAL.ink, lw = 1.8) {
    c.lineCap = "round";
    c.lineJoin = "round";
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke && lw > 0) {
      c.strokeStyle = stroke;
      c.lineWidth = inkWidth(lw, true);
      c.stroke(p);
    }
  }

  function poly(pts, fill, stroke = PAL.ink, lw = 2.0, closed = true) {
    const c = ensureCtx();
    if (!pts || pts.length < 2) return;
    const p = new Path2D();
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    if (closed) p.closePath();
    paintPath(c, p, closed ? fill : null, stroke, lw);
  }

  function shape(d, fill, stroke = PAL.ink, lw = 2.0) {
    const c = ensureCtx();
    paintPath(c, new Path2D(d), fill, stroke, lw);
  }

  function strokeLine(x1, y1, x2, y2, stroke = PAL.ink, lw = 2.0) {
    const c = ensureCtx();
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = stroke;
    c.lineWidth = inkWidth(lw, false);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
  }

  function limb(ax, ay, jx, jy, ex, ey, fillCol, outerW, innerW, strokeCol = PAL.ink) {
    const c = ensureCtx();
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(jx, jy);
    c.lineTo(ex, ey);
    if (strokeCol && outerW > innerW) {
      const border = outerW - innerW;
      const denom = _strokeComp ? clamp(Math.abs(_activeScale * _camZoom), 0.58, 3.5) : 1;
      c.strokeStyle = strokeCol;
      c.lineWidth = innerW + (border / denom);
      c.stroke();
    }
    c.strokeStyle = fillCol;
    c.lineWidth = innerW;
    c.stroke();
    c.restore();
  }

  function oval(x, y, rx, ry = rx, fill = null, stroke = null, lw = 2.0, rot = 0) {
    const c = ensureCtx();
    const p = new Path2D();
    p.ellipse(x, y, Math.max(0.2, rx), Math.max(0.2, ry), rot, 0, TAU);
    paintPath(c, p, fill, stroke, lw);
  }

  function roundRect(x, y, w, h, r = 6, fill = null, stroke = null, lw = 2.0) {
    const c = ensureCtx();
    const p = new Path2D();
    p.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    paintPath(c, p, fill, stroke, lw);
  }

  // Soft flat shadow disc on the ground
  function groundShadow(x, y, rx, ry = rx * 0.16, col = "rgba(56,40,43,0.18)") {
    oval(x, y, rx, ry, col, null, 0);
  }

  function drawText(text, x, y, opts = {}) {
    const c = ensureCtx();
    const str = String(text ?? "").normalize("NFC");
    const {
      size = 24,
      weight = 700,
      font = FONT_SANS,
      color = PAL.ink,
      align = "center",
      baseline = "middle",
      stroke = null,
      strokeWidth = 0,
      maxWidth = undefined,
    } = opts;
    c.save();
    c.font = `${weight} ${size}px ${font}`;
    c.textAlign = align;
    c.textBaseline = baseline;
    c.lineJoin = "round";
    if (stroke && strokeWidth > 0) {
      c.strokeStyle = stroke;
      c.lineWidth = strokeWidth;
      maxWidth !== undefined ? c.strokeText(str, x, y, maxWidth) : c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    maxWidth !== undefined ? c.fillText(str, x, y, maxWidth) : c.fillText(str, x, y);
    c.restore();
  }

  // Deterministic Vietnamese-safe word wrapping helper
  function wrapTextLines(text, maxWidth, opts = {}) {
    const c = ensureCtx();
    const { size = 22, weight = 700, font = FONT_SANS } = opts;
    const paragraphs = String(text ?? "").normalize("NFC").split(/\r?\n/);
    const lines = [];
    c.save();
    c.font = `${weight} ${size}px ${font}`;
    for (const para of paragraphs) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) {
        lines.push("");
        continue;
      }
      let cur = words[0];
      for (let i = 1; i < words.length; i++) {
        const next = `${cur} ${words[i]}`;
        if (c.measureText(next).width <= maxWidth) {
          cur = next;
        } else {
          lines.push(cur);
          cur = words[i];
        }
      }
      lines.push(cur);
    }
    c.restore();
    return lines;
  }

  // Single shared dual-aspect subtitle renderer (always drawn in TRUE output pixels, outside camera!)
  const _subtitleWarned = new Set();
  function resolveSpeakerBadge(speaker, accent) {
    const raw = String(speaker || "").trim();
    if (!raw) return { label: "", color: accent || "#3C678F" };
    const low = raw.toLowerCase();
    if (low === "nam" || low === "ban nam" || low === "bạn nam") return { label: "Bạn nam", color: accent || "#3C678F" };
    if (low === "nu" || low === "nữ" || low === "ban nu" || low === "bạn nữ") return { label: "Bạn nữ", color: accent || "#C55551" };
    if (low === "co" || low === "cô" || low === "cogiao" || low === "cô giáo") return { label: "Cô giáo", color: accent || "#4C6353" };
    if (low === "thay" || low === "thầy" || low === "thaygiao" || low === "thầy giáo") return { label: "Thầy giáo", color: accent || "#3C678F" };
    return { label: raw, color: accent || "#3C678F" };
  }

  function wrapLinesOnCtx(c, text, maxWidth, fontStr) {
    const paras = String(text ?? "").normalize("NFC").split(/\r?\n/);
    const lines = [];
    c.font = fontStr;
    for (const para of paras) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) continue;
      let cur = words[0];
      for (let i = 1; i < words.length; i++) {
        const next = `${cur} ${words[i]}`;
        if (c.measureText(next).width <= maxWidth) {
          cur = next;
        } else {
          lines.push(cur);
          cur = words[i];
        }
      }
      lines.push(cur);
    }
    return lines.length ? lines : [""];
  }

  function roundRectOnCtx(c, x, y, w, h, r, fill, stroke, lw = 0) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke && lw > 0) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }

  // Usage: Items.kit.drawSubtitle(ctx, { speaker, text, accent, W, H, isPortrait })
  //    or: Items.kit.drawSubtitle({ speaker, text, accent, W, H, isPortrait })
  function drawSubtitle(ctxOrOpts, maybeOpts) {
    let c, opts;
    if (ctxOrOpts && typeof ctxOrOpts.save === "function") {
      c = ctxOrOpts;
      opts = maybeOpts || {};
    } else {
      c = ensureCtx();
      opts = ctxOrOpts || {};
    }
    const text = String(opts.text ?? opts.caption ?? "").trim();
    if (!text) return;

    const W = Number(opts.W || (c.canvas && c.canvas.width) || (opts.isPortrait ? 1080 : 1920));
    const H = Number(opts.H || (c.canvas && c.canvas.height) || (opts.isPortrait ? 1920 : 1080));
    const isPortrait = typeof opts.isPortrait === "boolean" ? opts.isPortrait : H > W;
    const font = opts.font || FONT_SANS;
    const { label, color: badgeColor } = resolveSpeakerBadge(opts.speaker, opts.accent);

    c.save();
    // Draw strictly in native output pixels so 1200x675 scaling NEVER distorts subtitle font px!
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.textBaseline = "middle";

    if (!isPortrait) {
      // 16:9 (1920x1080): font 35px, speaker inline same row, 1 line = 70px, 2 lines = 110px, bottom gap 24px
      const fontSize = 35;
      const lineH = 42;
      const fontStr = `800 ${fontSize}px ${font}`;
      const badgeFontStr = `800 23px ${font}`;
      const maxBoxW = Math.min(1740, W - 120);
      const padX = 24;
      const gapBadge = label ? 20 : 0;

      c.font = badgeFontStr;
      const badgeW = label ? Math.ceil(c.measureText(label.normalize("NFC")).width) + 34 : 0;
      const maxTextW = Math.max(200, maxBoxW - padX * 2 - badgeW - gapBadge);

      let lines = wrapLinesOnCtx(c, text, maxTextW, fontStr);
      if (lines.length > 2) {
        if (!_subtitleWarned.has(text)) {
          _subtitleWarned.add(text);
          console.warn(`[drawSubtitle 16:9] Câu dài quá 2 dòng ở cỡ ${fontSize}px — hãy tách thành nhiều cue thay vì thu nhỏ chữ: "${text}"`);
        }
        lines = lines.slice(0, 2);
      }
      c.font = fontStr;
      const measuredMax = Math.max(...lines.map((ln) => c.measureText(ln).width), 160);
      const boxW = Math.min(maxBoxW, Math.ceil(padX * 2 + badgeW + gapBadge + measuredMax + 8));
      const boxH = lines.length === 1 ? 70 : 110;
      const bx = Math.round((W - boxW) * 0.5);
      const by = Math.round(H - 24 - boxH);

      roundRectOnCtx(c, bx + 4, by + 5, boxW, boxH, 16, "rgba(56,40,43,0.16)", null, 0);
      roundRectOnCtx(c, bx, by, boxW, boxH, 16, "#FFF8E6", "#5E4D45", 2.8);

      let textStartX = bx + padX;
      if (label) {
        const badgeH = 44;
        const badgeY = Math.round(by + (boxH - badgeH) * 0.5);
        roundRectOnCtx(c, bx + padX, badgeY, badgeW, badgeH, 11, badgeColor, null, 0);
        c.font = badgeFontStr;
        c.fillStyle = "#FFF8E6";
        c.textAlign = "center";
        c.fillText(label.normalize("NFC"), bx + padX + badgeW * 0.5, badgeY + badgeH * 0.5 + 1);
        textStartX = bx + padX + badgeW + gapBadge;
      }

      c.font = fontStr;
      c.fillStyle = "#38282B";
      c.textAlign = "left";
      const firstY = lines.length === 1 ? by + boxH * 0.5 + 1 : by + (boxH - lineH) * 0.5 + 1;
      lines.forEach((ln, i) => {
        c.fillText(ln, textStartX, firstY + i * lineH);
      });
    } else {
      // 9:16 (1080x1920): font 46px, max 2 lines, max width 920px, bottom gap 320px (clear of Shorts/TikTok UI!)
      const fontSize = 46;
      const lineH = 58;
      const fontStr = `800 ${fontSize}px ${font}`;
      const badgeFontStr = `800 26px ${font}`;
      const maxBoxW = Math.min(920, W - 160); // 80px side margins!
      const padX = 32;
      const maxTextW = Math.max(200, maxBoxW - padX * 2);

      let lines = wrapLinesOnCtx(c, text, maxTextW, fontStr);
      if (lines.length > 2) {
        if (!_subtitleWarned.has(text)) {
          _subtitleWarned.add(text);
          console.warn(`[drawSubtitle 9:16] Câu dài quá 2 dòng ở cỡ ${fontSize}px — hãy tách thành nhiều cue thay vì thu nhỏ chữ: "${text}"`);
        }
        lines = lines.slice(0, 2);
      }
      c.font = fontStr;
      const measuredMax = Math.max(...lines.map((ln) => c.measureText(ln).width), 200);
      const boxW = Math.min(maxBoxW, Math.max(label ? 320 : 280, Math.ceil(measuredMax + padX * 2 + 8)));
      const boxH = lines.length === 1 ? 102 : 160;
      const bx = Math.round((W - boxW) * 0.5);
      const by = Math.round(H - 320 - boxH);

      roundRectOnCtx(c, bx + 5, by + 6, boxW, boxH, 22, "rgba(56,40,43,0.18)", null, 0);
      roundRectOnCtx(c, bx, by, boxW, boxH, 22, "#FFF8E6", "#5E4D45", 3.2);

      if (label) {
        c.font = badgeFontStr;
        const badgeW = Math.ceil(c.measureText(label.normalize("NFC")).width) + 40;
        const badgeH = 44;
        const badgeX = bx + 26;
        const badgeY = by - 24;
        roundRectOnCtx(c, badgeX, badgeY, badgeW, badgeH, 12, badgeColor, "#FFF8E6", 2.4);
        c.fillStyle = "#FFF8E6";
        c.textAlign = "center";
        c.fillText(label.normalize("NFC"), badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 1);
      }

      c.font = fontStr;
      c.fillStyle = "#38282B";
      c.textAlign = "center";
      const firstY = lines.length === 1 ? by + boxH * 0.5 + 4 : by + (boxH - lineH) * 0.5 + 8;
      lines.forEach((ln, i) => {
        c.fillText(ln, W * 0.5, firstY + i * lineH);
      });
    }

    c.restore();
  }

  // Apply standard item transform: (x, y) + { s, rot, flip, alpha, noStrokeComp }
  function withItemTransform(x, y, opts, drawFn) {
    const c = ensureCtx();
    const o = opts || {};
    const s = o.s ?? 1;
    const rot = o.rot ?? 0;
    const flip = o.flip ? -1 : 1;
    const alpha = clamp(o.alpha ?? 1, 0, 1);
    if (alpha <= 0.001 || s === 0) return;
    const prevScale = _activeScale;
    const prevComp = _strokeComp;
    if (o.noStrokeComp) _strokeComp = false;
    _activeScale = prevScale * Math.abs(s);
    c.save();
    c.translate(x ?? 0, y ?? 0);
    if (rot) c.rotate(rot);
    c.scale(s * flip, s);
    c.globalAlpha *= alpha;
    c.lineCap = "round";
    c.lineJoin = "round";
    drawFn(c, o, _t);
    c.restore();
    _activeScale = prevScale;
    _strokeComp = prevComp;
  }

  // Soft matte watercolor paper wash strictly for BACKDROPS (walls, skies, distant grounds — mirrors demo/index.html `sky()`)
  function washBackdrop(x, y, w, h, topCol, botCol = topCol, poolAlpha = 0.44) {
    const c = ensureCtx();
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    if (topCol !== botCol) {
      const grad = c.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, topCol);
      grad.addColorStop(1, botCol);
      c.fillStyle = grad;
    } else {
      c.fillStyle = topCol;
    }
    c.fillRect(x, y, w, h);
    const pools = getPaperPools();
    if (pools && poolAlpha > 0) {
      c.globalAlpha = poolAlpha;
      c.drawImage(pools, x, y, w, h);
    }
    c.restore();
  }

  // Delicate organic hand-drawn wood grain lines inside a rectangle
  function drawWoodGrain(x, y, w, h, col = "rgba(80,59,49,0.28)", seed = 17, count = 6, vertical = false) {
    const c = ensureCtx();
    const r = rng(seed);
    c.save();
    c.beginPath();
    c.rect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));
    c.clip();
    c.strokeStyle = col;
    c.lineCap = "round";
    for (let i = 0; i < count; i++) {
      c.lineWidth = 0.9 + r() * 1.1;
      c.beginPath();
      if (vertical) {
        const lx = x + ((i + 0.35 + r() * 0.4) / count) * w;
        const bend = (r() - 0.5) * 6;
        c.moveTo(lx, y);
        c.quadraticCurveTo(lx + bend, y + h * 0.5, lx + (r() - 0.5) * 4, y + h);
      } else {
        const ly = y + ((i + 0.35 + r() * 0.4) / count) * h;
        const bend = (r() - 0.5) * 5;
        c.moveTo(x, ly);
        c.quadraticCurveTo(x + w * 0.5, ly + bend, x + w, ly + (r() - 0.5) * 4);
      }
      c.stroke();
    }
    c.restore();
  }

  // Organic uninked multi-lobe paper cloud (mirrors demo/index.html `cloud()`)
  function drawSoftCloud(x, y, s = 1, col = "#FFFBE8") {
    const c = ensureCtx();
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    shape("M-122 5Q-121 -2 -89 -2Q-85 -19 -58 -16C-60 -41 -27 -54 -10 -42C9 -80 66 -59 63 -24Q96 -29 94 -9Q119 -8 125 3Q91 10 -122 5Z", col, null, 0);
    c.restore();
  }

  // Delicate curly breeze ribbon (mirrors demo/index.html `breeze()`)
  function drawBreeze(x, y, s = 1, col = "rgba(255,248,222,0.72)") {
    const c = ensureCtx();
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    shape("M-127 26C-61 37 67 21 53 -12C41 -35 14 -9 40 6Q68 21 144 2", null, col, 1.8);
    shape("M-97 37Q-30 39 5 31", null, col, 1.3);
    c.restore();
  }

  // Organic scalloped foliage crown with dappled gouache pigment spots & tiny leaf marks (mirrors demo/index.html `crown()`)
  function drawScallopedCrown(x, y, rx = 86, ry = 50, colTop = "#8C9D62", colBot = "#4E683B", seed = 57) {
    const c = ensureCtx();
    const r = rng(seed);
    c.save();
    c.translate(x, y);
    const n = 26;
    let d = `M${rx.toFixed(1)} 0`;
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n;
      const b = (TAU * (j + 1)) / n;
      const m = (a + b) / 2;
      const swell = 1.07 + 0.19 * r();
      const rad = j === n - 1 ? 1 : 0.9 + 0.14 * r();
      d += `Q${(rx * swell * Math.cos(m)).toFixed(1)} ${(ry * swell * Math.sin(m)).toFixed(1)} ${(rx * rad * Math.cos(b)).toFixed(1)} ${(ry * rad * Math.sin(b)).toFixed(1)}`;
    }
    const p = new Path2D(d + "Z");
    c.save();
    c.fillStyle = colTop;
    c.fill(p);
    c.clip(p);
    // Soft underside foliage mass (cut-paper shadow layer)
    c.fillStyle = colBot;
    c.beginPath();
    c.ellipse(rx * 0.08, ry * 0.45, rx * 1.15, ry * 0.72, 0, 0, TAU);
    c.fill();
    // Dappled pigment marks & tiny curved leaf flecks
    const count = Math.min(54, Math.max(24, Math.round((rx * ry) / 140)));
    for (let i = 0; i < count; i++) {
      const ang = r() * TAU;
      const dist = Math.sqrt(r());
      const dx = rx * 0.92 * Math.cos(ang) * dist;
      const dy = ry * 0.88 * Math.sin(ang) * dist;
      oval(dx, dy, 4 + r() * 10, 2.5 + r() * 6, i % 3 ? "rgba(180,187,100,0.18)" : "rgba(38,54,45,0.22)", null, 0, r());
      if (i % 5 === 0) {
        c.save();
        c.translate(dx, dy);
        c.rotate(r() - 0.5);
        shape("M-6 1Q-2 5 2 1Q6 4 9 -1", null, "rgba(47,72,45,0.45)", 1.3);
        c.restore();
      }
    }
    c.restore();
    // Delicate foliage-colored outline
    paintPath(c, p, null, INK.foliage, 1.3);
    c.restore();
  }

  // Apply stationary paper overlay across viewport (call OUTSIDE camera zoom/pan!)
  function applyPaperGrain(ctx, w = BASE_W, h = BASE_H, grainAlpha = 0.55, poolAlpha = 0.16) {
    const targetCtx = ctx || _ctx;
    if (!targetCtx) return;
    const pools = getPaperPools();
    const grain = getPaperGrain();
    targetCtx.save();
    if (pools && poolAlpha > 0) {
      targetCtx.globalAlpha = poolAlpha;
      targetCtx.drawImage(pools, 0, 0, w, h);
    }
    if (grain && grainAlpha > 0) {
      targetCtx.globalAlpha = grainAlpha;
      targetCtx.drawImage(grain, 0, 0, w, h);
    }
    targetCtx.restore();
  }

  // Color darken helper for clean flat second-cut shade shapes
  function shadeHex(hex, amt = -0.18) {
    if (!hex || typeof hex !== "string" || !hex.startsWith("#") || hex.length < 7) return hex;
    const n = parseInt(hex.slice(1, 7), 16);
    const f = (ch) => clamp(Math.round(ch * (1 + amt)), 0, 255);
    const r = f((n >> 16) & 255);
    const g = f((n >> 8) & 255);
    const b = f(n & 255);
    return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  }

  // Blink curve (pure function of t)
  function blinkFactor(t, period = 3.6, offset = 0) {
    const phase = ((t + offset) % period + period) % period;
    return 1 - 0.92 * smoothstep(0.14, 0.02, Math.abs(phase - (period - 0.45)));
  }

  // --- HELD PROP MINI-RENDERERS (attached to hand anchor) ---
  function drawHeldProp(kind, hx, hy, opts = {}) {
    if (!kind) return;
    const c = ensureCtx();
    const rot = opts.camRot || 0;
    const sc = opts.camScale ?? 1;
    c.save();
    if (rot || sc !== 1) {
      c.translate(hx, hy);
      if (rot) c.rotate(rot);
      if (sc !== 1) c.scale(sc, sc);
      c.translate(-hx, -hy);
    }
    if (kind === "tao") {
      // Mini apple in hand
      drawTaoRaw(hx, hy - 10, 0.34, {});
    } else if (kind === "sach") {
      roundRect(hx - 6, hy - 22, 28, 22, 3, PAL.coatBlue, PAL.ink, 1.8);
      roundRect(hx - 3, hy - 19, 22, 16, 2, PAL.milk, null, 0);
      strokeLine(hx + 8, hy - 19, hx + 8, hy - 3, PAL.ink, 1.4);
    } else if (kind === "but") {
      // Symmetric pencil rotated up-right (-45°) so TIP points forward at the board & eraser stays behind hand!
      c.save();
      c.translate(hx, hy);
      c.rotate(-PI / 4);
      // Pink eraser (behind hand)
      roundRect(-20, -3.6, 8, 7.2, 2.2, PAL.peach, PAL.ink, 1.5);
      // Metal ferrule
      roundRect(-13, -3.6, 5, 7.2, 1.0, PAL.grayLight, PAL.ink, 1.4);
      // Yellow wooden barrel (hand grips cleanly near x = 0)
      roundRect(-8, -3.6, 26, 7.2, 1.0, PAL.gold, PAL.ink, 1.5);
      // Sharpened wooden cone pointing forward (+x -> up-right)
      poly([[18, -3.6], [30, 0], [18, 3.6]], PAL.cream, PAL.ink, 1.5);
      // Graphite tip
      poly([[25.5, -1.35], [30, 0], [25.5, 1.35]], PAL.ink, PAL.ink, 0.8);
      c.restore();
    } else if (kind === "cup") {
      poly([[hx - 11, hy - 22], [hx + 11, hy - 22], [hx + 7, hy - 4], [hx - 7, hy - 4]], PAL.gold, PAL.ink, 1.8);
      strokeLine(hx, hy - 4, hx, hy + 4, PAL.goldDark, 3.5);
      roundRect(hx - 8, hy + 3, 16, 5, 2, PAL.woodDark, PAL.ink, 1.4);
    } else if (typeof kind === "function") {
      kind(c, hx, hy);
    }
    c.restore();
  }

  // --- SHARED HUMAN SKELETON (2-bone IK limbs, customizable hair/skin/clothes/glasses/bag/prop) ---
  const ACTIONS = [
    "dung", "di", "chay", "nhay", "ngoi", "goPhim", "vayTay",
    "gioTay", "chiTay", "gioiThieu", "suyNghi", "voTay", "vietBang", "camDo", "reoMung",
  ];
  const EXPRESSIONS = [
    "binhThuong", "vui", "ngacNhien", "buon", "gian", "buonNgu", "thacMac", "tuHao",
  ];
  const VIEWS = ["auto", "thang", "cheo", "ngang"];

  function resolveHumanView(action, rawView) {
    if (rawView === "thang" || rawView === "cheo" || rawView === "ngang") return rawView;
    if (action === "di" || action === "chay" || action === "ngoi" || action === "goPhim" || action === "vietBang") {
      return "ngang";
    }
    if (action === "chiTay" || action === "gioiThieu" || action === "camDo" || action === "suyNghi") {
      return "cheo";
    }
    return "thang";
  }

  function computeHumanPose(action, view, t) {
    const breathe = Math.sin(t * 2.4) * 1.4;
    const isSide = view === "ngang";
    const is34 = view === "cheo";
    const pose = {
      hipX: 0,
      hipY: -96,
      torsoLean: 0,
      headTilt: 0,
      headOffsetY: breathe * 0.6,
      lFoot: isSide ? [-4, -8] : is34 ? [-10, -8] : [-14, -8],
      rFoot: isSide ? [4, -8] : is34 ? [11, -8] : [14, -8],
      lHand: isSide ? [-2, -88 + breathe] : is34 ? [-19, -89 + breathe] : [-24, -89 + breathe],
      rHand: isSide ? [3, -88 + breathe] : is34 ? [21, -89 + breathe] : [24, -89 + breathe],
      kneeBend: -1, // forward (+x)
      // Resting arms slightly straighter & natural (elbow gently back/out!)
      elbowBendL: 1,
      elbowBendR: isSide ? 1 : -1,
      showFootAngleL: 0,
      showFootAngleR: 0,
      gazeShift: isSide ? 1 : is34 ? 1 : 0,
    };

    const sW = Math.sin(t * 6.0);
    const cW = Math.cos(t * 6.0);
    const sR = Math.sin(t * 10.5);
    const cR = Math.cos(t * 10.5);

    switch (action) {
      case "di": {
        const bounce = Math.abs(sW) * 4.5;
        pose.hipY = -94 - bounce;
        pose.torsoLean = isSide ? 0.08 : 0.05;
        const stride = isSide ? 26 : 22;
        pose.lFoot = [-sW * stride, -8 - Math.max(0, -cW) * 12];
        pose.rFoot = [sW * stride, -8 - Math.max(0, cW) * 12];
        pose.showFootAngleL = -cW * 0.14;
        pose.showFootAngleR = cW * 0.14;
        if (isSide) {
          // Natural opposing arm swing in side profile!
          pose.lHand = [sW * 24, -100 - Math.abs(sW) * 6];
          pose.rHand = [-sW * 24, -100 - Math.abs(sW) * 6];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        } else {
          pose.lHand = [-20 + sW * 18, -98 - Math.abs(sW) * 5];
          pose.rHand = [20 - sW * 18, -98 - Math.abs(sW) * 5];
        }
        break;
      }
      case "chay": {
        const bounce = Math.abs(sR) * 10;
        pose.hipY = -91 - bounce;
        pose.torsoLean = isSide ? 0.25 : 0.2;
        pose.headTilt = -0.12;
        pose.lFoot = [-sR * 36, -8 - Math.max(0, -cR) * 24];
        pose.rFoot = [sR * 36, -8 - Math.max(0, cR) * 24];
        pose.showFootAngleL = -cR * 0.26;
        pose.showFootAngleR = cR * 0.26;
        if (isSide) {
          pose.lHand = [14 + sR * 28, -122 + Math.abs(sR) * 4];
          pose.rHand = [14 - sR * 28, -122 + Math.abs(sR) * 4];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        } else {
          pose.lHand = [8 + sR * 26, -124 + cR * 8];
          pose.rHand = [16 - sR * 26, -124 - cR * 8];
        }
        break;
      }
      case "nhay": {
        const u = (Math.sin(t * 4.6) + 1) * 0.5;
        const air = smoothstep(0.15, 0.9, u);
        pose.hipY = -94 - air * 44;
        pose.torsoLean = -0.04 * air;
        pose.lFoot = [isSide ? -8 - air * 8 : -16 - air * 8, -8 - air * 32];
        pose.rFoot = [isSide ? 10 + air * 8 : 16 + air * 8, -8 - air * 36];
        pose.lHand = [isSide ? -10 : -44, -184 - air * 14];
        pose.rHand = [isSide ? 24 : 44, -184 - air * 14];
        // Arms raised upward (-90°): bend elbows slightly outward/downward
        pose.elbowBendL = isSide ? 1 : -1;
        pose.elbowBendR = 1;
        break;
      }
      case "ngoi": {
        if (view === "thang") {
          pose.hipX = 0;
          pose.hipY = -56;
          pose.torsoLean = 0;
          pose.lFoot = [-14, -8];
          pose.rFoot = [14, -8];
          pose.lHand = [-22, -68];
          pose.rHand = [22, -68];
          pose.elbowBendL = 1;
          pose.elbowBendR = -1;
        } else {
          pose.hipX = -10;
          pose.hipY = -56;
          pose.torsoLean = 0.06;
          pose.lFoot = isSide ? [28, -8] : [22, -8];
          pose.rFoot = isSide ? [34, -8] : [36, -8];
          pose.lHand = isSide ? [30, -78] : [14, -72];
          pose.rHand = isSide ? [40, -78] : [30, -72];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        }
        break;
      }
      case "goPhim": {
        const tap1 = Math.sin(t * 20) * 3.0;
        const tap2 = Math.cos(t * 22) * 3.0;
        if (view === "thang") {
          pose.hipX = 0;
          pose.hipY = -56;
          pose.torsoLean = 0;
          pose.headTilt = 0.04;
          pose.lFoot = [-14, -8];
          pose.rFoot = [14, -8];
          pose.lHand = [-14, -74 + tap1];
          pose.rHand = [14, -73 + tap2];
          pose.elbowBendL = 1;
          pose.elbowBendR = -1;
        } else {
          pose.hipX = -10;
          pose.hipY = -58;
          pose.torsoLean = 0.14;
          pose.headTilt = 0.09;
          pose.lFoot = isSide ? [24, -8] : [22, -8];
          pose.rFoot = isSide ? [34, -8] : [36, -8];
          pose.lHand = [40, -90 + tap1];
          pose.rHand = [48, -89 + tap2];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        }
        break;
      }
      case "vayTay": {
        pose.hipY = -96;
        pose.lHand = isSide ? [-4, -90] : is34 ? [-19, -90] : [-25, -90];
        const wave = Math.sin(t * 9.5) * 14;
        pose.rHand = [isSide ? 36 + wave * 0.6 : 54 + wave * 0.6, -182 + Math.abs(wave) * 0.2];
        pose.headTilt = -0.05;
        pose.elbowBendL = 1;
        pose.elbowBendR = 1;
        break;
      }
      case "gioTay": {
        pose.hipY = -96;
        pose.lHand = isSide ? [-4, -90] : is34 ? [-19, -90] : [-25, -90];
        pose.rHand = [isSide ? 18 : 38, -206 + Math.sin(t * 3) * 3];
        pose.headTilt = -0.04;
        pose.elbowBendL = 1;
        pose.elbowBendR = 1;
        break;
      }
      case "chiTay": {
        pose.hipY = -96;
        pose.torsoLean = 0.06;
        pose.lHand = isSide ? [-4, -90] : is34 ? [-19, -90] : [-25, -90];
        pose.rHand = [isSide ? 56 : 64, -148 + Math.sin(t * 3) * 2.5];
        pose.elbowBendL = 1;
        pose.elbowBendR = 1;
        break;
      }
      case "gioiThieu": {
        pose.hipY = -96;
        pose.torsoLean = 0.02;
        const sway = Math.sin(t * 3.2) * 3.0;
        if (isSide) {
          pose.lHand = [28, -122 + sway];
          pose.rHand = [52, -132 - sway];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        } else if (is34) {
          pose.lHand = [-42, -124 + sway];
          pose.rHand = [60, -134 - sway];
          pose.elbowBendL = -1;
          pose.elbowBendR = 1;
        } else {
          pose.lHand = [-52, -128 + sway];
          pose.rHand = [52, -128 - sway];
          pose.elbowBendL = -1;
          pose.elbowBendR = 1;
        }
        break;
      }
      case "suyNghi": {
        pose.hipY = -96;
        pose.headTilt = -0.06 + Math.sin(t * 1.8) * 0.025;
        pose.lHand = [isSide ? 2 : -21, -92];
        pose.rHand = [isSide ? 20 : 18, -152 + Math.sin(t * 2) * 1.8];
        // Right elbow hangs DOWN/RIGHT beneath chin (never crosses over face!)
        pose.elbowBendL = 1;
        pose.elbowBendR = 1;
        break;
      }
      case "voTay": {
        pose.hipY = -96;
        const clap = (Math.sin(t * 14) + 1) * 0.5;
        const gap = lerp(3, 14, clap);
        if (isSide) {
          pose.lHand = [32 - gap * 0.3, -122];
          pose.rHand = [36 + gap * 0.3, -122];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        } else if (is34) {
          // Both hands visibly clap at lower chest level in 3/4 view, elbows hang naturally!
          pose.lHand = [12 - gap * 0.5, -118];
          pose.rHand = [19 + gap * 0.5, -118];
          pose.elbowBendL = 1;
          pose.elbowBendR = 1;
        } else {
          // Symmetric clap clearly centered in front of chest, elbows softly down & out!
          pose.lHand = [-gap * 0.5, -120];
          pose.rHand = [gap * 0.5, -120];
          pose.elbowBendL = 1;
          pose.elbowBendR = -1;
        }
        break;
      }
      case "vietBang": {
        pose.hipY = -96;
        pose.torsoLean = isSide ? 0.1 : 0.08;
        pose.headTilt = -0.06;
        pose.lHand = [isSide ? 10 : -22, -102];
        pose.elbowBendL = isSide ? -1 : -1;
        const wx = Math.sin(t * 7.5) * 8;
        const wy = Math.cos(t * 11) * 6;
        pose.rHand = [isSide ? 52 + wx : 60 + wx, -164 + wy];
        pose.elbowBendR = 1;
        break;
      }
      case "camDo": {
        pose.hipY = -96;
        pose.lHand = [isSide ? -4 : -19, -90];
        pose.rHand = [isSide ? 38 : 44, -128 + breathe];
        pose.elbowBendL = 1;
        pose.elbowBendR = 1;
        break;
      }
      case "reoMung": {
        const bounce = Math.abs(Math.sin(t * 7.5)) * 10;
        pose.hipY = -96 - bounce;
        pose.lFoot = [isSide ? -8 : -18, -8 - bounce * 0.2];
        pose.rFoot = [isSide ? 8 : 18, -8 - bounce * 0.2];
        const cheer = Math.sin(t * 10) * 6;
        pose.lHand = [isSide ? -12 : -44 - cheer * 0.4, -198 + Math.abs(cheer)];
        pose.rHand = [isSide ? 24 : 44 + cheer * 0.4, -198 + Math.abs(cheer)];
        pose.elbowBendL = isSide ? 1 : -1;
        pose.elbowBendR = 1;
        break;
      }
      case "dung":
      default: {
        pose.hipY = -96;
        pose.lFoot = isSide ? [-4, -8] : is34 ? [-10, -8] : [-14, -8];
        pose.rFoot = isSide ? [4, -8] : is34 ? [11, -8] : [14, -8];
        pose.lHand = isSide ? [-2, -89 + breathe] : is34 ? [-19, -89 + breathe] : [-24, -89 + breathe];
        pose.rHand = isSide ? [3, -89 + breathe] : is34 ? [21, -89 + breathe] : [24, -89 + breathe];
        pose.elbowBendL = 1;
        pose.elbowBendR = isSide ? 1 : -1;
        break;
      }
    }
    return pose;
  }

  function drawShoe(x, y, ang, view, col) {
    const c = ensureCtx();
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    if (view === "thang") {
      shape("M-7 -3L7 -3Q12 6 8 9L-8 9Q-12 6 -7 -3Z", col, PAL.ink, 1.8);
    } else {
      shape("M-7 -3L7 -3L18 3Q20 8 15 9L-8 9Z", col, PAL.ink, 1.8);
    }
    c.restore();
  }

  // Side-profile (90°) face: warm editorial pill eye, delicate blush hatch strokes, subtle brow, profile mouth!
  function drawFaceProfile(hx, hy, expr, speaking, t, glasses, skinCol = PAL.skin, extra = {}) {
    const b = extra.eyeOpen ?? blinkFactor(t, 3.6, 0.3);
    const sparkle = clamp(extra.eyeSparkle ?? 0, 0, 1);
    const gdx = clamp(extra.gazeX ?? 0, -2.2, 2.2);
    const gdy = clamp(extra.gazeY ?? 0, -2.2, 2.2);
    const ex = hx + 9.5;
    const eyeY = hy - 2;

    // Soft translucent blush + 3 diagonal editorial hatch strokes (mirrors demo/index.html gardener!)
    oval(hx + 7.5, hy + 7.5, 6.0, 3.4, "rgba(244,172,156,0.46)", null, 0);
    strokeLine(hx + 4.5, hy + 6.0, hx + 2.8, hy + 9.2, INK.cheek, 1.0);
    strokeLine(hx + 7.5, hy + 6.0, hx + 5.8, hy + 9.2, INK.cheek, 1.0);
    strokeLine(hx + 10.5, hy + 6.0, hx + 8.8, hy + 9.2, INK.cheek, 1.0);

    // Subtle ear inner curve
    shape(`M${hx - 7.5} ${hy - 1}Q${hx - 4.0} ${hy + 2} ${hx - 6.5} ${hy + 5}`, null, "#A45844", 1.15);

    // Eye & brow
    if (expr === "buonNgu") {
      strokeLine(ex - 4.2, eyeY + 1, ex + 4.2, eyeY + 1, INK.hero, 1.9);
      shape(`M${ex - 3.5} ${eyeY + 4.5}Q${ex} ${eyeY + 6.8} ${ex + 3.5} ${eyeY + 4.5}`, null, "#A4695C", 1.1);
      strokeLine(ex - 5, eyeY - 7, ex + 4.5, eyeY - 5.5, INK.hero, 1.5);
    } else if (expr === "vui" || expr === "tuHao") {
      if (sparkle > 0.25) {
        const ry = Math.max(0.6, (3.8 + sparkle * 1.4) * b);
        oval(ex + gdx * 0.4, eyeY + gdy * 0.35, 2.5 + sparkle * 0.7, ry, INK.hero, null, 0);
        oval(ex + gdx * 0.4 - 0.5, eyeY + gdy * 0.35 - 1.3, 1.15 + sparkle * 0.6, 1.25 + sparkle * 0.6, PAL.milk, null, 0);
        oval(ex + gdx * 0.4 + 1.0, eyeY + gdy * 0.35 + 1.1, 0.55 * sparkle, 0.55 * sparkle, PAL.gold, null, 0);
      } else {
        shape(`M${ex - 4} ${eyeY + 1}Q${ex + 0.5} ${eyeY - 5.2} ${ex + 4.5} ${eyeY + 1}`, null, INK.hero, 2.0);
      }
      strokeLine(ex - 4.5, eyeY - 9, ex + 4.5, expr === "tuHao" ? eyeY - 11 : eyeY - 9.5, INK.hero, 1.6);
    } else if (expr === "ngacNhien") {
      const ry = Math.max(0.5, 4.8 * b);
      if (b < 0.2) {
        strokeLine(ex - 3.5, eyeY, ex + 4, eyeY, INK.hero, 1.8);
      } else {
        oval(ex, eyeY, 4.0, ry, PAL.milk, INK.hero, 1.2);
        oval(ex + 1.2 + gdx * 0.5, eyeY + gdy * 0.4, 1.9, Math.min(ry, 2.4), INK.hero, null, 0);
        if (sparkle > 0.1) oval(ex + 0.5 + gdx * 0.5, eyeY + gdy * 0.4 - 1.1, 0.8 + sparkle * 0.5, 0.9 + sparkle * 0.5, PAL.milk, null, 0);
      }
      shape(`M${ex - 4.5} ${eyeY - 12}Q${ex + 1} ${eyeY - 17} ${ex + 5} ${eyeY - 12}`, null, INK.hero, 1.7);
    } else {
      const ry = Math.max(0.5, (3.6 + sparkle * 0.8) * b);
      if (b < 0.2) {
        strokeLine(ex - 3.5, eyeY, ex + 4, eyeY, INK.hero, 1.8);
      } else {
        // Warm editorial pill eye with tiny catchlight (tracks gaze target!)
        oval(ex + 0.5 + gdx * 0.65, eyeY + gdy * 0.55, 2.2 + sparkle * 0.5, ry, INK.hero, null, 0);
        if (ry > 2.0) oval(ex - 0.1 + gdx * 0.65, eyeY - 1.2 + gdy * 0.55, 0.75 + sparkle * 0.75, 0.85 + sparkle * 0.75, PAL.milk, null, 0);
        if (sparkle > 0.35) oval(ex + 1.4 + gdx * 0.65, eyeY + 1.0 + gdy * 0.55, 0.55 * sparkle, 0.55 * sparkle, PAL.gold, null, 0);
        shape(`M${ex - 3.2} ${eyeY - 2.6}Q${ex + 0.5} ${eyeY - 4.4} ${ex + 4.0} ${eyeY - 2.2}`, null, INK.hero, 1.2);
      }
      if (expr === "gian") strokeLine(ex - 5, eyeY - 10, ex + 5, eyeY - 6.0, INK.hero, 2.0);
      else if (expr === "buon") strokeLine(ex - 5, eyeY - 6.0, ex + 5, eyeY - 10, INK.hero, 1.6);
      else if (expr === "thacMac") shape(`M${ex - 4.5} ${eyeY - 9.5}Q${ex + 1} ${eyeY - 15} ${ex + 5} ${eyeY - 10.5}`, null, INK.hero, 1.6);
      else strokeLine(ex - 4.2, eyeY - 8.5, ex + 4.2, eyeY - 8.5, INK.hero, 1.5);
    }

    // Profile glasses (delicate editorial wire frame)
    if (glasses) {
      strokeLine(hx - 6, eyeY - 1, ex - 6.2, eyeY - 0.5, INK.soft, 1.4);
      oval(ex, eyeY, 6.2, 6.6, "rgba(255,250,240,0.2)", INK.soft, 1.6);
      strokeLine(ex + 6.2, eyeY - 0.5, ex + 7.8, eyeY - 0.2, INK.soft, 1.4);
    }

    // Delicate profile mouth
    const mx = hx + 16.5;
    const my = hy + 11.5;
    const talkOpen = speaking ? (Math.sin(t * 16) * 0.5 + 0.5) * 4.5 + 1.3 : 0;
    if (speaking && talkOpen > 2.2) {
      shape(`M${mx + 2} ${my - talkOpen * 0.55}Q${mx - 7} ${my} ${mx + 2} ${my + talkOpen * 0.65}Z`, "#9E4039", INK.hero, 1.3);
    } else if (expr === "ngacNhien") {
      oval(mx - 1.5, my + 0.5, 3.4, 4.8, "#9E4039", INK.hero, 1.3);
    } else if (expr === "vui") {
      shape(`M${mx - 7} ${my - 1}Q${mx - 1} ${my + 7.5} ${mx + 2} ${my - 1}Z`, PAL.milk, INK.hero, 1.35);
    } else if (expr === "tuHao") {
      shape(`M${mx - 7} ${my + 1}Q${mx - 1} ${my + 4.8} ${mx + 2} ${my - 2}`, null, INK.hero, 1.6);
    } else if (expr === "buon" || expr === "gian") {
      shape(`M${mx - 7} ${my + 4}Q${mx - 1} ${my - 1} ${mx + 2} ${my + 2}`, null, INK.hero, 1.55);
    } else if (expr === "buonNgu") {
      oval(mx - 2, my + 1, 2.8, 2.2, "#9E4039", INK.hero, 1.2);
    } else if (expr === "thacMac") {
      strokeLine(mx - 6, my + 2, mx + 2, my, INK.hero, 1.55);
    } else {
      shape(`M${mx - 6.5} ${my + 1}Q${mx - 1} ${my + 4.2} ${mx + 2} ${my}`, null, INK.hero, 1.55);
    }
    void skinCol;
  }

  function drawFace(hx, hy, expr, speaking, t, look = 0, skinCol = PAL.skin, glasses = false, view = "thang", extra = {}) {
    if (view === "ngang") {
      drawFaceProfile(hx, hy, expr, speaking, t, glasses, skinCol, extra);
      return;
    }
    const is34 = view === "cheo";
    const b = extra.eyeOpen ?? blinkFactor(t, 3.6, 0.3);
    const sparkle = clamp(extra.eyeSparkle ?? 0, 0, 1);
    const gdx = clamp(extra.gazeX ?? 0, -2.6, 2.6);
    const gdy = clamp(extra.gazeY ?? 0, -2.2, 2.2);
    const shift = is34 ? 4.5 : look * 1.5;
    const exL = is34 ? hx - 4.5 : hx - 10.5 + shift;
    const exR = is34 ? hx + 12.0 : hx + 10.5 + shift;
    const eyeY = hy - 2;

    // Soft translucent blush cheeks + delicate diagonal editorial hatch strokes
    const cLx = is34 ? hx - 8.5 : hx - 14 + shift;
    const cRx = is34 ? hx + 15.5 : hx + 14 + shift;
    oval(cLx, hy + 7.8, is34 ? 5.0 : 5.8, 3.2, "rgba(244,172,156,0.44)", null, 0);
    oval(cRx, hy + 7.8, is34 ? 5.0 : 5.8, 3.2, "rgba(244,172,156,0.44)", null, 0);
    for (const cx of [cLx, cRx]) {
      strokeLine(cx - 2.6, hy + 6.4, cx - 4.0, hy + 9.2, INK.cheek, 0.95);
      strokeLine(cx + 0.2, hy + 6.4, cx - 1.2, hy + 9.2, INK.cheek, 0.95);
      strokeLine(cx + 3.0, hy + 6.4, cx + 1.6, hy + 9.2, INK.cheek, 0.95);
    }

    // Subtle delicate nose tick (3/4 & gentle front bridge hint)
    if (is34) {
      shape(`M${hx + 5.6} ${hy + 0.5}Q${hx + 9.2} ${hy + 3.8} ${hx + 5.2} ${hy + 6.0}`, null, shadeHex(skinCol, -0.34), 1.35);
    } else {
      shape(`M${hx - 0.5} ${hy + 2}Q${hx + 2.2} ${hy + 4.5} ${hx - 0.5} ${hy + 6}`, null, shadeHex(skinCol, -0.28), 1.15);
    }

    // Eyes & eyebrows per expression (warm TED-Ed pill eyes on normal/thoughtful/sad!)
    if (expr === "buonNgu") {
      for (const [i, ex] of [exL, exR].entries()) {
        const w = is34 && i === 1 ? 3.8 : 4.5;
        strokeLine(ex - w, eyeY + 1, ex + w, eyeY + 1, INK.hero, 1.9);
        shape(`M${ex - 3.6} ${eyeY + 4.5}Q${ex} ${eyeY + 6.8} ${ex + 3.6} ${eyeY + 4.5}`, null, "#A4695C", 1.1);
        strokeLine(ex - w, eyeY - 7, ex + w, eyeY - 6, INK.hero, 1.5);
      }
    } else if (expr === "vui" || expr === "tuHao") {
      for (const [i, ex] of [exL, exR].entries()) {
        const w = is34 && i === 1 ? 3.8 : 4.5;
        if (sparkle > 0.25) {
          const sMul = is34 && i === 1 ? 0.88 : 1.0;
          const ry = Math.max(0.6, (3.8 + sparkle * 1.4) * b);
          oval(ex + gdx * 0.5, eyeY + gdy * 0.45, (2.6 + sparkle * 0.7) * sMul, ry, INK.hero, null, 0);
          oval(ex + gdx * 0.5 - 0.6 * sMul, eyeY + gdy * 0.45 - 1.3, (1.1 + sparkle * 0.65) * sMul, 1.2 + sparkle * 0.65, PAL.milk, null, 0);
          oval(ex + gdx * 0.5 + 1.1 * sMul, eyeY + gdy * 0.45 + 1.1, 0.55 * sparkle, 0.55 * sparkle, PAL.gold, null, 0);
        } else {
          shape(`M${ex - w} ${eyeY + 1}Q${ex} ${eyeY - 5.2} ${ex + w} ${eyeY + 1}`, null, INK.hero, 2.0);
        }
      }
      if (expr === "tuHao") {
        strokeLine(exL - 4.5, eyeY - 9, exL + 4.5, eyeY - 11, INK.hero, 1.7);
        strokeLine(exR - 4.2, eyeY - 11, exR + 4.2, eyeY - 9, INK.hero, 1.7);
      } else {
        strokeLine(exL - 4.5, eyeY - 9, exL + 4.5, eyeY - 10, INK.hero, 1.5);
        strokeLine(exR - 4.2, eyeY - 10, exR + 4.2, eyeY - 9, INK.hero, 1.5);
      }
    } else if (expr === "ngacNhien") {
      const ry = Math.max(0.5, 4.9 * b);
      for (const [i, ex] of [exL, exR].entries()) {
        const rx = 4.1 * (is34 && i === 1 ? 0.85 : 1.0);
        if (b < 0.2) {
          strokeLine(ex - 4, eyeY, ex + 4, eyeY, INK.hero, 1.8);
        } else {
          oval(ex, eyeY, rx, ry, PAL.milk, INK.hero, 1.25);
          oval(ex + (is34 ? 0.9 : look * 0.5) + gdx * 0.5, eyeY + gdy * 0.45, Math.min(rx, 2.0), Math.min(ry, 2.4), INK.hero, null, 0);
          if (sparkle > 0.1) oval(ex + gdx * 0.5, eyeY + gdy * 0.45 - 1.1, 0.8 + sparkle * 0.55, 0.9 + sparkle * 0.55, PAL.milk, null, 0);
        }
        shape(`M${ex - 4.5} ${eyeY - 12}Q${ex} ${eyeY - 17} ${ex + 4.5} ${eyeY - 12}`, null, INK.hero, 1.7);
      }
    } else {
      const ry = Math.max(0.5, (3.6 + sparkle * 0.9) * b);
      for (const [i, ex] of [exL, exR].entries()) {
        const sMul = is34 && i === 1 ? 0.88 : 1.0;
        if (b < 0.2) {
          strokeLine(ex - 3.8, eyeY, ex + 3.8, eyeY, INK.hero, 1.8);
        } else {
          // Warm dark ink editorial eye + soft top lid + tiny cream catchlight (tracks gaze!)
          oval(ex + (is34 ? 0.6 : look * 0.4) + gdx * 0.65, eyeY + gdy * 0.55, (2.35 + sparkle * 0.5) * sMul, ry, INK.hero, null, 0);
          if (ry > 2.0) oval(ex - 0.1 + (is34 ? 0.6 : 0) + gdx * 0.65, eyeY - 1.25 + gdy * 0.55, (0.8 + sparkle * 0.75) * sMul, 0.9 + sparkle * 0.75, PAL.milk, null, 0);
          if (sparkle > 0.35) oval(ex + 1.2 * sMul + gdx * 0.65, eyeY + 1.05 + gdy * 0.55, 0.55 * sparkle, 0.55 * sparkle, PAL.gold, null, 0);
          shape(`M${ex - 3.6 * sMul} ${eyeY - 2.6}Q${ex} ${eyeY - 4.3} ${ex + 3.6 * sMul} ${eyeY - 2.4}`, null, INK.hero, 1.15);
        }
        if (expr === "gian") {
          const y1 = i === 0 ? eyeY - 10.5 : eyeY - 6.5;
          const y2 = i === 0 ? eyeY - 6.5 : eyeY - 10.5;
          strokeLine(ex - 4.5, y1, ex + 4.5, y2, INK.hero, 1.9);
        } else if (expr === "buon") {
          const y1 = i === 0 ? eyeY - 6.5 : eyeY - 10.5;
          const y2 = i === 0 ? eyeY - 10.5 : eyeY - 6.5;
          strokeLine(ex - 4.5, y1, ex + 4.5, y2, INK.hero, 1.6);
        } else if (expr === "thacMac") {
          if (i === 0) strokeLine(ex - 4.5, eyeY - 8, ex + 4.5, eyeY - 9, INK.hero, 1.6);
          else shape(`M${ex - 4.5} ${eyeY - 10.5}Q${ex} ${eyeY - 15.5} ${ex + 4.5} ${eyeY - 10.5}`, null, INK.hero, 1.6);
        } else {
          strokeLine(ex - 4.2, eyeY - 8.5, ex + 4.2, eyeY - 8.8, INK.hero, 1.55);
        }
      }
    }

    // Glasses (delicate wire editorial frames)
    if (glasses) {
      const grxL = 7.4;
      const grxR = is34 ? 6.4 : 7.4;
      oval(exL, eyeY, grxL, 6.6, "rgba(255,250,240,0.2)", INK.soft, 1.55);
      oval(exR, eyeY, grxR, 6.6, "rgba(255,250,240,0.2)", INK.soft, 1.55);
      strokeLine(exL + grxL, eyeY - 0.5, exR - grxR, eyeY - 0.5, INK.soft, 1.55);
    }

    // Mouth (with optional speaking animation `noi`)
    const mx = is34 ? hx + 5.5 : hx + shift * 0.5;
    const my = hy + 11.2;
    const talkOpen = speaking ? (Math.sin(t * 16) * 0.5 + 0.5) * 4.8 + 1.4 : 0;

    if (speaking && talkOpen > 2.2) {
      oval(mx, my, is34 ? 4.5 : 5.2, talkOpen * 0.82, "#9E4039", INK.hero, 1.35);
      oval(mx, my + talkOpen * 0.32, 2.4, talkOpen * 0.28, PAL.peach, null, 0);
    } else if (expr === "ngacNhien") {
      oval(mx, my + 1, is34 ? 3.6 : 4.2, 5.4, "#9E4039", INK.hero, 1.35);
    } else if (expr === "vui") {
      shape(`M${mx - 7.2} ${my - 1}Q${mx} ${my + 9.2} ${mx + 7.2} ${my - 1}Z`, PAL.milk, INK.hero, 1.4);
    } else if (expr === "tuHao") {
      shape(`M${mx - 6.8} ${my}Q${mx + 1} ${my + 6.5} ${mx + 7.2} ${my - 2.6}`, null, INK.hero, 1.7);
    } else if (expr === "buon" || expr === "gian") {
      shape(`M${mx - 6.2} ${my + 4}Q${mx} ${my - 3.2} ${mx + 6.2} ${my + 4}`, null, INK.hero, 1.6);
    } else if (expr === "buonNgu") {
      oval(mx, my + 1, 3.5, 2.5, "#9E4039", INK.hero, 1.25);
    } else if (expr === "thacMac") {
      strokeLine(mx - 4.8, my + 2, mx + 4.8, my - 1, INK.hero, 1.6);
    } else {
      shape(`M${mx - 5.6} ${my}Q${mx} ${my + 4.4} ${mx + 5.6} ${my}`, null, INK.hero, 1.55);
    }
  }

  // Organic mitten hand silhouette (thumb + rounded palm instead of flat circle dot!)
  function drawEditorialHand(hx, hy, fill, stroke = INK.wood) {
    const c = ensureCtx();
    c.save();
    c.translate(hx, hy);
    shape("M-5.2 -2.4C-6.2 3.2 -2.5 6.8 2.4 5.8C6.4 4.8 7.6 0.2 5.4 -3.2Q3.8 -6.4 1.6 -5.0Q-0.6 -7.2 -2.8 -4.6Q-4.5 -4.4 -5.2 -2.4Z", fill, stroke, 1.35);
    c.restore();
  }

  // Solve full human rig (IK limbs + optional external world targets + gaze vector + world anchor map)
  function solveHumanRig(x, y, opts, defaults, t = _t) {
    const cfg = Object.assign({}, defaults, opts || {});
    const s = cfg.s ?? 1;
    const rot = cfg.rot ?? 0;
    const flip = !!cfg.flip;
    const action = ACTIONS.includes(cfg.hanhDong) ? cfg.hanhDong : "dung";
    const expr = EXPRESSIONS.includes(cfg.bieuCam) ? cfg.bieuCam : "binhThuong";
    const view = resolveHumanView(action, cfg.huong || "auto");
    const isSide = view === "ngang";
    const is34 = view === "cheo";

    const pose = computeHumanPose(action, view, t);
    // Optional ground-locked walk cycle driven strictly by world distance
    if (typeof cfg.walkDist === "number") {
      Object.assign(pose, walkCycle(cfg.walkDist, { s, run: action === "chay", strideLocal: cfg.strideLocal }));
    }
    // External pose overrides in character-local coordinates
    if (cfg.pose && typeof cfg.pose === "object") {
      for (const key of Object.keys(cfg.pose)) {
        if (cfg.pose[key] !== undefined) pose[key] = cfg.pose[key];
      }
    }
    // External world-space IK targets (automatically converted across x, y, s, flip, rot!)
    const w2l = (pt) => worldToLocalPt(pt[0], pt[1], x ?? 0, y ?? 0, s, flip, rot);
    if (cfg.lFootWorld) pose.lFoot = w2l(cfg.lFootWorld);
    if (cfg.rFootWorld) pose.rFoot = w2l(cfg.rFootWorld);
    if (cfg.lHandWorld) pose.lHand = w2l(cfg.lHandWorld);
    if (cfg.rHandWorld) pose.rHand = w2l(cfg.rHandWorld);

    const hipX = pose.hipX;
    const hipY = pose.hipY;
    const legLen1 = 44;
    const legLen2 = 44;
    const hipL = isSide ? [hipX - 2, hipY] : is34 ? [hipX - 6, hipY] : [hipX - 10, hipY];
    const hipR = isSide ? [hipX + 2, hipY] : is34 ? [hipX + 7, hipY] : [hipX + 10, hipY];
    const kbL = pose.kneeBendL ?? pose.kneeBend;
    const kbR = pose.kneeBendR ?? pose.kneeBend;
    // Khi ngồi hướng thẳng ("thang"), 2D IK không rút ngắn được đùi theo trục sâu (+Z), dễ gây gập hai gối cùng bên (<<)
    // hoặc bè như chân ếch (<>). Tự thu ngắn đùi hướng về phía người xem nếu không truyền riêng kneeBendL/kneeBendR
    // (kể cả khi người gọi chỉ đặt pose.hipY >= -74 mà quên truyền hanhDong: "ngoi").
    const hipSeated = pose.hipY >= -74 && action !== "nhay" && action !== "chay" && action !== "di";
    const isFrontSeated = !isSide && !is34
      && (action === "ngoi" || action === "goPhim" || hipSeated)
      && cfg.pose?.kneeBendL === undefined
      && cfg.pose?.kneeBendR === undefined;
    const solveFrontSeatedLeg = (hip, foot, side) => {
      const kx = lerp(hip[0], foot[0], 0.35) + side * 1.6;
      const ky = hip[1] + clamp((foot[1] - hip[1]) * 0.34, 10, 18);
      return { jx: kx, jy: ky, ex: foot[0], ey: foot[1] };
    };
    const ikLegL = isFrontSeated
      ? solveFrontSeatedLeg(hipL, pose.lFoot, -1)
      : solveIK(hipL[0], hipL[1], pose.lFoot[0], pose.lFoot[1], legLen1, legLen2, kbL);
    const ikLegR = isFrontSeated
      ? solveFrontSeatedLeg(hipR, pose.rFoot, 1)
      : solveIK(hipR[0], hipR[1], pose.rFoot[0], pose.rFoot[1], legLen1, legLen2, kbR);

    const shL = isSide ? [-1, -48] : is34 ? [-11, -48] : [-16, -48];
    const shR = isSide ? [2, -48] : is34 ? [12, -48] : [16, -48];
    const toTorsoLocal = (pt) => {
      const dx = pt[0] - hipX;
      const dy = pt[1] - hipY;
      const cs = Math.cos(-pose.torsoLean);
      const sn = Math.sin(-pose.torsoLean);
      return [dx * cs - dy * sn, dx * sn + dy * cs];
    };
    const torsoToChar = (pt) => {
      const cs = Math.cos(pose.torsoLean);
      const sn = Math.sin(pose.torsoLean);
      return [hipX + pt[0] * cs - pt[1] * sn, hipY + pt[0] * sn + pt[1] * cs];
    };
    const lh = toTorsoLocal(pose.lHand);
    const rh = toTorsoLocal(pose.rHand);
    const armLen1 = 29;
    const armLen2 = 27;
    // Khi ngồi hướng thẳng đặt tay lên bàn, 2D IK đẩy khuỷu bè ngang ngang vai ("cánh cua") vì cẳng tay chưa rút ngắn (+Z).
    // Blend mượt sang tư thế khuỷu buông tự nhiên cạnh sườn khi tay nằm phía dưới vai trong vùng mặt bàn.
    const frontDeskArm = !isSide && !is34 && (cfg.tayTrenBan || action === "goPhim" || hipSeated);
    const applyFrontDeskElbow = (sh, hand, ikArm, side) => {
      if (!frontDeskArm) return ikArm;
      const dx = hand[0] - sh[0];
      const dy = hand[1] - sh[1];
      const rawDist = Math.hypot(dx, dy);
      if (dy <= 10 || rawDist >= 55) return ikArm;
      const blend = smoothstep(10, 24, dy) * smoothstep(55, 44, rawDist) * smoothstep(38, 22, Math.abs(dx));
      if (blend <= 0.001) return ikArm;
      const foreshorten = clamp((55 - rawDist) / 28, 0, 1);
      const natX = sh[0] + side * (3.5 + 4.0 * foreshorten) + clamp(dx * 0.48, -12, 12);
      const natY = sh[1] + clamp(dy * 0.72 + 4 * foreshorten, 12, 28.5);
      return {
        jx: lerp(ikArm.jx, natX, blend),
        jy: lerp(ikArm.jy, natY, blend),
        ex: ikArm.ex,
        ey: ikArm.ey,
      };
    };
    const ikArmL = applyFrontDeskElbow(shL, lh, solveIK(shL[0], shL[1], lh[0], lh[1], armLen1, armLen2, pose.elbowBendL), -1);
    const ikArmR = applyFrontDeskElbow(shR, rh, solveIK(shR[0], shR[1], rh[0], rh[1], armLen1, armLen2, pose.elbowBendR), 1);

    // Gaze tracking (local `lookAt` or world `lookAtWorld`)
    const headLocal = torsoToChar([0, -86 + pose.headOffsetY]);
    let gazeX = 0;
    let gazeY = 0;
    if (cfg.lookAtWorld || pose.lookAt) {
      const targetLocal = cfg.lookAtWorld ? w2l(cfg.lookAtWorld) : pose.lookAt;
      const dx = targetLocal[0] - headLocal[0];
      const dy = targetLocal[1] - headLocal[1];
      const d = Math.hypot(dx, dy) || 1;
      gazeX = clamp((dx / d) * 2.5, -2.5, 2.5);
      gazeY = clamp((dy / d) * 2.1, -2.1, 2.1);
      if (cfg.autoHeadTrack !== false && cfg.pose?.headTilt === undefined) {
        pose.headTilt += clamp(Math.atan2(dy, Math.abs(dx) + 28) * 0.42, -0.32, 0.24);
      }
    }

    const toW = (pt) => localToWorldPt(pt[0], pt[1], x ?? 0, y ?? 0, s, flip, rot);
    const anchors = {
      hip: toW([hipX, hipY]),
      head: toW(headLocal),
      lShoulder: toW(torsoToChar(shL)),
      rShoulder: toW(torsoToChar(shR)),
      lElbow: toW(torsoToChar([ikArmL.jx, ikArmL.jy])),
      rElbow: toW(torsoToChar([ikArmR.jx, ikArmR.jy])),
      lHand: toW(torsoToChar([ikArmL.ex, ikArmL.ey])),
      rHand: toW(torsoToChar([ikArmR.ex, ikArmR.ey])),
      lFoot: toW([ikLegL.ex, ikLegL.ey]),
      rFoot: toW([ikLegR.ex, ikLegR.ey]),
    };

    return {
      cfg, action, expr, view, isSide, is34, isFrontSeated, pose,
      hipX, hipY, hipL, hipR, ikLegL, ikLegR,
      shL, shR, ikArmL, ikArmR, gazeX, gazeY, anchors,
    };
  }

  function humanAnchors(x, y, opts = {}, defaults = {}) {
    return solveHumanRig(x, y, opts, defaults, _t).anchors;
  }

  function drawHuman(x, y, opts, defaults) {
    withItemTransform(x, y, opts, (c, o, t) => {
      const rig = solveHumanRig(x, y, o, defaults, t);
      const {
        cfg, action, expr, view, isSide, is34, isFrontSeated, pose,
        hipX, hipY, hipL, hipR, ikLegL, ikLegR,
        shL, shR, ikArmL, ikArmR, gazeX, gazeY, anchors,
      } = rig;

      const lop = cfg.lop || "all"; // 'all' | 'sau' | 'truoc' | 'tayTrai' | 'tayPhai'
      const drawBody = lop === "all" || lop === "sau";
      const drawFrontArms = lop === "all" || lop === "truoc" || lop === "tayTrai" || lop === "tayPhai";

      const skin = cfg.mauDa || PAL.skin;
      const skinShade = shadeHex(skin, -0.14);
      const hair = cfg.mauToc || PAL.hairBrown;
      const hairShade = shadeHex(hair, 0.22);
      const shirt = cfg.mauAo || PAL.white;
      const shirtShade = shadeHex(shirt, -0.12);
      const pants = cfg.mauQuan || PAL.navy;
      const shoe = cfg.mauGiay || PAL.woodDark;
      const scarf = cfg.khanQuang !== false ? (cfg.mauKhan || PAL.red) : null;
      const leftArmFront = cfg.tayTrenBan || (!isSide && (action === "voTay" || action === "gioiThieu"));
      const faceExtra = {
        gazeX,
        gazeY,
        eyeSparkle: cfg.eyeSparkle ?? pose.eyeSparkle ?? 0,
        eyeOpen: cfg.eyeOpen ?? pose.eyeOpen,
      };

      const drawLeftArm = (frontLayer) => {
        limb(shL[0], shL[1], ikArmL.jx, ikArmL.jy, ikArmL.ex, ikArmL.ey, frontLayer ? shirt : shirtShade, 11.4, 8.8, INK.soft);
        drawEditorialHand(ikArmL.ex, ikArmL.ey, frontLayer ? skin : skinShade, INK.wood);
      };
      const drawRightArm = () => {
        limb(shR[0], shR[1], ikArmR.jx, ikArmR.jy, ikArmR.ex, ikArmR.ey, shirt, 11.4, 8.8, INK.soft);
        if (action === "vietBang") drawHeldProp("but", ikArmR.ex, ikArmR.ey, cfg);
        else if (action === "camDo" || cfg.cam) drawHeldProp(cfg.cam || "sach", ikArmR.ex, ikArmR.ey, cfg);
        drawEditorialHand(ikArmR.ex, ikArmR.ey, skin, INK.wood);
      };

      if (drawBody) {
        // Ground contact shadow (follows jump height!)
        const airLift = clamp((-pose.hipY - 96) / 60, 0, 1);
        const baseShadowW = isSide ? 24 : is34 ? 28 : 30;
        groundShadow(0, 0, lerp(baseShadowW, 16, airLift), lerp(5.5, 3, airLift));

        const drawFrontLeg = (hip, ik, col, strokeCol) => {
          if (isFrontSeated) {
            // Đùi thu ngắn tạo chiều sâu + cẳng chân thả thẳng tự nhiên dưới gầm bàn
            limb(hip[0], hip[1], ik.jx, ik.jy, ik.jx, ik.jy, shadeHex(col, -0.14), 13.6, 11.0, strokeCol);
            limb(ik.jx, ik.jy, ik.jx, ik.jy, ik.ex, ik.ey, col, 12.6, 10.0, strokeCol);
            oval(ik.jx, ik.jy, 5.2, 4.6, col, null, 0);
          } else {
            limb(hip[0], hip[1], ik.jx, ik.jy, ik.ex, ik.ey, col, 12.6, 10, strokeCol);
          }
        };

        // Back leg first (trimmer colored editorial ink!)
        drawFrontLeg(hipL, ikLegL, shadeHex(pants, -0.14), shadeHex(pants, -0.45));
        drawShoe(ikLegL.ex, ikLegL.ey, pose.showFootAngleL, view, shadeHex(shoe, -0.14));

        // Front leg
        drawFrontLeg(hipR, ikLegR, pants, shadeHex(pants, -0.42));
        drawShoe(ikLegR.ex, ikLegR.ey, pose.showFootAngleR, view, shoe);
      }

      // --- UPPER BODY (rotates around hip pivot!) ---
      c.save();
      c.translate(hipX, hipY);
      c.rotate(pose.torsoLean);

      if (drawBody) {
        // Backpack (behind torso — snug full side pack in ngang view!)
        if (cfg.capSach) {
          const bagCol = cfg.mauCap || PAL.terra;
          const bagBob = (pose.scarfWave || 0) * 0.16;
          if (isSide) {
            roundRect(-30, -52 + bagBob, 20, 46, 6, bagCol, PAL.ink, 2.0);
            roundRect(-33, -32 + bagBob, 10, 20, 3, shadeHex(bagCol, -0.18), PAL.ink, 1.5);
          } else if (is34) {
            roundRect(-29, -52 + bagBob, 22, 46, 6, bagCol, PAL.ink, 2.0);
            roundRect(-27, -32 + bagBob, 16, 18, 4, shadeHex(bagCol, -0.18), PAL.ink, 1.4);
          } else {
            // Symmetric subtle side edges peeking behind shoulders in front view
            roundRect(-26, -49 + bagBob, 10, 40, 4, bagCol, PAL.ink, 1.8);
            roundRect(16, -49 + bagBob, 10, 40, 4, shadeHex(bagCol, -0.14), PAL.ink, 1.8);
          }
        }

        // Far arm drawn behind torso unless split onto front layer
        if (!leftArmFront && lop === "all") drawLeftArm(false);
        else if (!leftArmFront && lop === "sau" && !cfg.tayTrenBan) drawLeftArm(false);

        // Torso / Shirt per view angle (flat shape + darker side cut shadow)
        if (isSide) {
          const sw = pose.scarfWave ?? Math.sin(t * 6.5) * 3.5;
          shape("M-12 -54Q1 -60 12 -52Q17 -32 14 -2Q0 5 -13 -2Q-15 -28 -12 -54Z", shirt, PAL.ink, 2.0);
          shape("M-12 -54Q-3 -56 -2 -2L-13 -2Q-15 -28 -12 -54Z", shirtShade, null, 0);
          shape("M-13 -6Q1 0 14 -6L14 9Q0 12 -13 8Z", cfg.aoDai ? shirt : pants, PAL.ink, 1.9);
          if (cfg.capSach) {
            shape("M-10 -53Q2 -50 7 -22Q8 -12 4 -4", null, shadeHex(cfg.mauCap || PAL.terra, -0.2), 4.2);
            shape("M-10 -53Q2 -50 7 -22Q8 -12 4 -4", null, PAL.ink, 1.4);
          }
          if (cfg.caVat) {
            poly([[9, -50], [14, -46], [16, -18], [13, -12], [10, -18]], cfg.mauCaVat || PAL.navy, PAL.ink, 1.4);
          }
          if (scarf) {
            // Trailing red pioneer scarf tip responds softly to walking speed!
            shape(`M-10 -52Q${-22 - Math.abs(sw) * 0.7} ${-48 + sw * 0.5} ${-28 - Math.abs(sw)} ${-30 + sw}L${-20 - Math.abs(sw) * 0.6} ${-26 + sw * 0.8}Q-14 -39 -7 -47Z`, shadeHex(scarf, -0.1), PAL.ink, 1.4);
            shape("M-11 -56Q2 -60 13 -52L15 -43Q3 -46 -11 -48Z", scarf, PAL.ink, 1.6);
            poly([[8, -46], [15, -44], [19, -20], [13, -15], [9, -22]], shadeHex(scarf, -0.08), PAL.ink, 1.5);
          }
          poly([[3, -55], [13, -52], [9, -46]], cfg.aoDai ? shirt : PAL.white, PAL.ink, 1.3);
        } else if (is34) {
          shape("M-17 -54Q1 -60 18 -53L20 -2Q1 5 -19 -2Z", shirt, PAL.ink, 2.0);
          shape("M-17 -54L-4 -55L-5 2L-19 -2Z", shirtShade, null, 0);
          shape("M-19 -6Q1 0 20 -6L18 8Q1 12 -18 8Z", cfg.aoDai ? shirt : pants, PAL.ink, 1.9);
          if (cfg.caVat) {
            poly([[3, -50], [9, -50], [11, -18], [6, -11], [1, -18]], cfg.mauCaVat || PAL.navy, PAL.ink, 1.4);
            poly([[2, -52], [10, -52], [8, -45], [4, -45]], shadeHex(cfg.mauCaVat || PAL.navy, -0.2), PAL.ink, 1.3);
          }
          if (scarf) {
            poly([[-10, -55], [5, -34], [16, -53], [10, -55], [5, -43], [-3, -56]], scarf, PAL.ink, 1.7);
            poly([[2, -38], [8, -38], [11, -18], [5, -13], [0, -18]], shadeHex(scarf, -0.08), PAL.ink, 1.5);
          }
          poly([[-6, -56], [5, -48], [-11, -48]], cfg.aoDai ? shirt : PAL.white, PAL.ink, 1.4);
          poly([[12, -55], [5, -48], [16, -47]], cfg.aoDai ? shirt : PAL.white, PAL.ink, 1.4);
        } else {
          shape("M-20 -54Q0 -60 20 -54L23 -2Q0 5 -23 -2Z", shirt, PAL.ink, 2.0);
          shape("M4 -55L20 -54L23 -2L4 2Z", shirtShade, null, 0);
          shape("M-23 -6Q0 0 23 -6L21 8Q0 12 -21 8Z", cfg.aoDai ? shirt : pants, PAL.ink, 1.9);
          if (cfg.caVat) {
            poly([[-3, -50], [3, -50], [5, -18], [0, -11], [-5, -18]], cfg.mauCaVat || PAL.navy, PAL.ink, 1.4);
            poly([[-4, -52], [4, -52], [3, -45], [-3, -45]], shadeHex(cfg.mauCaVat || PAL.navy, -0.2), PAL.ink, 1.3);
          }
          if (scarf) {
            poly([[-14, -55], [0, -34], [14, -55], [7, -56], [0, -44], [-7, -56]], scarf, PAL.ink, 1.7);
            poly([[-3, -38], [3, -38], [6, -18], [0, -13], [-5, -18]], shadeHex(scarf, -0.08), PAL.ink, 1.5);
          }
          poly([[-10, -56], [0, -48], [-15, -48]], cfg.aoDai ? shirt : PAL.white, PAL.ink, 1.4);
          poly([[10, -56], [0, -48], [15, -48]], cfg.aoDai ? shirt : PAL.white, PAL.ink, 1.4);
        }

        // Optional pleated skirt (`vay` for banNu) — drapes naturally over seated thighs in side view!
        if (cfg.vay) {
          const sway = (action === "di" || action === "chay") ? Math.sin(t * 7) * 5 : 0;
          const skCol = cfg.mauVay || pants;
          const skShade = shadeHex(skCol, -0.15);
          if (isSide && (action === "ngoi" || action === "goPhim")) {
            shape("M-16 -6Q14 -10 38 -2Q44 6 38 14Q12 16 -14 10Z", skCol, PAL.ink, 2.0);
            shape("M-14 2Q12 6 38 8L38 14Q12 16 -14 10Z", skShade, null, 0);
            strokeLine(4, -6, 12, 12, skShade, 1.5);
          } else if (isSide) {
            shape(`M-14 -4Q2 2 15 -4L${22 + sway} 30Q1 36 ${-20 + sway} 30Z`, skCol, PAL.ink, 2.0);
            shape(`M-14 -4L-2 -2L${-6 + sway} 32L${-20 + sway} 30Z`, skShade, null, 0);
          } else if (is34) {
            shape(`M-19 -4Q1 2 20 -4L${28 + sway} 30Q1 36 ${-26 + sway} 30Z`, skCol, PAL.ink, 2.0);
            shape(`M-19 -4L-6 -2L${-10 + sway} 32L${-26 + sway} 30Z`, skShade, null, 0);
          } else {
            shape(`M-22 -4Q0 2 22 -4L31 30Q0 36 -31 30Z`, skCol, PAL.ink, 2.0);
            shape(`M8 -2L22 -4L31 30L11 32Z`, skShade, null, 0);
            strokeLine(-10, 2, -13, 31, skShade, 1.6);
            strokeLine(2, 3, 2, 32, skShade, 1.6);
          }
        }

        // Optional flowing Vietnamese Áo dài (`aoDai` for coGiao)
        if (cfg.aoDai) {
          const flap = (action === "di" || action === "chay") ? Math.sin(t * 6.5) * 9 : Math.sin(t * 1.8) * 1.8;
          const adShade = shadeHex(shirt, -0.12);
          if (isSide) {
            shape(`M-13 -4Q-2 0 4 -4L${-8 - flap} 68Q-15 70 ${-20 - flap} 66Z`, adShade, PAL.ink, 1.8);
            shape(`M-4 -4Q5 1 15 -4L${20 + flap} 70Q8 74 ${-1 + flap} 68Z`, shirt, PAL.ink, 2.0);
          } else if (is34) {
            shape(`M-18 -4Q0 2 18 -4L${22 + flap} 68Q4 74 ${-22 + flap} 68Z`, shirt, PAL.ink, 2.0);
            shape(`M-18 -4L-5 -2L${-9 + flap} 70L${-22 + flap} 68Z`, adShade, null, 0);
            strokeLine(12, 2, 16 + flap, 69, PAL.ink, 1.5);
          } else {
            shape(`M-21 -4Q0 2 21 -4L27 68Q0 75 -27 68Z`, shirt, PAL.ink, 2.0);
            shape(`M7 -3L21 -4L27 68L10 70Z`, adShade, null, 0);
            shape("M-12 -57Q0 -61 12 -57L12 -49Q0 -52 -12 -49Z", shadeHex(shirt, -0.18), PAL.ink, 1.6);
          }
        }

        // --- HEAD ---
        c.save();
        c.translate(0, -68 + pose.headOffsetY);
        c.rotate(pose.headTilt);

        const bowCol = cfg.mauNo || PAL.red;
        const drawHairBack = () => {
          if (cfg.toc === "haiBim") {
            const swing = Math.sin(t * 4.5) * 2.5 + (pose.scarfWave || 0) * 0.25;
            if (isSide) {
              oval(-22, -10 + swing * 0.5, 8, 16, hair, PAL.ink, 1.9, 0.25);
              oval(-16, -22, 5.5, 4.5, bowCol, PAL.ink, 1.5);
            } else {
              oval(-26, -8 + swing, 8.5, 16, hair, PAL.ink, 1.9, 0.22);
              oval(-22, -20, 5.5, 4.5, bowCol, PAL.ink, 1.5);
              if (!is34) {
                oval(26, -8 - swing, 8.5, 16, hair, PAL.ink, 1.9, -0.22);
                oval(22, -20, 5.5, 4.5, bowCol, PAL.ink, 1.5);
              }
            }
          } else if (cfg.toc === "duoiNgua") {
            const swing = Math.sin(t * 4.5) * 3.0 + (pose.scarfWave || 0) * 0.3;
            if (isSide) {
              shape(`M-18 -24Q-34 -20 -31 ${4 + swing}Q-21 6 -16 -14Z`, hair, PAL.ink, 1.9);
              oval(-17, -23, 5.2, 4.5, bowCol, PAL.ink, 1.4);
            } else {
              shape(`M-20 -24Q-32 -16 -28 ${4 + swing}Q-20 4 -16 -14Z`, hair, PAL.ink, 1.9);
              oval(-18, -23, 4.8, 4.2, bowCol, PAL.ink, 1.4);
            }
          } else if (cfg.toc === "buiToc") {
            const bx = isSide ? -22 : is34 ? -18 : 0;
            const by = isSide ? -28 : is34 ? -34 : -46;
            oval(bx, by, 10.5, 9.5, hair, PAL.ink, 1.9);
            strokeLine(bx - 12, by + 2, bx + 12, by - 4, PAL.gold, 3.0);
          } else if (cfg.toc === "tocDai") {
            if (isSide) {
              shape("M-18 -34Q-28 -10 -24 22Q-12 24 -6 10L-8 -28Z", hair, PAL.ink, 1.9);
            } else {
              shape("M-24 -22Q-30 8 -24 24L24 24Q30 8 24 -22Z", hair, PAL.ink, 1.9);
            }
          }
        };

        drawHairBack();

        if (isSide) {
          roundRect(-6, -2, 12, 18, 4, skinShade, PAL.ink, 1.6);
          shape(
            "M-16 -36C-23 -22 -21 -4 -8 4C1 9 13 6 17 -2C20 -6 21 -11 23 -13C25 -15 24 -18 20 -20C19 -33 10 -43 -4 -42C-10 -42 -14 -40 -16 -36Z",
            skin, PAL.ink, 2.0
          );
          shape("M-16 -36C-23 -22 -21 -4 -8 4C-4 6 0 7 4 6C-8 -2 -10 -18 -5 -41Z", skinShade, null, 0);
          if (cfg.toc === "nganGon" || cfg.toc === "buiToc" || cfg.toc === "tocDai" || cfg.toc === "haiBim" || cfg.toc === "duoiNgua") {
            shape(
              "M-15 0C-23 -8 -26 -28 -16 -41C-4 -50 18 -46 21 -29Q12 -33 3 -28Q-5 -25 -9 -14Q-10 -5 -15 0Z",
              hair, PAL.ink, 1.85
            );
            shape("M-12 -37Q0 -43 12 -36Q2 -34 -12 -37Z", hairShade, null, 0);
            shape("M-18 -20Q-14 -34 2 -38M-15 -10Q-12 -22 -4 -26", null, shadeHex(hair, -0.35), 1.15);
          } else {
            shape(
              "M-15 0C-23 -8 -26 -28 -16 -41L-11 -48L-4 -44C12 -49 23 -39 22 -27Q13 -32 4 -27Q-5 -25 -9 -14Q-10 -5 -15 0Z",
              hair, PAL.ink, 1.85
            );
            shape("M-12 -37Q0 -43 12 -36Q2 -34 -12 -37Z", hairShade, null, 0);
            shape("M-18 -20Q-13 -36 4 -39M-14 -12Q-11 -24 -2 -27", null, shadeHex(hair, -0.35), 1.15);
          }
          oval(-6, -15, 5.2, 6.8, skinShade, INK.wood, 1.5);
          drawFace(0, -18, expr, !!cfg.noi, t, 1, skin, !!cfg.kinh, "ngang", faceExtra);
        } else {
          roundRect(-6, 0, 12, 16, 4, skinShade, INK.wood, 1.45);
          oval(-22, -16, 5.5, 7, skinShade, INK.wood, 1.5);
          shape("M-23.5 -18Q-20.5 -16 -22.5 -13", null, "#A45844", 1.0);
          if (!is34) {
            oval(22, -16, 5.5, 7, skinShade, INK.wood, 1.5);
            shape("M23.5 -18Q20.5 -16 22.5 -13", null, "#A45844", 1.0);
          }
          oval(0, -18, 22, 23.5, skin, INK.wood, 1.85);
          if (is34) {
            shape("M-12 -38Q-22 -30 -21 -14Q-19 0 -6 4Q-14 -14 -12 -38Z", skinShade, null, 0);
          } else {
            shape("M7 -38Q21 -34 22 -18Q21 -1 5 4Q14 -14 7 -38Z", skinShade, null, 0);
          }
          if (cfg.toc === "nganGon" || cfg.toc === "buiToc" || cfg.toc === "tocDai") {
            shape("M-23 -18C-26 -42 -8 -47 4 -46C22 -46 27 -30 22 -16Q12 -28 -4 -26Q-14 -27 -23 -18Z", hair, PAL.ink, 1.85);
            shape("M-14 -37Q-2 -42 12 -36Q0 -34 -14 -37Z", hairShade, null, 0);
            shape("M-17 -26Q-8 -36 10 -33M-10 -30Q0 -34 15 -28", null, shadeHex(hair, -0.32), 1.1);
          } else if (cfg.toc === "haiBim" || cfg.toc === "duoiNgua") {
            shape("M-23 -17C-26 -41 -10 -47 2 -46C18 -46 26 -34 23 -17Q12 -30 2 -25Q-8 -30 -23 -17Z", hair, PAL.ink, 1.85);
            shape("M-14 -37Q-2 -42 12 -36Q0 -34 -14 -37Z", hairShade, null, 0);
            shape("M-16 -24Q-6 -36 2 -32M16 -24Q8 -35 2 -31", null, shadeHex(hair, -0.32), 1.1);
          } else {
            shape("M-23 -16C-27 -36 -16 -46 -4 -44L-1 -51L6 -44C20 -46 28 -32 22 -15Q12 -28 -3 -26Q-14 -27 -23 -16Z", hair, PAL.ink, 1.85);
            shape("M-16 -36Q-4 -42 10 -37Q-2 -34 -16 -36Z", hairShade, null, 0);
            shape("M-17 -25Q-9 -36 2 -33M-6 -31Q6 -36 17 -27", null, shadeHex(hair, -0.32), 1.1);
          }
          drawFace(0, -18, expr, !!cfg.noi, t, pose.gazeShift, skin, !!cfg.kinh, view, faceExtra);
        }
        c.restore();
      }

      // Optional mid callback (insert desk, fence, or basket between body and front arms!)
      if (lop === "all" && typeof cfg.onBeforeFrontArms === "function") {
        c.restore();
        c.save();
        cfg.onBeforeFrontArms(c, anchors);
        c.restore();
        c.save();
        c.translate(hipX, hipY);
        c.rotate(pose.torsoLean);
      }

      // Front arm(s) + optional held prop
      if (drawFrontArms) {
        if (lop === "tayTrai") {
          drawLeftArm(true);
        } else if (lop === "tayPhai") {
          drawRightArm();
        } else {
          if (leftArmFront) drawLeftArm(true);
          drawRightArm();
        }
        // Crisp tiny clap accent lines when hands meet!
        if (action === "voTay" && lop !== "tayTrai") {
          const clapNow = (Math.sin(t * 14) + 1) * 0.5;
          if (clapNow < 0.35) {
            const mx = (ikArmL.ex + ikArmR.ex) * 0.5;
            const my = (ikArmL.ey + ikArmR.ey) * 0.5 - 4;
            strokeLine(mx, my - 9, mx, my - 15, INK.terra, 1.4);
            strokeLine(mx - 6, my - 7, mx - 10, my - 12, INK.terra, 1.2);
            strokeLine(mx + 6, my - 7, mx + 10, my - 12, INK.terra, 1.2);
          }
        }
      }

      c.restore();
      if (typeof cfg.onAnchors === "function") cfg.onAnchors(anchors);
    });
  }

  // --- ITEMS (ĐỢT 1) ---

  // 1. banNam — Ground-anchored (x, y = feet ground contact point)
  function banNam(x, y, opts = {}) {
    drawHuman(x, y, opts, {
      toc: "beTrai",
      mauToc: PAL.hairBrown,
      mauDa: PAL.skin,
      mauAo: PAL.white,
      mauQuan: PAL.navy,
      mauGiay: PAL.woodDark,
      khanQuang: true,
      mauKhan: PAL.red,
      capSach: false,
      mauCap: PAL.terra,
      kinh: false,
      hanhDong: "dung",
      bieuCam: "binhThuong",
      noi: false,
    });
  }

  // 2. banNu — Học sinh nữ tiểu học (áo trắng, khăn quàng đỏ, váy xanh navy, tóc buộc hai bên)
  function banNu(x, y, opts = {}) {
    drawHuman(x, y, opts, {
      toc: "haiBim",
      mauToc: PAL.hairDark,
      mauNo: PAL.red,
      mauDa: PAL.skin,
      mauAo: PAL.white,
      mauQuan: PAL.skin,
      vay: true,
      mauVay: PAL.navy,
      mauGiay: PAL.espresso,
      khanQuang: true,
      mauKhan: PAL.red,
      capSach: false,
      mauCap: PAL.peach,
      kinh: false,
      hanhDong: "dung",
      bieuCam: "binhThuong",
      noi: false,
    });
  }

  // 3. coGiao — Cô giáo mặc áo dài truyền thống (tỉ lệ người lớn 1.12)
  function coGiao(x, y, opts = {}) {
    const o = Object.assign({}, opts, { s: (opts.s ?? 1) * 1.12 });
    drawHuman(x, y, o, {
      toc: "buiToc",
      mauToc: PAL.hairDark,
      mauDa: PAL.skin,
      mauAo: PAL.celadon,
      mauQuan: PAL.milk,
      mauGiay: PAL.woodDark,
      aoDai: true,
      khanQuang: false,
      kinh: false,
      hanhDong: "gioiThieu",
      bieuCam: "vui",
      noi: false,
    });
  }

  // 4. thayGiao — Thầy giáo (áo sơ mi, cà vạt, tỉ lệ người lớn 1.16)
  function thayGiao(x, y, opts = {}) {
    const o = Object.assign({}, opts, { s: (opts.s ?? 1) * 1.16 });
    drawHuman(x, y, o, {
      toc: "nganGon",
      mauToc: PAL.hairDark,
      mauDa: PAL.skinWarm,
      mauAo: PAL.powder,
      mauQuan: PAL.espresso,
      mauGiay: PAL.ink,
      caVat: true,
      mauCaVat: PAL.terra,
      khanQuang: false,
      kinh: true,
      hanhDong: "gioiThieu",
      bieuCam: "vui",
      noi: false,
    });
  }

  // 5. trauCon — Linh vật trâu con (chạm đất, hỗ trợ hành động/biểu cảm/huong)
  function trauCon(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, o, t) => {
      const action = o.hanhDong || "dung";
      const expr = EXPRESSIONS.includes(o.bieuCam) ? o.bieuCam : "vui";
      const view = resolveHumanView(action, o.huong || "auto");
      const isSide = view === "ngang";
      const bodyCol = o.mau || "#575559";
      const bodyShade = shadeHex(bodyCol, -0.2);
      const bellyCol = PAL.grayLight;
      const hornCol = PAL.cream;
      const scarf = o.khanQuang !== false ? (o.mauKhan || PAL.red) : null;
      const bounce = (action === "di" || action === "chay") ? Math.abs(Math.sin(t * 7)) * 6
        : action === "nhay" ? smoothstep(0.2, 0.9, (Math.sin(t * 4.6) + 1) * 0.5) * 32
        : action === "reoMung" ? Math.abs(Math.sin(t * 8)) * 9 : 0;

      groundShadow(0, 0, lerp(36, 22, bounce / 36), 6.5);
      c.save();
      c.translate(0, -bounce);

      const wag = Math.sin(t * 6) * 8;
      // Tail behind body
      shape(`M${isSide ? -20 : -24} -58Q${isSide ? -46 : -44} -50 ${isSide ? -40 : -42} ${-26 + wag}`, null, PAL.ink, 4.5);
      shape(`M${isSide ? -20 : -24} -58Q${isSide ? -46 : -44} -50 ${isSide ? -40 : -42} ${-26 + wag}`, null, bodyShade, 2.2);
      oval(isSide ? -40 : -42, -24 + wag, 5.5, 4, PAL.espresso, PAL.ink, 1.4);

      // Legs (short cute sturdy buffalo legs + hooves)
      const sLeg = (action === "di" || action === "chay") ? Math.sin(t * 8) * 14 : 0;
      const lX = isSide ? -8 : -16;
      const rX = isSide ? 8 : 16;
      for (const [lx, off, shade] of [[lX, -sLeg, bodyShade], [rX, sLeg, bodyCol]]) {
        roundRect(lx - 9 + off * 0.5, -44, 18, 38, 6, shade, PAL.ink, 2.0);
        roundRect(lx - 10 + off * 0.5, -12, 20, 12, 4, PAL.espresso, PAL.ink, 1.8);
      }

      // Arms / front hooves (gesture for vayTay, gioTay, reoMung, suyNghi)
      const armR = action === "vayTay" ? [46 + Math.sin(t * 9) * 8, -126]
        : action === "gioTay" ? [32, -148]
        : action === "reoMung" ? [44, -142]
        : action === "nhay" ? [42, -138]
        : action === "suyNghi" ? [24, -108]
        : action === "chiTay" ? [56, -90]
        : [isSide ? 18 : 34, -52];
      const armL = action === "reoMung" ? [-44, -142]
        : action === "nhay" ? [-42, -138]
        : [isSide ? -10 : -34, -52];
      limb(isSide ? -8 : -24, -78, (armL[0] - 18) * 0.55, -72, armL[0], armL[1], bodyShade, 16, 12);
      oval(armL[0], armL[1], 7, 7, PAL.espresso, PAL.ink, 1.6);

      // Torso (plump rounded baby buffalo body)
      oval(0, -68, isSide ? 24 : 32, 34, bodyCol, PAL.ink, 2.2);
      oval(isSide ? 8 : 0, -62, isSide ? 12 : 19, 22, bellyCol, null, 0);
      if (scarf) {
        shape(`M${isSide ? -16 : -24} -98Q0 -88 ${isSide ? 16 : 24} -98L${isSide ? 14 : 20} -86Q0 -76 ${isSide ? -14 : -20} -86Z`, scarf, PAL.ink, 1.8);
        poly([[4, -84], [14, -82], [18, -58], [9, -54], [3, -64]], shadeHex(scarf, -0.08), PAL.ink, 1.5);
      }

      // Head + horns + big floppy ears
      const hy = -118;
      // Ears
      if (isSide) {
        oval(-18, hy - 8, 12, 6.5, bodyCol, PAL.ink, 2.0, -0.35);
      } else {
        oval(-34, hy - 8, 13, 6.5, bodyCol, PAL.ink, 2.0, -0.25);
        oval(34, hy - 8, 13, 6.5, bodyShade, PAL.ink, 2.0, 0.25);
      }
      // Cute curved horns
      if (isSide) {
        shape(`M-6 ${hy - 22}Q-16 ${hy - 46} 4 ${hy - 48}Q-4 ${hy - 32} 6 ${hy - 22}Z`, hornCol, PAL.ink, 2.0);
      } else {
        shape(`M-18 ${hy - 18}Q-36 ${hy - 40} -18 ${hy - 48}Q-22 ${hy - 30} -8 ${hy - 22}Z`, hornCol, PAL.ink, 2.0);
        shape(`M18 ${hy - 18}Q36 ${hy - 40} 18 ${hy - 48}Q22 ${hy - 30} 8 ${hy - 22}Z`, hornCol, PAL.ink, 2.0);
      }
      // Head oval + shade
      oval(0, hy, isSide ? 25 : 29, 25, bodyCol, PAL.ink, 2.2);
      // Cream muzzle oval + nostrils
      oval(isSide ? 14 : 0, hy + 10, isSide ? 14 : 18, 11, PAL.cream, PAL.ink, 1.9);
      oval(isSide ? 20 : -6, hy + 8, 2.2, 2.8, PAL.ink, null, 0);
      if (!isSide) oval(6, hy + 8, 2.2, 2.8, PAL.ink, null, 0);

      // Hair tuft
      poly([[-6, hy - 25], [0, hy - 34], [6, hy - 25]], bodyShade, PAL.ink, 1.6);

      // Eyes & expression
      const b = blinkFactor(t, 3.8, 0.6);
      const exs = isSide ? [8] : [-11, 11];
      for (const ex of exs) {
        if (expr === "vui" || expr === "tuHao") {
          shape(`M${ex - 4.5} ${hy - 5}Q${ex} ${hy - 11} ${ex + 4.5} ${hy - 5}`, null, PAL.ink, 2.4);
        } else if (expr === "buonNgu") {
          strokeLine(ex - 4, hy - 5, ex + 4, hy - 5, PAL.ink, 2.2);
        } else {
          oval(ex, hy - 6, 3.8, Math.max(0.8, 4.2 * b), PAL.white, PAL.ink, 1.4);
          oval(ex + (isSide ? 1 : 0), hy - 6, 2.2, Math.max(0.6, 2.4 * b), PAL.ink, null, 0);
        }
      }
      // Mouth (talking or smile)
      const mx = isSide ? 14 : 0;
      const talk = o.noi ? (Math.sin(t * 16) * 0.5 + 0.5) * 4.2 : 0;
      if (o.noi && talk > 1.8) oval(mx, hy + 16, 4.5, talk, PAL.redDark, PAL.ink, 1.4);
      else if (expr === "ngacNhien") oval(mx, hy + 16, 4, 4.8, PAL.redDark, PAL.ink, 1.4);
      else if (expr === "buon" || expr === "gian") shape(`M${mx - 6} ${hy + 17}Q${mx} ${hy + 13} ${mx + 6} ${hy + 17}`, null, PAL.ink, 1.8);
      else shape(`M${mx - 6} ${hy + 14}Q${mx} ${hy + 19} ${mx + 6} ${hy + 14}`, null, PAL.ink, 1.8);

      // Front arm
      limb(isSide ? 10 : 24, -78, (armR[0] + (isSide ? 10 : 24)) * 0.5 + 6, (armR[1] - 78) * 0.5 + 6, armR[0], armR[1], bodyCol, 16, 12);
      oval(armR[0], armR[1], 7, 7, PAL.espresso, PAL.ink, 1.6);
      c.restore();
    });
  }

  // 6. roBot — Linh vật rô-bốt giáo dục (chạm đất, mặt LED đủ biểu cảm)
  function roBot(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, o, t) => {
      const action = o.hanhDong || "dung";
      const expr = EXPRESSIONS.includes(o.bieuCam) ? o.bieuCam : "vui";
      const view = resolveHumanView(action, o.huong || "auto");
      const isSide = view === "ngang";
      const shell = o.mau || PAL.powder;
      const shellShade = shadeHex(shell, -0.18);
      const accent = o.mauPhu || PAL.terra;
      const hover = action === "nhay" ? smoothstep(0.15, 0.9, (Math.sin(t * 4.6) + 1) * 0.5) * 34
        : action === "reoMung" ? Math.abs(Math.sin(t * 8)) * 9 : Math.sin(t * 3.0) * 1.5;

      groundShadow(0, 0, lerp(34, 20, hover / 36), 6);
      c.save();
      c.translate(0, -hover);

      const sLeg = (action === "di" || action === "chay") ? Math.sin(t * 8) * 12 : 0;
      const lX = isSide ? -5 : -14;
      const rX = isSide ? 5 : 14;
      for (const [lx, off, col] of [[lX, -sLeg, shellShade], [rX, sLeg, shell]]) {
        strokeLine(lx, -52, lx + off * 0.4, -10, PAL.ink, 12);
        strokeLine(lx, -52, lx + off * 0.4, -10, PAL.gray, 7.5);
        roundRect(lx - 10 + off * 0.4, -14, isSide ? 24 : 20, 14, 5, col, PAL.ink, 1.9);
      }

      // Arms
      const armR = action === "vayTay" ? [52 + Math.sin(t * 9) * 10, -148]
        : action === "gioTay" ? [38, -168]
        : action === "chiTay" ? [64, -104]
        : action === "reoMung" ? [46, -158]
        : action === "suyNghi" ? [22, -124]
        : [isSide ? 18 : 42, -62];
      const armL = action === "reoMung" ? [-46, -158]
        : action === "nhay" ? [-46, -154]
        : [isSide ? -10 : -42, -62];

      limb(isSide ? -4 : -32, -96, (armL[0] - (isSide ? 4 : 32)) * 0.5, -80, armL[0], armL[1], PAL.grayDark, 11, 7);
      oval(armL[0], armL[1], 7.5, 7.5, accent, PAL.ink, 1.8);

      // Torso box + flat shadow cut + chest badge
      const bw = isSide ? 40 : 62;
      roundRect(-bw / 2, -106, bw, 60, 12, shell, PAL.ink, 2.2);
      roundRect(-bw / 2, -106, isSide ? 14 : 18, 60, 10, shellShade, null, 0);
      roundRect(-bw / 2 + 12, -92, bw - 24, 24, 5, PAL.navy, PAL.ink, 1.8);
      // Animated chest LED bars
      for (let i = 0; i < 3; i++) {
        const barCol = [PAL.teal, PAL.gold, accent][i];
        const bx = -bw / 2 + 18 + i * ((bw - 36) / 2.2);
        const bh = 6 + ((Math.sin(t * 6 + i * 2) + 1) * 4);
        roundRect(bx - 2, -74 - bh, 5, bh, 2, barCol, null, 0);
      }

      // Neck & Antenna
      roundRect(-7, -118, 14, 14, 3, PAL.gray, PAL.ink, 1.7);
      strokeLine(0, -168, 0, -188, PAL.ink, 3.0);
      oval(0, -191, 6.5, 6.5, Math.sin(t * 6) > 0 ? PAL.gold : accent, PAL.ink, 1.8);

      // Head box + dark LED face screen
      const hw = isSide ? 46 : 64;
      roundRect(-hw / 2, -170, hw, 54, 14, shell, PAL.ink, 2.2);
      roundRect(isSide ? -10 : -hw / 2 + 8, -161, isSide ? 30 : hw - 16, 36, 8, PAL.navy, PAL.ink, 1.8);
      // Ear pods
      if (isSide) oval(-16, -143, 6, 10, accent, PAL.ink, 1.8);
      else {
        roundRect(-hw / 2 - 7, -153, 8, 20, 3, accent, PAL.ink, 1.8);
        roundRect(hw / 2 - 1, -153, 8, 20, 3, accent, PAL.ink, 1.8);
      }

      // LED face eyes & mouth (all 8 expressions + speaking!)
      const led = expr === "gian" ? PAL.red : expr === "buon" ? PAL.powder : PAL.teal;
      const exs = isSide ? [10] : [-12, 12];
      for (const ex of exs) {
        if (expr === "vui" || expr === "tuHao") {
          shape(`M${ex - 5} -144Q${ex} -151 ${ex + 5} -144`, null, led, 3.0);
        } else if (expr === "buonNgu") {
          strokeLine(ex - 5, -145, ex + 5, -145, led, 2.6);
        } else if (expr === "thacMac") {
          oval(ex, -146, 4.2, ex > 0 ? 5.2 : 3.2, led, null, 0);
        } else {
          oval(ex, -146, expr === "ngacNhien" ? 5.0 : 4.2, expr === "ngacNhien" ? 5.5 : 4.5, led, null, 0);
        }
      }
      const mx = isSide ? 8 : 0;
      const talk = o.noi ? (Math.sin(t * 18) * 0.5 + 0.5) * 6 : 0;
      if (o.noi && talk > 2.2) {
        roundRect(mx - 8, -135 - talk * 0.3, 16, 3 + talk, 2, PAL.gold, null, 0);
      } else if (expr === "ngacNhien") {
        oval(mx, -134, 4.5, 4.5, PAL.gold, null, 0);
      } else if (expr === "buon" || expr === "gian") {
        shape(`M${mx - 8} -131Q${mx} -137 ${mx + 8} -131`, null, led, 2.4);
      } else {
        shape(`M${mx - 8} -135Q${mx} -129 ${mx + 8} -135`, null, led, 2.4);
      }

      // Front arm
      limb(isSide ? 4 : 32, -96, (armR[0] + (isSide ? 4 : 32)) * 0.5 + 4, (armR[1] - 96) * 0.5 + 4, armR[0], armR[1], PAL.gray, 11, 7);
      oval(armR[0], armR[1], 7.5, 7.5, accent, PAL.ink, 1.8);
      c.restore();
    });
  }

  // 7. cho — Chú chó dễ thương (chạm đất)
  function cho(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, o, t) => {
      const action = o.hanhDong || "dung";
      const fur = o.mau || PAL.gold;
      const shade = shadeHex(fur, -0.18);
      const earCol = o.mauTai || PAL.wood;
      const wag = Math.sin(t * 12) * 14;
      const step = (action === "di" || action === "chay") ? Math.sin(t * 10) * 10 : 0;
      const jump = action === "nhay" ? smoothstep(0.2, 0.9, (Math.sin(t * 5) + 1) * 0.5) * 26 : 0;

      groundShadow(0, 0, lerp(36, 22, jump / 26), 6);
      c.save();
      c.translate(0, -jump);

      // Tail wagging
      shape(`M-32 -42Q-52 -54 ${-48 + wag * 0.5} -72`, null, PAL.ink, 10);
      shape(`M-32 -42Q-52 -54 ${-48 + wag * 0.5} -72`, null, fur, 6);

      // Legs
      if (action === "ngoi") {
        roundRect(-24, -26, 22, 26, 8, shade, PAL.ink, 1.9);
        roundRect(12, -36, 14, 36, 6, fur, PAL.ink, 1.9);
        oval(21, -2, 8, 5, fur, PAL.ink, 1.7);
      } else {
        for (const [lx, off, col] of [[-24, -step, shade], [-10, step, fur], [12, step, shade], [24, -step, fur]]) {
          roundRect(lx - 6 + off * 0.4, -34, 12, 32, 5, col, PAL.ink, 1.8);
          oval(lx + 2 + off * 0.4, -2, 7.5, 4.5, col, PAL.ink, 1.6);
        }
      }

      // Body
      oval(0, -38, 34, 21, fur, PAL.ink, 2.2);
      oval(-2, -32, 22, 12, PAL.cream, null, 0);
      // Collar
      if (o.vongCo !== false) {
        roundRect(16, -54, 16, 8, 3, PAL.red, PAL.ink, 1.6);
        oval(30, -45, 4.5, 4.5, PAL.gold, PAL.ink, 1.3);
      }

      // Head + snout + floppy ear
      oval(28, -62, 22, 20, fur, PAL.ink, 2.2);
      oval(44, -56, 12, 9, PAL.cream, PAL.ink, 1.8);
      oval(52, -60, 4.5, 3.6, PAL.ink, null, 0);
      // Floppy ear
      shape("M18 -74Q6 -62 12 -42Q22 -44 26 -62Z", earCol, PAL.ink, 1.9);
      // Eye
      const b = blinkFactor(t, 4.0, 0.2);
      oval(35, -66, 3.2, Math.max(0.8, 3.8 * b), PAL.ink, null, 0);
      oval(36, -67, 1.1, 1.1, PAL.white, null, 0);
      // Happy tongue when vui/nhay
      if (o.bieuCam !== "buon" && o.bieuCam !== "gian") {
        shape("M44 -50Q49 -40 53 -48Z", PAL.peach, PAL.ink, 1.3);
      }
      c.restore();
    });
  }

  // 8. meo — Mèo con dễ thương (chạm đất)
  function meo(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, o, t) => {
      const action = o.hanhDong || "dung";
      const fur = o.mau || PAL.terra;
      const shade = shadeHex(fur, -0.18);
      const sway = Math.sin(t * 4.5) * 10;
      const jump = action === "nhay" ? smoothstep(0.2, 0.9, (Math.sin(t * 4.8) + 1) * 0.5) * 28 : 0;

      groundShadow(0, 0, lerp(30, 18, jump / 28), 5.5);
      c.save();
      c.translate(0, -jump);

      // Curved cat tail
      shape(`M-22 -28Q-46 -40 ${-40 + sway} -78`, null, PAL.ink, 10);
      shape(`M-22 -28Q-46 -40 ${-40 + sway} -78`, null, fur, 6);

      // Seated vs standing paws
      if (action === "di" || action === "chay") {
        const step = Math.sin(t * 9) * 10;
        for (const [lx, off, col] of [[-18, -step, shade], [-6, step, fur], [10, step, shade], [20, -step, fur]]) {
          roundRect(lx - 5 + off * 0.35, -30, 10, 28, 5, col, PAL.ink, 1.8);
        }
        oval(0, -34, 28, 17, fur, PAL.ink, 2.2);
      } else {
        // Cozy sitting cat
        oval(-2, -30, 24, 26, fur, PAL.ink, 2.2);
        oval(6, -26, 13, 18, PAL.cream, null, 0);
        // Front paws
        oval(4, -5, 8, 5, fur, PAL.ink, 1.7);
        oval(18, -5, 8, 5, fur, PAL.ink, 1.7);
      }

      // Waving paw!
      if (action === "vayTay" || action === "gioTay") {
        const w = Math.sin(t * 8) * 6;
        roundRect(18 + w * 0.3, -64, 10, 24, 5, fur, PAL.ink, 1.8);
      }

      // Head + pointy ears
      const hx = action === "di" || action === "chay" ? 22 : 6;
      const hy = action === "di" || action === "chay" ? -56 : -64;
      poly([[hx - 18, hy - 10], [hx - 14, hy - 34], [hx - 2, hy - 18]], fur, PAL.ink, 2.0);
      poly([[hx + 2, hy - 18], [hx + 14, hy - 34], [hx + 18, hy - 10]], fur, PAL.ink, 2.0);
      poly([[hx - 14, hy - 14], [hx - 12, hy - 26], [hx - 5, hy - 18]], PAL.peach, null, 0);
      poly([[hx + 5, hy - 18], [hx + 12, hy - 26], [hx + 14, hy - 14]], PAL.peach, null, 0);
      oval(hx, hy, 21, 18, fur, PAL.ink, 2.2);
      // Tabby stripes
      strokeLine(hx - 4, hy - 16, hx - 4, hy - 10, shade, 2.2);
      strokeLine(hx + 2, hy - 17, hx + 2, hy - 10, shade, 2.2);
      // Eyes
      const b = blinkFactor(t, 4.2, 1.0);
      oval(hx - 7, hy - 2, 3.0, Math.max(0.7, 3.6 * b), PAL.ink, null, 0);
      oval(hx + 8, hy - 2, 3.0, Math.max(0.7, 3.6 * b), PAL.ink, null, 0);
      // Pink nose & whiskers
      poly([[hx - 3, hy + 4], [hx + 3, hy + 4], [hx, hy + 8]], PAL.peach, PAL.ink, 1.1);
      shape(`M${hx - 6} ${hy + 10}Q${hx} ${hy + 14} ${hx + 6} ${hy + 10}`, null, PAL.ink, 1.5);
      strokeLine(hx - 12, hy + 4, hx - 25, hy + 2, PAL.ink, 1.2);
      strokeLine(hx - 12, hy + 8, hx - 25, hy + 10, PAL.ink, 1.2);
      strokeLine(hx + 12, hy + 4, hx + 25, hy + 2, PAL.ink, 1.2);
      strokeLine(hx + 12, hy + 8, hx + 25, hy + 10, PAL.ink, 1.2);
      c.restore();
    });
  }

  // --- NHÓM B: TƯƠNG TÁC (18 items) ---

  // 1. bongBongThoai — Bong bóng thoại liền nét, tự ôm chữ & tự xuống dòng (tâm)
  function bongBongThoai(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const text = cfg.noiDung || cfg.text || "Xin chào các bạn!";
      const maxBoxW = Math.max(120, cfg.rong || 280);
      const size = cfg.coChu || 20;
      const lh = size * 1.38; // Extra room for stacked Vietnamese diacritics & descenders
      const padX = 24;
      const padY = 16;
      const innerMaxW = Math.max(64, maxBoxW - padX * 2);
      const lines = wrapTextLines(text, innerMaxW, { size, weight: 700, font: FONT_SANS });

      // Measure actual widest line so short text gets a snug bubble (never a giant empty box!)
      c.save();
      c.font = `700 ${size}px ${FONT_SANS}`;
      const rawMaxLine = Math.max(36, ...lines.map((ln) => c.measureText(ln).width));
      c.restore();

      const w = clamp(Math.min(maxBoxW, rawMaxLine + padX * 2), 88, maxBoxW);
      const h = Math.max(58, lines.length * lh + padY * 2 - (lh - size) * 0.4);
      const r = Math.min(16, w / 2 - 4, h / 2 - 4);
      const fill = cfg.mau || PAL.milk;
      const duoi = cfg.duoi || "trai"; // 'trai' | 'phai' | 'giua' | 'khong'

      const buildBubblePath = () => {
        const hw = w / 2, hh = h / 2;
        const p = new Path2D();
        p.moveTo(-hw + r, -hh);
        p.lineTo(hw - r, -hh);
        p.quadraticCurveTo(hw, -hh, hw, -hh + r);
        p.lineTo(hw, hh - r);
        p.quadraticCurveTo(hw, hh, hw - r, hh);

        if (duoi !== "khong") {
          const halfBase = Math.min(11, Math.max(6, (w - r * 2 - 12) * 0.25));
          const maxTx = Math.max(0, hw - r - halfBase - 6);
          const rawTx = duoi === "phai" ? w * 0.22 : duoi === "giua" ? 0 : -w * 0.22;
          const tx = clamp(rawTx, -maxTx, maxTx);
          const slant = duoi === "phai" ? 10 : duoi === "giua" ? 0 : -10;
          const tipX = clamp(tx + slant, -hw + 8, hw - 8);
          p.lineTo(tx + halfBase, hh);
          p.lineTo(tipX, hh + 20);
          p.lineTo(tx - halfBase, hh);
        }

        p.lineTo(-hw + r, hh);
        p.quadraticCurveTo(-hw, hh, -hw, hh - r);
        p.lineTo(-hw, -hh + r);
        p.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
        p.closePath();
        return p;
      };

      const pBubble = buildBubblePath();

      // Unified soft shadow (includes the tail silhouette!)
      c.save();
      c.translate(2, 4);
      c.fillStyle = "rgba(56,40,43,0.10)";
      c.fill(pBubble);
      c.restore();

      // Seamless single fill + delicate editorial tonal ink (ZERO inner seam lines!)
      c.fillStyle = fill;
      c.fill(pBubble);
      c.strokeStyle = INK.ui;
      c.lineWidth = 1.6;
      c.lineJoin = "round";
      c.lineCap = "round";
      c.stroke(pBubble);

      const startY = -((lines.length - 1) * lh) / 2;
      lines.forEach((ln, i) => {
        drawText(ln, 0, startY + i * lh + 1, {
          size, weight: 700, font: FONT_SANS,
          color: cfg.mauChu || PAL.ink, maxWidth: w - padX * 1.6,
        });
      });
    });
  }

  // 2. bongBongSuyNghi — Bong bóng suy nghĩ (tâm, đám mây liền nét tự ôm chữ!)
  function bongBongSuyNghi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const text = cfg.noiDung || cfg.text || "Hmm...?";
      const maxBoxW = Math.max(140, cfg.rong || 240);
      const size = cfg.coChu || 19;
      const lh = size * 1.32;
      const lines = wrapTextLines(text, maxBoxW - 56, { size, weight: 700, font: FONT_SANS });
      // Measure actual widest line so cloud hugs short OR wide text proportionally!
      c.save();
      c.font = `700 ${size}px ${FONT_SANS}`;
      const maxLineW = Math.max(54, ...lines.map((ln) => c.measureText(ln).width));
      c.restore();
      const rx = maxLineW / 2 + 20;
      const ry = Math.max(24, (lines.length * lh) / 2 + 12);
      const pr = clamp(Math.min(rx, ry) * 0.62, 18, 28);
      // Ramanujan-ish perimeter estimate -> dense overlapping puffs with zero gaps!
      const perim = PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
      const nPuffs = clamp(Math.round(perim / (pr * 1.35)), 8, 24);
      const puffs = [];
      for (let i = 0; i < nPuffs; i++) {
        const a = (i / nPuffs) * TAU;
        puffs.push([Math.cos(a) * rx, Math.sin(a) * ry, pr * (i % 2 === 0 ? 1.04 : 0.92)]);
      }
      const fill = cfg.mau || PAL.milk;
      const side = cfg.duoi === "phai" ? 1 : -1;

      // Trailing thought dots (below cloud outer contour)
      if (cfg.duoi !== "khong") {
        const drift = Math.sin(t * 3) * 2;
        const dx1 = side * Math.min(rx * 0.55, 76);
        const dx2 = side * Math.min(rx * 0.72, 98);
        const botY = ry + pr * 0.85;
        oval(dx1, botY + 12 + drift, 9.5, 7.5, fill, INK.ui, 1.6);
        oval(dx2, botY + 29 + drift * 0.6, 6.2, 5.2, fill, INK.ui, 1.4);
      }

      // Pass 1: Soft flat ground shadow
      c.save();
      c.translate(2, 4);
      oval(0, 0, rx + pr * 0.82, ry + pr * 0.82, "rgba(56,40,43,0.09)", null, 0);
      c.restore();

      // Pass 2: Seamless outer tonal ink contour (crisp editorial weight!)
      oval(0, 0, rx, ry, null, INK.ui, 3.3);
      for (const [px, py, r] of puffs) oval(px, py, r, r, null, INK.ui, 3.3);

      // Pass 3: Seamless flat fill (covers every interior seam -> ZERO hairlines!)
      oval(0, 0, rx, ry, fill, null, 0);
      for (const [px, py, r] of puffs) oval(px, py, r, r, fill, null, 0);

      const startY = -((lines.length - 1) * lh) / 2;
      lines.forEach((ln, i) => {
        drawText(ln, 0, startY + i * lh + 1, { size, weight: 700, font: FONT_SANS, color: cfg.mauChu || PAL.ink });
      });
    });
  }

  // 3. dauHoi — Dấu hỏi lớn (tâm)
  function dauHoi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const bob = cfg.dong === false ? 0 : Math.sin(t * 4) * 4;
      const col = cfg.mau || PAL.red;
      if (cfg.huyHieu !== false) {
        oval(2, 4 + bob, 35, 35, "rgba(56,40,43,0.12)", null, 0);
        oval(0, bob, 35, 35, cfg.mauNen || PAL.gold, INK.terra, 2.0);
      }
      drawText("?", 0, 2 + bob, {
        size: 50, weight: 900, font: FONT_SERIF, color: col, stroke: INK.apple, strokeWidth: 1.4,
      });
    });
  }

  // 4. demNguoc — Vòng tròn đếm ngược (tâm)
  function demNguoc(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const tu = Number(cfg.tu ?? 5);
      const tg = Math.max(0.5, Number(cfg.tg ?? tu));
      const val = cfg.so !== undefined ? Number(cfg.so) : Math.max(0, Math.ceil(tu - (t % (tg + 0.001)) * (tu / tg)));
      const frac = cfg.so !== undefined ? clamp(val / Math.max(1, tu), 0, 1) : clamp(1 - (t % tg) / tg, 0, 1);
      const r = 46;
      const ringCol = frac <= 0.34 ? PAL.red : frac <= 0.67 ? PAL.gold : PAL.teal;

      oval(2, 4, r + 5, r + 5, "rgba(56,40,43,0.11)", null, 0);
      oval(0, 0, r + 5, r + 5, PAL.milk, INK.ui, 1.9);
      c.save();
      c.strokeStyle = PAL.grayLight;
      c.lineWidth = 10;
      c.beginPath();
      c.arc(0, 0, r - 6, 0, TAU);
      c.stroke();
      c.strokeStyle = ringCol;
      c.lineCap = "round";
      c.beginPath();
      c.arc(0, 0, r - 6, -PI / 2, -PI / 2 + frac * TAU);
      c.stroke();
      c.restore();
      drawText(String(val), 0, 2, { size: 42, weight: 900, font: FONT_SANS, color: PAL.ink });
    });
  }

  // 5. dongHoCat — Đồng hồ cát (tâm, cát chảy theo tienDo 0..1 hoặc t)
  function dongHoCat(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const p = cfg.tienDo !== undefined ? clamp(cfg.tienDo, 0, 1) : clamp((t % 6) / 6, 0, 1);
      const sand = cfg.mauCat || PAL.gold;

      // Glass bulbs
      shape("M-26 -46L26 -46Q24 -12 4 0Q24 12 26 46L-26 46Q-24 12 -4 0Q-24 -12 -26 -46Z", PAL.powder, PAL.ink, 2.2);
      // Top sand remaining (flat trapezoid draining)
      const th = (1 - p) * 34;
      if (th > 1.5) {
        poly([[-22 * (1 - p * 0.65), -4 - th], [22 * (1 - p * 0.65), -4 - th], [3, -4], [-3, -4]], sand, null, 0);
      }
      // Falling stream
      if (p > 0.02 && p < 0.98) {
        strokeLine(0, -4, 0, 42 - p * 18, sand, 2.4);
      }
      // Bottom sand pile growing
      const bh = p * 34;
      if (bh > 1.5) {
        poly([[-23, 44], [23, 44], [10 * p + 2, 44 - bh], [-10 * p - 2, 44 - bh]], sand, null, 0);
      }
      // Wooden end caps & side posts
      roundRect(-34, -56, 68, 12, 4, PAL.wood, PAL.ink, 2.2);
      roundRect(-34, 44, 68, 12, 4, PAL.wood, PAL.ink, 2.2);
      strokeLine(-29, -44, -29, 44, PAL.woodDark, 4.5);
      strokeLine(29, -44, 29, 44, PAL.woodDark, 4.5);
    });
  }

  // 6. theDapAn — Thẻ đáp án A/B/C/D (tâm)
  function theDapAn(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const nhan = cfg.nhan || "A";
      const noiDung = cfg.noiDung || "Đáp án mẫu";
      const status = cfg.trangThai || "thuong"; // 'thuong' | 'dung' | 'sai' | 'chon'
      const w = cfg.rong || 280;
      const h = cfg.cao || 66;
      const bg = status === "dung" ? PAL.teal : status === "sai" ? PAL.peach : status === "chon" ? PAL.gold : PAL.milk;
      const badgeBg = status === "dung" ? PAL.oliveDark : status === "sai" ? PAL.red : PAL.navy;

      roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 12, "rgba(56,40,43,0.10)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 12, bg, status === "dung" ? INK.foliage : status === "sai" ? INK.terra : INK.ui, 1.9);
      oval(-w / 2 + 34, 0, 22, 22, badgeBg, INK.ui, 1.5);
      drawText(nhan, -w / 2 + 34, 1, { size: 22, weight: 900, font: FONT_SANS, color: PAL.milk });
      drawText(noiDung, -w / 2 + 68, 1, {
        size: cfg.coChu || 21, weight: 800, font: FONT_SANS,
        color: status === "dung" ? PAL.milk : PAL.ink, align: "left", maxWidth: w - 108,
      });
      if (status === "dung") dauDung(w / 2 - 26, 0, { s: 0.42, huyHieu: false });
      else if (status === "sai") dauSai(w / 2 - 26, 0, { s: 0.42, huyHieu: false });
    });
  }

  // 7. dauDung — Dấu đúng ✓ (tâm)
  function dauDung(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      if (cfg.huyHieu !== false) {
        oval(3, 4, 34, 34, "rgba(56,40,43,0.18)", null, 0);
        oval(0, 0, 34, 34, PAL.teal, PAL.ink, 2.6);
      }
      shape("M-16 2L-5 14L17 -13", null, PAL.ink, 11.5);
      shape("M-16 2L-5 14L17 -13", null, cfg.mau || PAL.milk, 6.2);
    });
  }

  // 8. dauSai — Dấu sai ✗ (tâm)
  function dauSai(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      if (cfg.huyHieu !== false) {
        oval(3, 4, 34, 34, "rgba(56,40,43,0.18)", null, 0);
        oval(0, 0, 34, 34, PAL.red, PAL.ink, 2.6);
      }
      strokeLine(-13, -13, 13, 13, PAL.ink, 11.5);
      strokeLine(13, -13, -13, 13, PAL.ink, 11.5);
      strokeLine(-13, -13, 13, 13, cfg.mau || PAL.milk, 6.2);
      strokeLine(13, -13, -13, 13, cfg.mau || PAL.milk, 6.2);
    });
  }

  // 9. hopQua — Hộp quà mở được (tâm; mo: 0..1 hoặc boolean)
  function hopQua(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const open = cfg.mo === true ? 1 : clamp(Number(cfg.mo ?? 0), 0, 1);
      const boxCol = cfg.mau || PAL.red;
      const ribCol = cfg.mauNo || PAL.gold;

      // Surprise star peeking out when opened!
      if (open > 0.15) {
        ngoiSao(0, lerp(0, -58, open), { s: lerp(0.2, 0.72, open), lapLanh: true });
      }
      // Base box + shadow cut
      roundRect(-40, -14, 80, 56, 5, boxCol, PAL.ink, 2.4);
      roundRect(14, -14, 26, 56, 4, shadeHex(boxCol, -0.18), null, 0);
      roundRect(-8, -14, 16, 56, 0, ribCol, PAL.ink, 1.6);

      // Lid tilts open around left-top hinge
      c.save();
      c.translate(-44, -14);
      c.rotate(-open * 1.15);
      roundRect(0, -20, 88, 22, 4, shadeHex(boxCol, 0.08), PAL.ink, 2.4);
      roundRect(36, -20, 16, 22, 0, ribCol, PAL.ink, 1.6);
      // Bow loops on top of lid
      oval(34, -28, 12, 8, ribCol, PAL.ink, 1.8, -0.4);
      oval(54, -28, 12, 8, ribCol, PAL.ink, 1.8, 0.4);
      oval(44, -25, 6, 6, shadeHex(ribCol, -0.15), PAL.ink, 1.5);
      c.restore();
    });
  }

  // 10. ngoiSao — Ngôi sao 5 cánh phẳng (tâm)
  function ngoiSao(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.gold;
      const pulse = cfg.lapLanh ? 1 + Math.sin(t * 7) * 0.08 : 1;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const r = (i % 2 === 0 ? 36 : 16) * pulse;
        const a = (i * PI) / 5 - PI / 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      poly(pts, col, PAL.ink, 2.3);
      // Flat bevel shadow half
      poly([pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], [0, 0]], shadeHex(col, -0.14), null, 0);
      poly(pts, null, PAL.ink, 2.3);
    });
  }

  // 11. phaoGiay — Pháo giấy nổ xác định theo t (KHÔNG Math.random!)
  function phaoGiay(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const p = cfg.tienDo !== undefined ? clamp(cfg.tienDo, 0, 1) : ((t * 0.7) % 1);
      const cols = [PAL.red, PAL.gold, PAL.teal, PAL.coatBlue, PAL.peach, PAL.terra];
      const rr = rng(cfg.seed || 2026);
      const count = cfg.soManh || 24;
      for (let i = 0; i < count; i++) {
        const ang = rr() * TAU;
        const spd = 40 + rr() * 110;
        const px = Math.cos(ang) * spd * p;
        const py = Math.sin(ang) * spd * p + p * p * 75 - 24 * p;
        const rot = rr() * TAU + p * 6 * (i % 2 ? 1 : -1);
        c.save();
        c.translate(px, py);
        c.rotate(rot);
        c.globalAlpha *= 1 - smoothstep(0.65, 1.0, p);
        roundRect(-6, -3.5, 12, 7, 1.5, cols[i % cols.length], PAL.ink, 1.1);
        c.restore();
      }
    });
  }

  // 12. bongDen — Bóng đèn ý tưởng (tâm)
  function bongDen(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const lit = cfg.sang !== false;
      const bulbCol = lit ? PAL.gold : PAL.grayLight;
      if (lit) {
        const pulse = Math.sin(t * 5) * 4;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU - PI / 2;
          strokeLine(
            Math.cos(a) * 42, Math.sin(a) * 42 - 8,
            Math.cos(a) * (54 + pulse), Math.sin(a) * (54 + pulse) - 8,
            PAL.gold, 4.0
          );
        }
      }
      shape("M-16 14Q-29 -2 -26 -16A26 26 0 1 1 26 -16Q29 -2 16 14L14 26L-14 26Z", bulbCol, PAL.ink, 2.4);
      oval(-9, -18, 6, 12, lit ? PAL.milk : PAL.white, null, 0, -0.35);
      // Filament
      shape("M-8 14L-5 -6L0 2L5 -6L8 14", null, lit ? PAL.terraDark : PAL.grayDark, 2.0);
      // Screw base
      roundRect(-14, 24, 28, 18, 4, PAL.gray, PAL.ink, 2.2);
      strokeLine(-13, 30, 13, 30, PAL.grayDark, 2.0);
      strokeLine(-13, 36, 13, 36, PAL.grayDark, 2.0);
    });
  }

  // 13. cup — Cúp vô địch (tâm)
  function cup(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.gold;
      // Handles
      shape("M-26 -30Q-48 -28 -44 -8Q-40 8 -20 4", null, PAL.ink, 8.5);
      shape("M-26 -30Q-48 -28 -44 -8Q-40 8 -20 4", null, col, 4.5);
      shape("M26 -30Q48 -28 44 -8Q40 8 20 4", null, PAL.ink, 8.5);
      shape("M26 -30Q48 -28 44 -8Q40 8 20 4", null, col, 4.5);
      // Chalice body
      shape("M-28 -38L28 -38L20 6Q12 20 0 20Q-12 20 -20 6Z", col, PAL.ink, 2.4);
      shape("M6 -38L28 -38L20 6Q10 18 2 18Z", shadeHex(col, -0.18), null, 0);
      // Stem & base
      roundRect(-6, 18, 12, 16, 2, shadeHex(col, -0.1), PAL.ink, 2.0);
      roundRect(-24, 32, 48, 16, 4, PAL.woodDark, PAL.ink, 2.2);
      if (cfg.nhan) {
        drawText(cfg.nhan, 0, -14, { size: 18, weight: 900, font: FONT_SANS, color: PAL.ink });
      } else {
        ngoiSao(0, -12, { s: 0.34, mau: PAL.milk });
      }
    });
  }

  // 14. loa — Loa phát thanh (tâm, sóng âm động khi phat: true)
  function loa(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.terra;
      // Handle
      poly([[-14, 10], [-2, 10], [-10, 38], [-22, 36]], PAL.navy, PAL.ink, 2.2);
      // Horn cone
      poly([[-34, -10], [22, -32], [22, 32], [-34, 10]], col, PAL.ink, 2.4);
      poly([[-34, 0], [22, 0], [22, 32], [-34, 10]], shadeHex(col, -0.18), null, 0);
      // Back cap & front mouth rim
      roundRect(-42, -12, 12, 24, 4, PAL.navy, PAL.ink, 2.0);
      oval(22, 0, 8, 32, PAL.milk, PAL.ink, 2.4);
      // Animated sound waves
      if (cfg.phat !== false) {
        const w = (t * 2.2) % 1;
        for (let i = 0; i < 2; i++) {
          const u = (w + i * 0.5) % 1;
          c.save();
          c.globalAlpha *= 1 - u;
          c.strokeStyle = PAL.gold;
          c.lineWidth = 4;
          c.beginPath();
          c.arc(28, 0, 14 + u * 26, -0.7, 0.7);
          c.stroke();
          c.restore();
        }
      }
    });
  }

  // 15. muiTen — Mũi tên chỉ dẫn (tâm)
  function muiTen(x, y, opts = {}) {
    const dirAngles = { phai: 0, xuong: PI / 2, trai: PI, len: -PI / 2 };
    const extraRot = opts.huong in dirAngles ? dirAngles[opts.huong] : 0;
    const merged = Object.assign({}, opts, { rot: (opts.rot || 0) + extraRot });
    withItemTransform(x, y, merged, (c, cfg, t) => {
      const len = cfg.dai || 110;
      const col = cfg.mau || PAL.terra;
      const pulse = cfg.dong === false ? 0 : Math.sin(t * 5) * 4;
      const hw = len / 2;
      poly([
        [-hw + pulse, -14], [hw - 32 + pulse, -14], [hw - 32 + pulse, -28],
        [hw + pulse, 0], [hw - 32 + pulse, 28], [hw - 32 + pulse, 14], [-hw + pulse, 14],
      ], col, PAL.ink, 2.4);
      if (cfg.nhan) {
        c.save();
        c.translate(-10 + pulse, 0);
        // Keep label upright even when pointing left!
        if (opts.huong === "trai") c.rotate(PI);
        drawText(cfg.nhan, 0, 0, {
          size: 15, weight: 800, font: FONT_SANS, color: PAL.milk, maxWidth: len - 38,
        });
        c.restore();
      }
    });
  }

  // 16. bangTenBai — Bảng tên bài (tâm)
  function bangTenBai(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const tieuDe = cfg.tieuDe || "KHỞI ĐỘNG BÀI HỌC";
      const mon = cfg.mon || "";
      const w = cfg.rong || 460;
      const h = mon ? 104 : 80;
      const bg = cfg.mau || PAL.milk;
      // Ribbon backing ears (delicate editorial terracotta ink!)
      poly([[-w / 2 - 20, -h / 2 + 16], [-w / 2 + 8, -h / 2 + 16], [-w / 2 + 8, h / 2 - 8], [-w / 2 - 20, h / 2 - 8], [-w / 2 - 9, 4]], PAL.terra, INK.terra, 1.8);
      poly([[w / 2 + 20, -h / 2 + 16], [w / 2 - 8, -h / 2 + 16], [w / 2 - 8, h / 2 - 8], [w / 2 + 20, h / 2 - 8], [w / 2 + 9, 4]], PAL.terra, INK.terra, 1.8);
      // Main card
      roundRect(-w / 2 + 3, -h / 2 + 5, w, h, 10, "rgba(56,40,43,0.11)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 10, bg, INK.ui, 2.0);
      roundRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 6, null, PAL.gold, 1.5);
      // Corner pins
      for (const [px, py] of [[-w / 2 + 16, -h / 2 + 16], [w / 2 - 16, -h / 2 + 16]]) {
        oval(px, py, 4.0, 4.0, PAL.appleRed, INK.apple, 1.2);
      }
      if (mon) {
        drawText(mon.toUpperCase(), 0, -22, { size: 15, weight: 800, font: FONT_SANS, color: PAL.terraDark });
        drawText(tieuDe, 0, 14, { size: 28, weight: 800, font: FONT_SERIF, color: PAL.ink, maxWidth: w - 48 });
      } else {
        drawText(tieuDe, 0, 2, { size: 30, weight: 800, font: FONT_SERIF, color: PAL.ink, maxWidth: w - 48 });
      }
    });
  }

  // 17. bangDiem — Bảng điểm hai đội (tâm)
  function bangDiem(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const tenA = cfg.tenA || "ĐỘI A";
      const tenB = cfg.tenB || "ĐỘI B";
      const diemA = Number(cfg.diemA ?? 0);
      const diemB = Number(cfg.diemB ?? 0);
      const colA = cfg.mauA || PAL.coatBlue;
      const colB = cfg.mauB || PAL.terra;
      const w = 320, h = 118;

      roundRect(-w / 2 + 4, -h / 2 + 5, w, h, 12, "rgba(56,40,43,0.18)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 12, PAL.cream, PAL.ink, 2.6);
      // Left team header
      roundRect(-w / 2 + 8, -h / 2 + 8, w / 2 - 12, 34, 6, colA, PAL.ink, 1.8);
      drawText(tenA, -w / 4 + 2, -h / 2 + 25, { size: 16, weight: 800, font: FONT_SANS, color: PAL.milk, maxWidth: w / 2 - 22 });
      drawText(String(diemA), -w / 4 + 2, 18, { size: 42, weight: 900, font: FONT_SANS, color: PAL.ink });
      // Right team header
      roundRect(4, -h / 2 + 8, w / 2 - 12, 34, 6, colB, PAL.ink, 1.8);
      drawText(tenB, w / 4 - 2, -h / 2 + 25, { size: 16, weight: 800, font: FONT_SANS, color: PAL.milk, maxWidth: w / 2 - 22 });
      drawText(String(diemB), w / 4 - 2, 18, { size: 42, weight: 900, font: FONT_SANS, color: PAL.ink });
      // Divider
      strokeLine(0, -h / 2 + 8, 0, h / 2 - 8, PAL.ink, 2.4);
      // Small crown star on leading team
      if (diemA > diemB) ngoiSao(-w / 2 + 22, -h / 2 - 8, { s: 0.34 });
      else if (diemB > diemA) ngoiSao(w / 2 - 22, -h / 2 - 8, { s: 0.34 });
    });
  }

  // 18. bangLop — Bảng lớp viết được chữ (tâm)
  function bangLop(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const w = cfg.rong || 440;
      const h = cfg.cao || 230;
      const tieuDe = cfg.tieuDe || "";
      const noiDung = Array.isArray(cfg.dong) ? cfg.dong.join("\n") : (cfg.noiDung || "5 − 2 = ?");
      const size = cfg.coChu || 28;

      roundRect(-w / 2 + 4, -h / 2 + 5, w, h, 8, "rgba(56,40,43,0.12)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 8, PAL.slateFrame, INK.wood, 2.1);
      drawWoodGrain(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, "rgba(50,31,25,0.28)", 31, 8);
      roundRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 3, PAL.slate, INK.slate, 1.6);
      // Soft diagonal chalk-dust smudge & corner cut shadow
      oval(-w * 0.12, -h * 0.08, w * 0.24, h * 0.22, "rgba(255,245,216,0.05)", null, 0, -0.2);
      poly([[w / 2 - 14, -h / 2 + 14], [w / 2 - 14, h / 2 - 14], [w / 2 - 90, h / 2 - 14]], "rgba(38,54,45,0.18)", null, 0);
      // Chalk tray + chalk + eraser
      roundRect(-w / 2 - 6, h / 2 - 6, w + 12, 14, 4, PAL.wood, INK.wood, 1.8);
      roundRect(w / 2 - 95, h / 2 - 13, 30, 7, 2, PAL.milk, INK.soft, 1.1);
      roundRect(w / 2 - 54, h / 2 - 13, 24, 7, 2, PAL.gold, INK.wood, 1.1);

      let yCursor = -h / 2 + 48;
      if (tieuDe) {
        drawText(tieuDe, 0, yCursor, { size: 22, weight: 800, font: FONT_SERIF, color: PAL.gold, maxWidth: w - 60 });
        strokeLine(-w * 0.28, yCursor + 18, w * 0.28, yCursor + 18, PAL.gold, 1.6);
        yCursor += 44;
      }
      const lines = wrapTextLines(noiDung, w - 58, { size, weight: 700, font: FONT_SANS });
      const lh = size * 1.32;
      const bodyCenterY = tieuDe ? (yCursor + (h / 2 - 26)) / 2 : 0;
      const startY = bodyCenterY - ((lines.length - 1) * lh) / 2;
      lines.forEach((ln, i) => {
        drawText(ln, 0, startY + i * lh, { size, weight: 700, font: FONT_SANS, color: PAL.milk, maxWidth: w - 58 });
      });
    });
  }

  // 2. tao — Editorial orchard apple (mirrors demo/index.html muted berry apple + brown ink!)
  function drawTaoRaw(x, y, s = 1, opts = {}) {
    const o = Object.assign({}, opts, { s });
    withItemTransform(x, y, o, (c, cfg) => {
      const fill = cfg.mau || PAL.appleRed;
      const shade = cfg.mau ? shadeHex(fill, -0.2) : PAL.appleShade;
      const hi = cfg.mau ? shadeHex(fill, 0.25) : PAL.appleHi;

      // Graceful curved stem
      if (cfg.cuong !== false) {
        shape("M0 -21Q2 -36 10 -43", null, INK.wood, 3.6);
      }
      // Organic leaf + central vein
      if (cfg.la !== false) {
        shape("M4 -31Q22 -47 33 -35Q20 -22 4 -31Z", "#759049", INK.foliage, 1.4);
        strokeLine(6, -31, 25, -34, "#4A5E32", 1.1);
      }
      // Slightly asymmetric organic apple body with warm brown contour
      shape("M0 -19C-20 -31 -35 -16 -31 7C-28 24 -12 33 0 27C14 34 32 23 32 3C33 -17 17 -30 0 -19Z", fill, INK.apple, 1.9);
      // Darker second-cut shade crescent
      shape("M7 -19C23 -23 32 -10 31 6C29 22 14 31 2 26C16 19 20 0 7 -19Z", shade, null, 0);
      // Soft coral highlight chip (matches orchard apple highlight in demo/index.html!)
      oval(-13, -7, 6.2, 3.2, hi, null, 0, -0.95);
      // Tiny calyx dimple ticks at base
      strokeLine(-3, 25, 0, 22, INK.apple, 1.1);
      strokeLine(3, 25, 0, 22, INK.apple, 1.1);

      // Optional crossed-out slash (for math subtraction counting!)
      if (cfg.gachBot) {
        strokeLine(-31, 25, 31, -25, INK.apple, 5.2);
        strokeLine(-31, 25, 31, -25, PAL.red, 3.0);
      }
    });
  }

  function tao(x, y, opts = {}) {
    drawTaoRaw(x, y, opts.s ?? 1, opts);
  }

  // --- NHÓM C (ĐỢT 3a): SỐ HỌC, ĐẾM & ĐỒ VẬT ĐẾM (11 items) ---

  // 1. chuSo — Chữ số và dấu (+, −, ×, ÷, =, <, >, ?)
  function chuSo(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const kt = String(cfg.kyTu ?? cfg.so ?? "5").normalize("NFC");
      const col = cfg.mau || PAL.navy;
      const bg = cfg.mauNen || PAL.milk;
      const badge = cfg.the !== false;
      if (badge) {
        roundRect(-30 + 3, -34 + 4, 60, 68, 12, "rgba(56,40,43,0.18)", null, 0);
        roundRect(-30, -34, 60, 68, 12, bg, PAL.ink, 2.5);
        roundRect(-24, -28, 48, 56, 8, null, shadeHex(bg, -0.14), 1.6);
      }
      drawText(kt, 0, 2, {
        size: kt.length > 2 ? 26 : 44, weight: 900, font: FONT_SANS, color: col,
        stroke: badge ? null : PAL.ink, strokeWidth: badge ? 0 : 2.2, maxWidth: 50,
      });
    });
  }

  // 2. thePhepTinh — Thẻ phép tính (vd: "5 − 2 = ?")
  function thePhepTinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const a = cfg.a ?? 5;
      const dau = cfg.dau || "−";
      const b = cfg.b ?? 2;
      const hienKetQua = !!cfg.hienKetQua;
      let kq = cfg.ketQua;
      if (kq === undefined) {
        const na = Number(a), nb = Number(b);
        if (dau === "+") kq = na + nb;
        else if (dau === "-" || dau === "−") kq = na - nb;
        else if (dau === "×" || dau === "*") kq = na * nb;
        else if ((dau === "÷" || dau === "/") && nb !== 0) kq = na / nb;
        else kq = "?";
      }
      const rightStr = hienKetQua ? String(kq) : (cfg.anSo || "?");
      const w = cfg.rong || 360, h = 88;
      const bg = cfg.mauNen || PAL.milk;

      roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 14, "rgba(56,40,43,0.10)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 14, bg, INK.ui, 1.9);
      const tokens = [
        { txt: String(a), col: PAL.navy, box: false },
        { txt: dau, col: PAL.terraDark, box: false },
        { txt: String(b), col: PAL.navy, box: false },
        { txt: "=", col: INK.soft, box: false },
        { txt: rightStr, col: hienKetQua ? PAL.milk : PAL.redDark, box: true },
      ];
      const step = (w - 48) / tokens.length;
      tokens.forEach((tk, i) => {
        const tx = -w / 2 + 24 + step * (i + 0.5);
        if (tk.box) {
          roundRect(tx - 28, -28, 56, 56, 10, hienKetQua ? PAL.teal : PAL.gold, hienKetQua ? INK.foliage : INK.terra, 1.7);
        }
        drawText(tk.txt, tx, 2, {
          size: tk.txt.length > 2 ? 28 : 42, weight: 900, font: FONT_SANS, color: tk.col, maxWidth: 52,
        });
      });
    });
  }

  // 3. soSanh — So sánh hai số (<, >, = hoặc ?)
  function soSanh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const trai = Number(cfg.trai ?? 5);
      const phai = Number(cfg.phai ?? 3);
      let dau = cfg.dau || "auto";
      if (dau === "auto") dau = trai < phai ? "<" : trai > phai ? ">" : "=";
      const badgeCol = dau === "?" ? PAL.gold : PAL.teal;

      // Left number card
      roundRect(-124, -44, 88, 88, 12, PAL.milk, PAL.ink, 2.6);
      drawText(String(trai), -80, 2, { size: 42, weight: 900, font: FONT_SANS, color: PAL.navy, maxWidth: 74 });
      // Center operator circle
      oval(0, 0, 32, 32, badgeCol, PAL.ink, 2.5);
      drawText(dau, 0, 2, { size: 38, weight: 900, font: FONT_SANS, color: dau === "?" ? PAL.redDark : PAL.milk });
      // Right number card
      roundRect(36, -44, 88, 88, 12, PAL.milk, PAL.ink, 2.6);
      drawText(String(phai), 80, 2, { size: 42, weight: 900, font: FONT_SANS, color: PAL.navy, maxWidth: 74 });
    });
  }

  // 4. queTinh — Que tính & bó chục (1 bó = CHÍNH XÁC 10 que!)
  function queTinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const boChuc = clamp(Math.floor(Number(cfg.boChuc ?? 1)), 0, 5);
      const donVi = clamp(Math.floor(Number(cfg.donVi ?? (cfg.boChuc !== undefined ? 0 : 3))), 0, 9);
      const col = cfg.mau || PAL.straw;
      const colShade = shadeHex(col, -0.18);
      const bandCol = PAL.red;

      const drawStick = (sx, sy, tilt = 0, shade = false) => {
        c.save();
        c.translate(sx, sy);
        if (tilt) c.rotate(tilt);
        roundRect(-4.2, -46, 8.4, 92, 3.5, shade ? colShade : col, PAL.ink, 1.5);
        oval(0, -42, 3.5, 2.5, shadeHex(col, 0.2), null, 0);
        c.restore();
      };

      const totalW = boChuc * 64 + donVi * 18 + (boChuc > 0 && donVi > 0 ? 18 : 0);
      let cursor = -totalW / 2;

      // Bundles of EXACTLY 10 sticks each (5 back + 5 front clearly countable!)
      for (let b = 0; b < boChuc; b++) {
        const cx = cursor + 26;
        for (let i = 0; i < 5; i++) drawStick(cx - 18 + i * 9, -4, (i - 2) * 0.03, true);
        for (let i = 0; i < 5; i++) drawStick(cx - 18 + i * 9, 2, (i - 2) * 0.02, false);
        // Rubber band wrapping the 10-stick bundle
        roundRect(cx - 26, -8, 52, 11, 4, bandCol, PAL.ink, 1.7);
        drawText("10", cx, 60, { size: 14, weight: 800, font: FONT_SANS, color: PAL.navy });
        cursor += 64;
      }
      if (boChuc > 0 && donVi > 0) cursor += 18;
      // Loose single unit sticks
      for (let u = 0; u < donVi; u++) {
        drawStick(cursor + 8 + u * 18, 2, (u % 2 ? 0.03 : -0.02), false);
      }
    });
  }

  // 5. khoiSo — Khối trăm (10×10), chục (1×10), đơn vị (1)
  function khoiSo(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const tram = clamp(Math.floor(Number(cfg.tram ?? 1)), 0, 2);
      const chuc = clamp(Math.floor(Number(cfg.chuc ?? 2)), 0, 9);
      const donVi = clamp(Math.floor(Number(cfg.donVi ?? 3)), 0, 9);
      const col = cfg.mau || PAL.coatBlue;
      const topCol = shadeHex(col, 0.2);
      const sideCol = shadeHex(col, -0.2);
      const cell = 10;

      const blocks = [];
      for (let i = 0; i < tram; i++) blocks.push({ t: "tram", w: cell * 10 + 14 });
      for (let i = 0; i < chuc; i++) blocks.push({ t: "chuc", w: cell + 12 });
      const unitCols = Math.ceil(donVi / 5);
      const totalW =
        tram * (cell * 10 + 18) +
        chuc * (cell + 12) +
        unitCols * (cell + 14) +
        (tram > 0 && chuc > 0 ? 14 : 0) +
        ((tram > 0 || chuc > 0) && donVi > 0 ? 14 : 0);
      let cx = -totalW / 2;

      // Hundreds flat (exact 10 x 10 grid!)
      for (let i = 0; i < tram; i++) {
        const s = cell * 10;
        const x0 = cx, y0 = -s / 2;
        poly([[x0, y0], [x0 + 8, y0 - 8], [x0 + s + 8, y0 - 8], [x0 + s, y0]], topCol, PAL.ink, 1.4);
        poly([[x0 + s, y0], [x0 + s + 8, y0 - 8], [x0 + s + 8, y0 + s - 8], [x0 + s, y0 + s]], sideCol, PAL.ink, 1.4);
        roundRect(x0, y0, s, s, 1, col, PAL.ink, 1.8);
        for (let g = 1; g < 10; g++) {
          strokeLine(x0 + g * cell, y0, x0 + g * cell, y0 + s, PAL.ink, 0.9);
          strokeLine(x0, y0 + g * cell, x0 + s, y0 + g * cell, PAL.ink, 0.9);
        }
        drawText("100", x0 + s / 2, y0 + s + 16, { size: 13, weight: 800, color: PAL.navy });
        cx += s + 18;
      }
      if (tram > 0 && chuc > 0) cx += 14;
      // Tens rods (exact 10 stacked cubes!)
      for (let i = 0; i < chuc; i++) {
        const h = cell * 10;
        const x0 = cx, y0 = -h / 2;
        poly([[x0, y0], [x0 + 5, y0 - 5], [x0 + cell + 5, y0 - 5], [x0 + cell, y0]], topCol, PAL.ink, 1.2);
        poly([[x0 + cell, y0], [x0 + cell + 5, y0 - 5], [x0 + cell + 5, y0 + h - 5], [x0 + cell, y0 + h]], sideCol, PAL.ink, 1.2);
        roundRect(x0, y0, cell, h, 1, PAL.teal, PAL.ink, 1.6);
        for (let g = 1; g < 10; g++) strokeLine(x0, y0 + g * cell, x0 + cell, y0 + g * cell, PAL.ink, 0.9);
        cx += cell + 12;
      }
      if ((tram > 0 || chuc > 0) && donVi > 0) cx += 14;
      // Unit cubes (exact count, stacked 5 per column)
      for (let u = 0; u < donVi; u++) {
        const uc = Math.floor(u / 5);
        const ur = u % 5;
        const x0 = cx + uc * (cell + 12);
        const y0 = 50 - (ur + 1) * (cell + 6);
        poly([[x0, y0], [x0 + 4, y0 - 4], [x0 + cell + 4, y0 - 4], [x0 + cell, y0]], shadeHex(PAL.gold, 0.2), PAL.ink, 1.1);
        poly([[x0 + cell, y0], [x0 + cell + 4, y0 - 4], [x0 + cell + 4, y0 + cell - 4], [x0 + cell, y0 + cell]], shadeHex(PAL.gold, -0.18), PAL.ink, 1.1);
        roundRect(x0, y0, cell, cell, 1, PAL.gold, PAL.ink, 1.5);
      }
    });
  }

  // 6. keo — Viên kẹo (tâm)
  function drawKeoRaw(x, y, s = 1, opts = {}) {
    withItemTransform(x, y, Object.assign({}, opts, { s }), (c, cfg) => {
      const col = cfg.mau || PAL.peach;
      const shade = shadeHex(col, -0.18);
      // Twisted wrapper tails
      poly([[-24, 0], [-42, -16], [-38, 0], [-42, 16]], shade, PAL.ink, 2.0);
      poly([[24, 0], [42, -16], [38, 0], [42, 16]], shade, PAL.ink, 2.0);
      // Candy oval body + stripes
      oval(0, 0, 26, 19, col, PAL.ink, 2.2);
      shape("M-6 -18Q2 0 -6 18", null, PAL.milk, 5.5);
      shape("M6 -17Q14 0 6 17", null, PAL.milk, 4.5);
      oval(0, 0, 26, 19, null, PAL.ink, 2.2);
      oval(-12, -8, 6, 3.5, PAL.white, null, 0, -0.35);
      if (cfg.gachBot) {
        strokeLine(-34, 24, 34, -24, PAL.espresso, 5.5);
        strokeLine(-34, 24, 34, -24, PAL.red, 3.2);
      }
    });
  }
  function keo(x, y, opts = {}) { drawKeoRaw(x, y, opts.s ?? 1, opts); }

  // 7. ca — Con cá (tâm)
  function drawCaRaw(x, y, s = 1, opts = {}) {
    withItemTransform(x, y, Object.assign({}, opts, { s }), (c, cfg) => {
      const col = cfg.mau || PAL.terra;
      const shade = shadeHex(col, -0.18);
      // Tail fin + dorsal fin
      poly([[-22, 0], [-44, -20], [-36, 0], [-44, 20]], shade, PAL.ink, 2.1);
      poly([[-6, -18], [6, -32], [14, -17]], shade, PAL.ink, 2.0);
      // Body
      oval(2, 0, 30, 20, col, PAL.ink, 2.2);
      shape("M-6 2Q8 18 28 4Q14 19 -6 16Z", shade, null, 0);
      // Gill curve + eye + bubble smile
      shape("M10 -12Q2 0 10 12", null, PAL.ink, 1.8);
      oval(20, -4, 4.2, 4.2, PAL.milk, PAL.ink, 1.5);
      oval(21.5, -4, 2.1, 2.1, PAL.ink, null, 0);
      shape("M24 6Q29 8 31 5", null, PAL.ink, 1.6);
      if (cfg.gachBot) {
        strokeLine(-34, 26, 34, -26, PAL.espresso, 5.5);
        strokeLine(-34, 26, 34, -26, PAL.red, 3.2);
      }
    });
  }
  function ca(x, y, opts = {}) { drawCaRaw(x, y, opts.s ?? 1, opts); }

  // 8. hoa — Bông hoa 5 cánh (tâm)
  function drawHoaRaw(x, y, s = 1, opts = {}) {
    withItemTransform(x, y, Object.assign({}, opts, { s }), (c, cfg) => {
      const col = cfg.mau || PAL.peach;
      const mid = cfg.mauNhuy || PAL.gold;
      if (cfg.cuong !== false) {
        strokeLine(0, 12, 0, 40, PAL.olive, 5.0);
        shape("M0 28Q16 18 22 28Q12 36 0 28Z", PAL.oliveLight, PAL.ink, 1.6);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - PI / 2;
        oval(Math.cos(a) * 16, Math.sin(a) * 16 - 4, 12, 10, col, PAL.ink, 2.0, a);
      }
      oval(0, -4, 11, 11, mid, PAL.ink, 2.0);
      oval(-3, -7, 3, 2, PAL.milk, null, 0);
      if (cfg.gachBot) {
        strokeLine(-30, 30, 30, -30, PAL.espresso, 5.5);
        strokeLine(-30, 30, 30, -30, PAL.red, 3.2);
      }
    });
  }
  function hoa(x, y, opts = {}) { drawHoaRaw(x, y, opts.s ?? 1, opts); }

  // 9. bong — Quả bóng sọc (tâm)
  function drawBongRaw(x, y, s = 1, opts = {}) {
    withItemTransform(x, y, Object.assign({}, opts, { s }), (c, cfg) => {
      const col = cfg.mau || PAL.coatBlue;
      const accent = cfg.mauPhu || PAL.gold;
      oval(0, 0, 30, 30, PAL.milk, PAL.ink, 2.4);
      c.save();
      c.beginPath();
      c.arc(0, 0, 29, 0, TAU);
      c.clip();
      shape("M-32 -12Q0 0 -10 34L-34 34Z", col, PAL.ink, 1.6);
      shape("M32 -12Q0 0 10 34L34 34Z", accent, PAL.ink, 1.6);
      shape("M-18 -32Q0 -10 18 -32Z", PAL.red, PAL.ink, 1.6);
      c.restore();
      oval(0, 0, 30, 30, null, PAL.ink, 2.4);
      oval(0, 0, 7, 7, PAL.milk, PAL.ink, 1.8);
      if (cfg.gachBot) {
        strokeLine(-30, 28, 30, -28, PAL.espresso, 5.5);
        strokeLine(-30, 28, 30, -28, PAL.red, 3.2);
      }
    });
  }
  function bong(x, y, opts = {}) { drawBongRaw(x, y, opts.s ?? 1, opts); }

  // 10. banh — Bánh ngọt cupcake (tâm)
  function drawBanhRaw(x, y, s = 1, opts = {}) {
    withItemTransform(x, y, Object.assign({}, opts, { s }), (c, cfg) => {
      const kem = cfg.mau || PAL.peach;
      const cup = cfg.mauDe || PAL.gold;
      // Cup wrapper
      poly([[-24, 2], [24, 2], [18, 32], [-18, 32]], cup, PAL.ink, 2.2);
      for (const lx of [-10, 0, 10]) strokeLine(lx, 4, lx * 0.75, 30, shadeHex(cup, -0.22), 1.6);
      // Frosting puffs
      oval(-16, -2, 13, 10, kem, PAL.ink, 2.0);
      oval(16, -2, 13, 10, kem, PAL.ink, 2.0);
      oval(0, -10, 20, 14, kem, PAL.ink, 2.0);
      oval(0, -20, 12, 9, shadeHex(kem, 0.14), PAL.ink, 1.8);
      // Cherry on top
      oval(0, -28, 7, 7, PAL.red, PAL.ink, 1.7);
      oval(-2, -30, 2, 2, PAL.milk, null, 0);
      if (cfg.gachBot) {
        strokeLine(-30, 28, 30, -30, PAL.espresso, 5.5);
        strokeLine(-30, 28, 30, -30, PAL.red, 3.2);
      }
    });
  }
  function banh(x, y, opts = {}) { drawBanhRaw(x, y, opts.s ?? 1, opts); }

  // 11. nhomDem — Nhóm đồ vật để đếm (có gạch bớt chính xác `gachBot` vật cuối!)
  function nhomDem(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const loai = cfg.loai || "tao";
      const tong = clamp(Math.floor(Number(cfg.tong ?? 5)), 0, 20);
      const gachBot = clamp(Math.floor(Number(cfg.gachBot ?? 0)), 0, tong);
      const cot = Math.max(1, Math.min(cfg.cot || 5, tong || 1));
      const hang = Math.ceil(tong / cot);
      const gapX = cfg.gapX || 72;
      const gapY = cfg.gapY || 72;
      const itemScale = cfg.coMon || 0.78;
      const drawMap = { tao: drawTaoRaw, keo: drawKeoRaw, ca: drawCaRaw, hoa: drawHoaRaw, bong: drawBongRaw, banh: drawBanhRaw };
      const fn = drawMap[loai] || drawTaoRaw;

      if (cfg.khung) {
        const bw = cot * gapX + 24;
        const bh = hang * gapY + 24;
        roundRect(-bw / 2 + 3, -bh / 2 + 4, bw, bh, 14, "rgba(56,40,43,0.09)", null, 0);
        roundRect(-bw / 2, -bh / 2, bw, bh, 14, PAL.milk, INK.cream, 1.8);
      }
      for (let i = 0; i < tong; i++) {
        const r = Math.floor(i / cot);
        const col = i % cot;
        const inRow = r === hang - 1 ? tong - r * cot : cot;
        const ix = (col - (inRow - 1) / 2) * gapX;
        const iy = (r - (hang - 1) / 2) * gapY;
        const crossed = i >= tong - gachBot;
        fn(ix, iy, itemScale, { gachBot: crossed, mau: cfg.mau });
      }
    });
  }

  // --- NHÓM C (ĐỢT 3b): HÌNH HỌC & ĐO LƯỜNG (9 items) ---

  // 1. hinhPhang — tròn, vuông, chữ nhật, tam giác, bình hành, thoi, thang
  function hinhPhang(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const loai = cfg.loai || "tron";
      const col = cfg.mau || PAL.teal;
      const shade = shadeHex(col, -0.16);
      if (loai === "tron") {
        oval(0, 0, 40, 40, col, PAL.ink, 2.5);
        shape("M18 -34A40 40 0 0 1 18 34A32 40 0 0 0 18 -34Z", shade, null, 0);
        oval(0, 0, 40, 40, null, PAL.ink, 2.5);
      } else if (loai === "vuong") {
        roundRect(-36, -36, 72, 72, 2, col, PAL.ink, 2.5);
        roundRect(14, -36, 22, 72, 2, shade, null, 0);
        roundRect(-36, -36, 72, 72, 2, null, PAL.ink, 2.5);
      } else if (loai === "chuNhat") {
        roundRect(-50, -28, 100, 56, 2, col, PAL.ink, 2.5);
        roundRect(22, -28, 28, 56, 2, shade, null, 0);
        roundRect(-50, -28, 100, 56, 2, null, PAL.ink, 2.5);
      } else if (loai === "tamGiac") {
        poly([[0, -40], [44, 34], [-44, 34]], col, PAL.ink, 2.5);
        poly([[0, -40], [44, 34], [12, 34]], shade, null, 0);
        poly([[0, -40], [44, 34], [-44, 34]], null, PAL.ink, 2.5);
      } else if (loai === "binhHanh") {
        poly([[-28, -28], [52, -28], [28, 28], [-52, 28]], col, PAL.ink, 2.5);
        poly([[24, -28], [52, -28], [28, 28], [2, 28]], shade, null, 0);
        poly([[-28, -28], [52, -28], [28, 28], [-52, 28]], null, PAL.ink, 2.5);
      } else if (loai === "thoi") {
        poly([[0, -42], [44, 0], [0, 42], [-44, 0]], col, PAL.ink, 2.5);
        poly([[0, -42], [44, 0], [0, 42]], shade, null, 0);
        poly([[0, -42], [44, 0], [0, 42], [-44, 0]], null, PAL.ink, 2.5);
      } else {
        // thang (trapezoid)
        poly([[-26, -30], [26, -30], [48, 30], [-48, 30]], col, PAL.ink, 2.5);
        poly([[10, -30], [26, -30], [48, 30], [20, 30]], shade, null, 0);
        poly([[-26, -30], [26, -30], [48, 30], [-48, 30]], null, PAL.ink, 2.5);
      }
      if (cfg.nhan) {
        drawText(cfg.nhan, 0, loai === "tamGiac" ? 19 : 1, {
          size: loai === "tamGiac" ? 12 : 15, weight: 800, color: PAL.ink,
          maxWidth: loai === "tamGiac" ? 56 : 80,
        });
      }
    });
  }

  // 2. hinhKhoi — lập phương, hộp chữ nhật, trụ, cầu, nón (phẳng 2-3 mảng màu, KHÔNG gradient!)
  function hinhKhoi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const loai = cfg.loai || "lapPhuong";
      const col = cfg.mau || PAL.coatBlue;
      const topCol = shadeHex(col, 0.22);
      const sideCol = shadeHex(col, -0.22);

      if (loai === "lapPhuong") {
        const s = 46, dx = 22, dy = -16;
        poly([[-s / 2, -s / 2 + 8], [-s / 2 + dx, -s / 2 + 8 + dy], [s / 2 + dx, -s / 2 + 8 + dy], [s / 2, -s / 2 + 8]], topCol, PAL.ink, 2.2);
        poly([[s / 2, -s / 2 + 8], [s / 2 + dx, -s / 2 + 8 + dy], [s / 2 + dx, s / 2 + 8 + dy], [s / 2, s / 2 + 8]], sideCol, PAL.ink, 2.2);
        roundRect(-s / 2, -s / 2 + 8, s, s, 1, col, PAL.ink, 2.2);
        if (cfg.netDut) {
          c.save(); c.setLineDash([4, 4]);
          strokeLine(-s / 2 + dx, -s / 2 + 8 + dy, -s / 2 + dx, s / 2 + 8 + dy, PAL.ink, 1.3);
          strokeLine(-s / 2, s / 2 + 8, -s / 2 + dx, s / 2 + 8 + dy, PAL.ink, 1.3);
          strokeLine(-s / 2 + dx, s / 2 + 8 + dy, s / 2 + dx, s / 2 + 8 + dy, PAL.ink, 1.3);
          c.restore();
        }
      } else if (loai === "hopChuNhat") {
        const w = 68, h = 40, dx = 20, dy = -16;
        poly([[-w / 2 - 4, -h / 2 + 8], [-w / 2 - 4 + dx, -h / 2 + 8 + dy], [w / 2 - 4 + dx, -h / 2 + 8 + dy], [w / 2 - 4, -h / 2 + 8]], topCol, PAL.ink, 2.2);
        poly([[w / 2 - 4, -h / 2 + 8], [w / 2 - 4 + dx, -h / 2 + 8 + dy], [w / 2 - 4 + dx, h / 2 + 8 + dy], [w / 2 - 4, h / 2 + 8]], sideCol, PAL.ink, 2.2);
        roundRect(-w / 2 - 4, -h / 2 + 8, w, h, 1, col, PAL.ink, 2.2);
      } else if (loai === "tru") {
        shape("M-32 -26L-32 26A32 11 0 0 0 32 26L32 -26Z", col, PAL.ink, 2.2);
        shape("M6 -26L6 37A32 11 0 0 0 32 26L32 -26Z", sideCol, null, 0);
        shape("M-32 -26L-32 26A32 11 0 0 0 32 26L32 -26Z", null, PAL.ink, 2.2);
        oval(0, -26, 32, 11, topCol, PAL.ink, 2.2);
      } else if (loai === "cau") {
        oval(0, 0, 38, 38, col, PAL.ink, 2.4);
        shape("M10 -36A38 38 0 0 1 10 36A24 38 0 0 0 10 -36Z", sideCol, null, 0);
        oval(-14, -14, 9, 13, topCol, null, 0, -0.5);
        oval(0, 0, 38, 38, null, PAL.ink, 2.4);
        // Subtle equator dashed ellipse for solid feel
        c.save(); c.setLineDash([5, 4]);
        c.beginPath(); c.ellipse(0, 0, 38, 12, 0, 0, PI);
        c.strokeStyle = PAL.ink; c.lineWidth = 1.4; c.stroke();
        c.restore();
      } else {
        // non (cone)
        shape("M0 -42L-34 28A34 11 0 0 0 34 28Z", col, PAL.ink, 2.2);
        poly([[0, -42], [34, 28], [6, 38]], sideCol, null, 0);
        shape("M0 -42L-34 28A34 11 0 0 0 34 28Z", null, PAL.ink, 2.2);
        if (cfg.netDut) {
          c.save(); c.setLineDash([4, 4]);
          c.beginPath(); c.ellipse(0, 28, 34, 11, 0, PI, TAU);
          c.strokeStyle = PAL.ink; c.lineWidth = 1.3; c.stroke();
          c.restore();
        }
      }
    });
  }

  // 3. thuocKe — Thước kẻ cm chính xác
  function thuocKe(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const dai = clamp(Math.floor(Number(cfg.dai ?? 10)), 4, 15);
      const unit = 20;
      const w = dai * unit + 28;
      const h = 42;
      const col = cfg.mau || PAL.straw;
      roundRect(-w / 2 + 2, -h / 2 + 3, w, h, 4, "rgba(56,40,43,0.16)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 4, col, PAL.ink, 2.2);
      const x0 = -((dai * unit) / 2);
      for (let i = 0; i <= dai * 2; i++) {
        const tx = x0 + i * (unit / 2);
        const major = i % 2 === 0;
        strokeLine(tx, -h / 2, tx, -h / 2 + (major ? 14 : 8), PAL.ink, major ? 1.8 : 1.1);
        if (major) {
          drawText(String(i / 2), tx, 7, { size: 11, weight: 800, color: PAL.ink });
        }
      }
    });
  }

  // 4. eke — Ê ke vuông 90°
  function eke(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.powder;
      poly([[-52, -46], [-52, 46], [56, 46]], col, PAL.ink, 2.4);
      // Inner triangle cutout
      poly([[-34, -10], [-34, 30], [18, 30]], PAL.paper, PAL.ink, 1.8);
      // Right angle symbol
      strokeLine(-52, 34, -40, 34, PAL.redDark, 1.8);
      strokeLine(-40, 34, -40, 46, PAL.redDark, 1.8);
      // Ticks along bottom
      for (let i = 0; i <= 8; i++) {
        strokeLine(-44 + i * 11, 46, -44 + i * 11, i % 2 === 0 ? 37 : 41, PAL.ink, 1.3);
      }
    });
  }

  // 5. thuocDoGoc — Thước đo góc 0°..180° (hỗ trợ tô góc `goc`)
  function thuocDoGoc(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const r = 74;
      const col = cfg.mau || PAL.milk;
      const goc = cfg.goc !== undefined ? clamp(Number(cfg.goc), 0, 180) : null;
      shape(`M${-r} 24A${r} ${r} 0 0 1 ${r} 24Z`, col, PAL.ink, 2.4);
      // Inner semicircle cutout
      shape(`M${-r * 0.56} 24A${r * 0.56} ${r * 0.56} 0 0 1 ${r * 0.56} 24Z`, PAL.cream, PAL.ink, 1.6);
      // Highlighted angle sector if provided!
      if (goc !== null) {
        const rad = (-goc * PI) / 180;
        shape(`M0 24L${r * 0.72} 24A${r * 0.72} ${r * 0.72} 0 0 0 ${Math.cos(rad) * r * 0.72} ${24 + Math.sin(rad) * r * 0.72}Z`, "rgba(215,99,67,0.35)", PAL.terraDark, 2.0);
        drawText(`${goc}°`, 0, 5, { size: 13, weight: 900, color: PAL.redDark });
      }
      // Accurate degree ticks every 10° (labeled every 30°)
      for (let d = 0; d <= 180; d += 10) {
        const a = PI + (d * PI) / 180;
        const major = d % 30 === 0;
        const r1 = r - (major ? 14 : 8);
        strokeLine(Math.cos(a) * r1, 24 + Math.sin(a) * r1, Math.cos(a) * r, 24 + Math.sin(a) * r, PAL.ink, major ? 1.8 : 1.1);
        if (major) {
          const ly = Math.min(15, 24 + Math.sin(a) * (r - 24));
          drawText(String(180 - d), Math.cos(a) * (r - 24), ly, {
            size: 9.5, weight: 800, color: PAL.navy,
          });
        }
      }
      // Center crosshair
      oval(0, 24, 3.5, 3.5, PAL.red, PAL.ink, 1.2);
    });
  }

  // 6. comPa — Com pa vẽ đường tròn
  function comPa(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const mo = clamp(Number(cfg.mo ?? 0.42), 0.14, 0.78);
      const len = 84;
      const ax = -Math.sin(mo) * len, ay = -42 + Math.cos(mo) * len;
      const bx = Math.sin(mo) * len, by = -42 + Math.cos(mo) * len;
      // Top handle knob
      roundRect(-6, -64, 12, 22, 4, PAL.navy, PAL.ink, 2.0);
      // Left leg (metal needle)
      limb(0, -40, ax * 0.5, -40 + (ay + 40) * 0.5, ax, ay, PAL.grayLight, 11, 6.5);
      strokeLine(ax, ay, ax - Math.sin(mo) * 14, ay + Math.cos(mo) * 14, PAL.ink, 2.6);
      // Right leg (pencil holder)
      limb(0, -40, bx * 0.5, -40 + (by + 40) * 0.5, bx, by, PAL.grayLight, 11, 6.5);
      strokeLine(bx - 2, by - 12, bx + Math.sin(mo) * 12, by + Math.cos(mo) * 12, PAL.gold, 5.5);
      strokeLine(bx + Math.sin(mo) * 12, by + Math.cos(mo) * 12, bx + Math.sin(mo) * 17, by + Math.cos(mo) * 17, PAL.ink, 2.2);
      // Arc gauge + hinge wheel
      strokeLine(-Math.sin(mo) * 32, -40 + Math.cos(mo) * 32, Math.sin(mo) * 32, -40 + Math.cos(mo) * 32, PAL.grayDark, 3.0);
      oval(0, -40, 10, 10, PAL.terra, PAL.ink, 2.0);
      oval(0, -40, 3.5, 3.5, PAL.milk, null, 0);
    });
  }

  // 7. canThangBang — Cân thăng bằng tự nghiêng (BẰNG NHAU → NẰM NGANG!)
  function canThangBang(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const trai = Number(cfg.trai ?? 2);
      const phai = Number(cfg.phai ?? 2);
      const diff = phai - trai;
      // Exact balance: when trai === phai -> angle = 0!
      const tilt = clamp(diff * 0.09, -0.26, 0.26);
      const beamHalf = 74;

      // Stand base + pillar
      poly([[-36, 52], [36, 52], [22, 36], [-22, 36]], PAL.woodDark, PAL.ink, 2.2);
      roundRect(-7, -34, 14, 72, 3, PAL.wood, PAL.ink, 2.2);

      // Tilting beam
      c.save();
      c.translate(0, -32);
      c.rotate(tilt);
      roundRect(-beamHalf, -6, beamHalf * 2, 12, 5, PAL.gold, PAL.ink, 2.2);
      oval(0, 0, 9, 9, PAL.terra, PAL.ink, 2.0);
      c.restore();

      // Pans always hang strictly vertically down from beam ends!
      const drawPan = (side, val, label) => {
        const px = side * beamHalf * Math.cos(tilt);
        const py = -32 + side * beamHalf * Math.sin(tilt);
        strokeLine(px, py + 4, px - 24, py + 44, PAL.ink, 1.8);
        strokeLine(px, py + 4, px + 24, py + 44, PAL.ink, 1.8);
        shape(`M${px - 30} ${py + 44}L${px + 30} ${py + 44}Q${px + 20} ${py + 58} ${px} ${py + 58}Q${px - 20} ${py + 58} ${px - 30} ${py + 44}Z`, PAL.cream, PAL.ink, 2.2);
        // Weight block on pan
        if (val > 0) {
          roundRect(px - 16, py + 24, 32, 20, 4, side < 0 ? PAL.coatBlue : PAL.terra, PAL.ink, 1.8);
          drawText(label || String(val), px, py + 34, { size: 12, weight: 800, color: PAL.milk });
        }
      };
      drawPan(-1, trai, cfg.nhanTrai);
      drawPan(1, phai, cfg.nhanPhai);
    });
  }

  // 8. canDongHo — Cân đồng hồ (kim chỉ chính xác giaTri / toiDa)
  function canDongHo(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const toiDa = Math.max(1, Number(cfg.toiDa ?? 5));
      const giaTri = clamp(Number(cfg.giaTri ?? 2), 0, toiDa);
      const bodyCol = cfg.mau || PAL.teal;
      // Top tray
      roundRect(-48, -62, 96, 10, 4, PAL.grayLight, PAL.ink, 2.2);
      roundRect(-10, -52, 20, 14, 2, PAL.gray, PAL.ink, 1.8);
      // Scale body
      poly([[-36, -38], [36, -38], [48, 48], [-48, 48]], bodyCol, PAL.ink, 2.4);
      roundRect(-52, 46, 104, 12, 4, shadeHex(bodyCol, -0.2), PAL.ink, 2.2);
      // Circular dial
      oval(0, 4, 34, 34, PAL.milk, PAL.ink, 2.2);
      for (let i = 0; i < toiDa; i++) {
        const a = (i / toiDa) * TAU - PI / 2;
        strokeLine(Math.cos(a) * 24, 4 + Math.sin(a) * 24, Math.cos(a) * 30, 4 + Math.sin(a) * 30, PAL.ink, 2.0);
        drawText(String(i), Math.cos(a) * 18, 4 + Math.sin(a) * 18, { size: 9, weight: 800, color: PAL.navy });
      }
      // Accurate needle angle
      const ang = (giaTri / toiDa) * TAU - PI / 2;
      strokeLine(0, 4, Math.cos(ang) * 25, 4 + Math.sin(ang) * 25, PAL.red, 3.0);
      oval(0, 4, 4.5, 4.5, PAL.ink, null, 0);
      drawText(`${giaTri} kg`, 0, 52, { size: 9, weight: 900, color: PAL.milk });
    });
  }

  // 9. chaiNuoc — Chai nước theo mức (muc: 0..1 chính xác)
  function chaiNuoc(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const muc = clamp(Number(cfg.muc ?? 0.6), 0, 1);
      const col = cfg.mauNuoc || PAL.powder;
      // Cap & neck
      roundRect(-12, -62, 24, 12, 3, PAL.terra, PAL.ink, 2.0);
      roundRect(-9, -50, 18, 16, 2, PAL.white, PAL.ink, 2.0);
      // Body bottle outline
      shape("M-9 -34L9 -34Q26 -24 26 -6L26 48Q26 56 18 56L-18 56Q-26 56 -26 48L-26 -6Q-26 -24 -9 -34Z", PAL.white, PAL.ink, 2.4);
      // Clipped flat water fill matching exact `muc`
      const bottomY = 54, topY = -12;
      const waterY = lerp(bottomY, topY, muc);
      c.save();
      c.beginPath();
      c.roundRect(-24, -12, 48, 66, [0, 0, 6, 6]);
      c.clip();
      if (muc > 0.01) {
        roundRect(-26, waterY, 52, bottomY - waterY + 4, 0, col, null, 0);
        strokeLine(-26, waterY, 26, waterY, shadeHex(col, -0.22), 2.4);
      }
      c.restore();
      // Re-stroke body outline cleanly + highlight strip + level ticks
      shape("M-9 -34L9 -34Q26 -24 26 -6L26 48Q26 56 18 56L-18 56Q-26 56 -26 48L-26 -6Q-26 -24 -9 -34Z", null, PAL.ink, 2.4);
      for (let i = 1; i <= 4; i++) {
        const ty = lerp(bottomY, topY, i / 4);
        strokeLine(12, ty, 24, ty, PAL.ink, 1.5);
      }
      oval(-14, 16, 3.5, 22, PAL.milk, null, 0);
      if (cfg.nhan) {
        drawText(cfg.nhan, 0, 22, { size: 12, weight: 800, color: PAL.navy });
      }
    });
  }

  // --- NHÓM C (ĐỢT 3c): PHÂN SỐ, TIA SỐ, BÀN TÍNH, BIỂU ĐỒ (9 items) ---

  // 1. phanSoTron — Phân số hình tròn (tô đúng `tu / mau` phần bằng nhau)
  function phanSoTron(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const mau = clamp(Math.floor(Number(cfg.mau ?? 4)), 1, 12);
      const tu = clamp(Math.floor(Number(cfg.tu ?? 1)), 0, mau);
      const r = 46;
      const col = cfg.mauTo || PAL.terra;
      oval(3, 4, r, r, "rgba(56,40,43,0.16)", null, 0);
      for (let i = 0; i < mau; i++) {
        const a0 = (i / mau) * TAU - PI / 2;
        const a1 = ((i + 1) / mau) * TAU - PI / 2;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, r, a0, a1);
        c.closePath();
        c.fillStyle = i < tu ? col : PAL.milk;
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.0;
        c.stroke();
      }
      if (cfg.hienSo !== false) {
        drawText(`${tu}/${mau}`, 0, r + 18, { size: 16, weight: 900, color: PAL.navy });
      }
    });
  }

  // 2. phanSoBang — Phân số băng giấy (tô đúng `tu / mau` ô bằng nhau)
  function phanSoBang(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const mau = clamp(Math.floor(Number(cfg.mau ?? 4)), 1, 12);
      const tu = clamp(Math.floor(Number(cfg.tu ?? 3)), 0, mau);
      const w = cfg.rong || 220, h = 44;
      const col = cfg.mauTo || PAL.teal;
      const cw = w / mau;
      roundRect(-w / 2 + 2, -h / 2 + 3, w, h, 4, "rgba(56,40,43,0.16)", null, 0);
      for (let i = 0; i < mau; i++) {
        roundRect(-w / 2 + i * cw, -h / 2, cw, h, 0, i < tu ? col : PAL.milk, PAL.ink, 2.0);
      }
      roundRect(-w / 2, -h / 2, w, h, 3, null, PAL.ink, 2.5);
      if (cfg.hienSo !== false) {
        drawText(`${tu}/${mau}`, 0, h / 2 + 18, { size: 16, weight: 900, color: PAL.navy });
      }
    });
  }

  // 3. tiaSo — Tia số có bước nhảy (từ `tu` đến `den`, vẽ cung bước nhảy chính xác!)
  function tiaSo(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const tu = Math.floor(Number(cfg.tu ?? 0));
      const den = Math.max(tu + 1, Math.floor(Number(cfg.den ?? 6)));
      const n = den - tu;
      const w = cfg.rong || 360;
      const x0 = -w / 2;
      const dx = w / n;
      const yLine = 16;

      // Baseline arrow
      strokeLine(x0 - 12, yLine, x0 + w + 22, yLine, PAL.ink, 3.0);
      poly([[x0 + w + 28, yLine], [x0 + w + 14, yLine - 7], [x0 + w + 14, yLine + 7]], PAL.ink, PAL.ink, 1.2);
      for (let i = 0; i <= n; i++) {
        const tx = x0 + i * dx;
        strokeLine(tx, yLine - 9, tx, yLine + 9, PAL.ink, 2.4);
        drawText(String(tu + i), tx, yLine + 24, { size: 15, weight: 800, color: PAL.navy });
      }
      // Curved jump arcs (`buocNhay`: array of { tu, den, nhan, mau })
      const jumps = cfg.buocNhay || [];
      jumps.forEach((j) => {
        const ja = x0 + (clamp(j.tu, tu, den) - tu) * dx;
        const jb = x0 + (clamp(j.den, tu, den) - tu) * dx;
        const midX = (ja + jb) / 2;
        const arcH = clamp(Math.abs(jb - ja) * 0.45, 22, 48);
        const jc = j.mau || (j.den >= j.tu ? PAL.tealDark : PAL.terraDark);
        shape(`M${ja} ${yLine - 8}Q${midX} ${yLine - 8 - arcH * 1.45} ${jb} ${yLine - 8}`, null, jc, 2.8);
        // Arrowhead at destination
        const dir = jb >= ja ? 1 : -1;
        poly([[jb, yLine - 8], [jb - dir * 8, yLine - 16], [jb - dir * 2, yLine - 18]], jc, jc, 1.0);
        if (j.nhan) {
          drawText(j.nhan, midX, yLine - arcH * 0.9 - 10, { size: 13, weight: 900, color: jc });
        }
      });
    });
  }

  // 4. banTinh — Bàn tính (mỗi thanh 10 hạt, đúng số hạt đã gạt sang trái!)
  function banTinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const hang = Array.isArray(cfg.hang) ? cfg.hang.slice(0, 4) : [3, 5, 2];
      const w = 196, h = 114;
      const beadCols = [PAL.terra, PAL.gold, PAL.teal, PAL.coatBlue];
      // Frame
      roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 8, "rgba(56,40,43,0.18)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 8, PAL.wood, PAL.ink, 2.6);
      roundRect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 4, PAL.cream, PAL.ink, 2.0);
      // Rods with EXACTLY 10 beads per row (left = counted, right = remaining)
      const nRows = hang.length;
      for (let r = 0; r < nRows; r++) {
        const val = clamp(Math.floor(Number(hang[r] ?? 0)), 0, 10);
        const ry = -((nRows - 1) * 26) / 2 + r * 26;
        strokeLine(-w / 2 + 12, ry, w / 2 - 12, ry, PAL.grayDark, 3.0);
        const col = beadCols[r % beadCols.length];
        for (let b = 0; b < 10; b++) {
          const isLeft = b < val;
          const bx = isLeft ? (-w / 2 + 23 + b * 12.2) : (w / 2 - 23 - (9 - b) * 12.2);
          oval(bx, ry, 5.8, 8.2, isLeft ? col : shadeHex(col, 0.25), PAL.ink, 1.5);
        }
      }
    });
  }

  // 5. mayTinh — Máy tính cầm tay
  function mayTinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const manHinh = String(cfg.manHinh ?? "5 − 2 = 3");
      const bodyCol = cfg.mau || PAL.navySoft;
      roundRect(-48 + 3, -64 + 4, 96, 128, 12, "rgba(56,40,43,0.18)", null, 0);
      roundRect(-48, -64, 96, 128, 12, bodyCol, PAL.ink, 2.5);
      // Screen
      roundRect(-38, -52, 76, 30, 5, PAL.sage, PAL.ink, 2.0);
      drawText(manHinh, 32, -37, { size: 13, weight: 800, color: PAL.ink, align: "right", maxWidth: 66 });
      // Keypad (4x4 buttons)
      const labels = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "C", "0", "=", "+"];
      for (let i = 0; i < 16; i++) {
        const r = Math.floor(i / 4), col = i % 4;
        const bx = -38 + col * 20;
        const by = -12 + r * 17;
        const isOp = col === 3 || labels[i] === "=";
        const isClear = labels[i] === "C";
        roundRect(bx, by, 16, 13, 3, isClear ? PAL.red : isOp ? PAL.gold : PAL.milk, PAL.ink, 1.3);
        drawText(labels[i], bx + 8, by + 6.5, { size: 8.5, weight: 900, color: isClear ? PAL.milk : PAL.ink });
      }
    });
  }

  // 6. xucXac — Xúc xắc (đúng bố cục 1..6 chấm!)
  function xucXac(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const so = clamp(Math.floor(Number(cfg.so ?? 5)), 1, 6);
      const bg = cfg.mauNen || PAL.milk;
      const dotCol = so === 1 ? PAL.red : (cfg.mauCham || PAL.ink);
      roundRect(-34 + 3, -34 + 4, 68, 68, 12, "rgba(56,40,43,0.18)", null, 0);
      roundRect(-34, -34, 68, 68, 12, bg, PAL.ink, 2.6);
      const map = {
        1: [[0, 0]],
        2: [[-16, -16], [16, 16]],
        3: [[-16, -16], [0, 0], [16, 16]],
        4: [[-16, -16], [16, -16], [-16, 16], [16, 16]],
        5: [[-16, -16], [16, -16], [0, 0], [-16, 16], [16, 16]],
        6: [[-16, -18], [16, -18], [-16, 0], [16, 0], [-16, 18], [16, 18]],
      };
      map[so].forEach(([dx, dy]) => oval(dx, dy, so === 1 ? 8 : 6.2, so === 1 ? 8 : 6.2, dotCol, null, 0));
    });
  }

  // 7. tien — Tiền minh họa tiểu học
  function tien(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const mg = Number(cfg.menhGia ?? 10000);
      const colorMap = { 1000: PAL.cream, 2000: PAL.grayLight, 5000: PAL.powder, 10000: PAL.straw, 20000: PAL.coatBlue, 50000: PAL.peach, 100000: PAL.teal };
      const col = cfg.mau || colorMap[mg] || PAL.straw;
      const darkText = mg === 20000 ? PAL.milk : PAL.ink;
      roundRect(-64 + 3, -32 + 4, 128, 64, 6, "rgba(56,40,43,0.18)", null, 0);
      roundRect(-64, -32, 128, 64, 6, col, PAL.ink, 2.4);
      roundRect(-56, -24, 112, 48, 4, null, shadeHex(col, -0.22), 1.6);
      oval(0, 0, 44, 17, shadeHex(col, 0.14), PAL.ink, 1.4);
      drawText(`${mg.toLocaleString("vi-VN")} đ`, 0, 0, { size: 14, weight: 900, color: PAL.ink, maxWidth: 80 });
      drawText("MẪU", -42, -16, { size: 8, weight: 800, color: darkText });
      drawText("VNĐ", 42, 16, { size: 8, weight: 800, color: darkText });
    });
  }

  // 8. toLich — Tờ lịch treo tường
  function toLich(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const ngay = cfg.ngay ?? 15;
      const thang = cfg.thang ?? 9;
      const nam = cfg.nam ?? 2026;
      const thu = cfg.thu || "THỨ BA";
      roundRect(-48 + 3, -58 + 4, 96, 116, 8, "rgba(56,40,43,0.18)", null, 0);
      roundRect(-48, -58, 96, 116, 8, PAL.milk, PAL.ink, 2.5);
      // Red header strip
      roundRect(-48, -58, 96, 32, 8, PAL.red, PAL.ink, 2.5);
      roundRect(-48, -36, 96, 10, 0, PAL.red, null, 0);
      strokeLine(-48, -26, 48, -26, PAL.ink, 2.2);
      // Spiral rings
      for (const rx of [-26, 0, 26]) {
        roundRect(rx - 4, -64, 8, 14, 3, PAL.gray, PAL.ink, 1.5);
      }
      drawText(`THÁNG ${thang}`, 0, -41, { size: 12, weight: 900, color: PAL.milk });
      drawText(String(ngay), 0, 8, { size: 46, weight: 900, color: PAL.navy });
      drawText(`${thu} · ${nam}`, 0, 42, { size: 10, weight: 800, color: PAL.terraDark, maxWidth: 86 });
    });
  }

  // 9. bieuDoCot — Biểu đồ cột chính xác theo số liệu
  function bieuDoCot(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const data = Array.isArray(cfg.duLieu) && cfg.duLieu.length ? cfg.duLieu : [
        { nhan: "Táo", giaTri: 5, mau: PAL.red },
        { nhan: "Cam", giaTri: 3, mau: PAL.gold },
        { nhan: "Lê", giaTri: 4, mau: PAL.teal },
      ];
      const maxVal = Math.max(1, Number(cfg.toiDa ?? Math.max(...data.map((d) => Number(d.giaTri) || 0))));
      const w = cfg.rong || 260, h = 152;
      const chartX = -w / 2 + 34, chartW = w - 50, baseY = h / 2 - 28, topY = -h / 2 + 28;
      const chartH = baseY - topY;
      // Card background
      roundRect(-w / 2, -h / 2, w, h, 8, PAL.cream, PAL.ink, 2.2);
      if (cfg.tieuDe) drawText(cfg.tieuDe, 0, -h / 2 + 14, { size: 13, weight: 800, color: PAL.navy, maxWidth: w - 20 });
      // Gridlines & Y-axis ticks
      const ticks = Math.min(5, Math.max(2, Math.ceil(maxVal)));
      for (let i = 0; i <= ticks; i++) {
        const val = (maxVal * i) / ticks;
        const gy = lerp(baseY, topY, i / ticks);
        strokeLine(chartX, gy, chartX + chartW, gy, PAL.grayLight, 1.3);
        drawText(Number.isInteger(val) ? String(val) : val.toFixed(1), chartX - 8, gy, { size: 9.5, weight: 700, color: PAL.grayDark, align: "right" });
      }
      // Axes
      strokeLine(chartX, topY - 4, chartX, baseY, PAL.ink, 2.0);
      strokeLine(chartX, baseY, chartX + chartW + 4, baseY, PAL.ink, 2.0);
      // Bars
      const slotW = chartW / data.length;
      const barW = Math.min(40, slotW * 0.62);
      const colors = [PAL.terra, PAL.teal, PAL.gold, PAL.coatBlue, PAL.oliveLight];
      data.forEach((d, i) => {
        const v = clamp(Number(d.giaTri) || 0, 0, maxVal);
        const bh = (v / maxVal) * chartH;
        const bx = chartX + i * slotW + (slotW - barW) / 2;
        const col = d.mau || colors[i % colors.length];
        if (bh > 0.5) {
          roundRect(bx, baseY - bh, barW, bh, 3, col, PAL.ink, 1.8);
          drawText(String(d.giaTri), bx + barW / 2, baseY - bh - 9, { size: 10, weight: 900, color: PAL.ink });
        }
        drawText(d.nhan, bx + barW / 2, baseY + 13, { size: 10.5, weight: 800, color: PAL.navy, maxWidth: slotW - 4 });
      });
    });
  }

  // --- NHÓM D (ĐỢT 4a): THỦ CÔNG & THIẾT BỊ GIA DỤNG (10 items) ---

  // 1. butChi — Bút chì (tâm)
  function butChi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.gold;
      const shade = shadeHex(col, -0.18);
      // Eraser + metal ferrule
      roundRect(-62, -9, 14, 18, 4, PAL.peach, PAL.ink, 2.0);
      roundRect(-50, -9, 10, 18, 1, PAL.gray, PAL.ink, 2.0);
      // Wooden body + shade strip
      roundRect(-40, -9, 80, 18, 1, col, PAL.ink, 2.0);
      roundRect(-40, 2, 80, 7, 1, shade, null, 0);
      roundRect(-40, -9, 80, 18, 1, null, PAL.ink, 2.0);
      // Sharpened cone + graphite tip
      poly([[40, -9], [64, 0], [40, 9]], PAL.cream, PAL.ink, 2.0);
      poly([[56, -3], [64, 0], [56, 3]], PAL.ink, PAL.ink, 1.0);
    });
  }

  // 2. keoCat — Cái kéo thủ công (tâm; mo: góc mở lưỡi kéo)
  function keoCat(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const mo = clamp(Number(cfg.mo ?? 0.24), 0.05, 0.5);
      const handle = cfg.mau || PAL.terra;
      // Blade 1
      c.save(); c.rotate(-mo);
      poly([[-6, -4], [52, -7], [58, 0], [-6, 5]], PAL.grayLight, PAL.ink, 2.0);
      strokeLine(-6, 0, -28, -14, PAL.ink, 7.5);
      oval(-36, -18, 14, 10, PAL.paper, PAL.ink, 5.5);
      oval(-36, -18, 14, 10, null, handle, 2.6);
      c.restore();
      // Blade 2
      c.save(); c.rotate(mo);
      poly([[-6, -5], [58, 0], [52, 7], [-6, 4]], PAL.gray, PAL.ink, 2.0);
      strokeLine(-6, 0, -28, 14, PAL.ink, 7.5);
      oval(-36, 18, 14, 10, PAL.paper, PAL.ink, 5.5);
      oval(-36, 18, 14, 10, null, handle, 2.6);
      c.restore();
      // Pivot screw
      oval(0, 0, 5, 5, PAL.gold, PAL.ink, 1.6);
    });
  }

  // 3. hoDan — Lọ hồ dán thủ công (tâm)
  function hoDan(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const cap = cfg.mauNap || PAL.red;
      // Nozzle tip
      poly([[-7, -36], [7, -36], [3, -54], [-3, -54]], cap, PAL.ink, 2.0);
      roundRect(-14, -38, 28, 12, 3, cap, PAL.ink, 2.0);
      // Bottle body
      roundRect(-24, -26, 48, 72, 10, PAL.milk, PAL.ink, 2.4);
      roundRect(8, -26, 16, 72, 8, PAL.cream, null, 0);
      roundRect(-24, -26, 48, 72, 10, null, PAL.ink, 2.4);
      // Label band
      roundRect(-24, -8, 48, 34, 0, cfg.mau || PAL.coatBlue, PAL.ink, 1.8);
      drawText("HỒ", 0, 4, { size: 12, weight: 900, color: PAL.milk });
      drawText("DÁN", 0, 17, { size: 11, weight: 900, color: PAL.gold });
    });
  }

  // 4. giayMau — Xấp giấy màu thủ công (tâm)
  function giayMau(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const sheets = [
        { ang: -0.22, col: PAL.coatBlue },
        { ang: -0.07, col: PAL.gold },
        { ang: 0.08, col: PAL.teal },
        { ang: 0.22, col: PAL.terra },
      ];
      sheets.forEach((sh) => {
        c.save();
        c.rotate(sh.ang);
        roundRect(-30, -34, 60, 68, 3, sh.col, PAL.ink, 2.0);
        c.restore();
      });
    });
  }

  // 5. denHoc — Đèn học (tâm; bat: true|false)
  function denHoc(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const bat = cfg.bat !== false;
      const col = cfg.mau || PAL.teal;
      if (bat) {
        // Soft flat warm light cone (NO gradient!)
        poly([[16, -24], [58, 46], [-18, 46]], "rgba(243,175,69,0.28)", null, 0);
      }
      // Base & articulated arm
      roundRect(-36, 40, 56, 14, 6, shadeHex(col, -0.18), PAL.ink, 2.2);
      oval(-18, 40, 12, 6, col, PAL.ink, 1.8);
      limb(-18, 36, -34, -10, 6, -36, PAL.gray, 9, 5.5);
      oval(-34, -10, 5.5, 5.5, PAL.gold, PAL.ink, 1.6);
      // Shade
      c.save();
      c.translate(14, -30);
      c.rotate(0.45);
      shape("M-18 -14L18 -14L26 12L-26 12Z", col, PAL.ink, 2.2);
      if (bat) oval(0, 12, 11, 6, PAL.gold, PAL.ink, 1.6);
      c.restore();
    });
  }

  // 6. quatDien — Quạt điện (tâm; quay: true|false)
  function quatDien(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.powder;
      const quay = cfg.quay !== false;
      const spin = quay ? t * 7.5 : 0.35;
      // Stand & base
      roundRect(-30, 44, 60, 14, 6, shadeHex(col, -0.2), PAL.ink, 2.2);
      roundRect(-7, 4, 14, 42, 3, PAL.gray, PAL.ink, 2.0);
      oval(0, 51, 5, 3, PAL.red, null, 0);
      // Guard cage back
      oval(0, -18, 44, 44, PAL.milk, PAL.ink, 2.4);
      // Spinning blades
      c.save();
      c.translate(0, -18);
      c.rotate(spin);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        oval(0, -18, 12, 20, col, PAL.ink, 1.8);
      }
      c.restore();
      // Guard spokes + center hub
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI;
        strokeLine(Math.cos(a) * -42, -18 + Math.sin(a) * -42, Math.cos(a) * 42, -18 + Math.sin(a) * 42, PAL.grayDark, 1.2);
      }
      oval(0, -18, 11, 11, PAL.terra, PAL.ink, 2.0);
    });
  }

  // 7. mayThuThanh — Máy thu thanh / Radio (tâm)
  function mayThuThanh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.terra;
      // Antenna
      strokeLine(-32, -26, 26, -54, PAL.ink, 3.0);
      oval(28, -55, 4, 4, PAL.gray, PAL.ink, 1.3);
      // Handle
      shape("M-32 -26L-32 -36L28 -36L28 -26", null, PAL.ink, 4.5);
      // Body
      roundRect(-52, -26, 104, 64, 8, col, PAL.ink, 2.5);
      // Speaker grille
      oval(-20, 6, 24, 24, PAL.cream, PAL.ink, 2.0);
      for (let r = -12; r <= 12; r += 8) strokeLine(-36, 6 + r, -4, 6 + r, PAL.ink, 1.6);
      // Frequency scale & knobs
      roundRect(12, -14, 32, 16, 3, PAL.milk, PAL.ink, 1.6);
      strokeLine(22 + (cfg.phat ? Math.sin(t * 2) * 5 : 0), -14, 22 + (cfg.phat ? Math.sin(t * 2) * 5 : 0), 2, PAL.red, 2.0);
      oval(20, 18, 7, 7, PAL.navy, PAL.ink, 1.6);
      oval(38, 18, 7, 7, PAL.gold, PAL.ink, 1.6);
    });
  }

  // 8. mayThuHinh — Máy thu hình / TV (tâm; nội dung màn hình tùy chỉnh!)
  function mayThuHinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.navy;
      // Stand legs
      strokeLine(-28, 36, -38, 52, PAL.ink, 5.0);
      strokeLine(28, 36, 38, 52, PAL.ink, 5.0);
      // Frame
      roundRect(-64, -42, 128, 80, 10, col, PAL.ink, 2.6);
      // Screen
      roundRect(-54, -32, 108, 60, 5, cfg.mauMan || PAL.powder, PAL.ink, 2.0);
      if (typeof cfg.veManHinh === "function") {
        c.save();
        c.beginPath(); c.roundRect(-54, -32, 108, 60, 5); c.clip();
        cfg.veManHinh(c, 0, -2, 108, 60);
        c.restore();
      } else {
        drawText(cfg.noiDung || "TIN TỨC", 0, -2, { size: 15, weight: 800, color: PAL.navy, maxWidth: 96 });
      }
      // Power LED
      oval(48, 33, 3, 3, PAL.teal, null, 0);
    });
  }

  // 9. tuLanh — Tủ lạnh mở được (tâm; mo: 0..1 hoặc boolean)
  function tuLanh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const open = cfg.mo === true ? 1 : clamp(Number(cfg.mo ?? 0), 0, 1);
      const col = cfg.mau || PAL.celadon;
      const w = 68, h = 116;
      // Interior cavity (visible when door swings open!)
      roundRect(-w / 2, -h / 2, w, h, 8, PAL.milk, PAL.ink, 2.5);
      // Shelves & food inside
      strokeLine(-w / 2 + 4, -22, w / 2 - 4, -22, PAL.gray, 2.5);
      strokeLine(-w / 2 + 4, 12, w / 2 - 4, 12, PAL.gray, 2.5);
      roundRect(-22, -4, 14, 16, 2, PAL.coatBlue, PAL.ink, 1.3); // milk carton
      oval(10, 4, 9, 8, PAL.red, PAL.ink, 1.3); // apple
      roundRect(-18, 28, 36, 18, 3, PAL.powder, PAL.ink, 1.3); // crisper box

      // Swinging door(s) anchored at left edge
      c.save();
      c.translate(-w / 2, 0);
      c.scale(Math.max(0.18, 1 - open * 0.8), 1);
      roundRect(0, -h / 2, w, h, 8, col, PAL.ink, 2.5);
      strokeLine(2, -20, w - 2, -20, PAL.ink, 2.2);
      // Handles
      roundRect(w - 13, -44, 6, 16, 2, PAL.milk, PAL.ink, 1.5);
      roundRect(w - 13, -8, 6, 24, 2, PAL.milk, PAL.ink, 1.5);
      c.restore();
    });
  }

  // 10. noiComDien — Nồi cơm điện (tâm; nau: true hiện đèn & hơi nóng)
  function noiComDien(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.milk;
      const nau = cfg.nau !== false;
      // Steam puffs when cooking
      if (nau) {
        for (let i = 0; i < 2; i++) {
          const ph = ((t * 0.9 + i * 0.5) % 1);
          c.save();
          c.globalAlpha *= 1 - ph;
          shape(`M${-12 + i * 24} ${-38 - ph * 20}Q${-6 + i * 24} ${-48 - ph * 20} ${-14 + i * 24} ${-56 - ph * 20}`, null, PAL.gray, 3.0);
          c.restore();
        }
      }
      // Side handles
      roundRect(-52, -16, 12, 16, 3, PAL.navy, PAL.ink, 2.0);
      roundRect(40, -16, 12, 16, 3, PAL.navy, PAL.ink, 2.0);
      // Body + lid
      shape("M-40 -14L40 -14L36 30Q34 40 20 40L-20 40Q-34 40 -36 30Z", col, PAL.ink, 2.4);
      shape("M12 -14L40 -14L36 30Q34 40 20 40L10 40Z", shadeHex(col, -0.1), null, 0);
      shape("M-40 -14L40 -14L36 30Q34 40 20 40L-20 40Q-34 40 -36 30Z", null, PAL.ink, 2.4);
      shape("M-42 -14Q0 -44 42 -14Z", cfg.mauNap || PAL.terra, PAL.ink, 2.4);
      roundRect(-14, -36, 28, 10, 4, PAL.navy, PAL.ink, 1.8);
      // Front control panel + indicator light
      roundRect(-18, 4, 36, 22, 4, PAL.grayLight, PAL.ink, 1.8);
      oval(-7, 15, 4.5, 4.5, nau ? PAL.red : PAL.gray, PAL.ink, 1.3);
      oval(7, 15, 4.5, 4.5, nau ? PAL.gold : PAL.teal, PAL.ink, 1.3);
    });
  }

  // --- NHÓM D (ĐỢT 4b): ĐIỆN, CƠ KHÍ & LẮP GHÉP (10 items) ---

  // 1. mayGiat — Máy giặt
  function mayGiat(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.milk;
      const chay = cfg.chay !== false;
      roundRect(-42, -56, 84, 112, 8, col, PAL.ink, 2.5);
      roundRect(-42, -56, 84, 24, 8, PAL.powder, PAL.ink, 2.2);
      roundRect(-42, -40, 84, 8, 0, PAL.powder, null, 0);
      strokeLine(-42, -32, 42, -32, PAL.ink, 2.0);
      // Detergent drawer & dial
      roundRect(-34, -49, 24, 10, 2, PAL.milk, PAL.ink, 1.4);
      oval(16, -44, 7, 7, PAL.gold, PAL.ink, 1.5);
      oval(32, -44, 3.5, 3.5, chay ? PAL.teal : PAL.gray, PAL.ink, 1.2);
      // Drum door
      oval(0, 12, 30, 30, PAL.grayLight, PAL.ink, 2.4);
      oval(0, 12, 22, 22, PAL.coatBlue, PAL.ink, 2.0);
      c.save();
      c.beginPath(); c.arc(0, 12, 21, 0, TAU); c.clip();
      const wave = chay ? Math.sin(t * 7) * 5 : 0;
      shape(`M-24 ${14 + wave}Q0 ${6 - wave} 24 ${14 + wave}L24 38L-24 38Z`, PAL.powder, null, 0);
      if (chay) {
        oval(Math.cos(t * 5) * 10, 12 + Math.sin(t * 5) * 10, 5, 5, PAL.milk, null, 0);
      }
      c.restore();
      oval(0, 12, 22, 22, null, PAL.ink, 2.0);
    });
  }

  // 2. phichCam — Phích cắm & ổ điện (cam: true|false)
  function phichCam(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const cam = !!cfg.cam;
      // Wall socket on right
      roundRect(6, -34, 56, 68, 8, PAL.milk, PAL.ink, 2.4);
      roundRect(16, -24, 36, 48, 6, PAL.cream, PAL.ink, 1.8);
      oval(34, -8, 4.5, 4.5, PAL.ink, null, 0);
      oval(34, 8, 4.5, 4.5, PAL.ink, null, 0);
      // Plug on left (shifts right into socket when cam: true!)
      const px = cam ? -4 : -26;
      // Cord
      shape(`M${px - 36} 18Q${px - 26} 0 ${px - 14} 0`, null, PAL.ink, 6.0);
      shape(`M${px - 36} 18Q${px - 26} 0 ${px - 14} 0`, null, PAL.navySoft, 2.8);
      // Metal prongs (hidden inside socket when plugged in)
      if (!cam) {
        roundRect(px + 12, -10, 16, 4.5, 1.5, PAL.gray, PAL.ink, 1.4);
        roundRect(px + 12, 5.5, 16, 4.5, 1.5, PAL.gray, PAL.ink, 1.4);
      }
      // Plug body
      roundRect(px - 18, -16, 32, 32, 6, PAL.terra, PAL.ink, 2.2);
    });
  }

  // 3. pin — Pin AA (ghi rõ cực + và −)
  function pin(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.teal;
      // Positive nub on right
      roundRect(42, -10, 9, 20, 2, PAL.grayLight, PAL.ink, 2.0);
      // Cylinder body
      roundRect(-48, -22, 90, 44, 5, col, PAL.ink, 2.4);
      roundRect(-48, -22, 30, 44, 4, PAL.navy, PAL.ink, 2.0);
      roundRect(22, -22, 20, 44, 4, PAL.gold, PAL.ink, 2.0);
      // Clear polarity symbols
      drawText("−", -33, 1, { size: 22, weight: 900, color: PAL.milk });
      drawText("+", 32, 1, { size: 22, weight: 900, color: PAL.ink });
      drawText(cfg.nhan || "1,5V", 2, 1, { size: 12, weight: 900, color: PAL.ink });
    });
  }

  // 4. machDien — Mạch điện đóng/mở (CHỈ SÁNG ĐÈN KHI `dong: true`!)
  function machDien(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const dong = cfg.dong !== false;
      // Wire rectangle loop
      strokeLine(-74, -26, -74, 34, PAL.ink, 4.0);
      strokeLine(-74, 34, 74, 34, PAL.ink, 4.0);
      strokeLine(74, 34, 74, -26, PAL.ink, 4.0);
      strokeLine(-74, -26, -18, -26, PAL.ink, 4.0);
      strokeLine(18, -26, 74, -26, PAL.ink, 4.0);

      // Battery on left wire
      roundRect(-88, -6, 28, 18, 3, PAL.gold, PAL.ink, 1.8);
      drawText("+", -74, -12, { size: 10, weight: 900, color: PAL.red });
      drawText("−", -74, 19, { size: 10, weight: 900, color: PAL.navy });

      // Light bulb on right wire (lights ONLY when circuit is closed!)
      if (dong) {
        const pulse = Math.sin(t * 6) * 2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          strokeLine(74 + Math.cos(a) * 18, 4 + Math.sin(a) * 18, 74 + Math.cos(a) * (25 + pulse), 4 + Math.sin(a) * (25 + pulse), PAL.gold, 2.8);
        }
      }
      oval(74, 4, 14, 14, dong ? PAL.gold : PAL.grayLight, PAL.ink, 2.0);
      // Switch on top wire
      oval(-18, -26, 4.5, 4.5, PAL.ink, null, 0);
      oval(18, -26, 4.5, 4.5, PAL.ink, null, 0);
      strokeLine(-18, -26, dong ? 18 : 14, dong ? -26 : -48, dong ? PAL.tealDark : PAL.red, 4.5);
      drawText(dong ? "CÔNG TẮC ĐÓNG" : "CÔNG TẮC MỞ", 0, 52, {
        size: 11, weight: 800, color: dong ? PAL.tealDark : PAL.redDark,
      });
    });
  }

  // 5. banhRang — Bánh răng cơ khí
  function banhRang(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const n = clamp(Math.floor(Number(cfg.soRang ?? 8)), 6, 12);
      const col = cfg.mau || PAL.gray;
      const rot = cfg.quay === false ? 0 : t * 1.4 * (cfg.chieu === -1 ? -1 : 1);
      c.save();
      c.rotate(rot);
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const step = TAU / n;
        pts.push([Math.cos(a) * 32, Math.sin(a) * 32]);
        pts.push([Math.cos(a + step * 0.16) * 44, Math.sin(a + step * 0.16) * 44]);
        pts.push([Math.cos(a + step * 0.44) * 44, Math.sin(a + step * 0.44) * 44]);
        pts.push([Math.cos(a + step * 0.6) * 32, Math.sin(a + step * 0.6) * 32]);
      }
      poly(pts, col, PAL.ink, 2.2);
      oval(0, 0, 14, 14, PAL.paper, PAL.ink, 2.2);
      c.restore();
    });
  }

  // 6. tuaVit — Tua vít
  function tuaVit(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.terra;
      // Metal shaft & flat tip
      roundRect(4, -3.5, 48, 7, 1, PAL.grayLight, PAL.ink, 1.8);
      poly([[52, -3.5], [60, -6], [60, 6], [52, 3.5]], PAL.gray, PAL.ink, 1.8);
      // Grip handle
      roundRect(-58, -12, 62, 24, 9, col, PAL.ink, 2.2);
      strokeLine(-46, -6, -8, -6, shadeHex(col, -0.22), 2.5);
      strokeLine(-46, 6, -8, 6, shadeHex(col, -0.22), 2.5);
      roundRect(-2, -13, 8, 26, 2, PAL.navy, PAL.ink, 1.6);
    });
  }

  // 7. coLe — Cờ lê
  function coLe(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.grayLight;
      roundRect(-42, -8, 84, 16, 4, col, PAL.ink, 2.2);
      // Left jaw
      oval(-42, 0, 18, 17, col, PAL.ink, 2.2);
      poly([[-60, -6], [-44, -6], [-40, 0], [-44, 6], [-60, 6]], PAL.paper, null, 0);
      shape("M-58 -6L-44 -6L-40 0L-44 6L-58 6", null, PAL.ink, 2.0);
      // Right ring jaw
      oval(42, 0, 16, 16, col, PAL.ink, 2.2);
      oval(42, 0, 7, 7, PAL.paper, PAL.ink, 2.0);
    });
  }

  // 8. thanhLapGhep — Thanh lắp ghép kỹ thuật tiểu học có lỗ
  function thanhLapGhep(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const soLo = clamp(Math.floor(Number(cfg.soLo ?? 5)), 3, 7);
      const col = cfg.mau || PAL.coatBlue;
      const step = 22;
      const w = soLo * step + 18;
      roundRect(-w / 2, -14, w, 28, 12, col, PAL.ink, 2.2);
      for (let i = 0; i < soLo; i++) {
        const hx = -((soLo - 1) * step) / 2 + i * step;
        oval(hx, 0, 6, 6, PAL.paper, PAL.ink, 1.8);
      }
    });
  }

  // 9. xeDoChoi — Xe đồ chơi lắp ghép
  function xeDoChoi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.red;
      const rot = cfg.chay === false ? 0 : t * 7;
      // Car body & cabin
      shape("M-52 14L-52 -6Q-48 -14 -36 -14L-24 -14L-14 -34Q-8 -40 16 -40Q26 -40 32 -14L44 -14Q54 -14 54 -2L54 14Z", col, PAL.ink, 2.4);
      // Windows
      poly([[-19, -14], [-11, -33], [2, -33], [2, -14]], PAL.powder, PAL.ink, 1.8);
      poly([[7, -14], [7, -33], [18, -33], [26, -14]], PAL.powder, PAL.ink, 1.8);
      // Headlight
      oval(50, 2, 5, 5, PAL.gold, PAL.ink, 1.4);
      // Spinning wheels
      for (const wx of [-30, 30]) {
        c.save();
        c.translate(wx, 18);
        c.rotate(rot);
        oval(0, 0, 15, 15, PAL.navy, PAL.ink, 2.2);
        oval(0, 0, 7, 7, PAL.milk, PAL.ink, 1.6);
        strokeLine(-6, 0, 6, 0, PAL.gray, 1.6);
        c.restore();
      }
    });
  }

  // 10. tuaBinGio — Tua-bin gió (cánh quay theo `t`)
  function tuaBinGio(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const spin = cfg.quay === false ? 0.3 : t * 3.2;
      // Base & tapered tower
      roundRect(-24, 48, 48, 10, 4, PAL.sageDark, PAL.ink, 2.0);
      poly([[-10, 48], [10, 48], [5, -18], [-5, -18]], PAL.milk, PAL.ink, 2.2);
      // Spinning 3 blades
      c.save();
      c.translate(0, -18);
      c.rotate(spin);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        shape("M-4 0Q-6 -32 0 -52Q6 -32 4 0Z", PAL.powder, PAL.ink, 1.9);
      }
      c.restore();
      oval(0, -18, 7.5, 7.5, PAL.terra, PAL.ink, 2.0);
    });
  }

  // --- NHÓM D (ĐỢT 4c): NĂNG LƯỢNG, ĐỒ CHƠI, CÂY TRỒNG & GIAO THÔNG (8 items) ---

  // 1. pinMatTroi — Tấm pin mặt trời
  function pinMatTroi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      // Stand leg & base
      roundRect(-24, 38, 48, 10, 3, PAL.grayDark, PAL.ink, 2.0);
      roundRect(-6, 10, 12, 30, 2, PAL.gray, PAL.ink, 2.0);
      // Tilted solar panel frame
      poly([[-52, -32], [52, -32], [62, 18], [-42, 18]], PAL.navy, PAL.ink, 2.4);
      poly([[-46, -26], [46, -26], [54, 12], [-36, 12]], PAL.coatBlue, PAL.ink, 1.8);
      // Grid lines
      for (let i = 1; i < 4; i++) {
        const u = i / 4;
        strokeLine(lerp(-46, 46, u), -26, lerp(-36, 54, u), 12, PAL.milk, 1.5);
      }
      strokeLine(-41, -7, 50, -7, PAL.milk, 1.5);
      // Flat shine streak
      poly([[-24, -26], [-8, -26], [2, 12], [-14, 12]], "rgba(255,245,216,0.28)", null, 0);
    });
  }

  // 2. chongChong — Chong chóng giấy 4 cánh
  function chongChong(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const spin = cfg.quay === false ? 0.35 : t * 4.5;
      // Stick handle
      roundRect(-4, -12, 8, 72, 3, PAL.woodLight, PAL.ink, 2.0);
      // 4 colorful blades
      c.save();
      c.translate(0, -14);
      c.rotate(spin);
      const cols = [PAL.red, PAL.gold, PAL.teal, PAL.coatBlue];
      for (let i = 0; i < 4; i++) {
        c.rotate(PI / 2);
        poly([[0, 0], [10, -34], [34, -22], [18, 0]], cols[i], PAL.ink, 1.9);
      }
      oval(0, 0, 7, 7, PAL.milk, PAL.ink, 1.8);
      c.restore();
    });
  }

  // 3. dieu — Con diều giấy bay lượn
  function dieu(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.terra;
      const col2 = cfg.mauPhu || PAL.gold;
      const sway = Math.sin(t * 3.5) * 6;
      // Tail string + bows
      shape(`M0 40Q${-12 + sway} 62 ${8 - sway} 82`, null, PAL.ink, 2.0);
      poly([[-8 + sway * 0.5, 58], [8 + sway * 0.5, 62], [-8 + sway * 0.5, 66]], PAL.red, PAL.ink, 1.2);
      poly([[8 - sway * 0.5, 74], [-6 - sway * 0.5, 78], [8 - sway * 0.5, 82]], PAL.teal, PAL.ink, 1.2);
      // Diamond kite body (4 colored flat quadrants)
      poly([[0, -44], [36, -6], [0, -6]], col, PAL.ink, 1.8);
      poly([[0, -44], [-36, -6], [0, -6]], col2, PAL.ink, 1.8);
      poly([[0, 40], [36, -6], [0, -6]], col2, PAL.ink, 1.8);
      poly([[0, 40], [-36, -6], [0, -6]], col, PAL.ink, 1.8);
      poly([[0, -44], [36, -6], [0, 40], [-36, -6]], null, PAL.ink, 2.4);
    });
  }

  // 4. denOngSao — Đèn ông sao 5 cánh cổ truyền
  function denOngSao(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const bob = Math.sin(t * 3) * 2;
      // Bamboo stick handle
      roundRect(-3, 24, 6, 46, 2, PAL.woodLight, PAL.ink, 1.8);
      c.save();
      c.translate(0, -10 + bob);
      // Outer circular bamboo ring
      oval(0, 0, 42, 42, null, PAL.wood, 4.0);
      oval(0, 0, 42, 42, null, PAL.ink, 1.5);
      // 5-point star colored panes
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 40 : 17;
        const a = (i * PI) / 5 - PI / 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      poly(pts, PAL.red, PAL.ink, 2.0);
      // Center warm yellow glow star
      const innerPts = pts.map(([px, py]) => [px * 0.45, py * 0.45]);
      poly(innerPts, PAL.gold, PAL.ink, 1.6);
      c.restore();
    });
  }

  // 5. chauCay — Chậu cây lớn dần theo `muc: 0..1`
  function chauCay(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const muc = clamp(Number(cfg.muc ?? 0.8), 0, 1);
      // Terracotta pot
      poly([[-28, 12], [28, 12], [22, 50], [-22, 50]], PAL.terra, PAL.ink, 2.4);
      poly([[6, 12], [28, 12], [22, 50], [4, 50]], PAL.terraDark, null, 0);
      roundRect(-33, 2, 66, 12, 4, PAL.terra, PAL.ink, 2.2);
      // Stem grows smoothly with muc
      if (muc < 0.15) {
        // Seed bump on soil
        oval(0, 0, 7, 5, PAL.strawDark, PAL.ink, 1.6);
      } else {
        const h = lerp(10, 62, muc);
        strokeLine(0, 2, 0, -h, PAL.olive, 5.5);
        // Pair of lower leaves
        shape(`M0 ${-h * 0.45}Q-24 ${-h * 0.65} -26 ${-h * 0.35}Q-12 ${-h * 0.25} 0 ${-h * 0.45}Z`, PAL.oliveLight, PAL.ink, 1.8);
        if (muc > 0.35) {
          shape(`M0 ${-h * 0.6}Q24 ${-h * 0.8} 26 ${-h * 0.5}Q12 ${-h * 0.4} 0 ${-h * 0.6}Z`, PAL.oliveLight, PAL.ink, 1.8);
        }
        // Flower blooms at top when muc >= 0.75!
        if (muc >= 0.75) {
          drawHoaRaw(0, -h - 8, lerp(0.3, 0.58, (muc - 0.75) / 0.25), { cuong: false, mau: cfg.mauHoa || PAL.peach });
        }
      }
    });
  }

  // 6. binhTuoi — Bình tưới cây (có giọt nước khi `tuoi: true`)
  function binhTuoi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.teal;
      const tuoi = !!cfg.tuoi;
      // Handle
      shape("M-26 -14Q-48 -14 -44 10Q-40 24 -24 22", null, PAL.ink, 8.5);
      shape("M-26 -14Q-48 -14 -44 10Q-40 24 -24 22", null, shadeHex(col, -0.15), 4.5);
      // Spout & rose head
      poly([[20, 14], [48, -14], [52, -6], [24, 24]], col, PAL.ink, 2.0);
      roundRect(45, -18, 12, 18, 3, PAL.gold, PAL.ink, 1.8);
      // Can body
      roundRect(-28, -18, 52, 48, 8, col, PAL.ink, 2.4);
      roundRect(6, -18, 18, 48, 6, shadeHex(col, -0.16), null, 0);
      roundRect(-28, -18, 52, 48, 8, null, PAL.ink, 2.4);
      // Falling water drops
      if (tuoi) {
        for (let i = 0; i < 3; i++) {
          const ph = (t * 2.2 + i * 0.33) % 1;
          oval(58 + i * 4, -6 + ph * 34, 3.2, 4.5, PAL.powder, PAL.ink, 1.2);
        }
      }
    });
  }

  // 7. denGiaoThong — Đèn giao thông (ĐÚNG KIẾN THỨC: đèn người đi bộ CHỈ XANH khi xe ĐỎ!)
  function denGiaoThong(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const den = cfg.den || "do"; // 'do' | 'vang' | 'xanh'
      const ped = !!cfg.nguoiDiBo;
      // Pole & base
      roundRect(-7, 24, 14, 46, 3, PAL.grayDark, PAL.ink, 2.0);
      roundRect(-20, 62, 40, 10, 4, PAL.gray, PAL.ink, 2.0);
      // Main housing
      roundRect(-26, -64, 52, 92, 10, PAL.navy, PAL.ink, 2.5);
      // 3 signal lamps
      oval(0, -44, 13, 13, den === "do" ? PAL.red : "#4B3A40", PAL.ink, 2.0);
      oval(0, -18, 13, 13, den === "vang" ? PAL.gold : "#4B463A", PAL.ink, 2.0);
      oval(0, 8, 13, 13, den === "xanh" ? PAL.teal : "#3A4B48", PAL.ink, 2.0);

      // Optional pedestrian signal box attached on side:
      // STRICT RULE: Pedestrian crosses (GREEN) ONLY when vehicle light is RED!
      if (ped) {
        const pedGreen = den === "do";
        roundRect(30, -28, 36, 46, 6, PAL.navySoft, PAL.ink, 2.2);
        oval(48, -5, 13, 13, pedGreen ? PAL.teal : PAL.red, PAL.ink, 1.8);
        // Mini stick person icon (walking when green, standing still when red)
        oval(48, -11, 3, 3, PAL.milk, null, 0);
        strokeLine(48, -8, 48, 0, PAL.milk, 2.0);
        if (pedGreen) {
          strokeLine(48, 0, 43, 6, PAL.milk, 1.8);
          strokeLine(48, 0, 53, 5, PAL.milk, 1.8);
        } else {
          strokeLine(48, 0, 46, 6, PAL.milk, 1.8);
          strokeLine(48, 0, 50, 6, PAL.milk, 1.8);
        }
      }
    });
  }

  // 8. bienBao — 5 biển báo chuẩn VN ('camNguocChieu'|'nguoiDiBo'|'camXeDap'|'denTinHieu'|'nguyHiemDien')
  function bienBao(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const loai = cfg.loai || "camNguocChieu";
      // Pole & base
      roundRect(-4.5, 14, 9, 52, 2, PAL.gray, PAL.ink, 2.0);
      roundRect(-16, 60, 32, 9, 3, PAL.grayDark, PAL.ink, 1.8);
      const cy = -20;

      if (loai === "camNguocChieu") {
        // Red circle + thick white horizontal bar
        oval(0, cy, 34, 34, PAL.red, PAL.ink, 2.4);
        roundRect(-22, cy - 7, 44, 14, 2, PAL.milk, PAL.ink, 1.6);
      } else if (loai === "nguoiDiBo") {
        // Blue square indicator sign with white zebra triangle + walking person
        roundRect(-32, cy - 32, 64, 64, 6, PAL.coatBlue, PAL.ink, 2.4);
        poly([[0, cy - 24], [24, cy + 20], [-24, cy + 20]], PAL.milk, PAL.ink, 1.6);
        oval(0, cy - 7, 4, 4, PAL.ink, null, 0);
        strokeLine(0, cy - 3, 0, cy + 7, PAL.ink, 2.8);
        strokeLine(0, cy + 7, -6, cy + 16, PAL.ink, 2.2);
        strokeLine(0, cy + 7, 6, cy + 16, PAL.ink, 2.2);
        strokeLine(-14, cy + 18, 14, cy + 18, PAL.ink, 1.8);
      } else if (loai === "camXeDap") {
        // White circle, thick red border, bike icon + red diagonal slash
        oval(0, cy, 34, 34, PAL.milk, PAL.red, 7.5);
        oval(0, cy, 37, 37, null, PAL.ink, 2.0);
        // Mini bike
        oval(-12, cy + 7, 8, 8, null, PAL.ink, 2.4);
        oval(12, cy + 7, 8, 8, null, PAL.ink, 2.4);
        strokeLine(-12, cy + 7, 0, cy - 4, PAL.ink, 2.2);
        strokeLine(0, cy - 4, 12, cy + 7, PAL.ink, 2.2);
        strokeLine(-10, cy - 4, 4, cy - 4, PAL.ink, 2.2);
        strokeLine(-21, cy - 21, 21, cy + 21, PAL.red, 6.0);
      } else if (loai === "denTinHieu") {
        // Yellow warning triangle with red border + mini traffic lights
        poly([[0, cy - 36], [38, cy + 28], [-38, cy + 28]], PAL.gold, PAL.red, 6.5);
        poly([[0, cy - 40], [42, cy + 31], [-42, cy + 31]], null, PAL.ink, 2.0);
        roundRect(-8, cy - 12, 16, 34, 3, PAL.ink, null, 0);
        oval(0, cy - 5, 4, 4, PAL.red, null, 0);
        oval(0, cy + 5, 4, 4, PAL.gold, null, 0);
        oval(0, cy + 15, 4, 4, PAL.teal, null, 0);
      } else {
        // nguyHiemDien — Yellow warning triangle + black lightning bolt
        poly([[0, cy - 36], [38, cy + 28], [-38, cy + 28]], PAL.gold, PAL.ink, 4.5);
        poly([[4, cy - 16], [-10, cy + 6], [0, cy + 6], [-6, cy + 22], [11, cy], [1, cy]], PAL.red, PAL.ink, 1.3);
      }
    });
  }

  // --- NHÓM E (ĐỢT 4d): TIN HỌC — PHẦN CỨNG & THIẾT BỊ (11 items) ---

  function drawScreenContent(c, x, y, w, h, cfg, fallback = "TIN HỌC") {
    c.save();
    c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 3); c.clip();
    if (typeof cfg.veManHinh === "function") {
      cfg.veManHinh(c, x, y, w, h);
    } else {
      const txt = String(cfg.noiDung ?? fallback);
      drawText(txt, x, y, {
        size: clamp(Math.floor(h * 0.24), 9, 18),
        weight: 800, color: cfg.mauChu || PAL.navy, maxWidth: w - 12,
      });
    }
    c.restore();
  }

  // 1. manHinh — Màn hình máy tính (đổi được nội dung màn hình!)
  function manHinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      // Stand neck & base
      roundRect(-10, 26, 20, 22, 2, PAL.gray, PAL.ink, 2.0);
      roundRect(-34, 44, 68, 10, 4, PAL.navy, PAL.ink, 2.2);
      // Frame
      roundRect(-62, -46, 124, 78, 8, PAL.navy, PAL.ink, 2.5);
      // Screen
      roundRect(-54, -38, 108, 60, 4, cfg.mauMan || PAL.powder, PAL.ink, 1.8);
      drawScreenContent(c, 0, -8, 104, 56, cfg, "XIN CHÀO");
      oval(48, 27, 2.6, 2.6, PAL.teal, null, 0);
    });
  }

  // 2. thanMay — Thân máy tính (case CPU)
  function thanMay(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.navySoft;
      roundRect(-28, -56, 56, 112, 6, col, PAL.ink, 2.5);
      roundRect(8, -56, 20, 112, 5, shadeHex(col, -0.18), null, 0);
      roundRect(-28, -56, 56, 112, 6, null, PAL.ink, 2.5);
      // Optical drive slot & vents
      roundRect(-18, -42, 36, 10, 2, PAL.cream, PAL.ink, 1.5);
      roundRect(-18, -24, 36, 6, 2, PAL.navy, PAL.ink, 1.2);
      // Power button & LED
      oval(0, 6, 8, 8, PAL.teal, PAL.ink, 1.8);
      oval(-12, 22, 3, 3, Math.sin(t * 5) > 0 ? PAL.gold : PAL.gray, null, 0);
      // USB ports
      roundRect(-14, 34, 12, 6, 1, PAL.ink, null, 0);
      roundRect(2, 34, 12, 6, 1, PAL.ink, null, 0);
    });
  }

  // 3. banPhim — Bàn phím máy tính
  function banPhim(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const w = 136, h = 44;
      roundRect(-w / 2, -h / 2, w, h, 6, cfg.mau || PAL.cream, PAL.ink, 2.4);
      // 3 rows of keys
      for (let r = 0; r < 3; r++) {
        const cols = r === 2 ? 7 : 9;
        for (let k = 0; k < cols; k++) {
          if (r === 2 && k === 3) {
            roundRect(-22, 6, 44, 10, 2, PAL.milk, PAL.ink, 1.2);
          } else {
            const kw = r === 2 ? 12 : 11;
            const bx = -58 + k * (r === 2 ? 17.5 : 13.2);
            if (r === 2 && k > 2 && k < 5) continue;
            roundRect(bx, -16 + r * 11, kw, 8.5, 1.8, PAL.milk, PAL.ink, 1.1);
          }
        }
      }
    });
  }

  // 4. chuotMayTinh — Chuột máy tính (nhấn trái / phải rõ ràng!)
  function chuotMayTinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const nhan = cfg.nhan || "khong"; // 'khong' | 'trai' | 'phai'
      // Wire cord
      shape("M0 -38Q0 -54 14 -58", null, PAL.ink, 3.0);
      // Body
      oval(0, 2, 26, 38, PAL.milk, PAL.ink, 2.4);
      // Highlighted left or right button
      c.save();
      c.beginPath(); c.ellipse(0, 2, 25, 37, 0, 0, TAU); c.clip();
      if (nhan === "trai") roundRect(-28, -38, 28, 36, 0, PAL.terra, null, 0);
      if (nhan === "phai") roundRect(0, -38, 28, 36, 0, PAL.teal, null, 0);
      c.restore();
      // Button divider lines & scroll wheel
      strokeLine(-25, -2, 25, -2, PAL.ink, 2.0);
      strokeLine(0, -36, 0, -2, PAL.ink, 2.0);
      roundRect(-4, -22, 8, 16, 4, PAL.navy, PAL.ink, 1.5);
      oval(0, 2, 26, 38, null, PAL.ink, 2.4);
    });
  }

  // 5. mayTinhBan — Máy tính để bàn trọn bộ (màn hình + thân + bàn phím + chuột)
  function mayTinhBan(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      manHinh(-24, -14, { s: 0.9, noiDung: cfg.noiDung || "EM HỌC TIN", veManHinh: cfg.veManHinh, mauMan: cfg.mauMan });
      thanMay(78, -6, { s: 0.86 });
      banPhim(-30, 50, { s: 0.72 });
      chuotMayTinh(38, 52, { s: 0.38, nhan: cfg.nhanChuot || "khong" });
    });
  }

  // 6. laptop — Laptop (đổi được nội dung màn hình!)
  function laptop(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      // Lid / screen
      roundRect(-56, -42, 112, 70, 7, PAL.navy, PAL.ink, 2.4);
      roundRect(-49, -35, 98, 56, 3, cfg.mauMan || PAL.powder, PAL.ink, 1.6);
      drawScreenContent(c, 0, -7, 94, 52, cfg, "LAPTOP");
      // Keyboard deck base
      poly([[-64, 28], [64, 28], [76, 46], [-76, 46]], PAL.grayLight, PAL.ink, 2.4);
      strokeLine(-46, 35, 46, 35, PAL.gray, 3.0);
      roundRect(-14, 39, 28, 5, 1.5, PAL.grayDark, null, 0);
    });
  }

  // 7. mayTinhBang — Máy tính bảng (đổi được nội dung màn hình!)
  function mayTinhBang(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      roundRect(-48, -62, 96, 124, 10, PAL.navy, PAL.ink, 2.5);
      roundRect(-40, -52, 80, 96, 4, cfg.mauMan || PAL.cream, PAL.ink, 1.8);
      drawScreenContent(c, 0, -4, 76, 92, cfg, "TABLET");
      oval(0, 52, 4.5, 4.5, PAL.grayLight, null, 0);
    });
  }

  // 8. dienThoai — Điện thoại thông minh (đổi được nội dung màn hình!)
  function dienThoai(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      roundRect(-30, -56, 60, 112, 10, PAL.navy, PAL.ink, 2.5);
      roundRect(-24, -44, 48, 80, 3, cfg.mauMan || PAL.powder, PAL.ink, 1.6);
      drawScreenContent(c, 0, -4, 44, 76, cfg, "12:00");
      strokeLine(-8, -50, 8, -50, PAL.gray, 2.2);
      oval(0, 45, 4, 4, PAL.grayLight, null, 0);
    });
  }

  // 9. loaMayTinh — Cặp loa máy tính
  function loaMayTinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.navySoft;
      for (const sx of [-28, 28]) {
        roundRect(sx - 20, -40, 40, 80, 7, col, PAL.ink, 2.4);
        oval(sx, -16, 8, 8, PAL.grayDark, PAL.ink, 1.5);
        const pulse = cfg.phat ? Math.sin(t * 14) * 1.4 : 0;
        oval(sx, 14, 13 + pulse, 13 + pulse, PAL.gray, PAL.ink, 2.0);
        oval(sx, 14, 5, 5, PAL.gold, PAL.ink, 1.2);
      }
    });
  }

  // 10. taiNghe — Tai nghe chụp tai
  function taiNghe(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.terra;
      // Headband arch
      shape("M-38 10A38 42 0 1 1 38 10", null, PAL.ink, 12.0);
      shape("M-38 10A38 42 0 1 1 38 10", null, col, 6.8);
      // Ear cups
      roundRect(-48, -6, 18, 42, 8, col, PAL.ink, 2.4);
      roundRect(-34, -2, 8, 34, 4, PAL.navy, PAL.ink, 1.6);
      roundRect(30, -6, 18, 42, 8, col, PAL.ink, 2.4);
      roundRect(26, -2, 8, 34, 4, PAL.navy, PAL.ink, 1.6);
    });
  }

  // 11. mayIn — Máy in (có tờ giấy trượt ra khi `in: true`)
  function mayIn(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const printing = cfg.in !== false;
      const slide = printing ? ((t * 0.65) % 1) * 18 : 6;
      // Input paper stack at top
      roundRect(-32, -52, 64, 30, 3, PAL.milk, PAL.ink, 2.0);
      // Printer body
      roundRect(-56, -22, 112, 54, 8, cfg.mau || PAL.cream, PAL.ink, 2.5);
      roundRect(-46, -12, 92, 12, 3, PAL.navySoft, PAL.ink, 1.6);
      oval(36, -6, 4, 4, printing ? PAL.teal : PAL.gold, PAL.ink, 1.2);
      // Output paper slot & emerging sheet
      roundRect(-38, 14, 76, 10, 2, PAL.ink, null, 0);
      roundRect(-30, 18, 60, 22 + slide, 2, PAL.white, PAL.ink, 2.0);
      strokeLine(-20, 28, 20, 28, PAL.gray, 2.0);
      strokeLine(-20, 35, 12, 35, PAL.gray, 2.0);
    });
  }

  // --- NHÓM E (ĐỢT 4e): MẠNG, TỆP, TRÌNH DUYỆT, AN TOÀN & LẬP TRÌNH (16 items) ---

  // 1. usb — Thiết bị lưu trữ USB
  function usb(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.teal;
      // Metal plug connector
      roundRect(-48, -12, 24, 24, 2, PAL.grayLight, PAL.ink, 2.0);
      roundRect(-41, -7, 6, 4, 1, PAL.ink, null, 0);
      roundRect(-41, 3, 6, 4, 1, PAL.ink, null, 0);
      // Body shell
      roundRect(-24, -18, 72, 36, 8, col, PAL.ink, 2.4);
      roundRect(-24, 2, 72, 16, 6, shadeHex(col, -0.18), null, 0);
      roundRect(-24, -18, 72, 36, 8, null, PAL.ink, 2.4);
      // Lanyard loop & label
      oval(38, 0, 5, 5, PAL.paper, PAL.ink, 1.6);
      drawText(cfg.nhan || "USB", 8, 0, { size: 12, weight: 900, color: PAL.milk });
    });
  }

  // 2. boPhatWifi — Bộ phát Wi-Fi (router)
  function boPhatWifi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const col = cfg.mau || PAL.cream;
      // Two antennas
      strokeLine(-32, -8, -42, -52, PAL.ink, 6.0);
      strokeLine(-32, -8, -42, -52, PAL.navy, 3.0);
      strokeLine(32, -8, 42, -52, PAL.ink, 6.0);
      strokeLine(32, -8, 42, -52, PAL.navy, 3.0);
      // Router box
      roundRect(-52, -8, 104, 34, 8, col, PAL.ink, 2.4);
      // Blinking status LEDs
      for (let i = 0; i < 4; i++) {
        const on = Math.sin(t * 6 + i * 1.4) > -0.2;
        oval(-30 + i * 16, 9, 4, 4, on ? (i === 0 ? PAL.teal : PAL.gold) : PAL.gray, PAL.ink, 1.2);
      }
      if (cfg.phat !== false) songWifi(0, -34, { s: 0.48, muc: 3 });
    });
  }

  // 3. songWifi — Biểu tượng sóng Wi-Fi (`muc: 0..3`)
  function songWifi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const muc = clamp(Math.floor(Number(cfg.muc ?? 3)), 0, 3);
      const onCol = cfg.mau || PAL.coatBlue;
      const offCol = PAL.grayLight;
      for (let i = 3; i >= 1; i--) {
        const r = i * 16 + 4;
        c.save();
        c.strokeStyle = i <= muc ? onCol : offCol;
        c.lineWidth = 7.5;
        c.lineCap = "round";
        c.beginPath();
        c.arc(0, 26, r, -PI * 0.78, -PI * 0.22);
        c.stroke();
        c.restore();
      }
      oval(0, 28, 6.5, 6.5, muc > 0 ? onCol : offCol, PAL.ink, 1.8);
    });
  }

  // 4. thuMuc — Thư mục máy tính (`mo: true|false`)
  function thuMuc(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const col = cfg.mau || PAL.gold;
      const dark = shadeHex(col, -0.18);
      // Back tab
      shape("M-46 -32L-14 -32L-4 -20L46 -20L46 32L-46 32Z", dark, PAL.ink, 2.4);
      if (cfg.mo) {
        roundRect(-34, -22, 68, 44, 3, PAL.milk, PAL.ink, 1.8);
        poly([[-46, -4], [46, -4], [52, 32], [-40, 32]], col, PAL.ink, 2.4);
      } else {
        roundRect(-46, -16, 92, 48, 5, col, PAL.ink, 2.4);
      }
      if (cfg.nhan) {
        drawText(cfg.nhan, 0, cfg.mo ? 14 : 8, { size: 12, weight: 800, color: PAL.ink, maxWidth: 80 });
      }
    });
  }

  // 5. tepTin — Tệp tin (`loai: 'vanBan' | 'anh' | 'amThanh' | 'phim'`)
  function tepTin(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const loai = cfg.loai || "vanBan";
      const badgeMap = {
        vanBan: { col: PAL.coatBlue, txt: "DOC" },
        anh: { col: PAL.teal, txt: "IMG" },
        amThanh: { col: PAL.gold, txt: "MP3" },
        phim: { col: PAL.terra, txt: "MP4" },
      };
      const meta = badgeMap[loai] || badgeMap.vanBan;
      // Folded page corner silhouette
      shape("M-34 -44L14 -44L34 -24L34 44L-34 44Z", PAL.milk, PAL.ink, 2.4);
      poly([[14, -44], [34, -24], [14, -24]], PAL.cream, PAL.ink, 2.0);
      // Icon motif inside page
      if (loai === "vanBan") {
        for (let i = 0; i < 4; i++) strokeLine(-20, -14 + i * 10, i === 3 ? 6 : 20, -14 + i * 10, PAL.grayDark, 3.0);
      } else if (loai === "anh") {
        roundRect(-22, -14, 44, 30, 3, PAL.powder, PAL.ink, 1.6);
        poly([[-20, 14], [-6, -2], [6, 8], [14, 0], [20, 14]], PAL.oliveLight, null, 0);
        oval(10, -5, 4, 4, PAL.gold, null, 0);
      } else if (loai === "amThanh") {
        strokeLine(-6, 12, -6, -12, PAL.ink, 3.2);
        strokeLine(12, 8, 12, -16, PAL.ink, 3.2);
        strokeLine(-6, -12, 12, -16, PAL.ink, 4.5);
        oval(-11, 12, 6, 4.5, PAL.ink, null, 0);
        oval(7, 8, 6, 4.5, PAL.ink, null, 0);
      } else {
        roundRect(-22, -14, 44, 30, 3, PAL.navy, PAL.ink, 1.6);
        poly([[-6, -6], [10, 1], [-6, 8]], PAL.milk, null, 0);
      }
      // File type ribbon badge
      roundRect(-28, 22, 56, 18, 4, meta.col, PAL.ink, 1.6);
      drawText(cfg.ten || meta.txt, 0, 31, { size: 10, weight: 900, color: PAL.milk, maxWidth: 48 });
    });
  }

  // 6. cuaSoTrinhDuyet — Cửa sổ trình duyệt
  function cuaSoTrinhDuyet(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const w = cfg.rong || 220, h = cfg.cao || 146;
      roundRect(-w / 2, -h / 2, w, h, 8, PAL.milk, PAL.ink, 2.4);
      roundRect(-w / 2, -h / 2, w, 28, 8, PAL.navy, PAL.ink, 2.2);
      roundRect(-w / 2, -h / 2 + 18, w, 10, 0, PAL.navy, null, 0);
      // Traffic dots
      [PAL.red, PAL.gold, PAL.teal].forEach((col, i) => oval(-w / 2 + 16 + i * 14, -h / 2 + 14, 4, 4, col, null, 0));
      // Address bar
      roundRect(-w / 2 + 60, -h / 2 + 6, w - 72, 16, 4, PAL.milk, null, 0);
      drawText(cfg.url || "lop3.edu.vn", 24, -h / 2 + 14, { size: 9, weight: 700, color: PAL.navy, maxWidth: w - 88 });
      // Body content
      drawScreenContent(c, 0, 14, w - 16, h - 42, cfg, "TRANG WEB HỌC TẬP");
    });
  }

  // 7. thanhTimKiem — Thanh tìm kiếm gõ chữ dần theo `t`!
  function thanhTimKiem(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const w = cfg.rong || 240, h = 44;
      const full = String(cfg.tuKhoa || "Cách copy trong Word");
      const speed = Number(cfg.tocDo ?? 8);
      const count = cfg.hienHet ? full.length : Math.min(full.length, Math.floor((t * speed) % (full.length + 10)));
      const shown = full.slice(0, count);
      const cursor = Math.sin(t * 8) > 0 ? "|" : "";

      roundRect(-w / 2 + 2, -h / 2 + 3, w, h, 22, "rgba(56,40,43,0.14)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 22, PAL.milk, PAL.ink, 2.4);
      // Magnifier icon
      oval(-w / 2 + 24, -2, 8, 8, null, PAL.navy, 2.5);
      strokeLine(-w / 2 + 30, 4, -w / 2 + 36, 10, PAL.navy, 2.6);
      drawText(shown + cursor, -w / 2 + 46, 1, {
        size: 13.5, weight: 700, color: PAL.ink, align: "left", maxWidth: w - 64,
      });
    });
  }

  // 8. conTroChuot — Con trỏ chuột mũi tên
  function conTroChuot(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      if (cfg.nhan) {
        const pulse = (t * 2) % 1;
        c.save();
        c.globalAlpha *= 1 - pulse;
        oval(-10, -24, 8 + pulse * 18, 8 + pulse * 18, null, PAL.terra, 3.0);
        c.restore();
      }
      poly([[-14, -28], [-14, 24], [-2, 12], [6, 30], [16, 26], [8, 8], [24, 8]], PAL.milk, PAL.ink, 2.4);
    });
  }

  // 9. thuDienTu — Thư điện tử (email)
  function thuDienTu(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      roundRect(-52, -32, 104, 64, 7, PAL.milk, PAL.ink, 2.4);
      poly([[-52, -32], [0, 8], [52, -32]], PAL.cream, PAL.ink, 2.2);
      strokeLine(-50, 30, -14, 0, PAL.ink, 1.8);
      strokeLine(50, 30, 14, 0, PAL.ink, 1.8);
      if (cfg.moi !== false) {
        oval(44, -28, 16, 16, PAL.red, PAL.ink, 2.0);
        drawText("@", 44, -27, { size: 15, weight: 900, color: PAL.milk });
      }
    });
  }

  // 10. oKhoa — Ổ khóa an toàn (`mo: true|false`)
  function oKhoa(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const mo = !!cfg.mo;
      const bodyCol = mo ? PAL.teal : PAL.gold;
      // Shackle arch
      c.save();
      if (mo) c.translate(0, -12);
      shape(`M-18 -8L-18 -26A18 18 0 0 1 18 -26L18 ${mo ? -18 : -8}`, null, PAL.ink, 12.0);
      shape(`M-18 -8L-18 -26A18 18 0 0 1 18 -26L18 ${mo ? -18 : -8}`, null, PAL.grayLight, 6.5);
      c.restore();
      // Lock body
      roundRect(-32, -10, 64, 52, 10, bodyCol, PAL.ink, 2.5);
      roundRect(6, -10, 26, 52, 8, shadeHex(bodyCol, -0.16), null, 0);
      roundRect(-32, -10, 64, 52, 10, null, PAL.ink, 2.5);
      oval(0, 11, 7, 7, PAL.navy, null, 0);
      poly([[-3, 14], [3, 14], [5, 28], [-5, 28]], PAL.navy, null, 0);
    });
  }

  // 11. oMatKhau — Ô nhập mật khẩu
  function oMatKhau(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const w = cfg.rong || 210, h = 46;
      const che = cfg.che !== false;
      const txt = che ? "• • • • • •" : String(cfg.noiDung || "AnToan123");
      roundRect(-w / 2, -h / 2, w, h, 8, PAL.milk, PAL.ink, 2.4);
      drawText(txt, -w / 2 + 18, 1, { size: 17, weight: 800, color: PAL.navy, align: "left", maxWidth: w - 62 });
      // Eye icon on right
      oval(w / 2 - 24, 0, 10, 6, PAL.cream, PAL.ink, 1.8);
      oval(w / 2 - 24, 0, 3.2, 3.2, PAL.navy, null, 0);
      if (che) strokeLine(w / 2 - 33, 8, w / 2 - 15, -8, PAL.red, 2.2);
    });
  }

  // 12. thanhTienTrinh — Thanh tiến trình (`tienDo: 0..1`)
  function thanhTienTrinh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const p = cfg.tienDo !== undefined ? clamp(Number(cfg.tienDo), 0, 1) : ((t * 0.25) % 1);
      const w = cfg.rong || 240, h = 30;
      roundRect(-w / 2, -h / 2, w, h, 15, PAL.grayLight, PAL.ink, 2.4);
      if (p > 0.02) {
        roundRect(-w / 2 + 3, -h / 2 + 3, Math.max(20, (w - 6) * p), h - 6, 12, cfg.mau || PAL.teal, PAL.ink, 1.6);
      }
      drawText(`${Math.round(p * 100)}%`, 0, 1, { size: 13, weight: 900, color: p > 0.48 ? PAL.milk : PAL.ink });
    });
  }

  // 13. khoiLenh — Khối lệnh lập trình dạng Scratch
  function khoiLenh(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const colors = { suKien: PAL.gold, chuyenDong: PAL.coatBlue, dieuKhien: PAL.terra, hienThi: PAL.teal };
      const col = cfg.mau || colors[cfg.loai] || PAL.coatBlue;
      const w = cfg.rong || 176, h = 38;
      // Classic notched Scratch block polygon
      shape(
        `M${-w / 2} ${-h / 2}L${-w / 2 + 16} ${-h / 2}L${-w / 2 + 22} ${-h / 2 + 6}L${-w / 2 + 40} ${-h / 2 + 6}L${-w / 2 + 46} ${-h / 2}L${w / 2} ${-h / 2}Q${w / 2 + 4} 0 ${w / 2} ${h / 2}L${-w / 2 + 46} ${h / 2}L${-w / 2 + 40} ${h / 2 + 6}L${-w / 2 + 22} ${h / 2 + 6}L${-w / 2 + 16} ${h / 2}L${-w / 2} ${h / 2}Z`,
        col, PAL.ink, 2.2
      );
      drawText(cfg.nhan || "đi tới 10 bước", 0, 1, {
        size: 13, weight: 800, color: cfg.loai === "suKien" ? PAL.ink : PAL.milk, maxWidth: w - 20,
      });
    });
  }

  // 14. chuongTrinhKhoi — Chương trình xếp nhiều khối lệnh khớp nhau
  function chuongTrinhKhoi(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const blocks = Array.isArray(cfg.khoi) && cfg.khoi.length ? cfg.khoi : [
        { loai: "suKien", nhan: "Khi bấm cờ xanh" },
        { loai: "chuyenDong", nhan: "Di chuyển 10 bước" },
        { loai: "hienThi", nhan: "Nói: Xin chào!" },
      ];
      blocks.forEach((b, i) => {
        khoiLenh(0, -((blocks.length - 1) * 38) / 2 + i * 38, { loai: b.loai, nhan: b.nhan, rong: cfg.rong || 184 });
      });
    });
  }

  // 15. trangTrinhChieu — Trang trình chiếu (slide)
  function trangTrinhChieu(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const w = cfg.rong || 210, h = 124;
      roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 6, "rgba(56,40,43,0.16)", null, 0);
      roundRect(-w / 2, -h / 2, w, h, 6, PAL.milk, PAL.ink, 2.4);
      roundRect(-w / 2, -h / 2, w, 30, 5, cfg.mau || PAL.terra, PAL.ink, 2.0);
      drawText(cfg.tieuDe || "BÀI TRÌNH CHIẾU", 0, -h / 2 + 15, { size: 12, weight: 900, color: PAL.milk, maxWidth: w - 20 });
      if (typeof cfg.veManHinh === "function") {
        drawScreenContent(c, 0, 14, w - 20, h - 42, cfg);
      } else {
        const lines = wrapTextLines(cfg.noiDung || "• Mở phần mềm\n• Gõ nội dung\n• Chèn hình ảnh", w - 32, { size: 12, weight: 700 });
        lines.forEach((ln, i) => drawText(ln, -w / 2 + 18, -14 + i * 20, { size: 12, weight: 700, color: PAL.ink, align: "left", maxWidth: w - 32 }));
      }
    });
  }

  // 16. hsNgoiMay — Học sinh ngồi máy tính ĐÚNG TƯ THẾ (chạm đất, tỷ lệ ghế-bàn-tay khớp hoàn hảo!)
  function hsNgoiMay(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      // Soft ground contact shadow spanning chair + desk
      groundShadow(26, 0, 108, 12, "rgba(56,40,43,0.14)");
      // Back wooden chair frame
      roundRect(-54, -56, 48, 11, 4, PAL.wood, INK.wood, 1.8);
      roundRect(-58, -110, 10, 60, 4, PAL.woodDark, INK.wood, 1.7);
      roundRect(-50, -45, 8, 45, 2, PAL.woodDark, INK.wood, 1.6);
      roundRect(-14, -45, 8, 45, 2, PAL.woodDark, INK.wood, 1.6);
      // Student sitting upright in side profile (`ngang`), hands landing right on desk keyboard!
      const drawStudent = cfg.gioiTinh === "nu" ? banNu : banNam;
      drawStudent(-22, 0, {
        s: 0.94,
        hanhDong: cfg.hanhDong || "goPhim",
        huong: "ngang",
        bieuCam: cfg.bieuCam || "vui",
        noi: !!cfg.noi,
        kinh: !!cfg.kinh,
        khanQuang: cfg.khanQuang !== false,
      });
      // Desk (drawn AFTER hips/legs so knees sit naturally underneath desk apron!)
      roundRect(14, -76, 12, 76, 2, PAL.woodDark, INK.wood, 1.7);
      roundRect(116, -76, 12, 76, 2, PAL.woodDark, INK.wood, 1.7);
      roundRect(8, -88, 128, 13, 4, "#C5986D", INK.wood, 1.9);
      drawWoodGrain(12, -86, 120, 9, "rgba(76,55,43,0.24)", 17, 2);
      // Slim monitor + keyboard resting right on top of the desk (keyboard sits directly under student's hands!)
      banPhim(42, -91, { s: 0.34 });
      manHinh(96, -128, { s: 0.66, noiDung: cfg.noiDung || "TIN HỌC" });
    });
  }

  // 3. dongHo — Center-anchored (x, y = center). Exact hour/minute/second hand math!
  function dongHo(x, y, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const gio = Number(cfg.gio ?? 8);
      const phut = Number(cfg.phut ?? 0);
      const giay = cfg.giay !== undefined ? Number(cfg.giay) : null;
      const rimCol = cfg.mauVien || PAL.wood;
      const faceCol = cfg.mauMat || PAL.milk;
      const r = 68;

      // Shadow ring behind clock
      oval(4, 6, r + 8, r + 8, "rgba(56,40,43,0.18)", null, 0);
      // Outer rim + inner rim cut
      oval(0, 0, r + 8, r + 8, rimCol, PAL.ink, 2.6);
      oval(0, 0, r + 1, r + 1, shadeHex(rimCol, -0.18), null, 0);
      // Clock face
      oval(0, 0, r - 3, r - 3, faceCol, PAL.ink, 2.0);

      // 12 exact tick marks
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - PI / 2;
        const isMain = i % 3 === 0;
        const r1 = r - (isMain ? 13 : 10);
        const r2 = r - 6;
        strokeLine(Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, PAL.ink, isMain ? 3.2 : 1.8);
      }

      // Optional numbers (12, 3, 6, 9 or all 1..12)
      if (cfg.matSo !== false) {
        const nums = cfg.matSo === "dayDu" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [12, 3, 6, 9];
        for (const n of nums) {
          const a = (n / 12) * TAU - PI / 2;
          const nr = r - 25;
          drawText(String(n), Math.cos(a) * nr, Math.sin(a) * nr, {
            size: cfg.matSo === "dayDu" ? 12 : 16,
            weight: 800,
            font: FONT_SANS,
            color: PAL.ink,
          });
        }
      }

      // Exact mathematical angles:
      // Hour hand progresses smoothly with minutes! (e.g. 8:15 -> 8.25 / 12 of circle)
      const secVal = giay !== null ? giay : (cfg.chayGiay ? (t % 60) : 0);
      const minVal = phut + (giay !== null || cfg.chayGiay ? secVal / 60 : 0);
      const hrVal = (gio % 12) + minVal / 60;

      const hrAng = (hrVal / 12) * TAU - PI / 2;
      const minAng = (minVal / 60) * TAU - PI / 2;

      // Hour hand
      strokeLine(0, 0, Math.cos(hrAng) * (r * 0.48), Math.sin(hrAng) * (r * 0.48), PAL.ink, 5.2);
      // Minute hand
      strokeLine(0, 0, Math.cos(minAng) * (r * 0.72), Math.sin(minAng) * (r * 0.72), PAL.navy, 3.6);
      // Optional second hand
      if (giay !== null || cfg.chayGiay) {
        const secAng = (secVal / 60) * TAU - PI / 2;
        strokeLine(0, 0, Math.cos(secAng) * (r * 0.78), Math.sin(secAng) * (r * 0.78), PAL.red, 1.8);
      }
      oval(0, 0, 5.2, 5.2, PAL.red, PAL.ink, 1.4);
    });
  }

  // 4. lopHoc — Layered editorial paper-cut classroom (supports lop: 'all'|'far'|'mid'|'main'|'front', overdraw >= 300px per side!)
  function lopHoc(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay"; // 'ngay' | 'hoangHon' | 'toi'
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const palettes = {
        ngay: { wallTop: "#F1E3C1", wallBot: "#E8D4A6", wallShade: "#D6C68E", trim: "#B9A970", winSky: "#B8D6DB", floorTop: "#BA8C66", floorBot: "#9C704E", floorDark: "rgba(76,55,43,0.34)" },
        hoangHon: { wallTop: "#F4C2B2", wallBot: "#E9A48F", wallShade: "#D8937E", trim: "#AE6D58", winSky: "#E38B6E", floorTop: "#9B6A4C", floorBot: "#7D5239", floorDark: "rgba(60,36,28,0.38)" },
        toi: { wallTop: "#6F7C6B", wallBot: "#556150", wallShade: "#465140", trim: "#354030", winSky: "#2B3152", floorTop: "#674736", floorBot: "#4C3325", floorDark: "rgba(38,24,18,0.42)" },
      };
      const p = palettes[thoiGian] || palettes.ngay;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";

      // FAR layer (continuous overdrawn watercolor wall wash -940..+940, zero gaps on any pan/zoom)
      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, p.wallTop, p.wallBot, 0.42);
      }

      // MID layer (wainscot dado extended beneath floor lip, clipped window with inner sky parallax, sunlight ray, chalkboard, bunting)
      if (showMid) {
        washBackdrop(-940, 56, 1880, 186, p.wallShade, shadeHex(p.wallShade, -0.07), 0.30);
        roundRect(-940, 52, 1880, 10, 0, p.trim, INK.cream, 1.0);
        for (let gx = -900; gx <= 900; gx += 120) {
          strokeLine(gx, 62, gx, 236, "rgba(110,88,60,0.08)", 1.1);
        }

        // Clipped window opening so sky/hills/rain shift slightly INSIDE the frame and NEVER leak outside!
        const winX = -525, winY = -238, winW = 220, winH = 232;
        const innerPan = clamp(-scroll * 0.08, -28, 28);
        c.save();
        c.beginPath();
        c.rect(winX, winY, winW, winH);
        c.clip();
        washBackdrop(winX - 40, winY, winW + 80, winH, p.winSky, thoiGian === "ngay" ? "#E2E9D4" : shadeHex(p.winSky, 0.12), 0.24);
        if (thoiGian === "ngay") {
          oval(winX + 55 + innerPan, -182, 24, 24, "rgba(246,195,94,0.92)", null, 0);
          drawSoftCloud(winX + 135 + innerPan * 0.8, -148, 0.36, "#FFFBE8");
          shape(`M${winX - 40} -52Q${winX + 65 + innerPan * 0.5} -86 ${winX + 135 + innerPan * 0.5} -64Q${winX + 195 + innerPan * 0.5} -78 ${winX + winW + 40} -50L${winX + winW + 40} -6L${winX - 40} -6Z`, "#A9B582", null, 0);
        } else if (thoiGian === "hoangHon") {
          oval(winX + 110 + innerPan * 0.5, -72, 34, 34, "#F5BE69", null, 0);
          drawSoftCloud(winX + 145 + innerPan, -162, 0.32, "rgba(255,232,212,0.85)");
        } else {
          oval(winX + 60 + innerPan * 0.4, -180, 18, 18, PAL.milk, null, 0);
          oval(winX + 68 + innerPan * 0.4, -184, 15, 15, p.winSky, null, 0);
        }
        if (cfg.mua) {
          const rr = rng(777);
          for (let i = 0; i < 14; i++) {
            const rx = winX + 10 + rr() * 200;
            const ry = -230 + ((rr() * 220 + t * 220) % 218);
            strokeLine(rx, ry, rx - 5, ry + 14, "rgba(255,248,224,0.75)", 1.3);
          }
        }
        c.restore();

        roundRect(winX, winY, winW, winH, 4, null, INK.wood, 2.0);
        strokeLine(-415, winY, -415, -6, "#7A5842", 7);
        strokeLine(winX, -122, winX + winW, -122, "#7A5842", 7);
        roundRect(-540, -10, 250, 18, 4, PAL.woodLight, INK.wood, 1.6);
        drawWoodGrain(-538, -8, 246, 14, "rgba(76,55,43,0.28)", 12, 3);

        if (thoiGian === "ngay") {
          poly([[-525, -220], [-305, -220], [-140, 337.5], [-460, 337.5]], "rgba(255,249,224,0.12)", null, 0);
        }

        // Center-right Chalkboard (rich matte slate + warm wood grain frame + chalk dust!)
        roundRect(-244, -229, 650, 290, 6, "rgba(56,40,43,0.12)", null, 0);
        roundRect(-248, -235, 650, 290, 6, "#83593E", INK.wood, 2.0);
        drawWoodGrain(-246, -233, 646, 286, "rgba(58,36,24,0.32)", 19, 10);
        roundRect(-228, -215, 610, 250, 3, PAL.slate, INK.slate, 1.5);
        oval(-40, -100, 160, 72, "rgba(255,245,216,0.045)", null, 0, -0.15);
        oval(160, -60, 130, 56, "rgba(255,245,216,0.035)", null, 0, 0.2);
        poly([[382, -215], [382, 35], [220, 35]], "rgba(38,54,45,0.18)", null, 0);
        roundRect(-256, 52, 666, 16, 4, PAL.wood, INK.wood, 1.7);
        roundRect(280, 44, 34, 8, 2, PAL.milk, INK.soft, 1.0);
        roundRect(326, 44, 24, 8, 2, PAL.gold, INK.wood, 1.0);

        if (cfg.tieuDeBang) {
          drawText(cfg.tieuDeBang, 77, -145, {
            size: 38, weight: 800, font: FONT_SERIF, color: PAL.milk, maxWidth: 560,
          });
        }

        const colors = ["#C7584B", "#E8B659", "#6CAE9C", "#EBA898"];
        for (let i = 0; i < 10; i++) {
          const bx = -540 + i * 36;
          const by = -318 + Math.sin(i * 0.45) * 6;
          poly([[bx, by], [bx + 28, by], [bx + 14, by + 28]], colors[i % colors.length], INK.soft, 1.2);
        }
        strokeLine(-560, -324, -180, -312, INK.soft, 1.4);
      }

      // MAIN layer (wooden plank floor overdrawn -940..+940 with baseboard overlapping dado seam!)
      if (showMain) {
        washBackdrop(-940, 202, 1880, 220, p.floorTop, p.floorBot, 0.25);
        roundRect(-940, 198, 1880, 8, 0, shadeHex(p.floorTop, -0.22), null, 0);
        for (let i = -8; i <= 8; i++) {
          strokeLine(i * 115 - scroll, 204, i * 165 - scroll, 422, p.floorDark, 1.3);
        }
        drawWoodGrain(-940, 208, 1880, 190, "rgba(76,55,43,0.18)", 44, 18);

        if (cfg.banGhe !== false) {
          roundRect(175, 162, 235, 18, 4, PAL.woodLight, INK.wood, 1.7);
          drawWoodGrain(177, 164, 231, 14, "rgba(76,55,43,0.3)", 5, 3);
          roundRect(195, 180, 16, 108, 2, PAL.woodDark, INK.wood, 1.5);
          roundRect(374, 180, 16, 108, 2, PAL.woodDark, INK.wood, 1.5);
        }
        if (thoiGian === "toi") {
          poly([[-180, -337.5], [-420, 337.5], [160, 337.5]], "rgba(243,175,69,0.12)", null, 0);
        }
      }

      // FRONT layer (large edge-cropped silhouettes for cinematic classroom depth — never blocks faces!)
      if (showFront) {
        shape("M-640 245L-475 245Q-462 248 -460 262L-450 380L-640 380Z", "rgba(76,51,36,0.9)", "#38282B", 2.0);
        shape("M-640 245L-475 245L-478 260L-640 260Z", "#9E6D4B", null, 0);
        roundRect(512, 222, 140, 160, 16, "rgba(62,42,32,0.88)", "#38282B", 2.0);
        roundRect(528, 238, 108, 20, 6, "rgba(130,86,58,0.65)", null, 0);
      }
    });
  }

  // Helper: sky palette + watercolor wash + organic clouds & sun/moon for outdoor Group F backgrounds
  function bgSkyPalette(thoiGian) {
    if (thoiGian === "hoangHon") {
      return { sky: "#F09585", skyBand: "#F8AC96", sun: "#F5C26E", ground: "#A9A172", hill: "#8C7D5D", wall: "#F2C6B8", wallShade: "#E4A894" };
    }
    if (thoiGian === "toi") {
      return { sky: "#272849", skyBand: "#3E4368", sun: "#FFF5D8", ground: "#3F4B35", hill: "#322625", wall: "#6A7868", wallShade: "#4F5D4D" };
    }
    return { sky: "#A4B8B0", skyBand: "#DCE1C8", sun: "#F5C970", ground: "#A5AF77", hill: "#8C9C74", wall: "#F1E6C8", wallShade: "#D7C995" };
  }

  function drawSkyBackdrop(thoiGian, mua, t, horizonY = 100, overdraw = 320) {
    const p = bgSkyPalette(thoiGian);
    const left = -600 - overdraw;
    const width = 1200 + overdraw * 2;
    washBackdrop(left, -400, width, 800, p.sky, p.skyBand, thoiGian === "hoangHon" ? 0.62 : 0.44);
    if (thoiGian === "toi") {
      const rr = rng(303);
      for (let i = 0; i < 38; i++) {
        const sx = left + 40 + rr() * (width - 80);
        const sy = -340 + rr() * 300;
        const sr = 1.6 + (Math.sin(t * 3 + i) > 0 ? 1.2 : 0);
        oval(sx, sy, sr, sr, PAL.milk, null, 0);
      }
      oval(420, -210, 34, 34, PAL.milk, null, 0);
      oval(434, -218, 30, 30, p.sky, null, 0);
    } else if (thoiGian === "hoangHon") {
      oval(340, horizonY - 40, 58, 58, "#FAD48B", null, 0);
      drawSoftCloud(-360, -186, 0.56, "rgba(255,232,218,0.82)");
      drawSoftCloud(220, -135, 0.48, "rgba(255,222,202,0.75)");
      drawBreeze(-120, -120, 0.65);
    } else {
      oval(420, -210, 44, 44, "rgba(248,208,118,0.92)", null, 0);
      drawSoftCloud(-360, -210, 0.62, "#FFFBE8");
      drawSoftCloud(95, -238, 0.48, "rgba(255,251,232,0.9)");
      drawSoftCloud(360, -165, 0.36, "rgba(255,251,232,0.82)");
      drawBreeze(-145, -160, 0.6);
    }
    if (mua) drawRainOverlay(t);
    return p;
  }

  function drawRainOverlay(t) {
    // Dark overcast top cloud strip
    roundRect(-600, -337.5, 1200, 74, 0, "rgba(56,40,43,0.22)", null, 0);
    const rr = rng(808);
    for (let i = 0; i < 52; i++) {
      const rx = -590 + rr() * 1180;
      const ry = -320 + ((rr() * 680 + t * 380) % 660);
      strokeLine(rx, ry, rx - 8, ry + 22, "rgba(255,245,216,0.72)", 2.0);
    }
  }

  // 2. phongMayTinh — Phòng máy tính trường học (hỗ trợ lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function phongMayTinh(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, p.wall, shadeHex(p.wall, -0.05), 0.36);
      }
      if (showMid) {
        washBackdrop(-940, 72, 1880, 174, p.wallShade, shadeHex(p.wallShade, -0.07), 0.28);
        roundRect(-940, 68, 1880, 8, 0, shadeHex(p.wallShade, -0.18), null, 0);
        // Clipped window sky inside frame (zero sky leak on parallax!)
        const winX = -540, winY = -240, winW = 190, winH = 210;
        const innerPan = clamp(-scroll * 0.08, -24, 24);
        c.save();
        c.beginPath(); c.rect(winX, winY, winW, winH); c.clip();
        washBackdrop(winX - 40, winY, winW + 80, winH, p.sky, p.skyBand, 0.26);
        oval(winX + 52 + innerPan, -176, 22, 22, thoiGian === "toi" ? PAL.milk : "#F7CB72", null, 0);
        if (cfg.mua) {
          const rr = rng(512);
          for (let i = 0; i < 12; i++) {
            const rx = winX + 10 + rr() * 170;
            const ry = -230 + ((rr() * 200 + t * 220) % 190);
            strokeLine(rx, ry, rx - 5, ry + 14, PAL.milk, 1.5);
          }
        }
        c.restore();
        roundRect(winX, winY, winW, winH, 4, null, INK.wood, 2.2);
        strokeLine(-445, winY, -445, -30, PAL.navy, 6);
        // Wall banner & Wi-Fi router shelf
        roundRect(-270, -242, 540, 78, 8, PAL.navy, INK.hero, 2.2);
        drawText(cfg.tieuDeBang || "PHÒNG TIN HỌC", 0, -203, { size: 30, weight: 800, font: FONT_SERIF, color: PAL.milk });
        roundRect(350, -180, 180, 12, 3, PAL.wood, INK.wood, 1.8);
        boPhatWifi(440, -196, { s: 0.65, phat: true });
      }
      if (showMain) {
        washBackdrop(-940, 214, 1880, 210, PAL.grayLight, shadeHex(PAL.grayLight, -0.08), 0.22);
        roundRect(-940, 210, 1880, 6, 0, shadeHex(PAL.grayLight, -0.22), null, 0);
        const tileStep = 150;
        const off = ((scroll % tileStep) + tileStep) % tileStep;
        for (let tx = -940 - off; tx <= 980; tx += tileStep) {
          strokeLine(tx, 214, tx - 32, 420, "rgba(70,66,60,0.14)", 1.2);
        }
        // Long computer bench with 3 desktop monitors
        roundRect(-520, 120, 1040, 24, 4, PAL.woodLight, INK.wood, 2.0);
        roundRect(-480, 144, 22, 128, 2, PAL.woodDark, INK.wood, 1.8);
        roundRect(458, 144, 22, 128, 2, PAL.woodDark, INK.wood, 1.8);
        [-320, 0, 320].forEach((mx, i) => {
          manHinh(mx, 62, { s: 0.96, noiDung: ["WORD", "SCRATCH", "WEB"][i], mauMan: thoiGian === "toi" ? PAL.teal : PAL.powder });
        });
        if (thoiGian === "toi") poly([[0, -337.5], [-460, 337.5], [460, 337.5]], "rgba(243,175,69,0.09)", null, 0);
      }
      if (showFront) {
        shape("M-640 250L-490 250L-470 380L-640 380Z", "rgba(56,40,43,0.78)", null, 0);
        roundRect(508, 232, 150, 160, 16, "rgba(39,40,73,0.78)", null, 0);
      }
    });
  }

  // 3. gocCongNghe — Góc Công nghệ & thủ công (hỗ trợ lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function gocCongNghe(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, p.wall, shadeHex(p.wall, -0.05), 0.38);
      }
      if (showMid) {
        // Pegboard panel on center wall
        roundRect(-340, -250, 680, 290, 8, PAL.straw, INK.wood, 2.4);
        for (let gx = -300; gx <= 300; gx += 40) {
          for (let gy = -210; gy <= 0; gy += 40) oval(gx, gy, 2.5, 2.5, PAL.woodDark, null, 0);
        }
        coLe(-220, -140, { s: 0.9, rot: 1.57 });
        tuaVit(-120, -140, { s: 0.9, rot: 1.57 });
        keoCat(10, -140, { s: 0.9, mo: 0.15 });
        banhRang(180, -135, { s: 0.85, quay: true, chieu: 1 });
        banhRang(252, -135, { s: 0.72, quay: true, chieu: -1, mau: PAL.terra });
      }
      if (showMain) {
        washBackdrop(-940, 198, 1880, 224, PAL.wood, shadeHex(PAL.wood, -0.14), 0.24);
        drawWoodGrain(-940, 204, 1880, 190, "rgba(56,40,43,0.16)", 39, 14);
        const step = 180;
        const off = ((scroll % step) + step) % step;
        for (let fx = -940 - off; fx <= 980; fx += step) {
          strokeLine(fx, 198, fx - 28, 420, "rgba(56,40,43,0.16)", 1.3);
        }
        // Workbench table
        roundRect(-480, 118, 960, 28, 4, PAL.woodLight, INK.wood, 2.2);
        roundRect(-440, 146, 26, 134, 2, PAL.woodDark, INK.wood, 1.8);
        roundRect(414, 146, 26, 134, 2, PAL.woodDark, INK.wood, 1.8);
        hoDan(-350, 74, { s: 0.82 });
        giayMau(-240, 82, { s: 0.82 });
        xeDoChoi(320, 92, { s: 0.85, chay: false });
        if (thoiGian === "toi") poly([[0, -337.5], [-420, 337.5], [420, 337.5]], "rgba(243,175,69,0.10)", null, 0);
      }
      if (showFront) {
        roundRect(-640, 250, 145, 130, 10, "rgba(105,67,48,0.82)", null, 0);
        roundRect(512, 240, 130, 150, 12, "rgba(62,42,32,0.8)", null, 0);
      }
    });
  }

  // 4. sanTruong — Layered editorial school courtyard (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 320px per side!)
  function sanTruong(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        drawSkyBackdrop(thoiGian, false, t, 80, 340);
        // Far soft uninked rolling hills with >=320px overdraw
        const hShift = scroll * 0.14;
        shape(`M-940 92Q${-520 - (hShift % 200)} 14 -120 76Q260 18 620 74Q820 42 960 72L960 150L-940 150Z`, thoiGian === "toi" ? "#3A4435" : "#AEB888", null, 0);
      }

      if (showMid) {
        const mShift = scroll * 0.42;
        c.save();
        c.translate(-mShift, 0);
        // Extra outer trees prevent gaps during gentle camera pans
        [-840, -480, -380, 390, 490, 840].forEach((tx, i) => {
          oval(tx, 114, 34, 6, "rgba(56,40,43,0.12)", null, 0);
          shape(`M${tx - 10} 112Q${tx - 6} 50 ${tx - 9} -12L${tx + 9} -12Q${tx + 6} 50 ${tx + 12} 112Z`, "#75513E", INK.wood, 1.5);
          drawWoodGrain(tx - 6, 0, 12, 108, "rgba(56,40,43,0.28)", 10 + i, 2, true);
          drawScallopedCrown(tx, -38 - (i % 2) * 14, 62, 48, i % 2 ? "#7E9454" : "#8FA364", i % 2 ? "#3F5432" : "#4A6136", 20 + i * 17);
        });
        roundRect(-340, -70, 680, 180, 2, "#F6EBCE", INK.cream, 1.7);
        poly([[-370, -70], [0, -162], [370, -70]], "#C65F46", INK.terra, 1.9);
        for (let rx = -280; rx <= 280; rx += 56) {
          strokeLine(rx, -72, rx * 0.48, -124, "rgba(120,62,53,0.24)", 1.2);
        }
        roundRect(-52, 20, 104, 90, 4, PAL.wood, INK.wood, 1.6);
        drawWoodGrain(-48, 24, 96, 82, "rgba(76,55,43,0.28)", 62, 5, true);
        [-260, -160, 160, 260].forEach((wx) => {
          roundRect(wx - 28, -28, 56, 62, 3, thoiGian === "toi" ? PAL.gold : "#BAD6DB", INK.wood, 1.4);
          strokeLine(wx, -28, wx, 34, INK.wood, 1.2);
          strokeLine(wx - 28, 3, wx + 28, 3, INK.wood, 1.1);
        });
        roundRect(-120, -64, 240, 34, 4, PAL.navy, PAL.gold, 1.5);
        drawText(cfg.tieuDe || "TRƯỜNG TIỂU HỌC", 0, -47, { size: 15, weight: 900, color: PAL.gold });
        strokeLine(-210, -190, -210, 130, "#9E9B92", 5.2);
        const wave = Math.sin(t * 4) * 5;
        shape(`M-207 -184Q-170 ${-184 + wave} -132 ${-180 + wave}L-132 ${-134 + wave}Q-170 ${-138 + wave} -207 -138Z`, "#C94E3E", INK.terra, 1.4);
        ngoiSao(-170, -161 + wave * 0.4, { s: 0.34, mau: PAL.gold });
        c.restore();
      }

      if (showMain) {
        washBackdrop(-940, 110, 1880, 290, p.wallShade, shadeHex(p.wallShade, -0.09), 0.36);
        strokeLine(-940, 195, 940, 195, "rgba(255,248,224,0.65)", 2.2);
        const tileStep = 140;
        const off = ((scroll % tileStep) + tileStep) % tileStep;
        for (let tx = -940 - off; tx <= 980; tx += tileStep) {
          strokeLine(tx, 195, tx - 38, 338, "rgba(92,74,52,0.16)", 1.3);
          oval(tx + 54, 246, 5, 2.2, "rgba(110,92,62,0.22)", null, 0);
        }
        if (cfg.mua) drawRainOverlay(t);
      }

      if (showFront) {
        const fOff = ((scroll * 1.42) % 420 + 420) % 420;
        for (let fx = -900 - fOff; fx <= 960; fx += 420) {
          shape(`M${fx - 52} 380Q${fx - 38} 290 ${fx - 12} 252Q${fx - 18} 302 ${fx + 2} 380Z`, "#4B6640", null, 0);
          shape(`M${fx + 14} 380Q${fx + 30} 308 ${fx + 54} 274Q${fx + 42} 322 ${fx + 62} 380Z`, "#3A5438", null, 0);
        }
        oval(-600, 340, 128, 72, "rgba(56,82,52,0.88)", null, 0);
        oval(600, 340, 134, 76, "rgba(56,82,52,0.88)", null, 0);
      }
    });
  }

  // 5. trongNha — Trong nhà phòng khách ấm cúng (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function trongNha(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, p.wall, p.wallShade, 0.44);
      }
      if (showMid) {
        const winX = -520, winY = -210, winW = 200, winH = 190;
        const innerPan = clamp(-scroll * 0.08, -24, 24);
        c.save();
        c.beginPath(); c.rect(winX, winY, winW, winH); c.clip();
        washBackdrop(winX - 40, winY, winW + 80, winH, p.sky, p.skyBand, 0.28);
        oval(winX + 140 + innerPan, -155, 22, 22, thoiGian === "toi" ? PAL.milk : "#F7CB72", null, 0);
        if (cfg.mua) {
          const rr = rng(612);
          for (let i = 0; i < 12; i++) {
            const rx = winX + 10 + rr() * 180;
            const ry = -200 + ((rr() * 180 + t * 220) % 170);
            strokeLine(rx, ry, rx - 5, ry + 14, PAL.milk, 1.5);
          }
        }
        c.restore();
        roundRect(winX, winY, winW, winH, 6, null, INK.wood, 1.8);
        strokeLine(-420, winY, -420, -20, PAL.cream, 6);
        roundRect(330, -180, 190, 384, 6, PAL.wood, INK.wood, 2.2);
        [-110, -20, 70].forEach((sy) => {
          roundRect(344, sy, 162, 10, 2, PAL.woodDark, null, 0);
          for (let b = 0; b < 4; b++) {
            roundRect(354 + b * 36, sy - 46, 26, 46, 2, [PAL.teal, PAL.terra, PAL.gold, PAL.coatBlue][b], INK.soft, 1.4);
          }
        });
        roundRect(-240, 60, 460, 134, 18, PAL.celadon, INK.slate, 2.0);
        roundRect(-260, 108, 44, 84, 12, PAL.tealDark, INK.slate, 1.8);
        roundRect(196, 108, 44, 84, 12, PAL.tealDark, INK.slate, 1.8);
        roundRect(-288, -60, 10, 252, 2, PAL.woodDark, INK.wood, 1.6);
        poly([[-326, -54], [-240, -54], [-256, -126], [-310, -126]], PAL.gold, INK.wood, 1.8);
      }
      if (showMain) {
        washBackdrop(-940, 184, 1880, 236, "#B98D68", "#9A6E4D", 0.24);
        roundRect(-940, 182, 1880, 6, 0, "#855E3F", null, 0);
        drawWoodGrain(-940, 194, 1880, 180, "rgba(76,55,43,0.18)", 58, 16);
        const step = 160;
        const off = ((scroll % step) + step) % step;
        for (let fx = -940 - off; fx <= 980; fx += step) {
          strokeLine(fx, 188, fx - 34, 420, "rgba(76,55,43,0.15)", 1.2);
        }
        oval(0, 250, 290, 48, "#C66348", "rgba(120,62,53,0.32)", 1.5);
        oval(0, 250, 240, 34, "#F6CBC0", null, 0);
        if (thoiGian === "toi") poly([[-283, -54], [-420, 337.5], [-100, 337.5]], "rgba(243,175,69,0.22)", null, 0);
      }
      if (showFront) {
        drawScallopedCrown(-602, 286, 98, 72, "#4F6B43", "#32482F", 91);
        roundRect(508, 254, 140, 130, 14, "rgba(92,62,42,0.82)", null, 0);
      }
    });
  }

  // 6. duongPho — Đường phố (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function duongPho(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";

      if (showFar) {
        drawSkyBackdrop(thoiGian, false, t, 40, 340);
      }
      if (showMid) {
        const blds = [
          [-920, 160, 260, PAL.sage], [-740, 150, 300, PAL.cream],
          [-580, 150, 280, PAL.peach], [-410, 160, 340, PAL.straw], [-230, 140, 240, PAL.sage],
          [-60, 170, 310, PAL.cream], [130, 150, 260, PAL.powder], [310, 160, 320, PAL.peachLight],
          [490, 140, 250, PAL.celadon], [650, 160, 300, PAL.peach], [820, 150, 260, PAL.straw],
        ];
        const mOff = scroll * 0.42;
        c.save(); c.translate(-mOff, 0);
        blds.forEach(([bx, bw, bh, col]) => {
          roundRect(bx, 118 - bh, bw, bh + 12, 2, col, INK.soft, 1.5);
          for (let wy = 110 - bh + 28; wy < 60; wy += 44) {
            for (let wx = bx + 20; wx < bx + bw - 34; wx += 42) {
              roundRect(wx, wy, 24, 28, 2, thoiGian === "toi" ? PAL.gold : "#FFF8E6", INK.soft, 1.0);
            }
          }
        });
        c.restore();
      }
      if (showMain) {
        roundRect(-940, 108, 1880, 44, 0, PAL.grayLight, INK.soft, 1.8);
        roundRect(-940, 152, 1880, 270, 0, PAL.grayDark, INK.soft, 1.8);
        const step = 180;
        const off = ((scroll % step) + step) % step;
        for (let i = 0; i < 6; i++) {
          poly([[-130 + i * 50, 170], [-100 + i * 50, 170], [-116 + i * 50, 316], [-152 + i * 50, 316]], PAL.milk, null, 0);
        }
        for (let lx = -940 - off; lx <= 980; lx += 90) {
          if (lx > -190 && lx < 160) continue;
          roundRect(lx, 238, 52, 8, 2, PAL.gold, null, 0);
        }
        if (cfg.mua) drawRainOverlay(t);
      }
      if (showFront) {
        roundRect(-620, -340, 28, 760, 0, "rgba(56,40,43,0.45)", null, 0);
        // Attach edge-cropped branch cleanly to right edge (never floating!)
        shape("M660 -330Q570 -288 498 -264", null, "#5A4030", 8);
        drawScallopedCrown(608, -280, 118, 66, "#4D6942", "#344A30", 88);
      }
    });
  }

  // 7. langQue — Làng quê Việt Nam (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function langQue(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        drawSkyBackdrop(thoiGian, false, t, 50, 340);
        const hShift = scroll * 0.14;
        shape(`M-940 90Q${-520 - (hShift % 200)} -40 -40 80Q260 -60 600 70Q820 20 960 68L960 420L-940 420Z`, p.hill, null, 0);
      }
      if (showMid) {
        roundRect(-360, 20, 160, 108, 2, "#F6EBCE", INK.cream, 1.7);
        poly([[-386, 20], [-280, -52], [-174, 20]], "#C65F46", INK.terra, 1.8);
        roundRect(-306, 60, 48, 68, 3, PAL.wood, INK.wood, 1.5);
        shape("M332 128Q336 45 330 -20L348 -20Q344 45 352 128Z", "#75513E", INK.wood, 1.5);
        drawScallopedCrown(340, -64, 78, 56, "#7A9151", "#3D5231", 73);
        drawScallopedCrown(280, -34, 48, 38, "#8FA364", "#4A6136", 81);
      }
      if (showMain) {
        shape("M-940 120Q0 60 940 130L940 420L-940 420Z", p.ground, "rgba(62,82,54,0.28)", 1.2);
        const rr = rng(412);
        const off = ((scroll % 240) + 240) % 240;
        for (let i = 0; i < 34; i++) {
          const gx = -900 + rr() * 1800 - off * 0.25;
          const gy = 140 + rr() * 190;
          shape(`M${gx - 5} ${gy}L${gx} ${gy - 7}M${gx} ${gy}L${gx + 2} ${gy - 9}M${gx + 4} ${gy}L${gx + 8} ${gy - 6}`, null, "rgba(74,90,48,0.42)", 1.2);
        }
        shape("M-80 112Q60 190 -40 420L160 420Q190 210 20 112Z", "#EADBB5", "rgba(120,96,66,0.25)", 1.2);
        if (cfg.mua) drawRainOverlay(t);
      }
      if (showFront) {
        const fOff = ((scroll * 1.42) % 420 + 420) % 420;
        for (let fx = -900 - fOff; fx <= 960; fx += 420) {
          shape(`M${fx - 46} 380Q${fx - 30} 288 ${fx - 6} 248Q${fx - 12} 300 ${fx + 8} 380Z`, "#4B6640", null, 0);
        }
      }
    });
  }

  // 8. vuTru — Vũ trụ (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function vuTru(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "toi";
      const lop = cfg.lop || "all";
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const bgCol = thoiGian === "ngay" ? "#2E3A66" : thoiGian === "hoangHon" ? "#3A2847" : PAL.navy;

      if (showFar) {
        roundRect(-940, -420, 1880, 840, 0, bgCol, null, 0);
        const rr = rng(999);
        for (let i = 0; i < 84; i++) {
          const sx = -900 + rr() * 1800;
          const sy = -380 + rr() * 760;
          const r = 1.5 + rr() * 2.5 + (Math.sin(t * 2.8 + i) > 0.3 ? 1.2 : 0);
          oval(sx, sy, r, r, i % 5 === 0 ? PAL.gold : PAL.milk, null, 0);
        }
      }
      if (showMid) {
        c.save();
        c.translate(340, -100);
        c.rotate(-0.25);
        oval(0, 0, 124, 24, null, PAL.gold, 8.0);
        oval(0, 0, 68, 68, PAL.terra, INK.hero, 2.2);
        shape("M20 -65A68 68 0 0 1 20 65A40 68 0 0 0 20 -65Z", PAL.terraDark, null, 0);
        c.beginPath(); c.ellipse(0, 0, 124, 24, 0, 0, PI);
        c.strokeStyle = PAL.gold; c.lineWidth = 8.0; c.stroke();
        c.restore();
      }
      if (showMain) {
        oval(-390, 170, 92, 92, PAL.celadon, INK.hero, 2.2);
        oval(-415, 148, 16, 12, PAL.tealDark, null, 0);
        oval(-358, 186, 22, 16, PAL.tealDark, null, 0);
        const bob = Math.sin(t * 2.2) * 8;
        c.save(); c.translate(-180, -140 + bob); c.rotate(0.6);
        poly([[0, -34], [14, -4], [14, 22], [-14, 22], [-14, -4]], PAL.milk, INK.hero, 1.8);
        poly([[0, -34], [10, -12], [-10, -12]], PAL.red, INK.hero, 1.5);
        poly([[-14, 6], [-26, 24], [-14, 22]], PAL.terra, INK.hero, 1.5);
        poly([[14, 6], [26, 24], [14, 22]], PAL.terra, INK.hero, 1.5);
        oval(0, -2, 6, 6, PAL.powder, INK.hero, 1.3);
        c.restore();
      }
      if (showFront) {
        oval(612, 310, 120, 80, "rgba(25,26,48,0.8)", null, 0);
      }
    });
  }

  // 9. phongHocOnha — Góc học tập ấm cúng (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function phongHocOnha(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const isNight = thoiGian === "toi";
      const isDusk = thoiGian === "hoangHon";
      const wallTop = isNight ? "#6E7B6A" : isDusk ? "#F2C4B4" : "#EFE3C6";
      const wallBot = isNight ? "#566251" : isDusk ? "#E5A490" : "#E5D2AA";
      const dadoTop = isNight ? "#4B5645" : isDusk ? "#D6907A" : "#D3C58F";
      const floorTop = isNight ? "#674736" : isDusk ? "#9C6B4E" : "#B98D68";
      const floorBot = isNight ? "#4E3426" : isDusk ? "#7C5238" : "#9A6E4D";
      const skyTop = isNight ? "#2B3152" : isDusk ? "#E38B6E" : "#A9C5C8";
      const skyBot = isNight ? "#3E456B" : isDusk ? "#F7C49C" : "#DFE6D0";

      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, wallTop, wallBot, 0.48);
      }
      if (showMid) {
        washBackdrop(-940, 74, 1880, 156, dadoTop, shadeHex(dadoTop, -0.06), 0.30);
        roundRect(-940, 70, 1880, 8, 0, shadeHex(dadoTop, -0.18), null, 0);
        for (let gx = -900; gx <= 900; gx += 120) {
          strokeLine(gx, 78, gx, 224, "rgba(76,55,43,0.09)", 1.2);
        }
        const winX = -510, winY = -230, winW = 210, winH = 196;
        const innerPan = clamp(-scroll * 0.08, -24, 24);
        c.save();
        c.beginPath(); c.rect(winX, winY, winW, winH); c.clip();
        washBackdrop(winX - 40, winY, winW + 80, winH, skyTop, skyBot, 0.30);
        if (thoiGian === "ngay") {
          oval(-450 + innerPan, -172, 22, 22, "rgba(248,205,112,0.92)", null, 0);
          drawSoftCloud(-366 + innerPan * 0.8, -138, 0.34, "#FFFBE8");
          shape(`M${winX - 40} -78Q${-450 + innerPan * 0.5} -106 ${-385 + innerPan * 0.5} -86Q${-335 + innerPan * 0.5} -98 ${winX + winW + 40} -74L${winX + winW + 40} -34L${winX - 40} -34Z`, "#AAB582", null, 0);
        } else if (thoiGian === "toi") {
          oval(-445 + innerPan * 0.4, -170, 16, 16, PAL.milk, null, 0);
          oval(-437 + innerPan * 0.4, -175, 13, 13, skyTop, null, 0);
        } else {
          oval(-420 + innerPan * 0.5, -96, 26, 26, "#F7C472", null, 0);
        }
        if (cfg.mua) {
          const rr = rng(701);
          for (let i = 0; i < 12; i++) {
            const rx = -500 + rr() * 190;
            const ry = -220 + ((rr() * 185 + t * 220) % 175);
            strokeLine(rx, ry, rx - 5, ry + 14, "rgba(255,248,224,0.75)", 1.3);
          }
        }
        c.restore();
        roundRect(winX, winY, winW, winH, 6, null, INK.wood, 1.8);
        strokeLine(-405, winY, -405, -34, "#F2E6CB", 6);
        strokeLine(winX, -132, winX + winW, -132, "#F2E6CB", 6);
        roundRect(-524, -38, 238, 12, 3, "#B98D68", INK.wood, 1.4);
        if (thoiGian === "ngay") {
          poly([[-508, -220], [-302, -220], [-140, 337.5], [-450, 337.5]], "rgba(255,249,224,0.13)", null, 0);
        }
        strokeLine(-534, -238, -276, -238, INK.wood, 4.0);
        oval(-534, -238, 5, 5, PAL.gold, INK.wood, 1.2);
        oval(-276, -238, 5, 5, PAL.gold, INK.wood, 1.2);
        shape("M-526 -236L-468 -236Q-478 -148 -498 -108Q-476 -66 -474 -22Q-500 -18 -528 -22Z", "#E7A395", INK.terra, 1.4);
        shape("M-284 -236L-342 -236Q-332 -148 -312 -108Q-334 -66 -336 -22Q-310 -18 -282 -22Z", "#E7A395", INK.terra, 1.4);
        strokeLine(-506, -232, -510, -24, "rgba(120,62,53,0.28)", 1.2);
        strokeLine(-488, -232, -502, -112, "rgba(120,62,53,0.24)", 1.1);
        strokeLine(-304, -232, -300, -24, "rgba(120,62,53,0.28)", 1.2);
        strokeLine(-322, -232, -308, -112, "rgba(120,62,53,0.24)", 1.1);
        strokeLine(-526, -110, -494, -106, "#C96A5B", 3.2);
        strokeLine(-284, -110, -316, -106, "#C96A5B", 3.2);
        roundRect(-252, -210, 214, 146, 6, "rgba(56,40,43,0.09)", null, 0);
        roundRect(-256, -214, 214, 146, 6, "#D3C27A", INK.cream, 1.6);
        c.save(); c.translate(-198, -162); c.rotate(-0.04);
        roundRect(-38, -30, 76, 60, 2, "#FFF8E6", INK.cream, 1.1);
        oval(0, -22, 3.6, 3.6, PAL.appleRed, INK.apple, 1.0);
        c.restore();
        c.save(); c.translate(-102, -141); c.rotate(0.035);
        roundRect(-40, -34, 80, 68, 2, "#F6CBC0", INK.cream, 1.1);
        oval(0, -26, 3.6, 3.6, PAL.teal, INK.slate, 1.0);
        c.restore();
        dongHo(120, -196, { s: 0.56, gio: thoiGian === "toi" ? 20 : 15, phut: 30, matSo: true });
        roundRect(222, -107, 290, 14, 3, "rgba(56,40,43,0.10)", null, 0);
        roundRect(220, -110, 290, 14, 3, "#8A5E42", INK.wood, 1.6);
        drawWoodGrain(222, -108, 286, 10, "rgba(56,40,43,0.28)", 29, 3);
        const bookCols = ["#CC6348", "#65A89A", "#E5B153", "#5B87B0", "#7D935B"];
        for (let b = 0; b < 5; b++) {
          const bh = 48 + (b % 2) * 8;
          roundRect(240 + b * 30, -110 - bh, 22, bh, 2, bookCols[b], INK.soft, 1.25);
          strokeLine(243 + b * 30, -110 - bh + 9, 259 + b * 30, -110 - bh + 9, "rgba(255,248,224,0.5)", 1.3);
        }
        chauCay(455, -137, { s: 0.54, muc: 0.92 });
      }
      if (showMain) {
        washBackdrop(-940, 196, 1880, 224, floorTop, floorBot, 0.24);
        roundRect(-940, 194, 1880, 6, 0, shadeHex(floorTop, -0.24), null, 0);
        const step = 150;
        const off = ((scroll % step) + step) % step;
        for (let fx = -940 - off; fx <= 980; fx += step) {
          strokeLine(fx, 198, fx - 28, 420, "rgba(76,55,43,0.18)", 1.2);
        }
        drawWoodGrain(-940, 206, 1880, 180, "rgba(76,55,43,0.16)", 73, 16);
        oval(-60, 260, 262, 40, "#8EB0A4", "rgba(62,82,74,0.28)", 1.4);
        oval(-60, 260, 212, 30, "#C3DAE0", null, 0);
        oval(-60, 260, 178, 22, "rgba(255,248,224,0.28)", null, 0);
        roundRect(-360, 96, 520, 12, 0, "rgba(56,40,43,0.12)", null, 0);
        roundRect(-360, 74, 520, 22, 4, "#B98861", INK.wood, 1.8);
        drawWoodGrain(-358, 76, 516, 18, "rgba(76,55,43,0.28)", 88, 5);
        roundRect(-336, 96, 20, 152, 2, "#714B35", INK.wood, 1.6);
        roundRect(116, 96, 20, 152, 2, "#714B35", INK.wood, 1.6);
        denHoc(-265, 27, { s: 0.88, bat: thoiGian !== "ngay", mau: PAL.teal });
        roundRect(-150, 56, 120, 18, 2, "#FFF8E6", INK.soft, 1.4);
        strokeLine(-90, 56, -90, 74, INK.soft, 1.2);
        roundRect(44, 38, 34, 36, 4, PAL.coatBlue, INK.blue, 1.4);
        strokeLine(52, 38, 48, 12, "#E8B455", 4.6);
        strokeLine(66, 38, 72, 10, "#CC6348", 4.6);
        roundRect(330, 118, 260, 118, 8, "#8A5E42", INK.wood, 1.8);
        drawWoodGrain(334, 122, 252, 110, "rgba(56,40,43,0.22)", 53, 5);
        roundRect(340, 96, 240, 48, 12, "#FFF6DE", INK.cream, 1.6);
        roundRect(348, 90, 124, 56, 12, "#CE6849", INK.terra, 1.6);
        strokeLine(448, 96, 448, 140, "rgba(120,62,53,0.26)", 1.3);
        oval(526, 92, 42, 20, "#F6CBC0", INK.terra, 1.3);
        roundRect(-130, 126, 90, 14, 4, "#8A5E42", INK.wood, 1.6);
        roundRect(-124, 140, 12, 108, 2, "#6E4832", INK.wood, 1.4);
        roundRect(-58, 140, 12, 108, 2, "#6E4832", INK.wood, 1.4);
        if (thoiGian === "toi") poly([[-250, 0], [-420, 337.5], [100, 337.5]], "rgba(243,175,69,0.14)", null, 0);
      }
      if (showFront) {
        roundRect(-630, 260, 136, 120, 14, "rgba(86,58,40,0.8)", null, 0);
        roundRect(514, 242, 130, 140, 12, "rgba(74,48,34,0.82)", null, 0);
      }
    });
  }

  // 10. thuVien — Thư viện trường học (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function thuVien(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, p.wall, shadeHex(p.wall, -0.05), 0.38);
      }
      if (showMid) {
        roundRect(-170, -296, 340, 56, 8, PAL.navy, PAL.gold, 2.2);
        drawText(cfg.tieuDe || "THƯ VIỆN", 0, -268, { size: 28, weight: 800, font: FONT_SERIF, color: PAL.gold });
        const shelfCols = [PAL.terra, PAL.teal, PAL.gold, PAL.coatBlue, PAL.oliveLight, PAL.peach];
        [-430, 230].forEach((bx) => {
          roundRect(bx, -220, 220, 444, 6, PAL.woodDark, INK.wood, 2.0);
          [-130, -30, 70, 168].forEach((sy, r) => {
            roundRect(bx + 12, sy, 196, 10, 2, PAL.woodLight, null, 0);
            for (let i = 0; i < 6; i++) {
              const h = 58 + ((i + r) % 3) * 8;
              roundRect(bx + 20 + i * 31, sy - h, 24, h, 2, shelfCols[(i + r) % shelfCols.length], INK.soft, 1.3);
            }
          });
        });
        c.save();
        c.beginPath(); c.roundRect(-110, -206, 220, 240, 110); c.clip();
        washBackdrop(-150, -210, 300, 250, p.sky, p.skyBand, 0.28);
        if (cfg.mua) {
          const rr = rng(702);
          for (let i = 0; i < 12; i++) {
            const rx = -96 + rr() * 192;
            const ry = -196 + ((rr() * 220 + t * 220) % 210);
            strokeLine(rx, ry, rx - 5, ry + 14, PAL.milk, 1.5);
          }
        }
        c.restore();
        roundRect(-110, -206, 220, 240, 110, null, INK.wood, 2.2);
        strokeLine(0, -206, 0, 34, PAL.cream, 6);
      }
      if (showMain) {
        washBackdrop(-940, 202, 1880, 220, PAL.wood, shadeHex(PAL.wood, -0.14), 0.24);
        roundRect(-940, 198, 1880, 6, 0, shadeHex(PAL.wood, -0.24), null, 0);
        const step = 160;
        const off = ((scroll % step) + step) % step;
        for (let fx = -940 - off; fx <= 980; fx += step) {
          strokeLine(fx, 202, fx - 28, 420, "rgba(56,40,43,0.16)", 1.2);
        }
        roundRect(-240, 128, 480, 22, 4, PAL.woodLight, INK.wood, 2.0);
        roundRect(-200, 150, 22, 110, 2, PAL.woodDark, INK.wood, 1.8);
        roundRect(178, 150, 22, 110, 2, PAL.woodDark, INK.wood, 1.8);
        if (thoiGian === "toi") poly([[0, -337.5], [-440, 337.5], [440, 337.5]], "rgba(243,175,69,0.11)", null, 0);
      }
      if (showFront) {
        roundRect(-640, -140, 96, 520, 4, "rgba(74,48,32,0.82)", null, 0);
        roundRect(544, -140, 96, 520, 4, "rgba(74,48,32,0.82)", null, 0);
      }
    });
  }

  // 11. choNho — Cửa hàng nhỏ / Chợ (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function choNho(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        drawSkyBackdrop(thoiGian, false, t, 60, 340);
      }
      if (showMid) {
        roundRect(-360, -140, 720, 290, 4, PAL.cream, INK.cream, 2.0);
        for (let i = 0; i < 10; i++) {
          const ax = -390 + i * 78;
          poly([[ax, -140], [ax + 78, -140], [ax + 72, -74], [ax - 6, -74]], i % 2 === 0 ? PAL.red : PAL.milk, INK.terra, 1.5);
        }
        roundRect(-165, -208, 330, 56, 8, PAL.gold, INK.wood, 2.0);
        drawText(cfg.tieuDe || "CỬA HÀNG NHỎ", 0, -180, { size: 26, weight: 900, font: FONT_SERIF, color: PAL.ink });
      }
      if (showMain) {
        roundRect(-940, 138, 1880, 282, 0, p.wallShade, INK.cream, 1.6);
        const step = 140;
        const off = ((scroll % step) + step) % step;
        for (let sx = -940 - off; sx <= 980; sx += step) {
          strokeLine(sx, 140, sx - 28, 420, "rgba(96,80,58,0.14)", 1.2);
        }
        roundRect(-330, 44, 660, 96, 4, PAL.woodLight, INK.wood, 2.0);
        roundRect(-340, 30, 680, 18, 4, PAL.wood, INK.wood, 2.0);
        tao(-200, 10, { s: 0.56 }); tao(-158, 10, { s: 0.56 });
        tao(0, 10, { s: 0.56, mau: PAL.gold }); tao(42, 10, { s: 0.56, mau: PAL.gold });
        banh(190, 10, { s: 0.62 }); banh(238, 10, { s: 0.62, mau: PAL.powder });
        if (cfg.mua) drawRainOverlay(t);
      }
      if (showFront) {
        oval(-604, 336, 118, 66, "rgba(116,74,40,0.78)", null, 0);
        oval(604, 336, 118, 66, "rgba(116,74,40,0.78)", null, 0);
      }
    });
  }

  // 12. congVien — Công viên xanh (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function congVien(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        drawSkyBackdrop(thoiGian, false, t, 70, 340);
        shape("M-940 90Q-480 10 120 96Q520 40 940 84L940 420L-940 420Z", p.ground, null, 0);
      }
      if (showMid) {
        const trees = [
          [-780, 56, 48, 30], [-450, 74, 58, 11], [-320, 62, 48, 29], [400, 76, 62, 43], [760, 60, 52, 57],
        ];
        trees.forEach(([tx, rx, ry, seed], i) => {
          shape(`M${tx - 10} 122Q${tx - 7} 40 ${tx - 9} -10L${tx + 9} -10Q${tx + 7} 40 ${tx + 12} 122Z`, "#75513E", INK.wood, 1.5);
          drawScallopedCrown(tx, -38 - (i % 2) * 18, rx, ry, i % 2 ? "#7E9454" : "#8FA364", i % 2 ? "#3F5432" : "#4A6136", seed);
        });
      }
      if (showMain) {
        shape("M-940 120L940 120L940 420L-940 420Z", p.ground, null, 0);
        shape("M-260 420Q-100 180 40 160Q260 120 940 165L940 220Q250 180 80 230Q-20 260 -60 420Z", PAL.cream, "rgba(116,98,66,0.28)", 1.4);
        const step = 180;
        const off = ((scroll % step) + step) % step;
        for (let fx = -900 - off; fx <= 960; fx += step) {
          strokeLine(fx, 148, fx + 4, 138, "rgba(68,88,46,0.34)", 1.4);
        }
        roundRect(-140, 96, 220, 18, 4, PAL.woodLight, INK.wood, 1.8);
        roundRect(-140, 126, 220, 18, 4, PAL.woodLight, INK.wood, 1.8);
        roundRect(-124, 114, 14, 62, 2, PAL.woodDark, INK.wood, 1.6);
        roundRect(48, 114, 14, 62, 2, PAL.woodDark, INK.wood, 1.6);
        hoa(-380, 186, { s: 0.45, mau: PAL.peach });
        hoa(-340, 198, { s: 0.4, mau: PAL.gold });
        hoa(260, 250, { s: 0.48, mau: PAL.milk });
        hoa(310, 260, { s: 0.42, mau: PAL.peach });
        if (cfg.mua) drawRainOverlay(t);
      }
      if (showFront) {
        drawScallopedCrown(-608, 326, 110, 68, "#4B6941", "#334A30", 67);
        drawScallopedCrown(608, 326, 116, 72, "#4B6941", "#334A30", 79);
      }
    });
  }

  // 13. ngaTu — Ngã tư giao thông (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function ngaTu(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";

      if (showFar) {
        drawSkyBackdrop(thoiGian, false, t, 40, 340);
      }
      if (showMid) {
        roundRect(-920, -170, 240, 290, 2, PAL.cream, INK.soft, 1.6);
        roundRect(-580, -150, 220, 270, 2, PAL.peachLight, INK.soft, 1.6);
        roundRect(-340, -210, 180, 330, 2, PAL.straw, INK.soft, 1.6);
        roundRect(180, -190, 200, 310, 2, PAL.powder, INK.soft, 1.6);
        roundRect(400, -130, 180, 250, 2, PAL.sage, INK.soft, 1.6);
        roundRect(620, -180, 260, 300, 2, PAL.peachLight, INK.soft, 1.6);
      }
      if (showMain) {
        roundRect(-940, 108, 1880, 46, 0, PAL.grayLight, INK.soft, 1.8);
        roundRect(-940, 154, 1880, 266, 0, PAL.grayDark, INK.soft, 1.8);
        const off = ((scroll % 160) + 160) % 160;
        for (let sx = -940 - off; sx <= 980; sx += 160) {
          strokeLine(sx, 110, sx, 154, "rgba(80,76,72,0.18)", 1.3);
        }
        for (let i = 0; i < 6; i++) {
          poly([[-180 + i * 58, 174], [-142 + i * 58, 174], [-164 + i * 58, 314], [-204 + i * 58, 314]], PAL.milk, null, 0);
        }
        denGiaoThong(260, 74, { s: 1.05, den: cfg.den || "do", nguoiDiBo: true });
        if (cfg.mua) drawRainOverlay(t);
      }
      if (showFront) {
        roundRect(-620, -340, 24, 760, 0, "rgba(56,40,43,0.45)", null, 0);
      }
    });
  }

  // 14. bepGiaDinh — Nhà bếp gia đình (lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
  function bepGiaDinh(x = 600, y = 337.5, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg, t) => {
      const thoiGian = cfg.thoiGian || "ngay";
      const lop = cfg.lop || "all";
      const scroll = cfg.scroll || 0;
      const showFar = lop === "all" || lop === "far";
      const showMid = lop === "all" || lop === "mid";
      const showMain = lop === "all" || lop === "main";
      const showFront = lop === "front";
      const p = bgSkyPalette(thoiGian);

      if (showFar) {
        washBackdrop(-940, -420, 1880, 760, p.wall, shadeHex(p.wall, -0.05), 0.36);
      }
      if (showMid) {
        roundRect(-250, -30, 760, 110, 0, PAL.milk, INK.cream, 1.5);
        for (let tx = -210; tx <= 470; tx += 60) strokeLine(tx, -30, tx, 80, PAL.grayLight, 1.3);
        roundRect(-220, -220, 320, 110, 6, PAL.sage, INK.foliage, 1.8);
        strokeLine(-60, -220, -60, -110, INK.foliage, 1.8);
        c.save();
        c.beginPath(); c.rect(220, -214, 240, 160); c.clip();
        washBackdrop(180, -220, 320, 175, p.sky, p.skyBand, 0.28);
        if (cfg.mua) {
          const rr = rng(704);
          for (let i = 0; i < 12; i++) {
            const rx = 232 + rr() * 216;
            const ry = -204 + ((rr() * 140 + t * 220) % 140);
            strokeLine(rx, ry, rx - 5, ry + 14, PAL.milk, 1.5);
          }
        }
        c.restore();
        roundRect(220, -214, 240, 160, 6, null, INK.wood, 2.0);
        strokeLine(340, -214, 340, -54, PAL.cream, 6);
        dongHo(160, -134, { s: 0.48, gio: 11, phut: 30, matSo: true });
      }
      if (showMain) {
        roundRect(-940, 194, 1880, 226, 0, PAL.cream, INK.cream, 1.6);
        const step = 120;
        const off = ((scroll % step) + step) % step;
        for (let tx = -940 - off; tx <= 980; tx += step) {
          strokeLine(tx, 196, tx - 24, 420, "rgba(120,104,82,0.14)", 1.2);
        }
        tuLanh(-415, 72, { s: 1.95, mo: 0 });
        roundRect(-250, 70, 790, 128, 4, PAL.woodLight, INK.wood, 2.0);
        roundRect(-260, 56, 810, 20, 4, PAL.cream, INK.cream, 1.8);
        for (let cx = -110; cx <= 370; cx += 160) strokeLine(cx, 76, cx, 198, INK.wood, 1.6);
        noiComDien(-100, 18, { s: 0.92, nau: true });
        if (thoiGian === "toi") poly([[0, -337.5], [-440, 337.5], [440, 337.5]], "rgba(243,175,69,0.11)", null, 0);
      }
      if (showFront) {
        roundRect(-630, 250, 130, 140, 12, "rgba(86,58,40,0.8)", null, 0);
      }
    });
  }

  // Fallback box for missing item (NEVER crashes the scene!)
  function drawMissing(name, x, y, opts = {}) {
    withItemTransform(x, y, opts, (c) => {
      c.save();
      c.setLineDash([8, 6]);
      roundRect(-78, -34, 156, 68, 8, PAL.milk, PAL.red, 2.8);
      c.restore();
      drawText(`Thiếu: ${name}`, 0, 0, {
        size: 16, weight: 800, font: FONT_SANS, color: PAL.redDark, maxWidth: 144,
      });
    });
  }

  // --- SPLIT-LAYER INTERACTIVE PROPS (with world anchor points for real hand/object contact!) ---

  // banHoc — School desk grounded at (x, y); supports lop: 'all' | 'sau' | 'truoc' for character interleaving
  function banHoc(x = 600, y = 520, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const lop = cfg.lop || "all";
      const w = cfg.rong ?? 220;
      const h = cfg.cao ?? 86;
      const topCol = cfg.mauMat || "#C99666";
      const legCol = cfg.mauChan || "#7A5033";
      const drawSau = lop === "all" || lop === "sau";
      const drawTruoc = lop === "all" || lop === "truoc";
      if (drawSau) {
        groundShadow(0, 0, w * 0.48, 8);
        roundRect(-w * 0.42, -h + 12, 14, h - 12, 3, shadeHex(legCol, -0.14), INK.wood, 1.8);
        roundRect(w * 0.42 - 14, -h + 12, 14, h - 12, 3, shadeHex(legCol, -0.14), INK.wood, 1.8);
        roundRect(-w * 0.38, -28, w * 0.76, 10, 2, shadeHex(legCol, -0.2), INK.wood, 1.4);
      }
      if (drawTruoc) {
        roundRect(-w * 0.46, -h + 10, w * 0.92, 22, 3, shadeHex(topCol, -0.16), INK.wood, 1.7);
        roundRect(-w * 0.5, -h, w, 16, 5, topCol, INK.wood, 2.0);
        roundRect(-w * 0.48, -h + 2, w * 0.96, 6, 3, shadeHex(topCol, 0.14), null, 0);
        drawWoodGrain(-w * 0.46, -h + 2, w * 0.92, 12, "rgba(76,55,43,0.22)", 61, 4);
      }
    });
  }

  // gioTao — Woven apple basket grounded at (x, y); split back/front rim so apples & hands sit INSIDE!
  function gioTao(x = 600, y = 460, opts = {}) {
    withItemTransform(x, y, opts, (c, cfg) => {
      const lop = cfg.lop || "all";
      const soTao = clamp(Math.round(cfg.soTao ?? 3), 0, 5);
      const hidden = Array.isArray(cfg.anTao) ? cfg.anTao : [];
      const col = cfg.mau || "#D7A25D";
      const drawSau = lop === "all" || lop === "sau";
      const drawTruoc = lop === "all" || lop === "truoc";
      if (drawSau) {
        groundShadow(0, 0, 54, 8);
        shape("M-52 -46Q0 -60 52 -46L44 -18L-44 -18Z", shadeHex(col, -0.26), INK.wood, 1.8);
        shape("M-40 -46Q0 -132 40 -46", null, shadeHex(col, -0.18), 6.2);
        shape("M-40 -46Q0 -132 40 -46", null, INK.wood, 1.6);
        const slots = [[-22, -52], [22, -52], [0, -64], [-12, -46], [12, -46]];
        for (let i = 0; i < soTao; i++) {
          if (hidden.includes(i)) continue;
          const [ax, ay] = slots[i];
          drawTaoRaw(ax, ay, 0.56, {});
        }
      }
      if (drawTruoc) {
        shape("M-56 -44L56 -44L40 -2Q0 6 -40 -2Z", col, INK.wood, 2.0);
        for (const wy of [-32, -20, -9]) {
          const hw = lerp(52, 41, (wy + 32) / 26);
          strokeLine(-hw, wy, hw, wy, "rgba(116,74,40,0.4)", 1.7);
        }
        for (let wx = -34; wx <= 34; wx += 17) {
          strokeLine(wx * 1.12, -42, wx * 0.85, -3, "rgba(116,74,40,0.34)", 1.5);
        }
        roundRect(-60, -50, 120, 13, 6, shadeHex(col, -0.1), INK.wood, 1.9);
      }
    });
  }

  // Standardized local prop anchors (auto-transformed to world coordinates by `kit.getAnchor`)
  const PROP_ANCHORS = {
    banHoc: (o) => {
      const w = o.rong ?? 220;
      const h = o.cao ?? 86;
      return {
        matBan: [0, -h],
        mepTrai: [-w * 0.44, -h],
        mepPhai: [w * 0.44, -h],
        matGhe: [0, -h * 0.55],
      };
    },
    gioTao: () => ({
      tayCam: [0, -89],
      miengGio: [0, -48],
      trongGio: [0, -54],
      tao0: [-22, -52],
      tao1: [22, -52],
      tao2: [0, -64],
    }),
    lopHoc: () => ({
      tamBang: [77, -90],
      mepBangTrai: [-210, -195],
      khayPhan: [77, 52],
      matBan: [292, 162],
      cuaSo: [-415, -122],
      matSan: [0, 208],
    }),
    tao: () => ({ tam: [0, 0], cuong: [0, -28] }),
    dongHo: () => ({ tam: [0, 0] }),
    mayTinhBan: () => ({ manHinh: [0, -20], banPhim: [0, 42], chuot: [68, 44] }),
    laptop: () => ({ manHinh: [0, -20], banPhim: [0, 24] }),
    hsNgoiMay: () => ({ banPhim: [36, -68], manHinh: [56, -112], matGhe: [-24, -44] }),
    hopQua: () => ({ nap: [0, -34], tayCam: [0, -18] }),
    bangLop: () => ({ tamBang: [0, -6], khayPhan: [0, 74] }),
  };

  function getAnchor(itemName, x, y, opts = {}, anchorName = "tam") {
    const o = opts || {};
    const fn = PROP_ANCHORS[itemName];
    const map = fn ? fn(o) : { tam: [0, 0] };
    const pt = map[anchorName] || [0, 0];
    return localToWorldPt(pt[0], pt[1], x ?? 0, y ?? 0, o.s ?? 1, !!o.flip, o.rot ?? 0);
  }

  // Public registry + metadata (used by xem-item.html and build script for DANH-MUC.md)
  const CATALOG = [
    // A. Nhân vật
    { name: "banNam", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "68×196", params: "hanhDong, bieuCam, huong ('auto'|'thang'|'cheo'|'ngang'), noi, toc, mauDa, mauAo, mauQuan, mauGiay, khanQuang, mauKhan, kinh, capSach, mauCap, cam", when: "Học sinh nam tiểu học, đeo khăn quàng đỏ" },
    { name: "banNu", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "72×196", params: "hanhDong, bieuCam, huong, noi, toc ('haiBim'|'duoiNgua'|'tocDai'), mauNo, vay, mauVay, mauDa, mauAo, khanQuang, kinh, capSach, cam", when: "Học sinh nữ tiểu học (áo trắng, khăn quàng đỏ)" },
    { name: "coGiao", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "76×220", params: "hanhDong, bieuCam, huong, noi, toc ('buiToc'|'tocDai'), mauAo, mauQuan, aoDai, kinh, cam", when: "Cô giáo mặc áo dài đứng lớp giảng bài" },
    { name: "thayGiao", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "78×228", params: "hanhDong, bieuCam, huong, noi, mauAo, mauQuan, caVat, mauCaVat, kinh, cam", when: "Thầy giáo hướng dẫn học sinh khởi động" },
    { name: "trauCon", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "96×168", params: "hanhDong, bieuCam, huong, noi, mau, khanQuang, mauKhan", when: "Linh vật trâu con thân thiện đồng hành" },
    { name: "roBot", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "96×198", params: "hanhDong, bieuCam, huong, noi, mau, mauPhu", when: "Linh vật rô-bốt cho môn Tin học & Công nghệ" },
    { name: "cho", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "110×88", params: "hanhDong ('dung'|'di'|'chay'|'ngoi'|'nhay'), bieuCam, mau, mauTai, vongCo", when: "Nhân vật động vật vui nhộn, tình huống đời sống" },
    { name: "meo", group: "A. Nhân vật", anchor: "Chạm đất (chân)", size: "88×98", params: "hanhDong ('dung'|'di'|'chay'|'nhay'|'vayTay'), mau", when: "Nhân vật mèo con, tình huống & bài đếm" },
    // B. Tương tác
    { name: "bongBongThoai", group: "B. Tương tác", anchor: "Tâm", size: "260×84", params: "noiDung, rong, coChu, mau, mauChu, duoi ('trai'|'phai'|'giua'|'khong')", when: "Lời thoại nhân vật, tự động xuống dòng" },
    { name: "bongBongSuyNghi", group: "B. Tương tác", anchor: "Tâm", size: "220×110", params: "noiDung, rong, coChu, mau, mauChu, duoi ('trai'|'phai')", when: "Nhân vật đang suy nghĩ câu hỏi" },
    { name: "dauHoi", group: "B. Tương tác", anchor: "Tâm", size: "76×76", params: "mau, mauNen, huyHieu, dong", when: "Nhấn mạnh câu hỏi mở đầu tiết học" },
    { name: "demNguoc", group: "B. Tương tác", anchor: "Tâm", size: "104×104", params: "tu, tg, so", when: "Khoảng dừng đếm ngược để học sinh trả lời" },
    { name: "dongHoCat", group: "B. Tương tác", anchor: "Tâm", size: "70×114", params: "tienDo (0..1), mauCat", when: "Thời gian suy nghĩ trực quan" },
    { name: "theDapAn", group: "B. Tương tác", anchor: "Tâm", size: "280×68", params: "nhan ('A'|'B'|'C'|'D'), noiDung, trangThai ('thuong'|'dung'|'sai'|'chon'), rong, coChu", when: "Phương án trắc nghiệm có trạng thái đúng/sai" },
    { name: "dauDung", group: "B. Tương tác", anchor: "Tâm", size: "72×72", params: "mau, huyHieu", when: "Phản hồi đáp án chính xác" },
    { name: "dauSai", group: "B. Tương tác", anchor: "Tâm", size: "72×72", params: "mau, huyHieu", when: "Phản hồi đáp án chưa đúng" },
    { name: "hopQua", group: "B. Tương tác", anchor: "Tâm", size: "96×92", params: "mo (0..1|boolean), mau, mauNo", when: "Mở quà bí mật hoặc phần thưởng" },
    { name: "ngoiSao", group: "B. Tương tác", anchor: "Tâm", size: "74×74", params: "mau, lapLanh", when: "Khen thưởng, đánh dấu đáp án nổi bật" },
    { name: "phaoGiay", group: "B. Tương tác", anchor: "Tâm", size: "240×200", params: "tienDo (0..1), soManh, seed", when: "Chúc mừng học sinh trả lời đúng" },
    { name: "bongDen", group: "B. Tương tác", anchor: "Tâm", size: "96×112", params: "sang (true|false)", when: "Khoảnh khắc nảy ra ý tưởng mới" },
    { name: "cup", group: "B. Tương tác", anchor: "Tâm", size: "96×90", params: "mau, nhan", when: "Trao thưởng đội chiến thắng" },
    { name: "loa", group: "B. Tương tác", anchor: "Tâm", size: "110×80", params: "mau, phat (true|false)", when: "Thông báo, câu đố có âm thanh" },
    { name: "muiTen", group: "B. Tương tác", anchor: "Tâm", size: "110×56", params: "huong ('phai'|'trai'|'len'|'xuong'), dai, mau, nhan, dong", when: "Chỉ dẫn hướng chú ý tới chi tiết trên màn hình" },
    { name: "bangTenBai", group: "B. Tương tác", anchor: "Tâm", size: "504×104", params: "tieuDe, mon, rong, mau", when: "Bảng tiêu đề mở đầu tiết học" },
    { name: "bangDiem", group: "B. Tương tác", anchor: "Tâm", size: "320×118", params: "tenA, diemA, tenB, diemB, mauA, mauB", when: "So điểm hai đội chơi khởi động" },
    { name: "bangLop", group: "B. Tương tác", anchor: "Tâm", size: "452×244", params: "tieuDe, noiDung, dong, rong, cao, coChu", when: "Bảng xanh lớp học tự viết & xuống dòng chữ" },
    // C. Toán
    { name: "chuSo", group: "C. Toán", anchor: "Tâm", size: "64×72", params: "kyTu ('0'..'9','+','−','×','÷','=','<','>','?'), mau, mauNen, the", when: "Hiển thị chữ số và dấu phép tính rời" },
    { name: "thePhepTinh", group: "C. Toán", anchor: "Tâm", size: "360×88", params: "a, dau, b, ketQua, hienKetQua, anSo, rong, mauNen", when: "Thẻ phép tính (vd: 5 − 2 = ?) có thể hiện đáp án" },
    { name: "soSanh", group: "C. Toán", anchor: "Tâm", size: "248×88", params: "trai, phai, dau ('auto'|'<'|'>'|'='|'?')", when: "So sánh hai số tự chọn dấu chính xác" },
    { name: "queTinh", group: "C. Toán", anchor: "Tâm", size: "150×120", params: "boChuc (0..5), donVi (0..9), mau", when: "Que tính lẻ và bó chục (đúng 10 que/bó)" },
    { name: "khoiSo", group: "C. Toán", anchor: "Tâm", size: "210×120", params: "tram (0..2), chuc (0..9), donVi (0..9), mau", when: "Khối trăm (10×10), chục (10), đơn vị (1)" },
    { name: "nhomDem", group: "C. Toán", anchor: "Tâm", size: "380×96", params: "loai ('tao'|'keo'|'ca'|'hoa'|'bong'|'banh'), tong (0..20), gachBot, cot, khung, mau", when: "Nhóm đồ vật để đếm và gạch bớt khi làm phép trừ" },
    { name: "tao", group: "C. Toán", anchor: "Tâm", size: "68×74", params: "mau, cuong, la, gachBot", when: "Đếm đồ vật, phép cộng/trừ (gạch bớt)" },
    { name: "keo", group: "C. Toán", anchor: "Tâm", size: "88×42", params: "mau, gachBot", when: "Đồ vật đếm bài toán kẹo" },
    { name: "ca", group: "C. Toán", anchor: "Tâm", size: "80×56", params: "mau, gachBot", when: "Đồ vật đếm bài toán cá" },
    { name: "hoa", group: "C. Toán", anchor: "Tâm", size: "60×74", params: "mau, mauNhuy, cuong, gachBot", when: "Đồ vật đếm bài toán hoa" },
    { name: "bong", group: "C. Toán", anchor: "Tâm", size: "64×64", params: "mau, mauPhu, gachBot", when: "Đồ vật đếm bài toán quả bóng" },
    { name: "banh", group: "C. Toán", anchor: "Tâm", size: "60×70", params: "mau, mauDe, gachBot", when: "Đồ vật đếm bài toán bánh ngọt" },
    { name: "dongHo", group: "C. Toán", anchor: "Tâm", size: "152×152", params: "gio, phut, giay, chayGiay, mauVien, mauMat, matSo ('dayDu'|true|false)", when: "Dạy xem giờ, đồng hồ kim chính xác" },
    { name: "hinhPhang", group: "C. Toán", anchor: "Tâm", size: "100×84", params: "loai ('tron'|'vuong'|'chuNhat'|'tamGiac'|'binhHanh'|'thoi'|'thang'), mau, nhan", when: "Dạy nhận biết các hình phẳng tiểu học" },
    { name: "hinhKhoi", group: "C. Toán", anchor: "Tâm", size: "96×92", params: "loai ('lapPhuong'|'hopChuNhat'|'tru'|'cau'|'non'), mau, netDut", when: "Dạy hình khối không gian (không gradient)" },
    { name: "thuocKe", group: "C. Toán", anchor: "Tâm", size: "228×42", params: "dai (4..15 cm), mau", when: "Đo độ dài chính xác theo đơn vị cm" },
    { name: "eke", group: "C. Toán", anchor: "Tâm", size: "108×92", params: "mau", when: "Kiểm tra góc vuông 90°" },
    { name: "thuocDoGoc", group: "C. Toán", anchor: "Tâm", size: "148×98", params: "goc (0..180), mau", when: "Đo và minh họa góc theo độ" },
    { name: "comPa", group: "C. Toán", anchor: "Tâm", size: "110×118", params: "mo (0.14..0.78)", when: "Minh họa dụng cụ vẽ đường tròn" },
    { name: "canThangBang", group: "C. Toán", anchor: "Tâm", size: "208×110", params: "trai, phai, nhanTrai, nhanPhai", when: "So sánh khối lượng (bằng nhau thì nằm ngang)" },
    { name: "canDongHo", group: "C. Toán", anchor: "Tâm", size: "104×120", params: "giaTri, toiDa, mau", when: "Đọc số đo khối lượng trên mặt đồng hồ" },
    { name: "chaiNuoc", group: "C. Toán", anchor: "Tâm", size: "52×118", params: "muc (0..1), mauNuoc, nhan", when: "Minh họa dung tích, đo mực nước" },
    { name: "phanSoTron", group: "C. Toán", anchor: "Tâm", size: "96×120", params: "tu, mau, mauTo, hienSo", when: "Minh họa phân số trên hình tròn (đúng tu/mau)" },
    { name: "phanSoBang", group: "C. Toán", anchor: "Tâm", size: "220×74", params: "tu, mau, rong, mauTo, hienSo", when: "Minh họa phân số trên băng giấy (đúng tu/mau)" },
    { name: "tiaSo", group: "C. Toán", anchor: "Tâm", size: "400×92", params: "tu, den, rong, buocNhay ([{tu,den,nhan,mau}])", when: "Tia số có cung bước nhảy cộng/trừ" },
    { name: "banTinh", group: "C. Toán", anchor: "Tâm", size: "196×114", params: "hang ([3,5,2])", when: "Bàn tính 10 hạt/hàng đúng số hạt gạt trái" },
    { name: "mayTinh", group: "C. Toán", anchor: "Tâm", size: "96×128", params: "manHinh, mau", when: "Máy tính cầm tay hiển thị biểu thức/kết quả" },
    { name: "xucXac", group: "C. Toán", anchor: "Tâm", size: "68×68", params: "so (1..6), mauNen, mauCham", when: "Xúc xắc chuẩn bố cục chấm 1..6" },
    { name: "tien", group: "C. Toán", anchor: "Tâm", size: "128×64", params: "menhGia, mau", when: "Tiền Việt minh họa bài toán mua bán" },
    { name: "toLich", group: "C. Toán", anchor: "Tâm", size: "96×122", params: "ngay, thang, nam, thu", when: "Tờ lịch treo tường dạy ngày tháng năm" },
    { name: "bieuDoCot", group: "C. Toán", anchor: "Tâm", size: "260×152", params: "tieuDe, duLieu ([{nhan,giaTri,mau}]), toiDa, rong", when: "Biểu đồ cột chính xác tỉ lệ số liệu" },
    // D. Công nghệ
    { name: "butChi", group: "D. Công nghệ", anchor: "Tâm", size: "126×22", params: "mau", when: "Dụng cụ học tập, thủ công" },
    { name: "keoCat", group: "D. Công nghệ", anchor: "Tâm", size: "110×58", params: "mo (0.05..0.5), mau", when: "Cắt giấy thủ công (khác với keo = viên kẹo)" },
    { name: "hoDan", group: "D. Công nghệ", anchor: "Tâm", size: "50×102", params: "mau, mauNap", when: "Dán giấy thủ công" },
    { name: "giayMau", group: "D. Công nghệ", anchor: "Tâm", size: "88×86", params: "", when: "Vật liệu thủ công cắt dán" },
    { name: "denHoc", group: "D. Công nghệ", anchor: "Tâm", size: "96×112", params: "bat (true|false), mau", when: "Đồ dùng học tập & tiết kiệm điện" },
    { name: "quatDien", group: "D. Công nghệ", anchor: "Tâm", size: "92×120", params: "quay (true|false), mau", when: "Thiết bị điện gia dụng" },
    { name: "mayThuThanh", group: "D. Công nghệ", anchor: "Tâm", size: "108×98", params: "mau, phat", when: "Nhận biết máy thu thanh (radio)" },
    { name: "mayThuHinh", group: "D. Công nghệ", anchor: "Tâm", size: "128×96", params: "noiDung, veManHinh, mau, mauMan", when: "Nhận biết máy thu hình (TV), đổi được màn hình" },
    { name: "tuLanh", group: "D. Công nghệ", anchor: "Tâm", size: "72×118", params: "mo (0..1|boolean), mau", when: "Đồ gia dụng bảo quản thực phẩm, mở cửa được" },
    { name: "noiComDien", group: "D. Công nghệ", anchor: "Tâm", size: "108×96", params: "nau (true|false), mau, mauNap", when: "Thiết bị nấu ăn trong gia đình" },
    { name: "mayGiat", group: "D. Công nghệ", anchor: "Tâm", size: "88×114", params: "chay (true|false), mau", when: "Thiết bị gia dụng lồng giặt quay" },
    { name: "phichCam", group: "D. Công nghệ", anchor: "Tâm", size: "126×70", params: "cam (true|false)", when: "Minh họa an toàn điện cắm/rút phích" },
    { name: "pin", group: "D. Công nghệ", anchor: "Tâm", size: "100×46", params: "mau, nhan", when: "Nguồn điện một chiều (cực +, −)" },
    { name: "machDien", group: "D. Công nghệ", anchor: "Tâm", size: "180×110", params: "dong (true|false)", when: "Mạch điện đơn giản (bóng sáng khi đóng công tắc)" },
    { name: "banhRang", group: "D. Công nghệ", anchor: "Tâm", size: "90×90", params: "soRang (6..12), quay (true|false), chieu (1|-1), mau", when: "Truyền động cơ khí, bánh răng quay" },
    { name: "tuaVit", group: "D. Công nghệ", anchor: "Tâm", size: "120×28", params: "mau", when: "Dụng cụ vặn ốc vít" },
    { name: "coLe", group: "D. Công nghệ", anchor: "Tâm", size: "118×36", params: "mau", when: "Dụng cụ siết bu-lông, lắp ghép" },
    { name: "thanhLapGhep", group: "D. Công nghệ", anchor: "Tâm", size: "130×28", params: "soLo (3..7), mau", when: "Thanh đục lỗ bộ lắp ghép kỹ thuật" },
    { name: "xeDoChoi", group: "D. Công nghệ", anchor: "Tâm", size: "112×76", params: "chay (true|false), mau", when: "Sản phẩm lắp ghép mô hình xe" },
    { name: "tuaBinGio", group: "D. Công nghệ", anchor: "Tâm", size: "108×132", params: "quay (true|false)", when: "Năng lượng gió sạch, tái tạo" },
    { name: "pinMatTroi", group: "D. Công nghệ", anchor: "Tâm", size: "120×92", params: "", when: "Năng lượng mặt trời sạch" },
    { name: "chongChong", group: "D. Công nghệ", anchor: "Tâm", size: "76×112", params: "quay (true|false)", when: "Đồ chơi chong chóng thủ công" },
    { name: "dieu", group: "D. Công nghệ", anchor: "Tâm", size: "80×128", params: "mau, mauPhu", when: "Đồ chơi con diều dân gian" },
    { name: "denOngSao", group: "D. Công nghệ", anchor: "Tâm", size: "86×128", params: "", when: "Đèn ông sao thủ công Trung thu" },
    { name: "chauCay", group: "D. Công nghệ", anchor: "Tâm", size: "70×132", params: "muc (0..1), mauHoa", when: "Minh họa quá trình lớn lên của cây" },
    { name: "binhTuoi", group: "D. Công nghệ", anchor: "Tâm", size: "110×76", params: "tuoi (true|false), mau", when: "Chăm sóc cây trồng" },
    { name: "denGiaoThong", group: "D. Công nghệ", anchor: "Tâm", size: "96×140", params: "den ('do'|'vang'|'xanh'), nguoiDiBo (true|false)", when: "An toàn giao thông (người đi bộ chỉ xanh khi xe đỏ)" },
    { name: "bienBao", group: "D. Công nghệ", anchor: "Tâm", size: "86×136", params: "loai ('camNguocChieu'|'nguoiDiBo'|'camXeDap'|'denTinHieu'|'nguyHiemDien')", when: "Biển báo giao thông & cảnh báo điện" },
    // E. Tin học
    { name: "mayTinhBan", group: "E. Tin học", anchor: "Tâm", size: "178×118", params: "noiDung, veManHinh, mauMan, nhanChuot", when: "Bộ máy tính để bàn trọn bộ" },
    { name: "manHinh", group: "E. Tin học", anchor: "Tâm", size: "126×102", params: "noiDung, veManHinh, mauMan, mauChu", when: "Màn hình máy tính (đổi được nội dung)" },
    { name: "thanMay", group: "E. Tin học", anchor: "Tâm", size: "58×114", params: "mau", when: "Thân máy tính (CPU case)" },
    { name: "banPhim", group: "E. Tin học", anchor: "Tâm", size: "138×46", params: "mau", when: "Bàn phím máy tính" },
    { name: "chuotMayTinh", group: "E. Tin học", anchor: "Tâm", size: "56×84", params: "nhan ('khong'|'trai'|'phai')", when: "Chuột máy tính (nhấn sáng nút trái/phải)" },
    { name: "laptop", group: "E. Tin học", anchor: "Tâm", size: "152×92", params: "noiDung, veManHinh, mauMan", when: "Máy tính xách tay (đổi được màn hình)" },
    { name: "mayTinhBang", group: "E. Tin học", anchor: "Tâm", size: "98×126", params: "noiDung, veManHinh, mauMan", when: "Máy tính bảng (tablet)" },
    { name: "dienThoai", group: "E. Tin học", anchor: "Tâm", size: "62×114", params: "noiDung, veManHinh, mauMan", when: "Điện thoại thông minh" },
    { name: "loaMayTinh", group: "E. Tin học", anchor: "Tâm", size: "98×82", params: "phat (true|false), mau", when: "Loa máy tính (khác loa cầm tay)" },
    { name: "taiNghe", group: "E. Tin học", anchor: "Tâm", size: "96×86", params: "mau", when: "Tai nghe chụp tai" },
    { name: "mayIn", group: "E. Tin học", anchor: "Tâm", size: "114×104", params: "in (true|false), mau", when: "Máy in (tờ giấy trượt ra khi đang in)" },
    { name: "usb", group: "E. Tin học", anchor: "Tâm", size: "98×40", params: "mau, nhan", when: "Thiết bị lưu trữ dữ liệu USB" },
    { name: "boPhatWifi", group: "E. Tin học", anchor: "Tâm", size: "108×92", params: "mau, phat", when: "Bộ phát Wi-Fi trong lớp học/nhà" },
    { name: "songWifi", group: "E. Tin học", anchor: "Tâm", size: "96×74", params: "muc (0..3), mau", when: "Biểu tượng cường độ sóng Wi-Fi" },
    { name: "thuMuc", group: "E. Tin học", anchor: "Tâm", size: "96×68", params: "mo (true|false), nhan, mau", when: "Dạy sắp xếp thư mục máy tính" },
    { name: "tepTin", group: "E. Tin học", anchor: "Tâm", size: "72×92", params: "loai ('vanBan'|'anh'|'amThanh'|'phim'), ten", when: "Phân loại tệp văn bản, ảnh, âm thanh, phim" },
    { name: "cuaSoTrinhDuyet", group: "E. Tin học", anchor: "Tâm", size: "220×146", params: "url, noiDung, veManHinh, rong, cao", when: "Giao diện trình duyệt web" },
    { name: "thanhTimKiem", group: "E. Tin học", anchor: "Tâm", size: "240×46", params: "tuKhoa, tocDo, hienHet, rong", when: "Thanh tìm kiếm gõ chữ dần theo t" },
    { name: "conTroChuot", group: "E. Tin học", anchor: "Tâm", size: "46×62", params: "nhan (true|false)", when: "Con trỏ chuột kèm vòng nhấp" },
    { name: "thuDienTu", group: "E. Tin học", anchor: "Tâm", size: "118×74", params: "moi (true|false)", when: "Gửi/nhận thư điện tử (email)" },
    { name: "oKhoa", group: "E. Tin học", anchor: "Tâm", size: "68×88", params: "mo (true|false)", when: "An toàn thông tin & bảo mật" },
    { name: "oMatKhau", group: "E. Tin học", anchor: "Tâm", size: "210×48", params: "che (true|false), noiDung, rong", when: "Bảo vệ mật khẩu cá nhân" },
    { name: "thanhTienTrinh", group: "E. Tin học", anchor: "Tâm", size: "240×34", params: "tienDo (0..1), mau, rong", when: "Tiến trình tải/cài đặt phần mềm" },
    { name: "khoiLenh", group: "E. Tin học", anchor: "Tâm", size: "180×48", params: "loai ('suKien'|'chuyenDong'|'dieuKhien'|'hienThi'), nhan, rong", when: "Khối lệnh lập trình trực quan" },
    { name: "chuongTrinhKhoi", group: "E. Tin học", anchor: "Tâm", size: "190×132", params: "khoi ([{loai,nhan}]), rong", when: "Chương trình xếp nhiều khối lệnh nối nhau" },
    { name: "trangTrinhChieu", group: "E. Tin học", anchor: "Tâm", size: "214×128", params: "tieuDe, noiDung, veManHinh, mau", when: "Trang trình chiếu (slide) bài học" },
    { name: "hsNgoiMay", group: "E. Tin học", anchor: "Chạm đất (chân)", size: "184×172", params: "gioiTinh ('nam'|'nu'), noiDung, bieuCam, kinh", when: "Minh họa tư thế ngồi máy tính đúng cách" },
    // F. Bối cảnh (tất cả 14 bối cảnh hỗ trợ lop: 'all'|'far'|'mid'|'main'|'front', scroll, overdraw >= 340px)
    { name: "lopHoc", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian ('ngay'|'hoangHon'|'toi'), mua, tieuDeBang, banGhe, lop ('all'|'far'|'mid'|'main'|'front'), scroll", when: "Bối cảnh lớp học tiểu học mở đầu tiết học" },
    { name: "phongMayTinh", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, tieuDeBang, lop, scroll", when: "Bối cảnh phòng máy tính môn Tin học" },
    { name: "gocCongNghe", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, lop, scroll", when: "Bối cảnh góc thực hành môn Công nghệ" },
    { name: "sanTruong", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, tieuDe, lop, scroll", when: "Sân trường ngoài trời (hỗ trợ trời mưa)" },
    { name: "trongNha", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, lop, scroll", when: "Phòng khách ấm cúng trong gia đình" },
    { name: "duongPho", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, lop, scroll", when: "Đường phố có vạch kẻ sang đường (hỗ trợ mưa)" },
    { name: "langQue", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, lop, scroll", when: "Làng quê Việt Nam có đồng lúa & mái ngói" },
    { name: "vuTru", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, lop, scroll", when: "Không gian vũ trụ, hành tinh & sao lấp lánh" },
    { name: "phongHocOnha", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, lop, scroll", when: "Góc học tập ấm cúng trong phòng học sinh" },
    { name: "thuVien", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, tieuDe, lop, scroll", when: "Thư viện trường học nhiều kệ sách" },
    { name: "choNho", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, tieuDe, lop, scroll", when: "Cửa hàng nhỏ dạy Toán tiền & mua bán" },
    { name: "congVien", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, lop, scroll", when: "Công viên xanh, ghế gỗ, hoa cỏ" },
    { name: "ngaTu", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, den ('do'|'vang'|'xanh'), lop, scroll", when: "Ngã tư có đèn giao thông đúng luật & vạch qua đường" },
    { name: "bepGiaDinh", group: "F. Bối cảnh", anchor: "Tâm (phủ 1200×675, dư ±340px)", size: "1880×675", params: "thoiGian, mua, lop, scroll", when: "Nhà bếp gia đình (tủ lạnh, nồi cơm điện)" },
    { name: "banHoc", group: "F. Bối cảnh", anchor: "Chạm đất (tâm chân bàn)", size: "220×86", params: "lop ('all'|'sau'|'truoc'), rong, cao, mauMat, mauChan", when: "Bàn học tách lớp sau/trước để kẹp nhân vật và đồ vật" },
    { name: "gioTao", group: "C. Toán", anchor: "Chạm mặt đặt (đáy giỏ)", size: "120×90", params: "soTao (0..5), anTao ([]), lop ('all'|'sau'|'truoc'), mau", when: "Giỏ mây đựng táo tách lớp sau/trước và điểm bám tay cầm" },
  ];

  const RAW_ITEMS = {
    begin(ctx, t = 0, opts = {}) {
      _ctx = ctx;
      _t = Number(t) || 0;
      _activeScale = 1;
      _camZoom = opts && typeof opts.camZoom === "number" ? opts.camZoom : 1;
      _strokeComp = !(opts && opts.strokeComp === false);
      _ctx.lineCap = "round";
      _ctx.lineJoin = "round";
    },
    // A. Nhân vật
    banNam, banNu, coGiao, thayGiao, trauCon, roBot, cho, meo,
    // B. Tương tác
    bongBongThoai, bongBongSuyNghi, dauHoi, demNguoc, dongHoCat,
    theDapAn, dauDung, dauSai, hopQua, ngoiSao, phaoGiay,
    bongDen, cup, loa, muiTen, bangTenBai, bangDiem, bangLop,
    // C. Toán
    chuSo, thePhepTinh, soSanh, queTinh, khoiSo, nhomDem,
    tao, keo, ca, hoa, bong, banh, dongHo,
    hinhPhang, hinhKhoi, thuocKe, eke, thuocDoGoc, comPa, canThangBang, canDongHo, chaiNuoc,
    phanSoTron, phanSoBang, tiaSo, banTinh, mayTinh, xucXac, tien, toLich, bieuDoCot,
    // D. Công nghệ
    butChi, keoCat, hoDan, giayMau, denHoc, quatDien, mayThuThanh, mayThuHinh, tuLanh, noiComDien,
    mayGiat, phichCam, pin, machDien, banhRang, tuaVit, coLe, thanhLapGhep, xeDoChoi, tuaBinGio,
    pinMatTroi, chongChong, dieu, denOngSao, chauCay, binhTuoi, denGiaoThong, bienBao,
    // E. Tin học
    mayTinhBan, manHinh, thanMay, banPhim, chuotMayTinh, laptop, mayTinhBang, dienThoai, loaMayTinh, taiNghe, mayIn,
    usb, boPhatWifi, songWifi, thuMuc, tepTin, cuaSoTrinhDuyet, thanhTimKiem, conTroChuot, thuDienTu, oKhoa, oMatKhau, thanhTienTrinh, khoiLenh, chuongTrinhKhoi, trangTrinhChieu, hsNgoiMay,
    // F. Bối cảnh
    lopHoc, phongMayTinh, gocCongNghe, sanTruong, trongNha, duongPho, langQue, vuTru,
    phongHocOnha, thuVien, choNho, congVien, ngaTu, bepGiaDinh,
    // Đạo cụ tách lớp & tương tác (Giai đoạn 2)
    banHoc, gioTao,
    kit: {
      W: BASE_W,
      H: BASE_H,
      TAU,
      PI,
      PAL,
      INK,
      SHOT_PALETTES,
      PROP_ANCHORS,
      FONT_SERIF,
      FONT_SANS,
      ACTIONS,
      EXPRESSIONS,
      VIEWS,
      CATALOG,
      clamp,
      lerp,
      smoothstep,
      spring,
      cubicBezier,
      walkCycle,
      eventPulse,
      cutShot,
      localToWorldPt,
      worldToLocalPt,
      humanAnchors,
      getAnchor,
      withCamera,
      drawLayers,
      withScreenOverlay,
      rng,
      noise2D,
      solveIK,
      shadeHex,
      poly,
      shape,
      strokeLine,
      limb,
      oval,
      roundRect,
      groundShadow,
      drawText,
      drawSubtitle,
      wrapTextLines,
      withItemTransform,
      applyPaperGrain,
      getPaperGrain,
      getPaperPools,
      washBackdrop,
      drawWoodGrain,
      drawSoftCloud,
      drawBreeze,
      drawScallopedCrown,
      drawMissing,
    },
  };

  // Proxy catches any unknown item call and renders "Thiếu: <tên>" cleanly!
  const Items = new Proxy(RAW_ITEMS, {
    get(target, prop, receiver) {
      if (prop in target || typeof prop === "symbol") {
        return Reflect.get(target, prop, receiver);
      }
      return function missingItemWrapper(x = 0, y = 0, opts = {}) {
        drawMissing(String(prop), x, y, opts);
      };
    },
  });

  global.Items = Items;
})(typeof window !== "undefined" ? window : globalThis);
