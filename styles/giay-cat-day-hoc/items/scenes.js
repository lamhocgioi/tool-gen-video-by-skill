/*
 * styles/giay-cat-day-hoc/items/scenes.js
 * Nhóm G: 5 mẫu cảnh khởi động đầu tiết (1200x675, 16:9) — mỗi mẫu là một CHUỖI CÚ MÁY cắt cứng!
 * Nạp sau item.js (và khuyến nghị nạp kèm shots.js) bằng thẻ <script>.
 * Nguyên tắc Giai đoạn 5:
 * - Hai cú máy liền nhau khác góc rõ rệt (Toàn / Trung / Cận đồ vật / Cận mặt).
 * - Máy đứng yên khi học sinh đọc câu hỏi, đếm và trả lời.
 * - Thẻ đáp án, đếm ngược, phụ đề và thớ giấy luôn nằm ngoài camera (`withScreenOverlay`).
 * - Chỉ phụ thuộc `t`: không Math.random, Date, setTimeout.
 */
(function (global) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // Clean compact top badge (readable on classroom projector, avoids bunting!)
  function drawCornerBadge(K, mon, tieuDe, x = 32, y = 24, accent = "#D44738") {
    const label = [mon, tieuDe].filter(Boolean).join(" · ").normalize("NFC");
    const c = global.Items.kit;
    void c;
    K.roundRect(x + 2, y + 3, 390, 38, 11, "rgba(56,40,43,0.14)", null, 0);
    K.roundRect(x, y, 390, 38, 11, "#FFF8E6", "#5E4D45", 1.8);
    K.oval(x + 18, y + 19, 5.5, 5.5, accent, null, 0);
    K.drawText(label, x + 32, y + 19, { size: 16, weight: 800, color: "#272849", align: "left", maxWidth: 344 });
  }

  // Soft minimal caption bar rendered strictly OUTSIDE camera (replaces cluttered speech bubbles!)
  function drawSubtitleBar(K, speaker, text, accent = "#3C678F") {
    if (!text) return;
    const maxW = 920;
    const lines = K.wrapTextLines(text, maxW - 56, { size: 22, weight: 800, font: K.FONT_SANS });
    const lh = 29;
    const boxW = Math.min(maxW, Math.max(460, lines.length > 1 ? maxW : maxW - 60));
    const boxH = (speaker ? 40 : 18) + lines.length * lh + 16;
    const bx = 600 - boxW / 2;
    const by = 656 - boxH;
    K.roundRect(bx + 3, by + 4, boxW, boxH, 14, "rgba(56,40,43,0.14)", null, 0);
    K.roundRect(bx, by, boxW, boxH, 14, "#FFF8E6", "#5E4D45", 2.0);
    if (speaker) {
      K.roundRect(bx + 18, by + 10, 128, 28, 8, accent, null, 0);
      K.drawText(speaker, bx + 82, by + 24, { size: 15, weight: 800, color: "#FFF8E6" });
    }
    const startY = by + (speaker ? 52 : 24) + lh * 0.16;
    lines.forEach((ln, i) => {
      K.drawText(ln, 600, startY + i * lh, { size: 22, weight: 800, color: "#38282B" });
    });
  }

  // Helper: draw layered background safely (uses far/mid/main/front when supported!)
  function drawLayeredBG(I, K, bg, cam, opts = {}) {
    K.drawLayers(cam, {
      far: () => I[bg](600, 337.5, { ...opts, lop: "far" }),
      mid: () => I[bg](600, 337.5, { ...opts, lop: "mid" }),
      main: () => {
        I[bg](600, 337.5, { ...opts, lop: "main" });
        if (typeof opts.onMain === "function") opts.onMain();
      },
      front: () => {
        if (opts.noFront) return;
        I[bg](600, 337.5, { ...opts, lop: "front" });
      },
    });
  }

  // 1. Scenes.cauDo(t, cfg) — CHUỖI 4 CÚ MÁY CÂU ĐỐ TRẮC NGHIỆM (mặc định 12s)
  // Shot 0 (0 -> dungTu): TOÀN giới thiệu bối cảnh & nhân vật
  // Shot 1 (dungTu -> moDapAn): TRUNG góc bảng + thẻ A/B/C/D + đếm ngược (MÁY ĐỨNG YÊN khi học sinh đọc!)
  // Shot 2 (moDapAn -> moDapAn + 2.2s): CẬN MẶT / TRUNG mở đáp án & phản ứng vui
  // Shot 3 (cuối): TOÀN ăn mừng kèm pháo giấy ở hai góc ngoài
  function cauDo(t, cfg = {}) {
    const I = global.Items;
    const K = I.kit;
    const S = global.Shots;
    const bg = cfg.boiCanh || "lopHoc";
    const nv = cfg.nhanVat || "coGiao";
    const dur = Number(cfg.thoiLuong ?? 12);
    const pauseStart = Number(cfg.dungTu ?? 2.8);
    const revealAt = Number(cfg.moDapAn ?? 8.0);
    const finaleAt = Math.min(dur - 0.8, revealAt + 2.0);
    const ansIdx = clamp(Math.floor(Number(cfg.dapAnDung ?? 1)), 0, 3);
    const options = cfg.luaChon || ["2", "3", "4", "5"];
    const qText = cfg.cauHoi || "5 quả táo, gạch bớt 2 quả.\nCòn lại mấy quả?";
    const shot = K.cutShot(t, [0, pauseStart, revealAt, finaleAt]);
    const isHuman = nv === "banNam" || nv === "banNu" || nv === "coGiao" || nv === "thayGiao";

    if (shot.index === 0) {
      // TOÀN — máy lia nhẹ mở bối cảnh
      const cam = {
        x: K.lerp(-14, 14, K.smoothstep(0, pauseStart, shot.local)),
        y: 0,
        zoom: K.lerp(1.0, 1.035, K.smoothstep(0, pauseStart, shot.local)),
      };
      drawLayeredBG(I, K, bg, cam, {
        thoiGian: cfg.thoiGian || "ngay",
        tieuDeBang: "",
        banGhe: false,
        onMain: () => {
          if (bg === "lopHoc") {
            K.drawText(cfg.nhanCauHoi || "CÂU ĐỐ NHANH", 677, 174, { size: 22, weight: 800, color: K.PAL.gold });
            K.drawText(cfg.tieuDe || "Cùng thử sức nào!", 677, 250, { size: 42, weight: 800, font: K.FONT_SERIF, color: K.PAL.milk });
          }
          I[nv](915, 586, {
            s: 0.94, huong: "cheo", flip: nv === "coGiao" || nv === "thayGiao",
            hanhDong: "gioiThieu", bieuCam: "vui", noi: true,
            capSach: nv === "banNam" || nv === "banNu",
          });
        },
      });
    } else if (shot.index === 1) {
      // TRUNG — MÁY ĐỨNG YÊN hoàn toàn để học sinh đọc đề & chọn đáp án!
      const staticCam = { x: 0, y: 0, zoom: 1.0 };
      K.drawLayers(staticCam, {
        far: () => K.washBackdrop(-340, -100, 1880, 900, "#F1E3C1", "#E6D0A1", 0.44),
        mid: () => {
          K.roundRect(96, 82, 916, 260, 12, "#83593E", K.INK.wood, 2.6);
          K.drawWoodGrain(100, 86, 908, 252, "rgba(58,36,24,0.3)", 17, 10);
          K.roundRect(120, 104, 868, 216, 4, "#476050", K.INK.slate, 2.0);
          K.drawText(cfg.nhanCauHoi || "CÂU HỎI", 554, 146, { size: 24, weight: 800, color: "#F6CB72" });
          const qLines = K.wrapTextLines(qText, 800, { size: 36, weight: 800 });
          const lh = 48;
          const sy = 228 - ((qLines.length - 1) * lh) / 2;
          qLines.forEach((ln, i) => K.drawText(ln, 554, sy + i * lh, { size: 36, weight: 800, color: K.PAL.milk }));
        },
        main: () => {
          I[nv](120, 742, { s: 1.65, huong: "cheo", hanhDong: "suyNghi", bieuCam: "thacMac", noi: false });
        },
      });
    } else if (shot.index === 2) {
      // CẬN MẶT (hoặc TRUNG nếu linh vật) — phản ứng mở đáp án!
      const cam = { x: 0, y: 0, zoom: K.lerp(1.0, 1.04, K.smoothstep(0, 1.8, shot.local)) };
      if (S && isHuman && nv === "banNam") {
        S.lopHoc.canMat(t, { x: 440, cam, expr: "vui", eyeSparkle: K.smoothstep(0.05, 0.45, shot.local), thinkingHand: 0 });
      } else {
        drawLayeredBG(I, K, bg, cam, {
          thoiGian: cfg.thoiGian || "ngay", tieuDeBang: "", banGhe: false, noFront: true,
          onMain: () => {
            I[nv](420, 748, { s: 2.0, huong: "cheo", hanhDong: "reoMung", bieuCam: "tuHao", noi: true });
          },
        });
      }
    } else {
      // TOÀN — ăn mừng
      const cam = { x: 0, y: 0, zoom: 1.0 };
      drawLayeredBG(I, K, bg, cam, {
        thoiGian: cfg.thoiGian || "ngay", tieuDeBang: "", banGhe: false,
        onMain: () => {
          if (bg === "lopHoc") {
            K.drawText(`Đáp án: ${["A", "B", "C", "D"][ansIdx]}. ${options[ansIdx]}`, 677, 238, {
              size: 46, weight: 800, font: K.FONT_SERIF, color: "#F6CB72",
            });
          }
          I[nv](915, 592, { s: 0.96, huong: "thang", hanhDong: "reoMung", bieuCam: "tuHao", noi: true });
          I.banNam(310, 608, { s: 0.92, huong: "thang", hanhDong: "voTay", bieuCam: "vui" });
          I.banNu(490, 616, { s: 0.92, huong: "thang", hanhDong: "voTay", bieuCam: "vui" });
        },
      });
    }

    // Overlays strictly OUTSIDE camera
    K.withScreenOverlay(() => {
      if (shot.index === 1 || shot.index === 2) {
        const labels = ["A", "B", "C", "D"];
        const yBase = shot.index === 1 ? 426 : 458;
        const xLeft = shot.index === 1 ? 450 : 920;
        const gapX = shot.index === 1 ? 370 : 0;
        options.slice(0, 4).forEach((txt, i) => {
          const col = shot.index === 1 ? (i % 2) : 0;
          const row = shot.index === 1 ? Math.floor(i / 2) : i;
          if (shot.index === 2 && i !== ansIdx) return;
          const ax = shot.index === 1 ? xLeft + col * gapX : 962;
          const ay = shot.index === 1 ? yBase + row * 98 : 386;
          const status = t >= revealAt ? (i === ansIdx ? "dung" : "sai") : "thuong";
          I.theDapAn(ax, ay, {
            s: shot.index === 1 ? 1.04 : 1.12,
            rong: shot.index === 1 ? 330 : 284,
            cao: 72,
            nhan: labels[i],
            noiDung: String(txt),
            trangThai: status,
          });
        });
      }
      if (shot.index === 1) {
        const rem = Math.max(0, Math.ceil(revealAt - t));
        I.demNguoc(1108, 134, { s: 0.88, tu: Math.max(1, Math.round(revealAt - pauseStart)), so: rem });
      }
      if (shot.index >= 2) {
        const pConf = clamp((t - revealAt) / Math.max(1, dur - revealAt), 0, 1);
        I.phaoGiay(1065, 190, { s: 0.95, tienDo: pConf, seed: 101 });
        I.dauDung(1108, 118, { s: 0.88 });
      }
      drawCornerBadge(K, cfg.mon || "KHỞI ĐỘNG", cfg.tieuDe || "CÂU ĐỐ NHANH", 32, shot.index === 0 ? 616 : 24, "#D44738");
      if (cfg.vanGiay !== false) K.applyPaperGrain(null, 1200, 675, 0.34, 0.10);
    });
  }

  // 2. Scenes.tinhHuong(t, cfg) — CHUỖI 3 CÚ MÁY TÌNH HUỐNG 2 NHÂN VẬT (mặc định 10s)
  // Shot 0: TOÀN giới thiệu 2 nhân vật + đồ vật minh họa
  // Shot 1: TRUNG nhân vật B đặt vấn đề + phụ đề sạch ngoài camera
  // Shot 2: TOÀN dừng để học sinh suy nghĩ (MÁY ĐỨNG YÊN!)
  function tinhHuong(t, cfg = {}) {
    const I = global.Items;
    const K = I.kit;
    const bg = cfg.boiCanh || "sanTruong";
    const nvA = cfg.nhanVatA || "banNam";
    const nvB = cfg.nhanVatB || "banNu";
    const askAt = Number(cfg.hoiTu ?? 6.5);
    const midCut = askAt * 0.52;
    const shot = K.cutShot(t, [0, midCut, askAt]);

    if (shot.index === 0) {
      const cam = { x: K.lerp(-16, 12, K.smoothstep(0, midCut, shot.local)), y: 0, zoom: K.lerp(1.0, 1.03, K.smoothstep(0, midCut, shot.local)) };
      drawLayeredBG(I, K, bg, cam, {
        thoiGian: cfg.thoiGian || "ngay", mua: !!cfg.mua,
        onMain: () => {
          I[nvA](360, 560, { s: 0.96, huong: "cheo", hanhDong: "gioiThieu", bieuCam: "vui", noi: true, capSach: nvA === "banNam" || nvA === "banNu" });
          I[nvB](820, 566, { s: 0.96, huong: "cheo", flip: true, hanhDong: "dung", bieuCam: "binhThuong", capSach: nvB === "banNam" || nvB === "banNu" });
          if (typeof cfg.minhHoa === "function") cfg.minhHoa(I, t);
        },
      });
    } else if (shot.index === 1) {
      const cam = { x: 0, y: 0, zoom: K.lerp(1.0, 1.035, K.smoothstep(0, askAt - midCut, shot.local)) };
      drawLayeredBG(I, K, bg, cam, {
        thoiGian: cfg.thoiGian || "ngay", mua: !!cfg.mua, noFront: true,
        onMain: () => {
          I[nvB](760, 748, { s: 2.05, huong: "cheo", flip: true, hanhDong: "chiTay", bieuCam: "ngacNhien", noi: true });
          if (typeof cfg.minhHoa === "function") cfg.minhHoa(I, t);
        },
      });
    } else {
      // MÁY ĐỨNG YÊN khi hỏi học sinh!
      drawLayeredBG(I, K, bg, { x: 0, y: 0, zoom: 1.0 }, {
        thoiGian: cfg.thoiGian || "ngay", mua: !!cfg.mua,
        onMain: () => {
          I[nvA](370, 562, { s: 0.96, huong: "cheo", hanhDong: "suyNghi", bieuCam: "thacMac", capSach: nvA === "banNam" || nvA === "banNu" });
          I[nvB](810, 566, { s: 0.96, huong: "cheo", flip: true, hanhDong: "suyNghi", bieuCam: "thacMac", capSach: nvB === "banNam" || nvB === "banNu" });
          if (typeof cfg.minhHoa === "function") cfg.minhHoa(I, t);
        },
      });
    }

    K.withScreenOverlay(() => {
      drawCornerBadge(K, cfg.mon || "TÌNH HUỐNG", cfg.tieuDe || "EM XỬ LÝ THẾ NÀO?", 32, 24, "#5FB7A5");
      if (shot.index === 0) {
        drawSubtitleBar(K, "Bạn A", cfg.thoaiA || "Đèn giao thông đang màu đỏ kìa!", "#3C678F");
      } else if (shot.index === 1) {
        drawSubtitleBar(K, "Bạn B", cfg.thoaiB || "Vậy chúng mình có được đi qua không?", "#C55551");
      } else {
        I.dauHoi(600, 152, { s: 0.98 });
        drawSubtitleBar(K, "Câu hỏi", cfg.cauHoi || "Các em chọn cách xử lý đúng nhé!", "#4C6353");
      }
      if (cfg.vanGiay !== false) K.applyPaperGrain(null, 1200, 675, 0.34, 0.10);
    });
  }

  // 3. Scenes.demNhanh(t, cfg) — CHUỖI 4 CÚ MÁY ĐẾM NHANH / PHÉP TRỪ (mặc định 12s)
  // Shot 0: TOÀN lớp học
  // Shot 1: CẬN ĐỒ VẬT (bàn gỗ ~52% khung, nhomDem + gạch bớt + thẻ phép tính — MÁY ĐỨNG YÊN!)
  // Shot 2: CẬN MẶT bạn nam mắt sáng bật đáp án
  // Shot 3: TOÀN chúc mừng
  function demNhanh(t, cfg = {}) {
    const I = global.Items;
    const K = I.kit;
    const S = global.Shots;
    const loai = cfg.loai || "tao";
    const tong = Number(cfg.tong ?? 5);
    const bot = Number(cfg.gachBot ?? 2);
    const crossAt = Number(cfg.gachTu ?? 3.5);
    const revealAt = Number(cfg.moDapAn ?? 8.5);
    const finaleAt = revealAt + 1.9;
    const shot = K.cutShot(t, [0, 3.0, revealAt, finaleAt]);
    const crossedNow = t >= crossAt ? bot : 0;

    if (shot.index === 0) {
      const cam = { x: K.lerp(-14, 14, K.smoothstep(0, 3.0, shot.local)), y: 0, zoom: K.lerp(1.0, 1.04, K.smoothstep(0, 3.0, shot.local)) };
      if (S) S.lopHoc.toan(t, { cam, boardSub: cfg.tieuDe || "ĐẾM NHANH", boardText: `${tong} − ${bot} = ?` });
      else drawLayeredBG(I, K, cfg.boiCanh || "lopHoc", cam, { tieuDeBang: `${tong} − ${bot} = ?`, banGhe: false });
    } else if (shot.index === 1) {
      // CẬN ĐỒ VẬT — MÁY ĐỨNG YÊN để học sinh đếm chính xác!
      K.drawLayers({ x: 0, y: 0, zoom: 1.0 }, {
        far: () => K.washBackdrop(-340, -80, 1880, 440, "#EFE2C1", "#D8C692", 0.4),
        mid: () => {
          K.shape("M-360 324L1560 324L1680 740L-480 740Z", "#C99666", K.INK.wood, 2.8);
          K.shape("M-360 324L1560 324L1580 416L-380 416Z", "#DCAC7B", null, 0);
          K.drawWoodGrain(-320, 336, 1840, 360, "rgba(86,52,30,0.18)", 81, 22);
          K.roundRect(-360, 314, 1920, 14, 0, "#B07C50", K.INK.wood, 2.2);
        },
        main: () => {
          I.nhomDem(600, 456, {
            loai, tong, gachBot: crossedNow, cot: Math.min(5, tong),
            gapX: 112, coMon: 1.15, khung: false,
          });
        },
      });
    } else if (shot.index === 2) {
      const cam = { x: 0, y: 0, zoom: K.lerp(1.0, 1.05, K.smoothstep(0, 1.8, shot.local)) };
      if (S) S.lopHoc.canMat(t, { cam, expr: "vui", eyeSparkle: K.smoothstep(0.05, 0.45, shot.local), thinkingHand: 0 });
      else I.banNam(520, 740, { s: 2.2, huong: "thang", hanhDong: "reoMung", bieuCam: "tuHao" });
    } else {
      if (S) S.lopHoc.toan(t, { cam: { x: 0, y: 0, zoom: 1.0 }, boardSub: "KẾT QUẢ", boardText: `${tong} − ${bot} = ${tong - bot}` });
      else drawLayeredBG(I, K, cfg.boiCanh || "lopHoc", { x: 0, y: 0, zoom: 1.0 }, { tieuDeBang: `${tong} − ${bot} = ${tong - bot}`, banGhe: false });
    }

    K.withScreenOverlay(() => {
      if (shot.index === 1) {
        I.thePhepTinh(600, 178, { s: 1.24, a: tong, dau: "−", b: bot, hienKetQua: false });
        if (t >= crossAt) {
          I.demNguoc(1100, 128, { s: 0.88, tu: Math.max(1, Math.round(revealAt - crossAt)), so: Math.max(0, Math.ceil(revealAt - t)) });
        }
      } else if (shot.index === 2) {
        I.thePhepTinh(920, 480, { s: 1.02, a: tong, dau: "−", b: bot, hienKetQua: true });
      } else if (shot.index === 3) {
        I.phaoGiay(1060, 200, { s: 0.95, tienDo: clamp((t - finaleAt) / 2.2, 0, 1), seed: 303 });
        I.phaoGiay(220, 220, { s: 0.85, tienDo: clamp((t - finaleAt) / 2.2, 0, 1), seed: 404 });
      }
      if (cfg.vanGiay !== false) K.applyPaperGrain(null, 1200, 675, 0.34, 0.10);
    });
  }

  // 4. Scenes.dungSai(t, cfg) — CHUỖI 3 CÚ MÁY ĐÚNG / SAI (mặc định 10s)
  // Shot 0: TOÀN giới thiệu
  // Shot 1: TRUNG khẳng định + 2 thẻ ĐÚNG / SAI (MÁY ĐỨNG YÊN khi học sinh đọc!)
  // Shot 2: TOÀN công bố + giải thích ngắn
  function dungSai(t, cfg = {}) {
    const I = global.Items;
    const K = I.kit;
    const bg = cfg.boiCanh || "lopHoc";
    const isTrue = cfg.dapAn !== false;
    const pauseStart = Number(cfg.dungTu ?? 2.2);
    const revealAt = Number(cfg.moDapAn ?? 6.5);
    const shot = K.cutShot(t, [0, pauseStart, revealAt]);

    if (shot.index === 0) {
      const cam = { x: K.lerp(-12, 12, K.smoothstep(0, pauseStart, shot.local)), y: 0, zoom: K.lerp(1.0, 1.03, K.smoothstep(0, pauseStart, shot.local)) };
      drawLayeredBG(I, K, bg, cam, {
        thoiGian: cfg.thoiGian || "ngay", tieuDeBang: "", banGhe: false,
        onMain: () => {
          if (bg === "lopHoc") K.drawText("ĐÚNG HAY SAI?", 677, 232, { size: 52, weight: 800, font: K.FONT_SERIF, color: K.PAL.milk });
          I.roBot(915, 592, { s: 0.96, hanhDong: "gioiThieu", bieuCam: "vui", noi: true });
        },
      });
    } else if (shot.index === 1) {
      // MÁY ĐỨNG YÊN khi học sinh đọc câu khẳng định!
      K.drawLayers({ x: 0, y: 0, zoom: 1.0 }, {
        far: () => K.washBackdrop(-340, -100, 1880, 900, "#F1E3C1", "#E6D0A1", 0.44),
        mid: () => {
          K.roundRect(96, 86, 916, 260, 12, "#83593E", K.INK.wood, 2.6);
          K.roundRect(120, 108, 868, 216, 4, "#476050", K.INK.slate, 2.0);
          K.drawText("KHẲNG ĐỊNH", 554, 148, { size: 24, weight: 800, color: "#F6CB72" });
          const lines = K.wrapTextLines(cfg.phatBieu || "Người đi bộ qua đường\nkhi đèn xe màu xanh.", 800, { size: 36, weight: 800 });
          const lh = 48;
          const sy = 230 - ((lines.length - 1) * lh) / 2;
          lines.forEach((ln, i) => K.drawText(ln, 554, sy + i * lh, { size: 36, weight: 800, color: K.PAL.milk }));
        },
        main: () => {
          I.roBot(118, 742, { s: 1.62, hanhDong: "suyNghi", bieuCam: "thacMac" });
        },
      });
    } else {
      drawLayeredBG(I, K, bg, { x: 0, y: 0, zoom: 1.0 }, {
        thoiGian: cfg.thoiGian || "ngay", tieuDeBang: "", banGhe: false,
        onMain: () => {
          if (bg === "lopHoc") {
            K.drawText(isTrue ? "ĐÁP ÁN: ĐÚNG" : "ĐÁP ÁN: SAI", 677, 232, { size: 54, weight: 800, font: K.FONT_SERIF, color: "#F6CB72" });
          }
          I.roBot(915, 592, { s: 0.98, hanhDong: "reoMung", bieuCam: "vui", noi: true });
        },
      });
    }

    K.withScreenOverlay(() => {
      if (shot.index === 1) {
        I.theDapAn(440, 466, { s: 1.12, rong: 290, cao: 82, nhan: "Đ", noiDung: "ĐÚNG", trangThai: "thuong" });
        I.theDapAn(790, 466, { s: 1.12, rong: 290, cao: 82, nhan: "S", noiDung: "SAI", trangThai: "thuong" });
        I.demNguoc(1108, 132, { s: 0.88, tu: Math.max(1, Math.round(revealAt - pauseStart)), so: Math.max(0, Math.ceil(revealAt - t)) });
      }
      if (shot.index === 2) {
        drawSubtitleBar(K, "Giải thích", cfg.giaiThich || (isTrue ? "Chính xác! Rất giỏi!" : "Chưa đúng! Chỉ qua đường khi đèn xe màu đỏ."), isTrue ? "#4C6353" : "#C55551");
        I.dauDung(1090, 128, { s: 0.9 });
      }
      drawCornerBadge(K, cfg.mon || "ĐÚNG HAY SAI?", cfg.tieuDe || "CHỌN NHANH NÀO!", 32, shot.index === 0 ? 616 : 24, "#4C6353");
      if (cfg.vanGiay !== false) K.applyPaperGrain(null, 1200, 675, 0.34, 0.10);
    });
  }

  // 5. Scenes.vanDong(t, cfg) — CHUỖI CÚ MÁY VẬN ĐỘNG THEO (mặc định 12s, xen kẽ TOÀN & TRUNG!)
  function vanDong(t, cfg = {}) {
    const I = global.Items;
    const K = I.kit;
    const bg = cfg.boiCanh || "sanTruong";
    const steps = cfg.buoc || [
      { hanhDong: "vayTay", nhan: "Vẫy tay thật cao!" },
      { hanhDong: "gioTay", nhan: "Giơ tay phải nào!" },
      { hanhDong: "nhay", nhan: "Nhảy bật 3 cái!" },
      { hanhDong: "voTay", nhan: "Vỗ tay theo nhịp!" },
      { hanhDong: "reoMung", nhan: "Hoan hô! Vào bài thôi!" },
    ];
    const stepLen = Number(cfg.moiBuoc ?? 2.4);
    const idx = clamp(Math.floor(t / stepLen), 0, steps.length - 1);
    const cur = steps[idx];
    const isMedium = idx % 2 === 1;

    if (isMedium) {
      // TRUNG — cắt gần học sinh làm mẫu để lớp dễ bắt chước!
      drawLayeredBG(I, K, bg, { x: 0, y: 0, zoom: 1.0 }, {
        thoiGian: cfg.thoiGian || "ngay", tieuDe: cfg.tieuDe || "KHỞI ĐỘNG VẬN ĐỘNG", noFront: true,
        onMain: () => {
          I.banNam(580, 760, { s: 2.15, huong: "thang", hanhDong: cur.hanhDong, bieuCam: "vui", capSach: false });
        },
      });
    } else {
      // TOÀN — 3 nhân vật giãn rộng >= 260px để không va tay khi reo mừng!
      drawLayeredBG(I, K, bg, { x: 0, y: 0, zoom: 1.0 }, {
        thoiGian: cfg.thoiGian || "ngay", tieuDe: cfg.tieuDe || "KHỞI ĐỘNG VẬN ĐỘNG",
        onMain: () => {
          I.trauCon(320, 566, { s: 0.96, hanhDong: cur.hanhDong, bieuCam: "vui" });
          I.banNam(600, 574, { s: 1.0, hanhDong: cur.hanhDong, bieuCam: "vui", capSach: false });
          I.banNu(880, 572, { s: 1.0, hanhDong: cur.hanhDong, bieuCam: "tuHao", capSach: false });
        },
      });
    }

    K.withScreenOverlay(() => {
      I.bangTenBai(600, 56, { s: 0.78, mon: `ĐỘNG TÁC ${idx + 1}/${steps.length}`, tieuDe: cur.nhan });
      const left = Math.max(0, Math.ceil((idx + 1) * stepLen - t));
      I.demNguoc(1112, 118, { s: 0.82, tu: Math.ceil(stepLen), so: left });
      if (cfg.vanGiay !== false) K.applyPaperGrain(null, 1200, 675, 0.34, 0.10);
    });
  }

  global.Scenes = {
    cauDo,
    tinhHuong,
    demNhanh,
    dungSai,
    vanDong,
  };
})(typeof window !== "undefined" ? window : globalThis);
