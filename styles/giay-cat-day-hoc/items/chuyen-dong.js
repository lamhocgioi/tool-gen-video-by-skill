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
      if (["lHand", "rHand", "lFoot", "rFoot", "elbowBendL", "elbowBendR", "kneeBend"].includes(key)) continue;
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
  // Rơi theo trọng lực, nảy giảm dần rồi lăn trên mặt đất với tốc độ góc khớp quãng đường lăn!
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
        // Thời gian rơi chạm đất: 0.5*g*tau^2 + vy*tau - h = 0
        const disc = Math.max(0, vy * vy + 2 * g * h);
        const tHit = (-vy + Math.sqrt(disc)) / g;

        if (dtLeft < tHit) {
          x += vx * dtLeft;
          y += vy * dtLeft + 0.5 * g * dtLeft * dtLeft;
          airDist += vx * dtLeft;
          const vAir = Math.hypot(vx, vy + g * dtLeft);
          return {
            ten, x, y,
            rot: rot0 + airDist * (opts.heSoXoayBay ?? 0.012) * Math.sign(vx0 || 1),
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
          // Chuyển sang lăn trên mặt đất với giảm tốc đều maSat
          const dir = vx >= 0 ? 1 : -1;
          const vRoll0 = Math.abs(vx);
          const tStop = vRoll0 / maSat;
          const dRoll = Math.min(dtLeft, tStop);
          const s = dir * (vRoll0 * dRoll - 0.5 * maSat * dRoll * dRoll);
          rollDist = s;
          x += s;
          const daDung = dtLeft >= tStop;
          const squashT = Math.min(dtLeft, 0.14);
          const doNen = daDung ? 0 : Math.sin((squashT / 0.14) * PI) * 0.08;
          // Góc quay khớp 100% quãng đường lăn: Δθ = Δs / R !
          const rotBayCuoi = rot0 + airDist * (opts.heSoXoayBay ?? 0.012) * Math.sign(vx0 || 1);
          const rot = rotBayCuoi + rollDist / r;
          return {
            ten, x, y: groundY,
            rot,
            dangBay: false,
            dangLan: !daDung,
            daDung,
            soLanNay: bounces,
            quangDuongLan: rollDist,
            doNen,
            vanToc: daDung ? 0 : Math.max(0, vRoll0 - maSat * dRoll),
          };
        }

        // Bật nảy tiếp theo
        vy = -Math.abs(vyHit) * e;
        vx *= vxAirDamp;
      }

      return {
        ten, x, y: Math.min(y, groundY),
        rot: rot0,
        dangBay: false,
        dangLan: false,
        daDung: true,
        soLanNay: bounces,
        quangDuongLan: 0,
        doNen: 0,
        vanToc: 0,
      };
    }

    // Nếu người dùng truyền `denDung`, giải xấp xỉ tuyến tính để dừng ĐÚNG vị trí mong muốn (ví dụ cạnh mũi giày!)
    let vxInit = opts.vx ?? 150;
    const vyInit = opts.vy ?? -120;
    if (typeof opts.denDung === "number") {
      // Đánh giá tổng quãng đường ngang với vx = 100 -> tỉ lệ tuyến tính cho pha bay, giải chính xác bằng 10 bước chia đôi!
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
        ten, x: p0[0], y: p0[1], rot: rot0,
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
    // Helper tiện ích dùng chung
    diemCong,
    easeTheoTen,
    kepTamVoi,
  };
})(typeof window !== "undefined" ? window : globalThis);
