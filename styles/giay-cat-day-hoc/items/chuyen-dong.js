/*
 * styles/giay-cat-day-hoc/items/chuyen-dong.js
 * Thư viện chuyển động & diễn xuất cho style `giay-cat-day-hoc`.
 * Nạp bằng thẻ <script> thường SAU item.js (và trước hoặc sau chuan.js). Tạo biến toàn cục `ChuyenDong`.
 *
 * Nguyên tắc:
 * - Tái dùng Items.kit (clamp, lerp, smoothstep, spring, cubicBezier, walkCycle, solveIK, rng, withCamera).
 *   KHÔNG viết trùng các hàm đã có.
 * - Mọi hàm thuần theo thời gian t (KHÔNG Math.random, KHÔNG Date, KHÔNG setTimeout).
 * - Tua tới bất kỳ giây nào đều cho ra đúng một hình giống hệt nhau.
 */
(function (global) {
  "use strict";

  if (!global.Items || !global.Items.kit) {
    throw new Error("Hãy nạp item.js trước chuyen-dong.js.");
  }

  const K = global.Items.kit;
  const PI = Math.PI;
  const TAU = K.TAU;
  const clamp = K.clamp;
  const lerp = K.lerp;
  const smoothstep = K.smoothstep;

  // --- HỖ TRỢ NỘI BỘ ---
  function normVec2(v, fallback = [0, 0]) {
    if (Array.isArray(v) && v.length >= 2) {
      return [Number(v[0]) || 0, Number(v[1]) || 0];
    }
    return [fallback[0], fallback[1]];
  }

  function dist2(a, b) {
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }

  function quadBezier(p0, p1, p2, u) {
    const t = clamp(u, 0, 1);
    const mt = 1 - t;
    return [
      mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
      mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
    ];
  }

  // Nội suy 2 điểm theo đường cong Bézier (tránh tay đi thẳng đơ & tạo cung bước chân)
  function diemCong(a, b, u, doCong = 0, huongLen = true) {
    const p0 = normVec2(a);
    const p2 = normVec2(b);
    const dx = p2[0] - p0[0];
    const dy = p2[1] - p0[1];
    const d = Math.hypot(dx, dy);
    if (d < 0.001 || Math.abs(doCong) < 0.001) {
      return [lerp(p0[0], p2[0], u), lerp(p0[1], p2[1], u)];
    }
    const mx = (p0[0] + p2[0]) * 0.5;
    const my = (p0[1] + p2[1]) * 0.5;
    // Vector pháp tuyến đơn vị, mặc định ưu tiên vồng lên trên (y âm)
    let nx = -dy / d;
    let ny = dx / d;
    if (huongLen && ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const ctrl = [mx + nx * doCong, my + ny * doCong];
    return quadBezier(p0, ctrl, p2, u);
  }

  // Giữ hướng gập khuỷu/gối ổn định khác 0 để IK không bao giờ gập ngược
  function chonHuongKhop(valA, valB, u, macDinh) {
    const a = typeof valA === "number" && valA !== 0 ? Math.sign(valA) : null;
    const b = typeof valB === "number" && valB !== 0 ? Math.sign(valB) : null;
    if (a !== null && b !== null) return u < 0.5 ? a : b;
    return a ?? b ?? macDinh;
  }

  // Giới hạn đích bàn tay không vươn quá sải tay nhân vật (tránh duỗi thẳng đơ)
  function kepTamVoi(pt, vai = [0, -48], maxLen = 54) {
    const dx = pt[0] - vai[0];
    const dy = pt[1] - vai[1];
    const d = Math.hypot(dx, dy);
    if (d <= maxLen || d < 0.001) return pt;
    return [vai[0] + (dx / d) * maxLen, vai[1] + (dy / d) * maxLen];
  }

  // Ước lượng độ lớn chuyển động giữa hai tư thế (để tự lấy đà / nhún)
  function doManhTuThe(a, b) {
    const dL = dist2(normVec2(a.lHand, [0, -89]), normVec2(b.lHand, [0, -89]));
    const dR = dist2(normVec2(a.rHand, [0, -89]), normVec2(b.rHand, [0, -89]));
    const dH = Math.abs((b.hipY ?? -96) - (a.hipY ?? -96)) * 1.4;
    const dT = Math.abs((b.torsoLean ?? 0) - (a.torsoLean ?? 0)) * 90;
    return Math.max(dL, dR, dH, dT);
  }

  function chepTuThe(p) {
    const out = {};
    for (const key of Object.keys(p || {})) {
      const v = p[key];
      out[key] = Array.isArray(v) ? v.slice() : v;
    }
    return out;
  }

  function easeTheoTen(k, ten = "muot") {
    const u = clamp(k, 0, 1);
    if (typeof ten === "function") return clamp(ten(u), 0, 1);
    switch (ten) {
      case "thang":
      case "tuyenTinh":
        return u;
      case "chamDau": // ease-in
        return u * u * (2.2 - 1.2 * u) * 0.5 + u * u * 0.5;
      case "chamCuoi": // ease-out cubic
        return 1 - Math.pow(1 - u, 3);
      case "nhanhGiua": // smootherstep C2
        return u * u * u * (u * (u * 6 - 15) + 10);
      case "muot":
      default:
        return smoothstep(0, 1, u);
    }
  }

  // --- 1. chuyenTuThe(tuTheA, tuTheB, k, opts) ---
  // Chuyển mượt giữa hai tư thế. Tay đi theo đường cong (KHÔNG đi thẳng),
  // khuỷu tay và đầu gối giữ hướng gập hợp lý, không gập ngược.
  function chuyenTuThe(tuTheA, tuTheB, k, opts = {}) {
    const A = tuTheA || {};
    const B = tuTheB || {};
    const u = opts.khongEase ? clamp(k, 0, 1) : easeTheoTen(k, opts.ease || "muot");
    const out = {};

    const numDefaults = {
      hipX: 0,
      hipY: -96,
      torsoLean: 0,
      headTilt: 0,
      headOffsetY: 0,
      showFootAngleL: 0,
      showFootAngleR: 0,
      scarfWave: 0,
      gazeShift: 0,
      eyeSparkle: 0,
      eyeOpen: 1,
    };
    for (const key of Object.keys(numDefaults)) {
      if (A[key] !== undefined || B[key] !== undefined) {
        out[key] = lerp(A[key] ?? numDefaults[key], B[key] ?? numDefaults[key], u);
      }
    }

    // Bảo lưu mọi thuộc tính số mở rộng khác mà A/B có
    for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
      if (key in out) continue;
      if (["lHand", "rHand", "lFoot", "rFoot", "elbowBendL", "elbowBendR", "kneeBend", "kneeBendL", "kneeBendR"].includes(key)) continue;
      if (typeof A[key] === "number" && typeof B[key] === "number") {
        out[key] = lerp(A[key], B[key], u);
      } else if (A[key] !== undefined || B[key] !== undefined) {
        out[key] = u < 0.5 ? (A[key] ?? B[key]) : (B[key] ?? A[key]);
      }
    }

    // Tay đi theo đường cong Bézier (tránh cắt thẳng qua ngực/mặt)
    if (A.lHand || B.lHand) {
      const aL = normVec2(A.lHand, [0, -89]);
      const bL = normVec2(B.lHand, [0, -89]);
      const dL = dist2(aL, bL);
      const congL = opts.doCongL ?? (opts.doCongTay !== undefined ? opts.doCongTay : clamp(dL * 0.26, 0, 22));
      out.lHand = diemCong(aL, bL, u, congL, opts.congLenL !== false);
      if (opts.kepTay) out.lHand = kepTamVoi(out.lHand, [out.hipX ?? 0, (out.hipY ?? -96) - 48], opts.tamVoi || 55);
    }
    if (A.rHand || B.rHand) {
      const aR = normVec2(A.rHand, [0, -89]);
      const bR = normVec2(B.rHand, [0, -89]);
      const dR = dist2(aR, bR);
      const congR = opts.doCongR ?? (opts.doCongTay !== undefined ? opts.doCongTay : clamp(dR * 0.26, 0, 22));
      out.rHand = diemCong(aR, bR, u, congR, opts.congLenR !== false);
      if (opts.kepTay) out.rHand = kepTamVoi(out.rHand, [out.hipX ?? 0, (out.hipY ?? -96) - 48], opts.tamVoi || 55);
    }

    // Chân nhấc nhẹ theo cung nếu bước chuyển vị trí ngang rõ rệt
    if (A.lFoot || B.lFoot) {
      const aF = normVec2(A.lFoot, [-4, -8]);
      const bF = normVec2(B.lFoot, [-4, -8]);
      const dF = Math.abs(bF[0] - aF[0]);
      const nangL = opts.nangChanL ?? (dF > 6 ? clamp(dF * 0.34, 0, 18) : 0);
      out.lFoot = diemCong(aF, bF, u, nangL, true);
    }
    if (A.rFoot || B.rFoot) {
      const aF = normVec2(A.rFoot, [4, -8]);
      const bF = normVec2(B.rFoot, [4, -8]);
      const dF = Math.abs(bF[0] - aF[0]);
      const nangR = opts.nangChanR ?? (dF > 6 ? clamp(dF * 0.34, 0, 18) : 0);
      out.rFoot = diemCong(aF, bF, u, nangR, true);
    }

    // Giữ hướng gập khuỷu và gối không đổi sang 0 hay lật ngược giữa chừng
    out.elbowBendL = chonHuongKhop(A.elbowBendL, B.elbowBendL, u, 1);
    out.elbowBendR = chonHuongKhop(A.elbowBendR, B.elbowBendR, u, 1);
    out.kneeBend = chonHuongKhop(A.kneeBend, B.kneeBend, u, -1);
    if (A.kneeBendL !== undefined || B.kneeBendL !== undefined) {
      out.kneeBendL = chonHuongKhop(A.kneeBendL, B.kneeBendL, u, out.kneeBend);
    }
    if (A.kneeBendR !== undefined || B.kneeBendR !== undefined) {
      out.kneeBendR = chonHuongKhop(A.kneeBendR, B.kneeBendR, u, out.kneeBend);
    }

    return out;
  }

  // --- 2. chuoiTuThe(danhSach, t, opts) ---
  // Nối mượt chuỗi các mốc [{ t, tuThe, ease?, layDa?, nhun?, doCongTay? }].
  // Tự lấy đà nhẹ trước động tác mạnh và nhún nhẹ khi dừng.
  function chuoiTuThe(danhSach, t, opts = {}) {
    if (!Array.isArray(danhSach) || danhSach.length === 0) return {};
    const keys = [...danhSach].sort((a, b) => a.t - b.t);
    const time = Number(t) || 0;

    if (time <= keys[0].t) return chepTuThe(keys[0].tuThe);
    const last = keys[keys.length - 1];
    if (time >= last.t) {
      const p = chepTuThe(last.tuThe);
      // Nhún nhẹ khi vừa dừng lại ở mốc cuối
      const prev = keys.length >= 2 ? keys[keys.length - 2] : null;
      const dt = time - last.t;
      const doNhun = last.nhun ?? (prev && doManhTuThe(prev.tuThe, last.tuThe) > 18 ? 1 : 0);
      if (doNhun > 0 && dt < 0.55) {
        const settle = Math.exp(-dt * 7.5) * Math.sin(dt * 16.5) * doNhun;
        p.hipY = (p.hipY ?? -96) + settle * 3.8;
        p.torsoLean = (p.torsoLean ?? 0) + settle * 0.028;
        p.headOffsetY = (p.headOffsetY ?? 0) + settle * 1.4;
      }
      return p;
    }

    // Tìm cặp mốc bao quanh t
    let idx = 0;
    for (let i = 0; i < keys.length - 1; i++) {
      if (time >= keys[i].t && time <= keys[i + 1].t) {
        idx = i;
        break;
      }
    }
    const k0 = keys[idx];
    const k1 = keys[idx + 1];
    const span = Math.max(0.001, k1.t - k0.t);
    const rawU = clamp((time - k0.t) / span, 0, 1);
    const amp = doManhTuThe(k0.tuThe, k1.tuThe);

    // Lấy đà nhẹ (anticipation) trước động tác mạnh: vận tốc ở rawU=0 vẫn bằng 0!
    const layDa = k1.layDa ?? (opts.tuLayDa !== false && amp > 24 && span >= 0.35 ? 0.14 : 0);
    let u = easeTheoTen(rawU, k1.ease || opts.ease || "nhanhGiua");
    let anticOffset = 0;
    if (layDa > 0) {
      const antiEnd = 0.24;
      if (rawU < antiEnd) {
        const w = rawU / antiEnd;
        anticOffset = -Math.sin(w * PI) * layDa * 0.55;
        u = 0;
      } else {
        u = easeTheoTen((rawU - antiEnd) / (1 - antiEnd), k1.ease || opts.ease || "nhanhGiua");
      }
    }

    const pose = chuyenTuThe(k0.tuThe, k1.tuThe, u, {
      khongEase: true,
      doCongTay: k1.doCongTay ?? opts.doCongTay,
      doCongL: k1.doCongL,
      doCongR: k1.doCongR,
      kepTay: opts.kepTay,
    });

    // Áp vector lấy đà mượt lên tay và thân
    if (anticOffset !== 0) {
      if (k0.tuThe.hipY !== undefined && k1.tuThe.hipY !== undefined) {
        pose.hipY = (pose.hipY ?? -96) + anticOffset * (k1.tuThe.hipY - k0.tuThe.hipY) * 0.5 - anticOffset * 6;
      }
      if (k0.tuThe.torsoLean !== undefined && k1.tuThe.torsoLean !== undefined) {
        pose.torsoLean = (pose.torsoLean ?? 0) + anticOffset * (k1.tuThe.torsoLean - k0.tuThe.torsoLean) * 0.9;
      }
      if (k0.tuThe.rHand && k1.tuThe.rHand && pose.rHand) {
        pose.rHand = [
          pose.rHand[0] + anticOffset * (k1.tuThe.rHand[0] - k0.tuThe.rHand[0]) * 0.65,
          pose.rHand[1] + anticOffset * (k1.tuThe.rHand[1] - k0.tuThe.rHand[1]) * 0.65,
        ];
      }
      if (k0.tuThe.lHand && k1.tuThe.lHand && pose.lHand) {
        pose.lHand = [
          pose.lHand[0] + anticOffset * (k1.tuThe.lHand[0] - k0.tuThe.lHand[0]) * 0.65,
          pose.lHand[1] + anticOffset * (k1.tuThe.lHand[1] - k0.tuThe.lHand[1]) * 0.65,
        ];
      }
    }

    // Nhún nhẹ tại mốc k0 vừa đi qua (nếu mốc k0 có động tác mạnh dừng lại ngắn)
    if (idx > 0 && time - k0.t < 0.35) {
      const prev = keys[idx - 1];
      const doNhun = k0.nhun ?? (doManhTuThe(prev.tuThe, k0.tuThe) > 22 && span >= 0.4 ? 0.65 : 0);
      if (doNhun > 0) {
        const dt = time - k0.t;
        const settle = Math.exp(-dt * 10) * Math.sin(dt * 18) * doNhun;
        pose.hipY = (pose.hipY ?? -96) + settle * 2.8;
        pose.headOffsetY = (pose.headOffsetY ?? 0) + settle * 1.1;
      }
    }

    return pose;
  }

  // --- 3. diBo(quangDuongHoacCauHinh, opts) ---
  // Tái dùng trực tiếp Items.kit.walkCycle để bàn chân chạm đất KHÔNG trượt.
  // Có hai cách gọi:
  //   a) diBo(walkDist, { s, run, strideLocal, heSoDi })
  //   b) diBo({ t, batDau, ketThuc, tocDo, tangToc, giamToc, s, run, strideLocal })
  //      -> Tự tính đường cong quãng đường bắt đầu đi và dừng lại từ từ (smoothstep velocity integral!).
  function tichPhanTocDoMuot(t, t0, t1, vMax, rIn, rOut) {
    if (t <= t0) return { dist: 0, speed: 0 };
    const total = Math.max(0.01, t1 - t0);
    const a = clamp(rIn, 0.001, total * 0.5);
    const b = clamp(rOut, 0.001, total * 0.5);
    const cruise = Math.max(0, total - a - b);
    // Tích phân của smoothstep(0,1,u) = u^3 - 0.5*u^4 => tại u=1 đúng 0.5*a*vMax!
    const distIn = (tau) => {
      const u = clamp(tau / a, 0, 1);
      return vMax * a * (u * u * u - 0.5 * u * u * u * u);
    };
    const distOut = (tau) => {
      const u = clamp(tau / b, 0, 1);
      // v(u) = vMax * (1 - smoothstep(u)) => integral = vMax*b*(u - u^3 + 0.5*u^4)
      return vMax * b * (u - u * u * u + 0.5 * u * u * u * u);
    };
    const fullIn = 0.5 * vMax * a;
    const fullCruise = vMax * cruise;
    const fullOut = 0.5 * vMax * b;
    const dt = t - t0;
    if (dt < a) {
      return { dist: distIn(dt), speed: vMax * smoothstep(0, a, dt) };
    }
    if (dt < a + cruise) {
      return { dist: fullIn + vMax * (dt - a), speed: vMax };
    }
    if (dt < total) {
      const tau = dt - a - cruise;
      return { dist: fullIn + fullCruise + distOut(tau), speed: vMax * (1 - smoothstep(0, b, tau)) };
    }
    return { dist: fullIn + fullCruise + fullOut, speed: 0 };
  }

  function diBo(quangDuongHoacCauHinh, opts = {}) {
    let walkDist = 0;
    let speed = 0;
    let cfg = opts;

    if (quangDuongHoacCauHinh && typeof quangDuongHoacCauHinh === "object") {
      cfg = quangDuongHoacCauHinh;
      const t = Number(cfg.t) || 0;
      const t0 = cfg.batDau ?? 0;
      const t1 = cfg.ketThuc ?? 100;
      const vMax = cfg.tocDo ?? 135;
      const res = tichPhanTocDoMuot(t, t0, t1, vMax, cfg.tangToc ?? 0.65, cfg.giamToc ?? 0.75);
      walkDist = (cfg.lechDau ?? 0) + res.dist;
      speed = res.speed;
    } else {
      walkDist = Number(quangDuongHoacCauHinh) || 0;
      speed = cfg.tocDo ?? 135;
    }

    const s = cfg.s ?? 1;
    const run = !!cfg.run;
    const strideLocal = cfg.strideLocal ?? (run ? 50 : 36);
    const vRef = Math.max(1, cfg.tocDo ?? 135);
    const heSoDi = cfg.heSoDi !== undefined ? clamp(cfg.heSoDi, 0, 1) : clamp(speed / vRef, 0, 1);

    const wc = K.walkCycle(walkDist, { s, run, strideLocal });
    // Khi gần dừng hẳn (heSoDi < 0.99), hòa về tư thế đứng thẳng tại vị trí chân đang tiếp đất (không trượt khi dừng)
    const poseDung = {
      hipX: 0,
      hipY: -96,
      torsoLean: 0.02,
      headTilt: 0,
      headOffsetY: 0,
      lFoot: [-4, -8],
      rFoot: [5, -8],
      showFootAngleL: 0,
      showFootAngleR: 0,
      lHand: [-2, -89],
      rHand: [3, -89],
      elbowBendL: 1,
      elbowBendR: 1,
      kneeBend: -1,
      scarfWave: 0,
    };
    const pose = heSoDi >= 0.995
      ? wc
      : chuyenTuThe(poseDung, wc, heSoDi, { khongEase: true, doCongTay: 0, nangChanL: 0, nangChanR: 0 });

    // Nếu đang dừng/bắt đầu, giữ chân tiếp đất ở góc 0
    return {
      walkDist,
      tocDo: speed,
      heSoDi,
      buocChan: wc.idx,
      frac: wc.frac,
      chanTru: wc.plantedFoot,
      pose,
    };
  }

  // --- 4. voiLay(ten, tuDau, denDau, t, moc) ---
  // Tay với tới -> chạm -> nắm -> nhấc đồ.
  // Đồ vật CHỈ rời mặt bàn sau khi tay đã chạm và nắm (t >= tNam), luôn duy nhất 1 món!
  function voiLay(ten, tuDau, denDau, t, moc = {}) {
    const tayNghi = normVec2(moc.tayNghi, [tuDau[0] + 40, tuDau[1] - 30]);
    const pTu = normVec2(tuDau);
    const pDen = normVec2(denDau ?? tuDau);
    const t0 = moc.tBatDau ?? 0;
    const tCham = moc.tCham ?? t0 + 0.55;
    const tNam = moc.tNam ?? tCham + 0.14;
    const tDen = moc.tDen ?? tNam + 0.65;
    const time = Number(t) || 0;
    const congVoi = moc.doCongVoi ?? 24;
    const congNang = moc.doCongNang ?? 34;
    const gocDau = moc.gocDau ?? 0;
    const gocCuoi = moc.gocCuoi ?? gocDau;

    if (time < t0) {
      return {
        ten,
        giaiDoan: "cho",
        viTriTay: tayNghi.slice(),
        viTriVat: pTu.slice(),
        gocVat: gocDau,
        doNam: 0,
        oTrongTay: false,
        datTrenBan: true,
      };
    }
    if (time < tCham) {
      const u = easeTheoTen((time - t0) / Math.max(0.001, tCham - t0), "nhanhGiua");
      const tay = diemCong(tayNghi, pTu, u, congVoi, true);
      return {
        ten,
        giaiDoan: "voi",
        viTriTay: tay,
        viTriVat: pTu.slice(),
        gocVat: gocDau,
        doNam: u * 0.25,
        oTrongTay: false,
        datTrenBan: true,
      };
    }
    if (time < tNam) {
      const u = smoothstep(tCham, tNam, time);
      return {
        ten,
        giaiDoan: "nam",
        viTriTay: pTu.slice(),
        viTriVat: pTu.slice(), // Vẫn dính chặt đúng vị trí mặt bàn!
        gocVat: gocDau,
        doNam: lerp(0.25, 1, u),
        oTrongTay: false,
        datTrenBan: true,
      };
    }
    if (time < tDen) {
      const u = easeTheoTen((time - tNam) / Math.max(0.001, tDen - tNam), "nhanhGiua");
      const pos = diemCong(pTu, pDen, u, congNang, true);
      return {
        ten,
        giaiDoan: "nang",
        viTriTay: pos.slice(),
        viTriVat: pos.slice(),
        gocVat: lerp(gocDau, gocCuoi, u),
        doNam: 1,
        oTrongTay: true,
        datTrenBan: false,
      };
    }
    return {
      ten,
      giaiDoan: "xong",
      viTriTay: pDen.slice(),
      viTriVat: pDen.slice(),
      gocVat: gocCuoi,
      doNam: 1,
      oTrongTay: true,
      datTrenBan: false,
    };
  }

  // --- 5a. datXuong(ten, tuDau, denDau, t, moc) ---
  // Đưa đồ từ tay xuống bàn, chạm -> nhả -> rút tay. Không bao giờ nhảy hay nhân đôi.
  function datXuong(ten, tuDau, denDau, t, moc = {}) {
    const pTu = normVec2(tuDau);
    const pDen = normVec2(denDau);
    const tayRut = normVec2(moc.tayRut, [pDen[0] + 18, pDen[1] - 28]);
    const t0 = moc.tBatDau ?? 0;
    const tDat = moc.tDat ?? t0 + 0.55;
    const tNha = moc.tNha ?? tDat + 0.14;
    const tXong = moc.tXong ?? tNha + 0.45;
    const time = Number(t) || 0;
    const congHa = moc.doCongHa ?? 28;
    const congRut = moc.doCongRut ?? 16;
    const gocDau = moc.gocDau ?? 0;
    const gocCuoi = moc.gocCuoi ?? gocDau;

    if (time < t0) {
      return {
        ten,
        giaiDoan: "giu",
        viTriTay: pTu.slice(),
        viTriVat: pTu.slice(),
        gocVat: gocDau,
        doNam: 1,
        oTrongTay: true,
        datTrenBan: false,
      };
    }
    if (time < tDat) {
      const u = easeTheoTen((time - t0) / Math.max(0.001, tDat - t0), "nhanhGiua");
      const pos = diemCong(pTu, pDen, u, congHa, true);
      return {
        ten,
        giaiDoan: "ha",
        viTriTay: pos.slice(),
        viTriVat: pos.slice(),
        gocVat: lerp(gocDau, gocCuoi, u),
        doNam: 1,
        oTrongTay: true,
        datTrenBan: false,
      };
    }
    if (time < tNha) {
      const u = smoothstep(tDat, tNha, time);
      return {
        ten,
        giaiDoan: "nha",
        viTriTay: pDen.slice(),
        viTriVat: pDen.slice(),
        gocVat: gocCuoi,
        doNam: lerp(1, 0.15, u),
        oTrongTay: false,
        datTrenBan: true,
      };
    }
    if (time < tXong) {
      const u = easeTheoTen((time - tNha) / Math.max(0.001, tXong - tNha), "muot");
      return {
        ten,
        giaiDoan: "rut",
        viTriTay: diemCong(pDen, tayRut, u, congRut, true),
        viTriVat: pDen.slice(),
        gocVat: gocCuoi,
        doNam: 0,
        oTrongTay: false,
        datTrenBan: true,
      };
    }
    return {
      ten,
      giaiDoan: "xong",
      viTriTay: tayRut.slice(),
      viTriVat: pDen.slice(),
      gocVat: gocCuoi,
      doNam: 0,
      oTrongTay: false,
      datTrenBan: true,
    };
  }

  // --- 5b. duaCho(ten, tuTay, denTay, t, moc) ---
  // Đưa đồ từ tay người này sang tay người khác:
  // người đưa vươn tới điểm trao -> người nhận vươn chạm -> giữ chung ngắn -> chuyển quyền -> rút tay.
  // Đồ vật ghim chặt vào điểm trao suốt lúc chuyển => 0px nhảy, chỉ có 1 món!
  function duaCho(ten, tuTay, denTay, t, moc = {}) {
    const pTu = normVec2(tuTay);
    const pDen = normVec2(denTay);
    const diemTrao = normVec2(moc.diemTrao, [(pTu[0] + pDen[0]) * 0.5, (pTu[1] + pDen[1]) * 0.5 - 6]);
    const nghiDua = normVec2(moc.nghiDua, [pTu[0] - 12, pTu[1] + 24]);
    const nghiNhan = normVec2(moc.nghiNhan, [pDen[0] + 10, pDen[1] + 26]);
    const t0 = moc.tBatDau ?? 0;
    const tCham = moc.tCham ?? t0 + 0.65;
    const tChuyen = moc.tChuyen ?? tCham + 0.22;
    const tXong = moc.tXong ?? tChuyen + 0.65;
    const time = Number(t) || 0;
    const gocDau = moc.gocDau ?? -0.25;
    const gocTrao = moc.gocTrao ?? 0;
    const gocCuoi = moc.gocCuoi ?? 0.2;

    if (time < t0) {
      return {
        ten,
        giaiDoan: "cho",
        tayNguoiDua: pTu.slice(),
        tayNguoiNhan: nghiNhan.slice(),
        viTriVat: pTu.slice(),
        gocVat: gocDau,
        chuSoHuu: "nguoiDua",
        nhinVao: pTu.slice(),
      };
    }
    if (time < tCham) {
      const uA = easeTheoTen((time - t0) / Math.max(0.001, tCham - t0), "nhanhGiua");
      // Người nhận phản ứng trễ hơn một nhịp 0.14s (quy tắc diễn xuất!)
      const tre = Math.min(0.18, (tCham - t0) * 0.24);
      const uB = easeTheoTen((time - (t0 + tre)) / Math.max(0.001, tCham - (t0 + tre)), "nhanhGiua");
      const tayA = diemCong(pTu, diemTrao, uA, 22, true);
      const tayB = diemCong(nghiNhan, diemTrao, uB, 18, true);
      return {
        ten,
        giaiDoan: "tienLai",
        tayNguoiDua: tayA,
        tayNguoiNhan: tayB,
        viTriVat: tayA.slice(),
        gocVat: lerp(gocDau, gocTrao, uA),
        chuSoHuu: "nguoiDua",
        nhinVao: tayA.slice(),
      };
    }
    if (time < tChuyen) {
      return {
        ten,
        giaiDoan: "cungGiu",
        tayNguoiDua: diemTrao.slice(),
        tayNguoiNhan: diemTrao.slice(),
        viTriVat: diemTrao.slice(),
        gocVat: gocTrao,
        chuSoHuu: "cungGiu",
        nhinVao: diemTrao.slice(),
      };
    }
    if (time < tXong) {
      const uB = easeTheoTen((time - tChuyen) / Math.max(0.001, tXong - tChuyen), "nhanhGiua");
      const uA = easeTheoTen((time - (tChuyen + 0.08)) / Math.max(0.001, tXong - (tChuyen + 0.08)), "muot");
      const tayB = diemCong(diemTrao, pDen, uB, 18, true);
      const tayA = diemCong(diemTrao, nghiDua, uA, 14, false);
      return {
        ten,
        giaiDoan: "rutVe",
        tayNguoiDua: tayA,
        tayNguoiNhan: tayB,
        viTriVat: tayB.slice(),
        gocVat: lerp(gocTrao, gocCuoi, uB),
        chuSoHuu: "nguoiNhan",
        nhinVao: tayB.slice(),
      };
    }
    return {
      ten,
      giaiDoan: "xong",
      tayNguoiDua: nghiDua.slice(),
      tayNguoiNhan: pDen.slice(),
      viTriVat: pDen.slice(),
      gocVat: gocCuoi,
      chuSoHuu: "nguoiNhan",
      nhinVao: pDen.slice(),
    };
  }

  // --- 6. roiNay(ten, tuDau, matDat, t, opts) ---
  // Bảng thế nằm mặc định theo tên món:
  //   "tron": lăn tự do
  //   "dai" : nằm ngang (lệch < 2° khi dừng, không lún)
  //   "hop" : nằm bằng đáy (0° khi dừng, không lún)
  const THE_NAM_THEO_TEN = {
    // Vật tròn / lăn tự do
    tao: "tron", bong: "tron", honDa: "tron", xucXac: "tron", cam: "tron", quaBong: "tron",
    // Vật dài nằm ngang
    butChi: "dai", thuocKe: "dai", keo: "dai", keoCat: "dai", tuaVit: "dai", coLe: "dai",
    queGo: "dai", thanhLapGhep: "dai", queTinh: "dai",
    // Vật hộp / đứng có đáy bằng
    hopBut: "hop", hopButMau: "hop", gioTao: "hop", capSach: "hop", voGhi: "hop", voDongBia: "hop",
    giayMau: "hop", laptop: "hop", binhNuoc: "hop", hoDan: "hop", chauCay: "hop", denHoc: "hop",
    banhFlan: "hop", manhGiayNho: "hop", banDoCongVien: "hop", hopQua: "hop", pin: "hop",
    tien: "hop", mayTinh: "hop", dienThoai: "hop", mayTinhBan: "hop", manHinh: "hop",
    thanMay: "hop", banPhim: "hop", mayIn: "hop", loa: "hop", loaMayTinh: "hop",
    taiNghe: "hop", usb: "hop", sach: "hop", banh: "hop", mayThuThanh: "hop",
    mayThuHinh: "hop", tuLanh: "hop", noiComDien: "hop", mayGiat: "hop",
  };

  function suyTheNam(ten, override) {
    if (override === "tron" || override === "dai" || override === "hop") return override;
    if (ten && THE_NAM_THEO_TEN[ten]) return THE_NAM_THEO_TEN[ten];
    return null; // Món lạ giữ cách cũ (lăn tự do)
  }

  // Tính góc nằm gần nhất sao cho khi dừng: vật "dai" nằm ngang, vật "hop" nằm bằng đáy.
  // Lưu ý: đạo cụ trong chuan.js có gốc (0, 0) ở MÉP ĐÁY, nên nếu không phải diemGoc="tam"
  // và không biết kích thước tiLe để bù nâng y, ta chốt về bội số 2π (0°) để không lún đất!
  function chonGocNam(rotRaw, theNam, opts = {}) {
    if (theNam === "hop") {
      return Math.round(rotRaw / TAU) * TAU;
    }
    if (theNam === "dai") {
      // Vật gốc ở tâm (diemGoc="tam") lật 180° vẫn nằm ngang đẹp.
      // Vật gốc ở đáy (chuan.js: butChi, thuocKe, keo) mặc định chốt về 0° (mod 360°)
      // để chữ/vạch chia luôn xuôi chiều và mép đáy sát đất 0px lún (trừ khi bật choPhepLat).
      const choPhepLat = opts.choPhepLat ?? (opts.diemGoc === "tam");
      return choPhepLat ? Math.round(rotRaw / PI) * PI : Math.round(rotRaw / TAU) * TAU;
    }
    return rotRaw;
  }

  // Tính khoảng bù nâng y (px) để điểm thấp nhất của hình chữ nhật (w × h) không lún dưới mặt đất
  function tinhBuDay(rot, wPx, hPx, diemGoc = "day") {
    if (!(wPx > 0) || !(hPx > 0)) return 0;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    const hw = wPx * 0.5;
    const yTop = diemGoc === "tam" ? -hPx * 0.5 : -hPx;
    const yBot = diemGoc === "tam" ? hPx * 0.5 : 0;
    const corners = [
      [-hw, yTop], [hw, yTop], [hw, yBot], [-hw, yBot],
    ];
    let maxY = diemGoc === "tam" ? hPx * 0.5 : 0;
    if (diemGoc === "tam") {
      let lowest = -Infinity;
      for (const [cx, cy] of corners) {
        const wy = cx * sn + cy * cs;
        if (wy > lowest) lowest = wy;
      }
      return Math.max(0, lowest);
    }
    for (const [cx, cy] of corners) {
      const wy = cx * sn + cy * cs;
      if (wy > maxY) maxY = wy;
    }
    return Math.max(0, maxY);
  }

  // Rơi theo trọng lực, nảy giảm dần rồi lăn trên mặt đất; khi dừng tự về thế nằm mượt, không giật, không lún!
  function roiNay(ten, tuDau, matDat, t, opts = {}) {
    const p0 = normVec2(tuDau);
    const groundY = Number(matDat) || 0;
    const t0 = opts.tBatDau ?? 0;
    const g = Math.max(100, opts.trongLuc ?? 1180);
    const e = clamp(opts.heSoNay ?? 0.44, 0.05, 0.85);
    const maSat = Math.max(40, opts.maSatLan ?? 280);
    const r = Math.max(1, opts.banKinh ?? 8);
    const maxNay = opts.soLanNayToiDa ?? 3;
    const rot0 = opts.gocDau ?? -0.25;
    const vxAirDamp = clamp(opts.giamVxKhiNay ?? 0.80, 0.3, 1.0);
    const time = Number(t) || 0;
    const theNam = suyTheNam(ten, opts.theNam);
    const chuanMap = global.Chuan && (global.Chuan.ITEMS || global.Chuan.danhSach);
    const spec = (chuanMap && chuanMap[ten]) || null;
    const tiLe = typeof opts.tiLe === "number" ? opts.tiLe : null;
    const wPx = opts.rongPx ?? (spec && tiLe ? spec.rong * tiLe : 0);
    const hPx = opts.caoPx ?? (spec && tiLe ? spec.cao * tiLe : 0);
    const diemGoc = opts.diemGoc || "day";
    const coTheBuDay = wPx > 0 && hPx > 0 && opts.buDay !== false;

    const apBuDay = (rawY, rot, onGround = false) => {
      if (!coTheBuDay) return rawY;
      const bu = tinhBuDay(rot, wPx, hPx, diemGoc);
      if (onGround) return groundY - bu;
      return Math.min(rawY, groundY - bu);
    };

    // Tính trước nghiệm quỹ đạo cho một vx bất kỳ (dễ khớp denDung chính xác!)
    function moPhong(vx0, vy0) {
      let x = p0[0];
      let y = Math.min(p0[1], groundY);
      let vx = vx0;
      let vy = vy0;
      let dtLeft = Math.max(0, time - t0);
      let bounces = 0;
      let airDist = 0;
      let rollDist = 0;

      // Khi đang ở trên không hoặc nảy
      while (dtLeft > 0) {
        const h = Math.max(0, groundY - y);
        const disc = Math.max(0, vy * vy + 2 * g * h);
        const tHit = (-vy + Math.sqrt(disc)) / g;

        if (dtLeft < tHit) {
          x += vx * dtLeft;
          y += vy * dtLeft + 0.5 * g * dtLeft * dtLeft;
          airDist += vx * dtLeft;
          const vAir = Math.hypot(vx, vy + g * dtLeft);
          const rot = rot0 + airDist * (opts.heSoXoayBay ?? 0.012) * Math.sign(vx0 || 1);
          return {
            ten, theNam, x, y: apBuDay(y, rot, false),
            rot,
            gocDung: rot,
            daNamPhang: false,
            lechDay: coTheBuDay ? tinhBuDay(rot, wPx, hPx, diemGoc) : 0,
            dangBay: true,
            dangLan: false,
            daDung: false,
            soLanNay: bounces,
            quangDuongLan: 0,
            doNen: 0,
            vanToc: vAir,
          };
        }

        x += vx * tHit;
        airDist += vx * tHit;
        y = groundY;
        dtLeft -= tHit;
        const vyHit = vy + g * tHit;
        bounces += 1;

        if (bounces > maxNay || Math.abs(vyHit) * e < 75) {
          // Chuyển sang lăn / ổn định trên mặt đất với giảm tốc đều maSat
          const dir = vx >= 0 ? 1 : -1;
          const vRoll0 = Math.abs(vx);
          const tStop = vRoll0 / maSat;
          const dRoll = Math.min(dtLeft, tStop);
          const s = dir * (vRoll0 * dRoll - 0.5 * maSat * dRoll * dRoll);
          rollDist = s;
          x += s;

          const rotBayCuoi = rot0 + airDist * (opts.heSoXoayBay ?? 0.012) * Math.sign(vx0 || 1);
          const sFinal = dir * (vRoll0 * vRoll0) / (2 * maSat);
          const rotFree = rotBayCuoi + rollDist / r;
          const rotFreeEnd = rotBayCuoi + sFinal / r;
          let rot = rotFree;
          let gocDung = rotFreeEnd;
          let daDung = dtLeft >= tStop;
          let daNamPhang = false;

          if (theNam === "dai" || theNam === "hop") {
            // Vật dài/hộp không lăn tròn như bóng: từ lúc chạm đất cuối, trượt & hạ phẳng mượt về góc nằm gần nhất!
            const tSettleMin = opts.thoiGianNam ?? 0.32;
            const rawDelta = Math.abs(chonGocNam(rotBayCuoi, theNam, opts) - rotBayCuoi);
            const tRotEnd = Math.max(Math.min(tStop, 0.65), tSettleMin, rawDelta / 5.2);
            gocDung = chonGocNam(rotBayCuoi, theNam, opts);
            const uSettle = smoothstep(0, tRotEnd, dtLeft);
            rot = lerp(rotBayCuoi, gocDung, uSettle);
            daDung = dtLeft >= Math.max(tStop, tRotEnd);
            daNamPhang = dtLeft >= tRotEnd;
            if (daNamPhang) rot = gocDung; // Khóa chính xác 0.00° khi đã nằm phẳng!
          }

          const squashT = Math.min(dtLeft, 0.14);
          const doNen = daDung ? 0 : Math.sin((squashT / 0.14) * PI) * 0.08;
          const lechDay = coTheBuDay ? tinhBuDay(rot, wPx, hPx, diemGoc) : 0;
          return {
            ten, theNam, x, y: groundY - lechDay,
            rot,
            gocDung,
            daNamPhang,
            lechDay,
            dangBay: false,
            dangLan: !daDung,
            daDung,
            soLanNay: bounces,
            quangDuongLan: rollDist,
            doNen,
            vanToc: dtLeft >= tStop ? 0 : Math.max(0, vRoll0 - maSat * dRoll),
          };
        }

        // Bật nảy tiếp theo
        vy = -Math.abs(vyHit) * e;
        vx *= vxAirDamp;
      }

      const rotFinal = (theNam === "dai" || theNam === "hop") ? chonGocNam(rot0, theNam, opts) : rot0;
      const lechDay = coTheBuDay ? tinhBuDay(rotFinal, wPx, hPx, diemGoc) : 0;
      return {
        ten, theNam, x, y: Math.min(y, groundY) - lechDay,
        rot: rotFinal,
        gocDung: rotFinal,
        daNamPhang: theNam === "dai" || theNam === "hop",
        lechDay,
        dangBay: false,
        dangLan: false,
        daDung: true,
        soLanNay: bounces,
        quangDuongLan: 0,
        doNen: 0,
        vanToc: 0,
      };
    }

    // Nếu người dùng truyền `denDung`, giải chính xác bằng chia đôi để dừng ĐÚNG vị trí mong muốn
    let vxInit = opts.vx ?? 150;
    const vyInit = opts.vy ?? -120;
    if (typeof opts.denDung === "number") {
      const farX = (v) => {
        let x = p0[0], y = Math.min(p0[1], groundY), vx = v, vy = vyInit;
        let b = 0;
        for (;;) {
          const disc = Math.max(0, vy * vy + 2 * g * Math.max(0, groundY - y));
          const tHit = (-vy + Math.sqrt(disc)) / g;
          x += vx * tHit;
          y = groundY;
          const vyHit = vy + g * tHit;
          b++;
          if (b > maxNay || Math.abs(vyHit) * e < 75) {
            return x + Math.sign(vx) * (vx * vx) / (2 * maSat);
          }
          vy = -Math.abs(vyHit) * e;
          vx *= vxAirDamp;
        }
      };
      const dir = opts.denDung >= p0[0] ? 1 : -1;
      let lo = 0, hi = 900;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) * 0.5;
        if (Math.abs(farX(dir * mid) - p0[0]) < Math.abs(opts.denDung - p0[0])) lo = mid;
        else hi = mid;
      }
      vxInit = dir * (lo + hi) * 0.5;
    }

    if (time <= t0) {
      return {
        ten, theNam, x: p0[0], y: p0[1], rot: rot0,
        gocDung: rot0, daNamPhang: false, lechDay: 0,
        dangBay: false, dangLan: false, daDung: false,
        soLanNay: 0, quangDuongLan: 0, doNen: 0, vanToc: 0,
      };
    }

    return moPhong(vxInit, vyInit);
  }

  // --- 7. songDong(t, hatGiong, opts) ---
  // Thở, chớp mắt, tóc và khăn đung đưa. Mỗi nhân vật lệch nhịp nhau theo `hatGiong`.
  function songDong(t, hatGiong = 1, opts = {}) {
    const r = K.rng(hatGiong);
    const phase = r() * TAU;
    const breathPeriod = 2.9 + r() * 0.9;
    const blinkPeriod = 3.1 + r() * 1.4;
    const blinkOff = r() * blinkPeriod;
    const swayPhase = r() * TAU;
    const time = Number(t) || 0;
    const cuongDo = opts.cuongDo ?? 1;
    const gio = opts.gio ?? 0;

    const tho = Math.sin((time * TAU) / breathPeriod + phase) * cuongDo;
    const bPhase = ((time + blinkOff) % blinkPeriod + blinkPeriod) % blinkPeriod;
    const eyeOpen = 1 - 0.93 * smoothstep(0.13, 0.02, Math.abs(bPhase - (blinkPeriod - 0.36)));

    return {
      tho,
      dauNhun: tho * 0.95,
      tayTho: tho * 1.25,
      dauNghieng: Math.sin(time * (1.1 + r() * 0.3) + swayPhase) * 0.018 * cuongDo,
      tocDuoi: Math.sin(time * 3.1 + swayPhase) * (2.2 + gio * 4.5) * cuongDo,
      khanBay: Math.sin(time * 5.2 + phase) * (2.6 + gio * 7.5) * cuongDo + gio * 5.0,
      chopMat: eyeOpen < 0.35,
      eyeOpen,
    };
  }

  // --- 8. nhinTheo(vat, viTriDau, t, opts) ---
  // Mắt nhìn trước, đầu quay theo sau một nhịp (`treDau`, mặc định 0.16s).
  function nhinTheo(vat, viTriDau, t, opts = {}) {
    const time = Number(t) || 0;
    const treDau = opts.treDau ?? 0.16;
    const headPos = normVec2(viTriDau, [0, 0]);
    const evalVat = (tau) => {
      if (typeof vat === "function") return normVec2(vat(tau), headPos);
      return normVec2(vat, headPos);
    };
    const pMat = evalVat(time);
    const pDau = evalVat(Math.max(0, time - treDau));

    const dxM = pMat[0] - headPos[0];
    const dyM = pMat[1] - headPos[1];
    const lenM = Math.hypot(dxM, dyM) || 1;
    const heSo = clamp(opts.heSo ?? 1, 0, 1);

    const dxD = pDau[0] - headPos[0];
    const dyD = pDau[1] - headPos[1];
    const nghieng = clamp(Math.atan2(dyD, Math.abs(dxD) + 60) * 0.48, -0.34, 0.28) * heSo;

    return {
      lookAtWorld: pMat,
      headLookWorld: pDau,
      gazeX: clamp((dxM / lenM) * (opts.bienDoMatX ?? 16), -18, 18) * heSo,
      gazeY: clamp((dyM / lenM) * (opts.bienDoMatY ?? 12), -14, 14) * heSo,
      headTilt: nghieng,
      autoHeadTrack: false, // Đã tính riêng độ trễ của đầu rồi!
    };
  }

  // --- 9. mayQuay(moc, t, opts) ---
  // Đẩy gần, lùi xa, lia theo vật. Lớp xa trôi chậm hơn lớp gần.
  // Tự kẹp biên (clamp) để KHÔNG hở mép nền ở cả 16:9 (1200x675) lẫn 9:16 (675x1200).
  function mayQuay(moc, t, opts = {}) {
    const W = opts.W ?? 1200;
    const H = opts.H ?? 675;
    const duX = opts.overdrawX ?? opts.overdraw ?? 340;
    const duY = opts.overdrawY ?? opts.overdraw ?? 120;
    const time = Number(t) || 0;
    const keys = Array.isArray(moc) && moc.length ? [...moc].sort((a, b) => a.t - b.t) : [{ t: 0, x: 0, y: 0, zoom: 1 }];

    let x = 0, y = 0, zoom = 1;
    if (time <= keys[0].t) {
      x = keys[0].x ?? 0; y = keys[0].y ?? 0; zoom = keys[0].zoom ?? 1;
    } else if (time >= keys[keys.length - 1].t) {
      const k = keys[keys.length - 1];
      x = k.x ?? 0; y = k.y ?? 0; zoom = k.zoom ?? 1;
    } else {
      for (let i = 0; i < keys.length - 1; i++) {
        const a = keys[i], b = keys[i + 1];
        if (time >= a.t && time <= b.t) {
          const u = easeTheoTen((time - a.t) / Math.max(0.001, b.t - a.t), b.ease || "nhanhGiua");
          x = lerp(a.x ?? 0, b.x ?? 0, u);
          y = lerp(a.y ?? 0, b.y ?? 0, u);
          zoom = lerp(a.zoom ?? 1, b.zoom ?? 1, u);
          break;
        }
      }
    }

    // Lia thêm theo vật thể động (nếu truyền hàm theoVat(t) -> [wx, wy])
    if (typeof opts.theoVat === "function") {
      const target = normVec2(opts.theoVat(time), [W * 0.5, H * 0.5]);
      const lech = normVec2(opts.lechTheo, [0, 0]);
      const w = clamp(opts.heSoTheo ?? 0.65, 0, 1);
      x += (target[0] + lech[0] - W * 0.5) * w;
      y += (target[1] + lech[1] - H * 0.5) * w;
    }

    // Rung nhẹ có tắt dần (ví dụ đúng khoảnh khắc vấp đá hoặc hộp bút chạm đất!)
    if (opts.rung) {
      const dt = time - (opts.rung.t ?? 0);
      const dai = opts.rung.dai ?? 0.28;
      if (dt >= 0 && dt < dai) {
        const mag = (opts.rung.bienDo ?? 7) * Math.exp(-dt * 11);
        x += Math.sin(dt * 58) * mag;
        y += Math.cos(dt * 47) * mag * 0.7;
      }
    }

    const camZoom = Math.max(1.0, zoom); // Không thu nhỏ hơn 1.0 để tránh hở biên khung!
    const pivotX = opts.pivotX ?? W * 0.5;
    const pivotY = opts.pivotY ?? H * 0.5;

    // Tính vị trí cam đã kẹp biên an toàn theo từng lớp parallax
    function kepLop(p = 1, zp = 1) {
      const ez = lerp(1, camZoom, zp);
      const maxX = Math.max(0, duX + (W * (ez - 1)) * 0.5 / ez);
      const maxY = Math.max(0, duY + (H * (ez - 1)) * 0.5 / ez);
      return {
        x: clamp(x * p, -maxX, maxX),
        y: clamp(y * p, -maxY, maxY),
        zoom: ez,
        pivotX,
        pivotY,
      };
    }

    function veLop(ctx, layers, heSo = {}) {
      const m = {
        far: heSo.far ?? 0.14,
        mid: heSo.mid ?? 0.44,
        main: heSo.main ?? 1.0,
        front: heSo.front ?? 1.38,
      };
      const zpMap = { far: 0.26, mid: 0.54, main: 1.0, front: 1.15 };
      for (const key of ["far", "mid", "main", "front"]) {
        const fn = layers && layers[key];
        if (typeof fn !== "function") continue;
        const cLop = kepLop(m[key], zpMap[key]);
        ctx.save();
        ctx.translate(pivotX - cLop.x, pivotY - cLop.y);
        ctx.scale(cLop.zoom, cLop.zoom);
        ctx.translate(-pivotX, -pivotY);
        fn(ctx, cLop, key);
        ctx.restore();
      }
    }

    return { x, y, zoom: camZoom, pivotX, pivotY, W, H, kepLop, veLop };
  }

  // --- 10. ĐỘNG TÁC TRỌN GÓI (chân trụ khóa đất 0 trượt, mọi s & 2 hướng trái/phải!) ---
  function giaiHuong(opts = {}) {
    const flip = opts.flip === true || opts.huong === "trai" || opts.huong === -1;
    return { flip, dir: flip ? -1 : 1 };
  }

  // Hạ hông tối thiểu đủ để cả bàn chân trụ không bị hụt tầm với chân (legLen = 44 + 44 = 88)
  function haHongChoChanTru(pose, hipX, footX, hipMaxReach = 85.8) {
    const dxL = footX[0] - (hipX - 2);
    const dxR = footX[1] - (hipX + 2);
    const lim = (dx) => {
      const rem = hipMaxReach * hipMaxReach - dx * dx;
      return rem > 16 ? -8 - Math.sqrt(rem) : -38;
    };
    const safeY = Math.max(lim(dxL), lim(dxR));
    pose.hipY = Math.max(pose.hipY ?? -96, safeY);
    return pose;
  }

  // Biểu diễn vị trí bàn chân & thân theo đơn vị thế giới (trục forward từ 0), đảm bảo chân trụ 0 trượt!
  function taoPoseTuTheGioi(bodyW, lW, rW, lY, rY, s, basePose) {
    const sc = Math.max(0.01, Math.abs(s));
    const p = chepTuThe(basePose);
    const lFx = (lW - bodyW) / sc;
    const rFx = (rW - bodyW) / sc;
    p.lFoot = [lFx, lY];
    p.rFoot = [rFx, rY];
    return haHongChoChanTru(p, p.hipX ?? 0, [lFx, rFx]);
  }

  // Lấy vị trí hai chân theo đơn vị forward (trước bước) từ kết quả walkCycle
  function chanTuWalkCycle(wc, walkDist, s) {
    const sc = Math.max(0.01, Math.abs(s));
    return {
      lW: walkDist + wc.lFoot[0] * sc,
      rW: walkDist + wc.rFoot[0] * sc,
      lY: wc.lFoot[1],
      rY: wc.rFoot[1],
    };
  }

  // 10a. vapGuong(t, opts): đang đi -> mũi chân khựng -> thân lao tới, tay vung ra -> 1-2 bước vội -> đứng vững.
  // Vào hàm KHỚP 100% dáng đi của diBo! Trả về tVap để đồ rơi đúng lúc.
  function vapGuong(t, opts = {}) {
    const s = Math.max(0.1, opts.s ?? 1);
    const { flip, dir } = giaiHuong(opts);
    const t0 = opts.tBatDau ?? 0;
    const tocDo = opts.tocDo ?? 135;
    const strideLocal = opts.strideLocal ?? 36;
    const S = strideLocal * s;
    const soBuocVao = opts.soBuocVao ?? 2;
    // Chọn tVap đúng lúc chân vung vừa quét ngang tới trước (frac ≈ 0.34) chạm hòn đá!
    const distAtVap = typeof opts.tVap === "number"
      ? Math.max(0, (opts.tVap - t0) * tocDo)
      : (soBuocVao + 0.34) * S;
    const tVap = typeof opts.tVap === "number" ? opts.tVap : t0 + distAtVap / Math.max(1, tocDo);
    const tKhung = tVap + 0.16;
    const tLao = tKhung + 0.24;
    const tBuoc1 = tLao + 0.26;
    const tBuoc2 = tBuoc1 + 0.28;
    const tVung = tBuoc2 + 0.34;
    const tXong = tVung + 0.30;
    const time = Number(t) || 0;

    // 1. Pha đi vào: khớp 100% diBo
    if (time <= tVap) {
      const dist = Math.max(0, (time - t0) * tocDo);
      const di = diBo(dist, { s, strideLocal, tocDo });
      return {
        pose: di.pose,
        dichX: dir * dist,
        quangDuong: dist,
        tocDo: di.tocDo,
        flip,
        giaiDoan: "di",
        chanTru: di.chanTru,
        tBatDau: t0, tVap, tKhung, tLao, tBuoc1, tBuoc2, tVung, tXong,
      };
    }

    // Chụp chính xác trạng thái tại thời điểm tVap để đảm bảo 0px nhảy!
    const diAtVap = diBo(distAtVap, { s, strideLocal, tocDo });
    const wcV = diAtVap.pose;
    const feetV = chanTuWalkCycle(wcV, distAtVap, s);
    // Chân đang trụ ở tVap vs chân vung bị vấp đá
    const plantedIsR = diAtVap.chanTru === "r";
    const pFootW = plantedIsR ? feetV.rW : feetV.lW;
    const sFootW = plantedIsR ? feetV.lW : feetV.rW;
    const sFootY0 = plantedIsR ? feetV.lY : feetV.rY;

    // Mốc vị trí các chân & thân sau khi vấp (đều tính theo s để đúng mọi cỡ nhân vật!)
    const stoneFootW = Math.max(sFootW, pFootW + 2 * s); // mũi chân khựng sát đá
    const catch1W = stoneFootW + 38 * s;   // bước vội 1 đỡ thân mạnh & rõ dáng
    const catch2W = catch1W + 18 * s;      // bước vội 2 về đứng vững
    const bodyKhung = distAtVap + 6 * s;
    const bodyLao = pFootW + 24 * s;
    const bodyBuoc1 = pFootW + 32 * s;
    const bodyBuoc2 = catch1W + 8 * s;
    const bodyDung = catch1W + 8 * s;

    let bodyW = distAtVap, lW = feetV.lW, rW = feetV.rW, lY = feetV.lY, rY = feetV.rY;
    let lAng = wcV.showFootAngleL || 0, rAng = wcV.showFootAngleR || 0;
    let giaiDoan = "khung";
    let chanTru = plantedIsR ? "r" : "l";
    let hipY = wcV.hipY, torsoLean = wcV.torsoLean, headTilt = wcV.headTilt, headOffsetY = wcV.headOffsetY || 0;
    let lHand = wcV.lHand.slice(), rHand = wcV.rHand.slice();
    let scarfWave = wcV.scarfWave || 0;

    if (time <= tKhung) {
      // 2. Mũi chân vấp khựng trên đá; chân trụ giữ nguyên 100%
      giaiDoan = "khung";
      const u = easeTheoTen((time - tVap) / Math.max(0.001, tKhung - tVap), "chamCuoi");
      bodyW = lerp(distAtVap, bodyKhung, u);
      const swW = lerp(sFootW, stoneFootW, u);
      const swY = lerp(sFootY0, -10, u);
      if (plantedIsR) { rW = pFootW; rY = -8; rAng = 0; lW = swW; lY = swY; lAng = lerp(wcV.showFootAngleL, 0.34, u); }
      else { lW = pFootW; lY = -8; lAng = 0; rW = swW; rY = swY; rAng = lerp(wcV.showFootAngleR, 0.34, u); }
      hipY = lerp(wcV.hipY, -87, u);
      torsoLean = lerp(wcV.torsoLean, 0.28, u);
      headTilt = lerp(wcV.headTilt, 0.14, u);
      lHand = diemCong(wcV.lHand, [26, -110], u, 14, true);
      rHand = diemCong(wcV.rHand, [32, -104], u, 16, true);
      scarfWave = lerp(wcV.scarfWave || 0, 14, u);
    } else if (time <= tLao) {
      // 3. Thân lao tới, tay vung ra phía trước giữ thăng bằng; chân trụ vẫn KHÓA tại pFootW
      giaiDoan = "lao";
      const u = easeTheoTen((time - tKhung) / Math.max(0.001, tLao - tKhung), "nhanhGiua");
      bodyW = lerp(bodyKhung, bodyLao, u);
      const swW = lerp(stoneFootW, pFootW + 14 * s, u);
      const swY = -10 - Math.sin(u * PI) * 18;
      if (plantedIsR) { rW = pFootW; rY = -8; rAng = 0; lW = swW; lY = swY; lAng = lerp(0.34, -0.22, u); }
      else { lW = pFootW; lY = -8; lAng = 0; rW = swW; rY = swY; rAng = lerp(0.34, -0.22, u); }
      hipY = lerp(-87, -86, u);
      torsoLean = lerp(0.28, 0.72, u);
      headTilt = lerp(0.14, -0.22, u);
      lHand = diemCong([26, -110], [74, -104], u, 14, true);
      rHand = diemCong([32, -104], [84, -118], u, 16, true);
      scarfWave = lerp(14, 22, u);
    } else if (time <= tBuoc1) {
      // 4a. Bước vội 1: chân vừa vấp đáp mạnh phía trước tại catch1W (chân trụ vẫn khóa ở pFootW!)
      giaiDoan = "buocVoi1";
      const u = easeTheoTen((time - tLao) / Math.max(0.001, tBuoc1 - tLao), "chamCuoi");
      bodyW = lerp(bodyLao, bodyBuoc1, u);
      const swW = lerp(pFootW + 14 * s, catch1W, u);
      const swY = lerp(-10, -8, u) - Math.sin(u * PI) * 12;
      if (plantedIsR) { rW = pFootW; rY = -8; rAng = 0; lW = swW; lY = swY; lAng = lerp(-0.22, 0, u); }
      else { lW = pFootW; lY = -8; lAng = 0; rW = swW; rY = swY; rAng = lerp(-0.22, 0, u); }
      hipY = lerp(-86, -84, u) + Math.sin(u * PI) * 3.5;
      torsoLean = lerp(0.72, 0.36, u);
      headTilt = lerp(-0.22, 0.04, u);
      lHand = diemCong([74, -104], [38, -110], u, 10, false);
      rHand = diemCong([84, -118], [48, -118], u, 10, false);
      scarfWave = lerp(22, 10, u);
    } else if (time <= tBuoc2) {
      // 4b. Bước vội 2: chân sau (vừa là trụ) thu lên cạnh mũi tại catch2W; chân vừa đáp giờ LÀ CHÂN TRỤ!
      giaiDoan = "buocVoi2";
      chanTru = plantedIsR ? "l" : "r";
      const u = easeTheoTen((time - tBuoc1) / Math.max(0.001, tBuoc2 - tBuoc1), "muot");
      bodyW = lerp(bodyBuoc1, bodyBuoc2, u);
      const catchRearW = catch1W - 10 * s;
      const rearW = lerp(pFootW, catchRearW, u);
      const rearY = -8 - Math.sin(u * PI) * 12;
      if (plantedIsR) { lW = catch1W; lY = -8; lAng = 0; rW = rearW; rY = rearY; rAng = Math.sin(u * PI) * 0.14; }
      else { rW = catch1W; rY = -8; rAng = 0; lW = rearW; lY = rearY; lAng = Math.sin(u * PI) * 0.14; }
      hipY = lerp(-83, -92, u) - Math.sin(u * PI) * 2;
      torsoLean = lerp(0.34, 0.10, u);
      headTilt = lerp(0.04, 0.0, u);
      lHand = diemCong([38, -110], [10, -96], u, 10, false);
      rHand = diemCong([48, -118], [18, -98], u, 10, false);
      scarfWave = lerp(9, 2, u);
    } else {
      // 5. Đứng vững tại chỗ (hai chân cố định!)
      giaiDoan = time <= tVung ? "onDinh" : "xong";
      chanTru = "haiChan";
      const u = easeTheoTen((time - tBuoc2) / Math.max(0.001, tVung - tBuoc2), "muot");
      const dtEnd = Math.max(0, time - tVung);
      const settle = time > tVung && dtEnd < 0.45 ? Math.exp(-dtEnd * 8) * Math.sin(dtEnd * 16) : 0;
      bodyW = bodyDung;
      const catchRearW = catch1W - 10 * s;
      if (plantedIsR) { lW = catch1W; rW = catchRearW; } else { rW = catch1W; lW = catchRearW; }
      lY = -8; rY = -8; lAng = 0; rAng = 0;
      hipY = lerp(-92, -96, u) + settle * 2.5;
      torsoLean = lerp(0.10, 0.02, u) + settle * 0.025;
      headTilt = settle * 0.02;
      headOffsetY = settle * 1.1;
      lHand = diemCong([10, -96], [-4, -89], u, 6, false);
      rHand = diemCong([18, -98], [4, -89], u, 6, false);
      scarfWave = lerp(2, 0, u);
    }

    const pose = taoPoseTuTheGioi(bodyW, lW, rW, lY, rY, s, {
      hipX: 0,
      hipY,
      torsoLean,
      headTilt,
      headOffsetY,
      showFootAngleL: lAng,
      showFootAngleR: rAng,
      lHand,
      rHand,
      elbowBendL: 1,
      elbowBendR: 1,
      kneeBend: -1,
      scarfWave,
    });
    return {
      pose,
      dichX: dir * bodyW,
      quangDuong: bodyW,
      tocDo: giaiDoan === "onDinh" || giaiDoan === "xong" ? 0 : tocDo * 0.6,
      flip,
      giaiDoan,
      chanTru,
      tBatDau: t0, tVap, tKhung, tLao, tBuoc1, tBuoc2, tVung, tXong,
    };
  }

  // 10b. giatMinh(t, opts): giật mình nảy người, rụt tay che ngực rồi bước lùi 1-2 nhịp (chân trụ 0 trượt!)
  function giatMinh(t, opts = {}) {
    const s = Math.max(0.1, opts.s ?? 1);
    const { flip, dir } = giaiHuong(opts);
    const t0 = opts.tBatDau ?? 0;
    const tGiat = t0 + 0.14;
    const tLui1 = tGiat + 0.24;
    const tLui2 = tLui1 + 0.26;
    const tDung = tLui2 + 0.28;
    const tXong = tDung + 0.35;
    const time = Number(t) || 0;

    // Chân trước = r (+5s), chân sau = l (-4s)
    const r0 = 5 * s, l0 = -4 * s;
    const lBack = -28 * s;
    const rBack = -19 * s;
    const bodyBack = -23 * s;

    let bodyW = 0, lW = l0, rW = r0, lY = -8, rY = -8, lAng = 0, rAng = 0;
    let hipY = -96, torsoLean = 0.02, headTilt = 0, headOffsetY = 0;
    let lHand = [-2, -89], rHand = [4, -89];
    let scarfWave = 0, bieuCam = "binhThuong", giaiDoan = "cho", chanTru = "haiChan";

    if (time <= t0) {
      giaiDoan = "cho";
    } else if (time <= tGiat) {
      giaiDoan = "giat";
      bieuCam = "ngacNhien";
      const u = easeTheoTen((time - t0) / Math.max(0.001, tGiat - t0), "chamCuoi");
      hipY = lerp(-96, -86, u);
      torsoLean = lerp(0.02, -0.22, u);
      headTilt = lerp(0, -0.14, u);
      lHand = diemCong([-2, -89], [16, -138], u, 16, true);
      rHand = diemCong([4, -89], [28, -144], u, 18, true);
      scarfWave = lerp(0, -10, u);
    } else if (time <= tLui1) {
      // Chân trước KHÓA ở r0; chân sau bước vội lùi về lBack!
      giaiDoan = "lui1";
      chanTru = "r";
      bieuCam = "ngacNhien";
      const u = easeTheoTen((time - tGiat) / Math.max(0.001, tLui1 - tGiat), "nhanhGiua");
      bodyW = lerp(0, -10 * s, u);
      lW = lerp(l0, lBack, u);
      lY = -8 - Math.sin(u * PI) * 14;
      lAng = -Math.sin(u * PI) * 0.18;
      hipY = lerp(-86, -89, u);
      torsoLean = lerp(-0.22, -0.12, u);
      headTilt = lerp(-0.14, -0.06, u);
      lHand = diemCong([16, -138], [20, -130], u, 6, false);
      rHand = diemCong([28, -144], [32, -134], u, 6, false);
      scarfWave = lerp(-10, -14, u);
    } else if (time <= tLui2) {
      // Chân sau KHÓA ở lBack; chân trước rút lùi về rBack!
      giaiDoan = "lui2";
      chanTru = "l";
      bieuCam = "ngacNhien";
      const u = easeTheoTen((time - tLui1) / Math.max(0.001, tLui2 - tLui1), "muot");
      bodyW = lerp(-10 * s, bodyBack, u);
      lW = lBack;
      rW = lerp(r0, rBack, u);
      rY = -8 - Math.sin(u * PI) * 12;
      rAng = Math.sin(u * PI) * 0.14;
      hipY = lerp(-89, -92, u);
      torsoLean = lerp(-0.12, 0.04, u);
      headTilt = lerp(-0.06, 0.02, u);
      lHand = diemCong([20, -130], [10, -116], u, 8, false);
      rHand = diemCong([32, -134], [20, -120], u, 8, false);
      scarfWave = lerp(-14, -4, u);
    } else {
      giaiDoan = time <= tDung ? "onDinh" : "xong";
      bieuCam = time <= tDung ? "thacMac" : "binhThuong";
      const u = easeTheoTen((time - tLui2) / Math.max(0.001, tDung - tLui2), "muot");
      const dt = Math.max(0, time - tDung);
      const settle = time > tDung && dt < 0.42 ? Math.exp(-dt * 8.5) * Math.sin(dt * 16) : 0;
      bodyW = bodyBack; lW = lBack; rW = rBack;
      hipY = lerp(-92, -96, u) + settle * 2.2;
      torsoLean = lerp(0.04, 0.02, u);
      headTilt = lerp(0.02, 0, u);
      headOffsetY = settle * 0.9;
      lHand = diemCong([10, -116], [-2, -92], u, 6, false);
      rHand = diemCong([20, -120], [5, -94], u, 6, false);
      scarfWave = lerp(-4, 0, u);
    }

    const pose = taoPoseTuTheGioi(bodyW, lW, rW, lY, rY, s, {
      hipX: 0, hipY, torsoLean, headTilt, headOffsetY,
      showFootAngleL: lAng, showFootAngleR: rAng,
      lHand, rHand, elbowBendL: 1, elbowBendR: 1, kneeBend: -1, scarfWave,
      eyeOpen: bieuCam === "ngacNhien" ? 1.12 : 1,
    });
    return {
      pose,
      dichX: dir * bodyW,
      flip,
      bieuCam,
      giaiDoan,
      chanTru,
      tBatDau: t0, tGiat, tLui: tGiat, tDung, tXong,
    };
  }

  // 10c. nhatDo(ten, t, opts): cúi nhặt rồi đứng lên, đổi chủ đồ vật GIỐNG HỆT voiLay!
  // Hai chân đứng yên 0 trượt, bàn tay phải chạm đúng tọa độ vật (cả mọi s & trái/phải!).
  function nhatDo(ten, t, opts = {}) {
    // Cho phép gọi tắt nhatDo(t, opts) nếu người dùng bỏ qua ten
    if (typeof ten === "number") {
      opts = t || {};
      t = ten;
      ten = opts.ten || "vat";
    }
    const s = Math.max(0.1, opts.s ?? 1);
    const { flip, dir } = giaiHuong(opts);
    const baseX = opts.baseX ?? 0;
    const groundY = opts.groundY ?? 0;
    const t0 = opts.tBatDau ?? 0;
    const tCham = opts.tCham ?? t0 + 0.58;
    const tNam = opts.tNam ?? tCham + 0.16;
    const tDung = opts.tDung ?? tNam + 0.62;
    const tXong = opts.tXong ?? tDung + 0.25;
    const time = Number(t) || 0;

    // Đổi tọa độ vật về hệ nhân vật cục bộ (khi chân ở (0, 0), y âm lên trên)
    let vatLocal = [34, -4];
    if (Array.isArray(opts.lechVat)) {
      vatLocal = [opts.lechVat[0] / s, opts.lechVat[1] / s];
    } else if (Array.isArray(opts.viTriVat)) {
      const dx = (opts.viTriVat[0] - baseX) * dir;
      const dy = opts.viTriVat[1] - groundY;
      vatLocal = [dx / s, dy / s];
    }
    // Kẹp khoảng ngang hợp lý để tay phải với tới tự nhiên khi cúi
    const tgtLocal = [clamp(vatLocal[0], 12, 46), clamp(vatLocal[1], -52, -2)];
    const holdLocal = opts.viTriCamLocal || [32, -120];
    const toWorld = (pt) => [baseX + dir * pt[0] * s, groundY + pt[1] * s];

    // Tìm tư thế cúi (góc gập thân + hạ hông) sao cho vai phải cách tgtLocal <= 51 (nằm gọn trong sải tay 56!)
    const shOffX = 2;
    const shOffY = -48;
    let crouchLean = 0.72;
    let crouchHipY = -52;
    let crouchHipX = -6;
    let foundReach = false;
    for (const leanCand of [0.72, 0.90, 1.08, 1.24]) {
      const cs = Math.cos(leanCand), sn = Math.sin(leanCand);
      for (const hxCand of [-6, -2, 2, -10]) {
        for (let hyCand = -52; hyCand <= -26; hyCand += 2) {
          const swx = hxCand + shOffX * cs - shOffY * sn;
          const swy = hyCand + shOffX * sn + shOffY * cs;
          if (Math.hypot(tgtLocal[0] - swx, tgtLocal[1] - swy) <= 51.0) {
            crouchLean = leanCand;
            crouchHipX = hxCand;
            crouchHipY = hyCand;
            foundReach = true;
            break;
          }
        }
        if (foundReach) break;
      }
      if (foundReach) break;
    }

    const rFootL = 6, lFootL = -6; // Hai chân hơi so le cho dáng cúi vững, 0 trượt!
    let hipX = 0, hipY = -96, torsoLean = 0.02, headTilt = 0;
    let lHand = [-4, -89], rHand = [4, -89];
    let giaiDoan = "cho", oTrongTay = false, datTrenBan = true, doNam = 0;
    let vatOutLocal = tgtLocal.slice();

    if (time < t0) {
      giaiDoan = "cho";
    } else if (time < tCham) {
      giaiDoan = "cui";
      const u = easeTheoTen((time - t0) / Math.max(0.001, tCham - t0), "nhanhGiua");
      hipX = lerp(0, crouchHipX, u);
      hipY = lerp(-96, crouchHipY, u);
      torsoLean = lerp(0.02, crouchLean, u);
      headTilt = lerp(0, -0.18, u);
      lHand = diemCong([-4, -89], [-12, -74], u, 10, true);
      rHand = diemCong([4, -89], tgtLocal, u, 18, true);
      doNam = u * 0.25;
    } else if (time < tNam) {
      giaiDoan = "nam";
      const u = smoothstep(tCham, tNam, time);
      hipX = crouchHipX; hipY = crouchHipY; torsoLean = crouchLean; headTilt = -0.18;
      lHand = [-12, -74];
      rHand = tgtLocal.slice();
      vatOutLocal = tgtLocal.slice(); // Vật vẫn nằm yên dưới đất tới tNam!
      doNam = lerp(0.25, 1, u);
      oTrongTay = false; datTrenBan = true;
    } else if (time < tDung) {
      giaiDoan = "dungLen";
      const u = easeTheoTen((time - tNam) / Math.max(0.001, tDung - tNam), "nhanhGiua");
      hipX = lerp(crouchHipX, 0, u);
      hipY = lerp(crouchHipY, -96, u);
      torsoLean = lerp(crouchLean, 0.04, u);
      headTilt = lerp(-0.18, 0.0, u);
      lHand = diemCong([-12, -74], [-4, -90], u, 10, false);
      rHand = diemCong(tgtLocal, holdLocal, u, 22, true);
      vatOutLocal = rHand.slice();
      doNam = 1; oTrongTay = true; datTrenBan = false;
    } else {
      giaiDoan = "xong";
      const dt = Math.max(0, time - tDung);
      const settle = dt < 0.45 ? Math.exp(-dt * 8) * Math.sin(dt * 15) : 0;
      hipX = 0; hipY = -96 + settle * 2.0; torsoLean = 0.04; headTilt = settle * 0.02;
      lHand = [-4, -90];
      rHand = [holdLocal[0], holdLocal[1] + settle * 1.5];
      vatOutLocal = rHand.slice();
      doNam = 1; oTrongTay = true; datTrenBan = false;
    }

    const pose = haHongChoChanTru({
      hipX, hipY, torsoLean, headTilt, headOffsetY: 0,
      lFoot: [lFootL, -8],
      rFoot: [rFootL, -8],
      showFootAngleL: 0, showFootAngleR: 0,
      lHand, rHand,
      elbowBendL: 1, elbowBendR: 1, kneeBend: -1,
    }, hipX, [lFootL, rFootL]);

    return {
      ten,
      pose,
      dichX: 0,
      flip,
      giaiDoan,
      chanTru: "haiChan",
      viTriTay: toWorld(rHand),
      viTriVat: toWorld(vatOutLocal),
      doNam,
      oTrongTay,
      datTrenBan,
      tBatDau: t0, tCham, tNam, tDung, tXong,
    };
  }

  // 10d. ngoiXuong(t, opts): đứng -> chồm nhẹ đưa hông ra sau -> ngồi hẳn 90° xuống ghế (chân 0 trượt!)
  function ngoiXuong(t, opts = {}) {
    const s = Math.max(0.1, opts.s ?? 1);
    const { flip, dir } = giaiHuong(opts);
    const t0 = opts.tBatDau ?? 0;
    const tHa = opts.tHa ?? t0 + 0.30;
    const tNgoi = opts.tNgoi ?? t0 + 0.92;
    const tXong = tNgoi + 0.32;
    const time = Number(t) || 0;
    const hipNgoiX = opts.hipNgoiX ?? -34;
    const hipNgoiY = opts.hipNgoiY ?? -56;
    const lFoot = opts.lFoot || [-4, -8];
    const rFoot = opts.rFoot || [5, -8];
    const tayNgoiL = opts.tayNgoiL || [4, -76];
    const tayNgoiR = opts.tayNgoiR || [14, -76];

    let hipX = 0, hipY = -96, torsoLean = 0.02, headTilt = 0;
    let lHand = [-2, -89], rHand = [4, -89];
    let giaiDoan = "cho";

    if (time <= t0) {
      giaiDoan = "cho";
    } else if (time <= tHa) {
      giaiDoan = "chom";
      const u = easeTheoTen((time - t0) / Math.max(0.001, tHa - t0), "muot");
      hipX = lerp(0, hipNgoiX * 0.35, u);
      hipY = lerp(-96, -84, u);
      torsoLean = lerp(0.02, 0.28, u);
      headTilt = lerp(0, -0.06, u);
      lHand = diemCong([-2, -89], [16, -98], u, 10, true);
      rHand = diemCong([4, -89], [24, -98], u, 10, true);
    } else if (time <= tNgoi) {
      giaiDoan = "haHong";
      const u = easeTheoTen((time - tHa) / Math.max(0.001, tNgoi - tHa), "nhanhGiua");
      hipX = lerp(hipNgoiX * 0.35, hipNgoiX, u);
      hipY = lerp(-84, hipNgoiY, u);
      torsoLean = lerp(0.28, 0.06, u);
      headTilt = lerp(-0.06, 0, u);
      lHand = diemCong([16, -98], tayNgoiL, u, 8, false);
      rHand = diemCong([24, -98], tayNgoiR, u, 8, false);
    } else {
      giaiDoan = "ngoi";
      const dt = Math.max(0, time - tNgoi);
      const settle = dt < 0.42 ? Math.exp(-dt * 9.5) * Math.sin(dt * 17) : 0;
      hipX = hipNgoiX;
      hipY = hipNgoiY + settle * 2.2;
      torsoLean = 0.06 + settle * 0.03;
      headTilt = settle * 0.02;
      lHand = [tayNgoiL[0], tayNgoiL[1] + settle * 1.4];
      rHand = [tayNgoiR[0], tayNgoiR[1] + settle * 1.4];
    }

    const pose = haHongChoChanTru({
      hipX, hipY, torsoLean, headTilt, headOffsetY: 0,
      lFoot: lFoot.slice(), rFoot: rFoot.slice(),
      showFootAngleL: 0, showFootAngleR: 0,
      lHand, rHand, elbowBendL: 1, elbowBendR: 1, kneeBend: -1,
    }, hipX, [lFoot[0], rFoot[0]]);

    return {
      pose,
      dichX: 0,
      flip,
      viTriHong: [dir * hipX * s, hipY * s],
      giaiDoan,
      chanTru: "haiChan",
      tBatDau: t0, tHa, tNgoi, tXong,
    };
  }

  // 10e. dungLen(t, opts): ngồi trên ghế -> chồm người về trước -> đạp chân đứng thẳng (chân 0 trượt!)
  function dungLen(t, opts = {}) {
    const s = Math.max(0.1, opts.s ?? 1);
    const { flip, dir } = giaiHuong(opts);
    const t0 = opts.tBatDau ?? 0;
    const tChom = opts.tChom ?? t0 + 0.30;
    const tDung = opts.tDung ?? t0 + 0.90;
    const tXong = tDung + 0.32;
    const time = Number(t) || 0;
    const hipNgoiX = opts.hipNgoiX ?? -34;
    const hipNgoiY = opts.hipNgoiY ?? -56;
    const lFoot = opts.lFoot || [-4, -8];
    const rFoot = opts.rFoot || [5, -8];
    const tayNgoiL = opts.tayNgoiL || [4, -76];
    const tayNgoiR = opts.tayNgoiR || [14, -76];

    let hipX = hipNgoiX, hipY = hipNgoiY, torsoLean = 0.06, headTilt = 0;
    let lHand = tayNgoiL.slice(), rHand = tayNgoiR.slice();
    let giaiDoan = "ngoi";

    if (time <= t0) {
      giaiDoan = "ngoi";
    } else if (time <= tChom) {
      giaiDoan = "chom";
      const u = easeTheoTen((time - t0) / Math.max(0.001, tChom - t0), "muot");
      hipX = lerp(hipNgoiX, hipNgoiX * 0.55, u);
      hipY = lerp(hipNgoiY, -66, u);
      torsoLean = lerp(0.06, 0.34, u);
      headTilt = lerp(0, -0.08, u);
      lHand = diemCong(tayNgoiL, [18, -96], u, 10, true);
      rHand = diemCong(tayNgoiR, [26, -96], u, 10, true);
    } else if (time <= tDung) {
      giaiDoan = "nangNguoi";
      const u = easeTheoTen((time - tChom) / Math.max(0.001, tDung - tChom), "nhanhGiua");
      hipX = lerp(hipNgoiX * 0.55, 0, u);
      hipY = lerp(-66, -96, u);
      torsoLean = lerp(0.34, 0.02, u);
      headTilt = lerp(-0.08, 0, u);
      lHand = diemCong([18, -96], [-2, -89], u, 8, false);
      rHand = diemCong([26, -96], [4, -89], u, 8, false);
    } else {
      giaiDoan = "dung";
      const dt = Math.max(0, time - tDung);
      const settle = dt < 0.42 ? Math.exp(-dt * 9.0) * Math.sin(dt * 16) : 0;
      hipX = 0;
      hipY = -96 + settle * 2.0;
      torsoLean = 0.02 + settle * 0.02;
      lHand = [-2, -89]; rHand = [4, -89];
    }

    const pose = haHongChoChanTru({
      hipX, hipY, torsoLean, headTilt, headOffsetY: 0,
      lFoot: lFoot.slice(), rFoot: rFoot.slice(),
      showFootAngleL: 0, showFootAngleR: 0,
      lHand, rHand, elbowBendL: 1, elbowBendR: 1, kneeBend: -1,
    }, hipX, [lFoot[0], rFoot[0]]);

    return {
      pose,
      dichX: 0,
      flip,
      viTriHong: [dir * hipX * s, hipY * s],
      giaiDoan,
      chanTru: "haiChan",
      tBatDau: t0, tChom, tDung, tXong,
    };
  }

  // 10f. chayDung(t, opts): chạy khớp diBo(run:true) -> chân trước cắm phanh, thân ngả sau -> thu chân đứng vững!
  function chayDung(t, opts = {}) {
    const s = Math.max(0.1, opts.s ?? 1);
    const { flip, dir } = giaiHuong(opts);
    const t0 = opts.tBatDau ?? 0;
    const tocDo = opts.tocDo ?? 230;
    const strideLocal = opts.strideLocal ?? 50;
    const S = strideLocal * s;
    const soBuocChay = opts.soBuocChay ?? 2.5;
    const distAtPhanh = typeof opts.tPhanh === "number"
      ? Math.max(0, (opts.tPhanh - t0) * tocDo)
      : soBuocChay * S;
    const tPhanh = typeof opts.tPhanh === "number" ? opts.tPhanh : t0 + distAtPhanh / Math.max(1, tocDo);
    const tPhanh1 = tPhanh + 0.22;
    const tDung = tPhanh1 + 0.30;
    const tXong = tDung + 0.35;
    const time = Number(t) || 0;

    if (time <= tPhanh) {
      const dist = Math.max(0, (time - t0) * tocDo);
      const di = diBo(dist, { s, run: true, strideLocal, tocDo });
      return {
        pose: di.pose,
        dichX: dir * dist,
        quangDuong: dist,
        tocDo: di.tocDo,
        flip,
        giaiDoan: "chay",
        chanTru: di.chanTru,
        tBatDau: t0, tPhanh, tPhanh1, tDung, tXong,
      };
    }

    const diP = diBo(distAtPhanh, { s, run: true, strideLocal, tocDo });
    const wcP = diP.pose;
    const feetP = chanTuWalkCycle(wcP, distAtPhanh, s);
    const plantedIsR = diP.chanTru === "r";
    const pFootW = plantedIsR ? feetP.rW : feetP.lW;
    const sFootW = plantedIsR ? feetP.lW : feetP.rW;
    const sFootY0 = plantedIsR ? feetP.lY : feetP.rY;

    const brakeFrontW = Math.max(sFootW + 14 * s, pFootW + 30 * s);
    const brakeRearW = brakeFrontW - 10 * s;
    const bodyPhanh1 = pFootW + 20 * s;
    const bodyDung = brakeFrontW - 6 * s;

    let bodyW = distAtPhanh, lW = feetP.lW, rW = feetP.rW, lY = feetP.lY, rY = feetP.rY;
    let lAng = wcP.showFootAngleL || 0, rAng = wcP.showFootAngleR || 0;
    let hipY = wcP.hipY, torsoLean = wcP.torsoLean, headTilt = wcP.headTilt;
    let lHand = wcP.lHand.slice(), rHand = wcP.rHand.slice();
    let scarfWave = wcP.scarfWave || 0, giaiDoan = "phanh", chanTru = plantedIsR ? "r" : "l";

    if (time <= tPhanh1) {
      // Chân sau KHÓA tại pFootW; chân trước lao ra cắm phanh ở brakeFrontW!
      giaiDoan = "phanh1";
      const u = easeTheoTen((time - tPhanh) / Math.max(0.001, tPhanh1 - tPhanh), "chamCuoi");
      bodyW = lerp(distAtPhanh, bodyPhanh1, u);
      const swW = lerp(sFootW, brakeFrontW, u);
      const swY = lerp(sFootY0, -8, u) - Math.sin(u * PI) * 8;
      if (plantedIsR) { rW = pFootW; rY = -8; rAng = 0; lW = swW; lY = swY; lAng = lerp(wcP.showFootAngleL, -0.22, u); }
      else { lW = pFootW; lY = -8; lAng = 0; rW = swW; rY = swY; rAng = lerp(wcP.showFootAngleR, -0.22, u); }
      hipY = lerp(wcP.hipY, -80, u);
      torsoLean = lerp(wcP.torsoLean, -0.20, u);
      headTilt = lerp(wcP.headTilt, 0.12, u);
      lHand = diemCong(wcP.lHand, [-18, -108], u, 14, true);
      rHand = diemCong(wcP.rHand, [32, -124], u, 14, true);
      scarfWave = lerp(wcP.scarfWave || 10, 16, u);
    } else if (time <= tDung) {
      // Chân trước giờ LÀ CHÂN TRỤ (KHÓA ở brakeFrontW); chân sau thu lên brakeRearW!
      giaiDoan = "phanh2";
      chanTru = plantedIsR ? "l" : "r";
      const u = easeTheoTen((time - tPhanh1) / Math.max(0.001, tDung - tPhanh1), "nhanhGiua");
      bodyW = lerp(bodyPhanh1, bodyDung, u);
      const rearW = lerp(pFootW, brakeRearW, u);
      const rearY = -8 - Math.sin(u * PI) * 12;
      if (plantedIsR) { lW = brakeFrontW; lY = -8; lAng = lerp(-0.22, 0, u); rW = rearW; rY = rearY; rAng = Math.sin(u * PI) * 0.14; }
      else { rW = brakeFrontW; rY = -8; rAng = lerp(-0.22, 0, u); lW = rearW; lY = rearY; lAng = Math.sin(u * PI) * 0.14; }
      hipY = lerp(-80, -96, u);
      torsoLean = lerp(-0.20, 0.02, u);
      headTilt = lerp(0.12, 0, u);
      lHand = diemCong([-18, -108], [-2, -89], u, 10, false);
      rHand = diemCong([32, -124], [4, -89], u, 10, false);
      scarfWave = lerp(16, 0, u);
    } else {
      giaiDoan = "dung";
      chanTru = "haiChan";
      const dt = Math.max(0, time - tDung);
      const settle = dt < 0.45 ? Math.exp(-dt * 8.5) * Math.sin(dt * 15.5) : 0;
      bodyW = bodyDung;
      if (plantedIsR) { lW = brakeFrontW; rW = brakeRearW; } else { rW = brakeFrontW; lW = brakeRearW; }
      lY = -8; rY = -8; lAng = 0; rAng = 0;
      hipY = -96 + settle * 2.6;
      torsoLean = 0.02 + settle * 0.04;
      headTilt = settle * 0.025;
      lHand = [-2, -89];
      rHand = [4, -89];
      scarfWave = settle * 3;
    }

    const pose = taoPoseTuTheGioi(bodyW, lW, rW, lY, rY, s, {
      hipX: 0, hipY, torsoLean, headTilt, headOffsetY: 0,
      showFootAngleL: lAng, showFootAngleR: rAng,
      lHand, rHand, elbowBendL: 1, elbowBendR: 1, kneeBend: -1, scarfWave,
    });
    return {
      pose,
      dichX: dir * bodyW,
      quangDuong: bodyW,
      tocDo: giaiDoan === "dung" ? 0 : tocDo * 0.5,
      flip,
      giaiDoan,
      chanTru,
      tBatDau: t0, tPhanh, tPhanh1, tDung, tXong,
    };
  }

  global.ChuyenDong = {
    chuyenTuThe,
    chuoiTuThe,
    diBo,
    voiLay,
    datXuong,
    duaCho,
    roiNay,
    songDong,
    nhinTheo,
    mayQuay,
    // Động tác trọn gói (mới)
    vapGuong,
    giatMinh,
    nhatDo,
    ngoiXuong,
    dungLen,
    chayDung,
    // Helper tiện ích dùng chung
    diemCong,
    easeTheoTen,
    kepTamVoi,
  };
})(typeof window !== "undefined" ? window : globalThis);
