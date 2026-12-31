/*
 * styles/giay-cat-day-hoc/items/chuan.js
 * Hệ đạo cụ & lớp học chuẩn theo tỉ lệ thật (1 đơn vị = 1 cm) cho style `giay-cat-day-hoc`.
 * Nạp bằng thẻ <script> thường SAU item.js. Tạo biến toàn cục `Chuan`.
 *
 * Quy ước gốc:
 * - Bạn nam (Items.banNam ở s = 1, huong: "thang") đo thực tế cao 216 đơn vị (từ mặt đất y=0
 *   đến đỉnh tóc y=-216, chưa tính bóng đất) tương ứng 125 cm thật => 216 / 125 = 1.728 đơn vị/cm.
 * - Gốc (0, 0) của mọi đạo cụ là điểm chạm mặt đặt; y âm hướng lên.
 * - Mọi hàm thuần theo t (KHÔNG Math.random, KHÔNG Date, KHÔNG setTimeout).
 * - Không sửa item.js; tái dùng Items.kit, giữ nguyên nhân vật và project cũ.
 */
(function (global) {
  "use strict";

  if (!global.Items || !global.Items.kit) {
    throw new Error("Hãy nạp item.js trước chuan.js.");
  }

  const I = global.Items;
  const K = I.kit;
  const PAL = K.PAL;
  const TAU = K.TAU;
  const PI = Math.PI;
  const clamp = K.clamp;
  const lerp = K.lerp;
  const smoothstep = K.smoothstep;

  // --- QUY ƯỚC TỈ LỆ ĐO THỰC TẾ ---
  const BOY_HEIGHT_CM = 125;
  const BOY_HEIGHT_UNITS = 216; // đo pixel banNam s=1 huong="thang" (y=-216 đỉnh tóc, y=0 mặt đất)
  const UNITS_PER_CM = BOY_HEIGHT_UNITS / BOY_HEIGHT_CM; // 1.728 đơn vị item.js / 1 cm
  const INK_CHUAN = "#38282B";

  // Bảng màu lớp học đồng bộ với styles/giay-cat-day-hoc/items/shots.js
  const CLASSROOM_PAL = {
    wallTop: "#F1E3C1",
    wallBot: "#E6D0A1",
    dado: "#D5C38A",
    dadoTrim: "#B5A26B",
    floorTop: "#BA8C66",
    floorBot: "#9C704E",
    board: "#476050",
    boardDeep: "#364C3F",
    boardFrame: "#83593E",
    deskTop: "#C99666",
    deskTopLight: "#DCAC7B",
    deskLeg: "#7A5033",
    chairSeat: "#D09E6E",
    chairFrame: "#5D6970",
    curtain: "#E8D7B2",
    curtainShade: "#CEBB92",
    winSky: "#B8D6DB",
    winSkyBot: "#E2E9D4",
    hill: "#A9B582",
    chalk: "#FFF7E2",
  };

  // Trạng thái khung hình hiện tại của Chuan
  let _ctx = null;
  let _t = 0;
  let _refScale = 3.6; // px/cm tham chiếu (tương ứng cỡ trung-toàn trên 1920x1080)
  // Chế độ ghi dữ liệu kiểm tra (chỉ bật khi QA kiểm tra vật lơ lửng)
  let _auditOn = false;
  let _audit = { items: [], surfaces: [], banHocCount: 0 };

  function isAuditActive() {
    return _auditOn || !!global.__CHUAN_AUDIT_ENABLED__;
  }

  function enableAudit(on = true) {
    _auditOn = !!on;
    if (_auditOn) resetAudit();
  }

  function resetAudit() {
    _audit = { items: [], surfaces: [], banHocCount: 0 };
  }

  function getAudit() {
    return {
      items: _audit.items.slice(),
      surfaces: _audit.surfaces.slice(),
      banHocCount: _audit.banHocCount || 0,
    };
  }

  function ensureCtx() {
    if (!_ctx) throw new Error("Hãy gọi Chuan.begin(ctx, t) trước khi vẽ.");
    return _ctx;
  }

  function begin(ctx, t = 0, opts = {}) {
    _ctx = ctx;
    _t = Number(t) || 0;
    if (typeof opts.refScale === "number" && opts.refScale > 0.1) _refScale = opts.refScale;
    // Đồng bộ ngữ cảnh với Items.kit để các helper washBackdrop / drawWoodGrain dùng được
    if (ctx) {
      I.begin(ctx, _t, { strokeComp: false });
    }
  }

  // --- HÀM TÔ VIỀN DÙNG CHUNG THEO KÍCH THƯỚC TRÊN MÀN HÌNH ---
  // Chỉ dày lên rất ít khi phóng to (mũ 0.15) để kéo ở cảnh xa và cận trông cùng một kiểu nét.
  function doDayNet(vaiTro = "chinh") {
    const c = ensureCtx();
    const m = c.getTransform();
    const sx = Math.hypot(m.a, m.b);
    const sy = Math.hypot(m.c, m.d);
    const effScale = Math.max(0.05, Math.sqrt(Math.max(0.0025, sx * sy)));
    const basePx = vaiTro === "dam" ? 2.55 : vaiTro === "phu" ? 1.35 : vaiTro === "ratManh" ? 0.95 : 1.95;
    const tiLeZoom = clamp(Math.pow(effScale / _refScale, 0.15), 0.86, 1.36);
    return (basePx * tiLeZoom) / effScale;
  }

  function toMau(p, fill, vaiTro = "chinh", mauVien = INK_CHUAN) {
    const c = ensureCtx();
    c.lineCap = "round";
    c.lineJoin = "round";
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (mauVien && vaiTro !== "khong") {
      c.strokeStyle = mauVien;
      c.lineWidth = doDayNet(vaiTro);
      c.stroke(p);
    }
  }

  function hinh(d, fill, vaiTro = "chinh", mauVien = INK_CHUAN) {
    toMau(new Path2D(d), fill, vaiTro, mauVien);
  }

  function daGiac(pts, fill, vaiTro = "chinh", mauVien = INK_CHUAN, dong = true) {
    const p = new Path2D();
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    if (dong) p.closePath();
    toMau(p, dong ? fill : null, vaiTro, mauVien);
  }

  function hcn(x, y, w, h, r, fill, vaiTro = "chinh", mauVien = INK_CHUAN) {
    const p = new Path2D();
    const rad = Math.max(0, Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    p.roundRect(x, y, w, h, rad);
    toMau(p, fill, vaiTro, mauVien);
  }

  function elip(x, y, rx, ry, fill, vaiTro = "chinh", mauVien = INK_CHUAN, rot = 0) {
    const p = new Path2D();
    p.ellipse(x, y, Math.max(0.03, rx), Math.max(0.03, ry), rot, 0, TAU);
    toMau(p, fill, vaiTro, mauVien);
  }

  function net(x1, y1, x2, y2, vaiTro = "phu", mau = INK_CHUAN) {
    const c = ensureCtx();
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = mau;
    c.lineWidth = doDayNet(vaiTro);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
  }

  function bongCham(x, y, rx, ry, alpha = 0.20) {
    const c = ensureCtx();
    c.save();
    c.fillStyle = `rgba(56,40,43,${clamp(alpha, 0, 0.45)})`;
    c.beginPath();
    c.ellipse(x, y, Math.max(0.2, rx), Math.max(0.12, ry), 0, 0, TAU);
    c.fill();
    c.restore();
  }

  function ghiChu(text, x, y, sizeCm, opts = {}) {
    const c = ensureCtx();
    const s = String(text ?? "").normalize("NFC");
    c.save();
    c.font = `${opts.weight || 800} ${sizeCm}px ${opts.font || K.FONT_SANS}`;
    c.textAlign = opts.align || "center";
    c.textBaseline = opts.baseline || "middle";
    c.fillStyle = opts.color || INK_CHUAN;
    c.fillText(s, x, y);
    c.restore();
  }

  // --- ĐỊNH NGHĨA 10 MÓN ĐẠO CỤ CHUẨN (cm thật, gốc (0,0) chạm mặt đặt, y âm hướng lên) ---
  // Mọi vật thể dùng màu phẳng, một mảng tối bên phải/dưới-phải, viền #38282B, 2-3 chi tiết nhỏ.

  const ITEMS = {
    // 1. Táo 8x9 cm (tính cả cuống)
    tao: {
      ten: "tao",
      rong: 8,
      cao: 9,
      kieu: "dung",
      diemCam: [0, -3.9],
      ve(c, o = {}) {
        const mau = o.mau || "#C95149";
        const toi = K.shadeHex(mau, -0.2);
        const sang = "#F1A792";
        // Cuống cong (đỉnh ở y = -9.0 cm)
        hinh("M-0.2 -6.5Q0.1 -8.1 1.0 -8.8", null, "dam", "#5B3B2B");
        // Lá nhỏ bên phải cuống (giữ trong 8 cm bề ngang và 9 cm chiều cao)
        hinh("M0.2 -7.4Q2.1 -8.6 3.5 -7.5Q2.2 -6.2 0.2 -7.4Z", "#75924C", "phu");
        net(0.5, -7.35, 2.8, -7.48, "ratManh", "#3F542D");
        // Thân quả (rộng đúng 8.0 cm: x = -4..+4, cao 0..-7.2)
        const than = "M0 -6.4C-2.0 -7.6 -4.0 -6.0 -4.0 -3.2C-4.0 -0.8 -2.1 0.1 -0.6 -0.1Q0 -0.35 0.6 -0.1C2.1 0.1 4.0 -0.8 4.0 -3.2C4.0 -6.0 2.0 -7.6 0 -6.4Z";
        hinh(than, mau, "khong");
        // Mảng tối cắt phẳng bên phải
        c.save();
        c.clip(new Path2D(than));
        hinh("M0.5 -7.6Q2.1 -3.6 0.1 0.4L4.4 0.4L4.4 -7.6Z", toi, "khong");
        // Vệt bóng sáng trái-trên + 3 chấm lốm đốm vỏ táo
        elip(-2.0, -4.4, 0.72, 1.35, sang, "khong", null, -0.26);
        elip(-1.55, -2.5, 0.24, 0.34, sang, "khong");
        elip(-0.6, -1.7, 0.16, 0.16, "#F6D9BE", "khong");
        elip(1.5, -4.8, 0.16, 0.16, "#E08778", "khong");
        c.restore();
        hinh(than, null, "chinh");
        // Hõm cuống + nhị nhỏ đáy quả
        hinh("M-1.2 -6.0Q0 -5.4 1.2 -6.0", null, "phu");
      },
    },

    // 2. Bình nước 7x22 cm
    binhNuoc: {
      ten: "binhNuoc",
      rong: 7,
      cao: 22,
      kieu: "dung",
      diemCam: [0, -10.5],
      ve(c, o = {}) {
        const mau = o.mau || "#5DA3B0";
        const toi = K.shadeHex(mau, -0.19);
        const nap = o.mauNap || "#3D678A";
        const muc = clamp(Number(o.mucNuoc ?? 0.72), 0, 1);
        // Thân bình (rộng 7.0 cm: x=-3.5..+3.5, cao tới -18.2)
        hcn(-3.5, -18.2, 7.0, 18.2, 1.2, mau, "khong");
        c.save();
        const clipBody = new Path2D();
        clipBody.roundRect(-3.5, -18.2, 7.0, 18.2, 1.2);
        c.clip(clipBody);
        hcn(1.0, -18.4, 2.8, 18.6, 0, toi, "khong");
        // Đai đáy kim loại
        hcn(-3.6, -1.6, 7.2, 1.8, 0, "#DCD9D0", "phu");
        // Ô nhìn mực nước + vạch chia ml
        hcn(-2.2, -13.2, 2.2, 9.2, 0.5, "#E9F3F4", "phu");
        if (muc > 0.02) {
          const wh = 8.4 * muc;
          hcn(-2.0, -4.4 - wh, 1.8, wh, 0.3, "#83BFD0", "khong");
        }
        for (let i = 1; i <= 4; i++) {
          const ty = -4.2 - i * 1.8;
          net(-2.1, ty, -1.35, ty, "ratManh", "#537480");
        }
        // Dải họa tiết phẳng phía trên
        hcn(-3.6, -15.6, 7.2, 1.4, 0, "#F3AF45", "khong");
        elip(-2.7, -9.2, 0.35, 3.6, "rgba(255,250,235,0.42)", "khong");
        c.restore();
        hcn(-3.5, -18.2, 7.0, 18.2, 1.2, null, "chinh");
        // Cổ bình & nắp gập (tổng cao đúng 22.0 cm)
        hcn(-2.45, -19.2, 4.9, 1.2, 0.2, "#DCD9D0", "phu");
        hcn(-2.85, -21.2, 5.7, 2.3, 0.6, nap, "chinh");
        hcn(0.8, -21.1, 1.9, 2.1, 0.4, K.shadeHex(nap, -0.22), "khong");
        // Vòng quai nắp (đỉnh tại y = -22.0)
        hinh("M-1.5 -21.1Q0 -22.0 1.5 -21.1", null, "dam", nap);
        hinh("M-1.5 -21.1Q0 -22.0 1.5 -21.1", null, "ratManh");
        // Gân nắp
        net(-1.8, -20.9, -1.8, -19.3, "ratManh", "#2A3E52");
        net(-0.6, -20.9, -0.6, -19.3, "ratManh", "#2A3E52");
      },
    },

    // 3. Đèn học 32x42 cm, bật/tắt được
    denHoc: {
      ten: "denHoc",
      rong: 32,
      cao: 42,
      kieu: "dung",
      diemCam: [-9.5, -18],
      ve(c, o = {}) {
        const bat = o.bat !== false;
        const mau = o.mau || "#5FB7A5";
        const toi = K.shadeHex(mau, -0.2);
        // Nón sáng phẳng (vẽ trước khi bật đèn; không ảnh hưởng khung đo khi bat=false)
        if (bat) {
          daGiac([[4.5, -31.8], [16.0, -26.4], [16.0, -0.4], [-3.8, -0.4]], "rgba(248,209,106,0.24)", "khong");
        }
        // Dây điện nhỏ vòng sau chân (mép trái đạt đúng x = -16.0 cm)
        hinh("M-14.2 -1.0Q-16.0 -3.2 -15.4 -5.8", null, "phu");
        // Đế đèn (x = -15.6..+0.8, y = -3.4..0)
        hcn(-15.6, -3.4, 16.4, 3.4, 1.4, mau, "chinh");
        hcn(-15.6, -1.2, 16.4, 1.2, 0.5, toi, "khong");
        hcn(-15.6, -3.4, 16.4, 3.4, 1.4, null, "chinh");
        // Nút công tắc đỏ trên đế + rãnh vít
        hcn(-12.2, -4.3, 3.2, 1.0, 0.35, bat ? "#D44738" : "#8F8A82", "phu");
        elip(-7.0, -3.5, 2.2, 0.9, toi, "phu");
        // Tay đèn 2 khớp (khớp giữa hơi lùi trái)
        const s0 = [-7.0, -3.6];
        const khop = [-13.4, -21.8];
        const dau = [2.4, -38.4];
        net(s0[0], s0[1], khop[0], khop[1], "dam", "#6E6A63");
        net(khop[0], khop[1], dau[0], dau[1], "dam", "#6E6A63");
        c.save();
        c.strokeStyle = INK_CHUAN;
        c.lineWidth = doDayNet("chinh") + 1.05;
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s0[0], s0[1]); c.lineTo(khop[0], khop[1]); c.lineTo(dau[0], dau[1]); c.stroke();
        c.strokeStyle = "#DCD9D0";
        c.lineWidth = Math.max(0.85, doDayNet("chinh") * 0.65 + 0.55);
        c.beginPath(); c.moveTo(s0[0], s0[1]); c.lineTo(khop[0], khop[1]); c.lineTo(dau[0], dau[1]); c.stroke();
        c.restore();
        // Kẹp giữ dây nhỏ ở tay dưới + núm đồng ở khớp
        hcn(-11.4, -14.0, 1.7, 1.0, 0.3, "#55423C", "ratManh");
        elip(khop[0], khop[1], 1.65, 1.65, "#F3AF45", "phu");
        elip(khop[0], khop[1], 0.55, 0.55, "#8C5D22", "khong");
        // Chụp đèn nghiêng xuống (tổng rộng đúng 32.0 cm: mép phải tại x = +16.0, đỉnh đúng y = -42.0)
        c.save();
        c.translate(7.4, -35.8);
        c.rotate(0.42);
        daGiac([[-5.0, -4.4], [3.6, -4.4], [10.0, 5.2], [-10.2, 5.2]], mau, "khong");
        daGiac([[0.6, -4.4], [3.6, -4.4], [10.0, 5.2], [2.4, 5.2]], toi, "khong");
        // Khe tản nhiệt phía trên chụp
        net(-2.6, -2.9, 1.4, -2.9, "ratManh", "#2F564F");
        net(-3.2, -1.7, 1.0, -1.7, "ratManh", "#2F564F");
        daGiac([[-5.0, -4.4], [3.6, -4.4], [10.0, 5.2], [-10.2, 5.2]], null, "chinh");
        // Bóng đèn tròn lộ nhẹ dưới mép
        elip(0.0, 5.1, 3.2, 1.85, bat ? "#FFF2B2" : "#CFCBC0", "phu");
        if (bat) elip(-0.8, 4.7, 1.1, 0.65, "#FFFFFF", "khong");
        c.restore();
        elip(dau[0] + 0.5, dau[1] - 0.1, 1.35, 1.35, "#F3AF45", "phu");
        // Khóa đỉnh y = -41.9 bằng chóp núm gắn chụp
        hcn(2.4, -41.8, 3.8, 1.8, 0.7, toi, "phu");
      },
    },

    // 4. Laptop 34x23 cm, nhìn từ mặt sau
    laptop: {
      ten: "laptop",
      rong: 34,
      cao: 23,
      kieu: "dung",
      diemCam: [0, -11.5],
      ve(c, o = {}) {
        const mau = o.mau || "#87979E";
        const toi = K.shadeHex(mau, -0.18);
        const sang = K.shadeHex(mau, 0.14);
        // Nắp màn hình nhìn từ lưng (rộng đúng 34.0 cm: x = -17..+17, cao tới y = -23.0)
        hcn(-17.0, -23.0, 34.0, 21.8, 1.4, mau, "khong");
        c.save();
        const clip = new Path2D();
        clip.roundRect(-17.0, -23.0, 34.0, 21.8, 1.4);
        c.clip(clip);
        // Vát sáng nhẹ mép trái-trên và mảng tối cắt phẳng bên phải
        hcn(-17.0, -23.0, 34.0, 1.4, 0, sang, "khong");
        daGiac([[6.5, -23.0], [17.2, -23.0], [17.2, -1.0], [2.2, -1.0]], toi, "khong");
        // Rãnh bản lề + 2 khe tản nhiệt
        hcn(-11.0, -2.5, 22.0, 1.3, 0.35, "#5A666C", "khong");
        hcn(-14.2, -19.8, 4.6, 1.0, 0.3, "#6F7E85", "khong");
        // Biểu tượng chiếc lá/sao tối giản giữa lưng máy
        elip(0, -12.6, 2.35, 2.35, "#FFF5D8", "phu", "#586469");
        hinh("M-1.0 -11.6Q0.2 -14.2 1.4 -13.4Q0.6 -11.4 -1.0 -11.6Z", "#5FB7A5", "khong");
        // Nhãn dán nhỏ góc dưới trái
        hcn(-14.0, -6.2, 3.2, 2.0, 0.35, "#F3AF45", "ratManh");
        c.restore();
        hcn(-17.0, -23.0, 34.0, 21.8, 1.4, null, "chinh");
        // Thanh đế mỏng & 2 chân cao su chạm đúng y = 0
        hcn(-16.4, -1.5, 32.8, 1.15, 0.4, "#5E6B70", "phu");
        hcn(-13.8, -0.5, 3.2, 0.5, 0.2, INK_CHUAN, "khong");
        hcn(10.6, -0.5, 3.2, 0.5, 0.2, INK_CHUAN, "khong");
      },
    },

    // 5. Chậu cây 15x24 cm
    chauCay: {
      ten: "chauCay",
      rong: 15,
      cao: 24,
      kieu: "dung",
      diemCam: [0, -5.2],
      ve(c, o = {}) {
        const muc = clamp(Number(o.muc ?? 1), 0.15, 1);
        const mauChau = o.mauChau || "#D16B4C";
        const toiChau = K.shadeHex(mauChau, -0.22);
        const mauHoa = o.mauHoa || "#F4AC9C";
        // Đĩa lót mỏng chạm đất y = 0
        hcn(-6.2, -1.0, 12.4, 1.0, 0.35, "#B05239", "phu");
        // Thân chậu gốm
        daGiac([[-5.7, -8.5], [5.7, -8.5], [4.5, -1.0], [-4.5, -1.0]], mauChau, "khong");
        daGiac([[1.2, -8.5], [5.7, -8.5], [4.5, -1.0], [0.5, -1.0]], toiChau, "khong");
        daGiac([[-5.7, -8.5], [5.7, -8.5], [4.5, -1.0], [-4.5, -1.0]], null, "chinh");
        // Đường gân gốm ngang trang trí
        net(-4.9, -4.6, 4.9, -4.6, "ratManh", "#8E3D29");
        // Miệng chậu dày + mảng đất
        hcn(-6.5, -10.5, 13.0, 2.2, 0.55, mauChau, "chinh");
        hcn(2.2, -10.4, 4.1, 2.0, 0.4, toiChau, "khong");
        hcn(-6.5, -10.5, 13.0, 2.2, 0.55, null, "chinh");
        hcn(-5.6, -11.0, 11.2, 0.9, 0.35, "#5B4333", "phu");
        elip(-2.6, -10.7, 0.55, 0.25, "#8E7A66", "khong");
        elip(2.2, -10.6, 0.45, 0.22, "#7C6653", "khong");
        // Cành & lá phát triển theo muc (muc=1 đạt đúng rộng 15.0 cm, cao 24.0 cm!)
        const h = lerp(3.5, 10.6, muc);
        const topY = -10.6 - h;
        // Nhánh trái, giữa, phải
        hinh(`M0 -10.6Q-0.6 ${-10.6 - h * 0.55} 0 ${topY + 0.8}`, null, "dam", "#4D6938");
        hinh(`M-0.2 -13.2Q-3.2 -15.5 -5.8 -16.2`, null, "phu", "#4D6938");
        hinh(`M0.2 -14.2Q3.2 -16.6 5.6 -17.2`, null, "phu", "#4D6938");
        // Lá trái lớn (đến x = -7.5 cm)
        const laTrai = `M-0.4 ${-10.6 - h * 0.35}Q-4.5 ${-10.6 - h * 0.9} -7.5 ${-10.6 - h * 0.65}Q-5.5 ${-10.6 - h * 0.22} -0.4 ${-10.6 - h * 0.35}Z`;
        hinh(laTrai, "#7E9C57", "chinh");
        net(-0.8, -10.6 - h * 0.38, -6.2, -10.6 - h * 0.62, "ratManh", "#3E542E");
        // Lá phải lớn (đến x = +7.5 cm)
        const laPhai = `M0.4 ${-10.6 - h * 0.42}Q4.5 ${-10.6 - h * 0.96} 7.5 ${-10.6 - h * 0.68}Q5.2 ${-10.6 - h * 0.28} 0.4 ${-10.6 - h * 0.42}Z`;
        hinh(laPhai, "#6B8847", "chinh");
        net(0.8, -10.6 - h * 0.44, 6.2, -10.6 - h * 0.66, "ratManh", "#3B502C");
        // Lá nhỏ phía trên
        if (muc > 0.45) {
          hinh(`M-0.2 ${topY + 3.4}Q-3.2 ${topY + 0.4} -4.6 ${topY + 2.2}Q-2.6 ${topY + 4.4} -0.2 ${topY + 3.4}Z`, "#8EA767", "phu");
          hinh(`M0.2 ${topY + 3.6}Q3.2 ${topY + 0.6} 4.6 ${topY + 2.4}Q2.6 ${topY + 4.6} 0.2 ${topY + 3.6}Z`, "#75924C", "phu");
        }
        // Bông hoa nhỏ trên đỉnh (y cao nhất tại -24.0 cm khi muc=1!)
        if (muc > 0.72) {
          const hy = topY - 0.8;
          for (let i = 0; i < 5; i++) {
            const a = -PI / 2 + (i * TAU) / 5;
            elip(Math.cos(a) * 1.15, hy + Math.sin(a) * 1.15, 0.92, 0.92, mauHoa, "ratManh");
          }
          elip(0, hy, 0.72, 0.72, "#F3AF45", "ratManh");
        } else {
          elip(0, topY, 0.75, 1.0, "#8EA767", "phu");
        }
      },
    },

    // 6. Lọ hồ dán 5x12 cm
    hoDan: {
      ten: "hoDan",
      rong: 5,
      cao: 12,
      kieu: "dung",
      diemCam: [0, -5.2],
      ve(c, o = {}) {
        const mau = o.mau || "#4F7CA8";
        const nap = o.mauNap || "#D44738";
        // Thân lọ trắng ngà (x = -2.5..+2.5, y = -8.0..0)
        hcn(-2.5, -8.0, 5.0, 8.0, 0.85, "#FFF9EA", "khong");
        c.save();
        const clip = new Path2D();
        clip.roundRect(-2.5, -8.0, 5.0, 8.0, 0.85);
        c.clip(clip);
        hcn(0.8, -8.2, 2.0, 8.4, 0, "#EAE0C6", "khong");
        // Nhãn giấy xanh + dải vàng + chữ HỒ
        hcn(-2.6, -6.1, 5.2, 4.3, 0, mau, "phu");
        hcn(-2.6, -2.5, 5.2, 0.65, 0, "#F3AF45", "khong");
        ghiChu("HỒ", 0, -4.3, 1.85, { color: "#FFF8E6", weight: 900 });
        c.restore();
        hcn(-2.5, -8.0, 5.0, 8.0, 0.85, null, "chinh");
        // Cổ vặn có gân
        hcn(-1.65, -9.5, 3.3, 1.6, 0.35, nap, "chinh");
        for (const gx of [-0.9, -0.3, 0.3, 0.9]) net(gx, -9.3, gx, -8.1, "ratManh", "#85261E");
        // Đầu bóp nhọn (đỉnh đúng y = -12.0 cm)
        daGiac([[-0.9, -9.5], [0.9, -9.5], [0.35, -12.0], [-0.35, -12.0]], nap, "chinh");
        net(0.1, -11.8, 0.6, -9.6, "khong", "#85261E");
      },
    },

    // 7. Bút chì dài 17 cm (nằm ngang, đầu nhọn bên phải, thân dày 0.85 cm sát thực tế)
    butChi: {
      ten: "butChi",
      rong: 17,
      cao: 0.85,
      kieu: "nam",
      diemCam: [4.2, -0.425],
      ve(c, o = {}) {
        const mau = o.mau || "#F3AF45";
        const toi = K.shadeHex(mau, -0.2);
        const sang = "#F9D67F";
        // Chiều dài đúng 17.0 cm: x = -8.5..+8.5, dày 0.85 cm: y = -0.85..0
        // Tẩy hồng
        hcn(-8.5, -0.85, 1.35, 0.85, 0.34, "#EC9A96", "chinh");
        hcn(-8.4, -0.32, 1.2, 0.28, 0.12, "#D27975", "khong");
        // Khâu nhôm có gân
        hcn(-7.25, -0.87, 1.45, 0.89, 0.08, "#D4D7D8", "chinh");
        net(-6.8, -0.83, -6.8, -0.02, "ratManh", "#6B6F72");
        net(-6.25, -0.83, -6.25, -0.02, "ratManh", "#6B6F72");
        // Thân lục giác (3 mặt phẳng: sáng trên, chính giữa, tối dưới)
        hcn(-5.8, -0.85, 11.7, 0.85, 0.04, mau, "khong");
        hcn(-5.8, -0.85, 11.7, 0.24, 0, sang, "khong");
        hcn(-5.8, -0.24, 11.7, 0.24, 0, toi, "khong");
        hcn(-5.8, -0.85, 11.7, 0.85, 0.04, null, "chinh");
        if (o.daoChu) {
          c.save();
          c.translate(-0.8, -0.425);
          c.rotate(PI);
          ghiChu("HB", 0, 0, 0.48, { color: "#68421B", weight: 900 });
          c.restore();
        } else {
          ghiChu("HB", -0.8, -0.425, 0.48, { color: "#68421B", weight: 900 });
        }
        // Đầu gọt gỗ + ngòi than chì (tới x = +8.5 cm)
        daGiac([[5.9, -0.85], [8.5, -0.425], [5.9, 0]], "#EDD9B2", "chinh");
        daGiac([[7.65, -0.56], [8.5, -0.425], [7.65, -0.29]], INK_CHUAN, "khong");
        hinh("M5.9 -0.85Q6.28 -0.64 5.9 -0.425Q6.28 -0.21 5.9 0", null, "ratManh", "#8D6D48");
      },
    },

    // 8. Thước kẻ 20 cm, vạch và số đúng (1 đơn vị = 1.000 cm!)
    thuocKe: {
      ten: "thuocKe",
      rong: 20.6, // mép an toàn 0.3 cm hai đầu để vạch 0 và 20 đúng chính xác 20.0 cm!
      cao: 3.4,
      kieu: "nam",
      diemCam: [0, -1.7],
      ve(c, o = {}) {
        const mau = o.mau || "#EAD8A4";
        const toi = K.shadeHex(mau, -0.14);
        // Thân thước gỗ/nhựa vàng kem (mép lề ngoài 0.3 cm mỗi bên)
        hcn(-10.3, -3.4, 20.6, 3.4, 0.38, mau, "khong");
        hcn(-10.3, -0.85, 20.6, 0.85, 0.25, toi, "khong");
        hcn(-10.3, -3.4, 20.6, 3.4, 0.38, null, "chinh");
        // Vạch chi tiết: mỗi 1 cm đúng 1.000 đơn vị từ x = -10.0 (0) đến +10.0 (20)
        for (let i = 0; i <= 20; i++) {
          const tx = -10 + i;
          net(tx, -3.4, tx, -2.35, "phu", INK_CHUAN);
          ghiChu(String(i), tx, -1.62, 0.50, { color: INK_CHUAN, weight: 800 });
          if (i < 20) {
            net(tx + 0.5, -3.4, tx + 0.5, -2.72, "ratManh", INK_CHUAN);
            for (let mm = 1; mm < 10; mm++) {
              if (mm === 5) continue;
              net(tx + mm * 0.1, -3.4, tx + mm * 0.1, -3.02, "ratManh", "rgba(56,40,43,0.65)");
            }
          }
        }
        // Dòng đơn vị + lỗ treo nhỏ gần mép phải dưới
        ghiChu("cm", -9.05, -0.45, 0.45, { color: "#6E5835", weight: 800 });
        elip(9.75, -0.5, 0.22, 0.22, "#FFF8E6", "ratManh");
      },
    },

    // 9. Xấp giấy màu 21x15 cm (khổ A5 chuẩn)
    giayMau: {
      ten: "giayMau",
      rong: 21,
      cao: 15,
      kieu: "nam",
      diemCam: [-7.5, -7.5],
      ve(c, o = {}) {
        const topCol = o.mau || "#E26D54";
        const cat = clamp(Number(o.catTienDo ?? 0), 0, 1);
        const xoay = Number(o.xoayTren ?? 0);
        const daCat = o.daCat || ""; // '' | 'tim' | 'chiecLa' | 'ngoiSao'
        // Các tờ giấy nền xếp hơi lệch mép phải-dưới (nằm gọn trong 21x15 cm)
        if (!o.chiMotTo) {
          hcn(-10.5, -14.2, 20.6, 14.2, 0.25, "#5A8CB9", "phu");
          hcn(-10.3, -14.5, 20.6, 14.2, 0.25, "#F3AF45", "phu");
          hcn(-10.1, -14.8, 20.6, 14.2, 0.25, "#6BA89B", "phu");
        }
        // Tờ trên cùng (rộng 20.2..21.0, hỗ trợ xoay riêng khi cắt!)
        c.save();
        if (xoay) {
          c.translate(-0.4, -7.5);
          c.rotate(xoay);
          c.translate(0.4, 7.5);
        }
        if (daCat === "tim") {
          // Hình trái tim vừa cắt xong (khoe sản phẩm!)
          const heart = "M0 -3.2C-2.0 -1.2 -6.4 -4.5 -6.4 -8.2C-6.4 -11.4 -3.2 -13.0 0 -10.2C3.2 -13.0 6.4 -11.4 6.4 -8.2C6.4 -4.5 2.0 -1.2 0 -3.2Z";
          hinh(heart, topCol, "khong");
          c.save(); c.clip(new Path2D(heart));
          hinh("M0.8 -13.5L7.5 -13.5L7.5 -2.0L0.8 -2.0Z", K.shadeHex(topCol, -0.14), "khong");
          c.restore();
          hinh(heart, null, "chinh");
        } else {
          hcn(-10.5, -15.0, 20.6, 14.4, 0.25, topCol, "khong");
          // Góc phải dưới hơi sẫm & nếp gấp nhẹ
          daGiac([[7.6, -0.6], [10.1, -3.1], [10.1, -0.6]], K.shadeHex(topCol, -0.25), "khong");
          daGiac([[7.6, -0.6], [7.6, -3.1], [10.1, -3.1]], "#FFF4DE", "phu");
          hcn(-10.5, -15.0, 20.6, 14.4, 0.25, null, "chinh");
          // Đường vẽ nét đứt để cắt (hình trái tim hoặc đường thẳng)
          if (o.huongDanCat !== false) {
            c.save();
            c.setLineDash([0.75, 0.55]);
            c.strokeStyle = "#FFF8E6";
            c.lineWidth = doDayNet("phu");
            const heartGuide = "M-0.2 -3.4C-2.0 -1.5 -5.8 -4.4 -5.8 -7.8C-5.8 -10.8 -2.8 -12.2 -0.2 -9.6C2.4 -12.2 5.4 -10.8 5.4 -7.8C5.4 -4.4 1.6 -1.5 -0.2 -3.4Z";
            c.stroke(new Path2D(heartGuide));
            c.restore();
          }
          // Vết đã cắt mở nhẹ theo catTienDo
          if (cat > 0.02) {
            const cutLen = clamp(cat, 0, 1);
            c.save();
            c.strokeStyle = "#4A2923";
            c.lineWidth = doDayNet("phu") * 1.15;
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(10.1, -7.8);
            c.lineTo(lerp(10.1, -0.2, cutLen), lerp(-7.8, -7.8, cutLen));
            c.stroke();
            c.restore();
          }
        }
        c.restore();
      },
    },

    // 10. Kéo dài 14 cm, mở và khép được (mo: 0..1)
    keo: {
      ten: "keo",
      rong: 14,
      cao: 6.4,
      kieu: "nam",
      diemCam: [-4.2, -3.2],
      ve(c, o = {}) {
        const mo = clamp(Number(o.mo ?? 0.25), 0, 1);
        const goc = lerp(0.03, 0.42, mo);
        const mau = o.mau || "#D44738";
        const toi = K.shadeHex(mau, -0.22);
        // Tâm trục ốc tại (0.2, -3.2); cán kéo dài tới x=-7.0, mũi lưỡi kéo tới x=+7.0 => đúng 14.0 cm!
        const cx = 0.2, cy = -3.2;

        // Nửa dưới (lưỡi sau + vòng tay dưới)
        c.save();
        c.translate(cx, cy);
        c.rotate(goc);
        hinh("M-1.2 -0.65L6.5 -0.2Q7.0 0.05 6.4 0.55L-1.2 0.85Z", "#BCC4C7", "chinh");
        net(0.2, 0.25, 5.6, 0.15, "ratManh", "#6A757A");
        hinh("M-0.9 0.2Q-2.3 0.9 -3.6 1.5", null, "dam", INK_CHUAN);
        hinh("M-0.9 0.2Q-2.3 0.9 -3.6 1.5", null, "phu", toi);
        // Vòng cầm dưới (đầu bo tròn tại x = -7.2 -> world x = -7.0)
        elip(-5.1, 1.8, 2.05, 1.35, mau, "chinh", INK_CHUAN, -0.14);
        elip(-5.1, 1.8, 1.2, 0.65, "rgba(255,248,230,0.92)", "phu", INK_CHUAN, -0.14);
        c.restore();

        // Nửa trên (lưỡi trước sáng hơn + vòng tay trên)
        c.save();
        c.translate(cx, cy);
        c.rotate(-goc);
        hinh("M-1.2 0.65L6.5 0.2Q7.0 -0.05 6.4 -0.55L-1.2 -0.85Z", "#E2E8EA", "chinh");
        net(0.2, -0.35, 5.5, -0.2, "ratManh", "#FFFFFF");
        hinh("M-0.9 -0.2Q-2.3 -0.9 -3.6 -1.5", null, "dam", INK_CHUAN);
        hinh("M-0.9 -0.2Q-2.3 -0.9 -3.6 -1.5", null, "phu", mau);
        elip(-5.1, -1.8, 2.05, 1.35, mau, "chinh", INK_CHUAN, 0.14);
        elip(-5.1, -1.8, 1.2, 0.65, "rgba(255,248,230,0.92)", "phu", INK_CHUAN, 0.14);
        c.restore();

        // Đinh chốt đồng có rãnh vít
        elip(cx, cy, 0.68, 0.68, "#F3AF45", "phu");
        net(cx - 0.36, cy - 0.22, cx + 0.36, cy + 0.22, "ratManh", "#5E3B1B");
      },
    },

    // 11. Giỏ mây đựng tối đa 8 quả táo (28x24 cm, hỗ trợ tách lớp sau/trước và ẩn từng quả)
    gioTao: {
      ten: "gioTao",
      rong: 28,
      cao: 24,
      kieu: "dung",
      diemCam: [0, -22.2],
      ve(c, o = {}) {
        const lop = o.lop || "all";
        const soTao = clamp(Math.round(o.soTao ?? 8), 0, 8);
        const anTao = Array.isArray(o.anTao) ? o.anTao : [];
        const mau = o.mau || "#C8955A";
        const toi = K.shadeHex(mau, -0.22);
        const sang = K.shadeHex(mau, 0.14);
        const drawBack = lop === "all" || lop === "sau";
        const drawFront = lop === "all" || lop === "truoc";
        const drawApples = lop === "all" || lop === "tao";

        // Vị trí 8 quả táo xếp 2 tầng trong lòng giỏ (0..3 hàng sau, 4..7 hàng trước)
        const appleSlots = [
          { x: -8.6, y: -13.2, r: 3.15, tilt: -0.14 },
          { x: -2.9, y: -14.2, r: 3.25, tilt: 0.08 },
          { x: 2.9, y: -14.0, r: 3.2, tilt: -0.06 },
          { x: 8.6, y: -13.0, r: 3.1, tilt: 0.16 },
          { x: -6.8, y: -11.4, r: 3.3, tilt: -0.1 },
          { x: -2.1, y: -11.9, r: 3.35, tilt: 0.05 },
          { x: 2.4, y: -11.8, r: 3.35, tilt: -0.08 },
          { x: 7.0, y: -11.2, r: 3.25, tilt: 0.12 },
        ];

        const drawMiniApple = (slot, idx) => {
          const mauTao = idx % 2 === 0 ? "#C95149" : "#D45E52";
          const toiTao = K.shadeHex(mauTao, -0.22);
          c.save();
          c.translate(slot.x, slot.y);
          c.rotate(slot.tilt);
          // Cuống & lá nhỏ
          hinh("M-0.1 -2.3Q0.2 -3.7 0.9 -4.3", null, "phu", "#5B3B2B");
          hinh("M0.1 -3.0Q1.6 -4.0 2.6 -3.1Q1.6 -2.2 0.1 -3.0Z", "#75924C", "ratManh");
          // Thân táo
          const path = "M0 -2.2C-1.7 -3.2 -3.3 -1.8 -3.3 0.2C-3.3 2.1 -1.7 3.0 0 2.7C1.7 3.0 3.3 2.1 3.3 0.2C3.3 -1.8 1.7 -3.2 0 -2.2Z";
          hinh(path, mauTao, "khong");
          c.save();
          c.clip(new Path2D(path));
          hinh("M0.5 -3.4Q1.8 0 0.2 3.2L3.8 3.2L3.8 -3.4Z", toiTao, "khong");
          elip(-1.4, -0.7, 0.55, 1.0, "#F1A792", "khong", null, -0.25);
          c.restore();
          hinh(path, null, "phu");
          c.restore();
        };

        if (drawBack) {
          // Quai giỏ mây cong cao lên y = -24 cm
          hinh("M-11.2 -12.6C-10.2 -23.8 10.2 -23.8 11.2 -12.6", null, "dam", "#6E4A2C");
          c.save();
          c.strokeStyle = INK_CHUAN;
          c.lineWidth = doDayNet("chinh") + 2.6;
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(-11.2, -12.6);
          c.bezierCurveTo(-10.2, -23.8, 10.2, -23.8, 11.2, -12.6);
          c.stroke();
          c.strokeStyle = mau;
          c.lineWidth = doDayNet("chinh") + 0.9;
          c.stroke();
          c.strokeStyle = sang;
          c.lineWidth = Math.max(0.4, doDayNet("ratManh") * 0.8);
          c.setLineDash([1.1, 1.2]);
          c.stroke();
          c.restore();

          // Miệng sau & lòng giỏ tối để táo nổi bật
          elip(0, -12.4, 13.0, 3.0, "#5B3B24", "chinh");
        }

        if (drawApples) {
          for (let i = 0; i < soTao; i++) {
            if (anTao.includes(i)) continue;
            drawMiniApple(appleSlots[i], i);
          }
        }

        if (drawFront) {
          // Thân giỏ mây hình thang bo đáy (cao 12.6 cm, chạm đất tại y = 0)
          const body = "M-13.2 -12.4L13.2 -12.4L9.8 -1.2Q9.2 0 7.6 0L-7.6 0Q-9.2 0 -9.8 -1.2Z";
          hinh(body, mau, "khong");
          c.save();
          c.clip(new Path2D(body));
          // Mảng tối bên phải
          daGiac([[3.4, -12.6], [14.0, -12.6], [10.4, 0.4], [1.4, 0.4]], toi, "khong");
          // Dải sáng trên cạnh trái
          daGiac([[-13.4, -12.4], [-7.8, -12.4], [-5.2, 0.2], [-10.0, 0.2]], sang, "khong");
          // Nan đan ngang & dọc
          for (const gy of [-9.4, -6.4, -3.4]) {
            net(-13.5, gy, 13.5, gy, "ratManh", "rgba(74,46,26,0.48)");
          }
          for (const gx of [-9.2, -5.6, -2.0, 1.8, 5.4, 9.0]) {
            net(gx, -12.4, gx * 0.76, 0, "ratManh", "rgba(74,46,26,0.42)");
          }
          c.restore();
          hinh(body, null, "chinh");
          // Vành miệng giỏ dày bo tròn
          hcn(-13.9, -13.3, 27.8, 2.5, 1.2, sang, "chinh");
          hcn(2.6, -13.1, 11.1, 2.1, 1.0, toi, "khong");
          hcn(-13.9, -13.3, 27.8, 2.5, 1.2, null, "chinh");
          for (let rx = -11.5; rx <= 11.5; rx += 3.8) {
            net(rx, -13.1, rx - 0.8, -10.9, "ratManh", "rgba(74,46,26,0.5)");
          }
        }
      },
    },

    // 12. Hòn đá nhỏ trên đường làng để Nam vấp phải (11x5.5 cm)
    honDa: {
      ten: "honDa",
      rong: 11,
      cao: 5.5,
      kieu: "dung",
      diemCam: [0, -2.8],
      ve(c, o = {}) {
        const mau = o.mau || "#9B9890";
        const toi = K.shadeHex(mau, -0.26);
        const sang = K.shadeHex(mau, 0.16);
        // Bóng chạm đất
        bongCham(0.2, 0.3, 5.6, 1.3, 0.24);
        // Hình đá nhiều cạnh bo mềm (rộng 11 cm: -5.5..+5.5, cao 5.5 cm: -5.5..0)
        const rock = "M-5.4 -0.6Q-5.6 -3.1 -3.0 -4.8Q-0.4 -5.7 2.4 -4.6Q5.2 -3.4 5.4 -0.8Q4.8 0.2 0 0.1Q-4.6 0.2 -5.4 -0.6Z";
        hinh(rock, mau, "khong");
        c.save();
        c.clip(new Path2D(rock));
        // Mảng tối bên phải-dưới
        daGiac([[0.6, -5.8], [6.0, -5.8], [6.0, 0.8], [-0.4, 0.8], [0.2, -2.6]], toi, "khong");
        // Mảng sáng trên-trái
        daGiac([[-5.6, -5.8], [0.8, -5.8], [-1.2, -3.2], [-5.6, -2.2]], sang, "khong");
        // Vệt nứt nhỏ đặc trưng đá cuội
        net(-1.8, -3.2, 0.2, -2.4, "ratManh", "rgba(56,40,43,0.45)");
        elip(-2.5, -1.5, 0.4, 0.26, "rgba(56,40,43,0.22)", "khong");
        c.restore();
        hinh(rock, null, "chinh");
        // Vài sợi cỏ nhỏ mọc sát chân đá bên trái
        net(-5.2, 0, -5.9, -2.1, "ratManh", "#556E3E");
        net(-4.6, 0, -4.4, -1.7, "ratManh", "#6A844A");
      },
    },

    // 13. Rãnh đất/bùn nhỏ ven đường làm bẩn 3 quả táo rơi (56x12 cm)
    ranhDat: {
      ten: "ranhDat",
      rong: 56,
      cao: 12,
      kieu: "nam",
      diemCam: [0, -4.5],
      ve(c, o = {}) {
        const mauDat = o.mau || "#7F5D42";
        const mauBun = o.mauBun || "#5B402D";
        const mauVienCo = o.mauCo || "#6B8648";
        // Gờ đất ẩm quanh miệng rãnh
        const outer = "M-27.8 -4.4Q-21 -11.4 -6 -10.8Q10 -11.8 27.8 -5.0Q26.5 0.2 11 -0.2Q-9 0.4 -27.8 -4.4Z";
        hinh(outer, mauDat, "khong");
        // Mảng bùn lõm sẫm màu bên trong rãnh
        const inner = "M-23.6 -4.6Q-14 -9.2 1 -8.4Q14 -9.0 23.4 -5.0Q20 -1.2 4 -1.6Q-12 -1.0 -23.6 -4.6Z";
        hinh(inner, mauBun, "khong");
        // Vũng nước bùn đọng hơi ánh sáng xám-nâu
        elip(-5.5, -5.2, 8.5, 1.85, "#463124", "khong", null, -0.04);
        elip(9.2, -4.8, 6.2, 1.4, "#463124", "khong", null, 0.06);
        elip(-8.2, -5.6, 3.2, 0.55, "rgba(218,205,180,0.34)", "khong");
        elip(7.8, -5.2, 2.2, 0.42, "rgba(218,205,180,0.28)", "khong");
        // Viền đất mảnh & bụi cỏ nhỏ bám ven rãnh
        hinh(outer, null, "phu", "#4B3526");
        const tufts = [-24.5, -17.2, -10.8, 12.6, 20.4, 24.8];
        for (let i = 0; i < tufts.length; i++) {
          const tx = tufts[i];
          const ty = i % 2 === 0 ? -9.2 : -8.6;
          net(tx, ty + 1.0, tx - 1.2, ty - 2.2, "ratManh", mauVienCo);
          net(tx + 0.5, ty + 1.0, tx + 1.0, ty - 2.6, "ratManh", "#4F6B35");
        }
        // Vài hòn sỏi/đất vón quanh mép
        elip(-14.5, -1.8, 1.2, 0.6, "#8F6F52", "ratManh");
        elip(3.6, -1.4, 0.9, 0.48, "#9B9890", "ratManh");
        elip(17.8, -2.1, 1.35, 0.65, "#8C6B4E", "ratManh");
      },
    },

    // 14. Cặp sách học sinh tiểu học (28x34 cm, đặt đứng dưới đất/bàn hoặc đeo lưng)
    capSach: {
      ten: "capSach",
      rong: 28,
      cao: 34,
      kieu: "dung",
      diemCam: [0, -31.5],
      ve(c, o = {}) {
        const mau = o.mau || "#D76343";
        const toi = K.shadeHex(mau, -0.22);
        const sang = K.shadeHex(mau, 0.14);
        // Quai xách trên đỉnh (y = -34.0 cm)
        hinh("M-5.2 -29.2Q0 -34.0 5.2 -29.2", null, "dam", toi);
        hinh("M-5.2 -29.2Q0 -34.0 5.2 -29.2", null, "phu");
        // Hai túi hông nhỏ (x = -14..+14 cm)
        hcn(-14.0, -15.5, 3.6, 13.0, 1.1, toi, "chinh");
        hcn(10.4, -15.5, 3.6, 13.0, 1.1, toi, "chinh");
        // Thân chính bo tròn
        hcn(-11.2, -30.0, 22.4, 30.0, 3.6, mau, "khong");
        c.save();
        const clip = new Path2D();
        clip.roundRect(-11.2, -30.0, 22.4, 30.0, 3.6);
        c.clip(clip);
        // Mảng tối bên phải + túi trước
        hcn(3.8, -30.2, 8.2, 30.4, 0, toi, "khong");
        hcn(-8.0, -13.0, 16.0, 11.2, 1.8, sang, "phu");
        net(-6.6, -9.8, 6.6, -9.8, "ratManh", toi);
        // Nắp cặp cong + khóa bấm màu kem/vàng
        hinh("M-11.8 -30.4L11.8 -30.4L11.8 -19.2Q0 -14.8 -11.8 -19.2Z", sang, "phu");
        c.restore();
        hcn(-11.2, -30.0, 22.4, 30.0, 3.6, null, "chinh");
        // Khóa gài cặp hai bên + phản quang an toàn giữa nắp
        hcn(-7.2, -19.8, 3.0, 4.6, 0.8, "#F3AF45", "phu");
        hcn(4.2, -19.8, 3.0, 4.6, 0.8, "#F3AF45", "phu");
        hcn(-3.6, -24.0, 7.2, 2.2, 0.7, "#FFF5D8", "ratManh");
        // Đế cao su đen chạm đất
        hcn(-10.2, -1.6, 20.4, 1.6, 0.5, "#4E3A34", "phu");
      },
    },

    // 15. Hộp bút học sinh (20x7 cm, hỗ trợ mở nắp mo: 0..1)
    hopBut: {
      ten: "hopBut",
      rong: 20,
      cao: 7,
      kieu: "nam",
      diemCam: [0, -3.5],
      ve(c, o = {}) {
        const mau = o.mau || "#5A8CB9";
        const toi = K.shadeHex(mau, -0.2);
        const sang = K.shadeHex(mau, 0.16);
        const mo = clamp(Number(o.mo ?? 0), 0, 1);
        // Đáy hộp bút (rộng đúng 20.0 cm: -10..+10, cao 7.0 cm: -7..0)
        hcn(-10.0, -7.0, 20.0, 7.0, 1.5, mau, "khong");
        c.save();
        const clip = new Path2D();
        clip.roundRect(-10.0, -7.0, 20.0, 7.0, 1.5);
        c.clip(clip);
        // Bên trong tối nếu nắp mở (mo > 0.1)
        if (mo > 0.08) {
          hcn(-9.2, -6.2, 18.4, 3.2 + mo * 1.4, 0.6, "#2E3A4A", "khong");
          // Đầu tẩy/bút màu lấp ló bên trong (trừ khi coBut=false)
          if (o.coBut !== false) {
            hcn(-7.8, -5.6, 12.2, 1.1, 0.2, "#D44738", "ratManh");
            hcn(-6.8, -4.4, 11.4, 1.0, 0.2, "#5FB7A5", "ratManh");
          }
        } else {
          hcn(-10.0, -2.0, 20.0, 2.0, 0, toi, "khong");
          // Dải trang trí + khóa kéo giữa
          hcn(-10.0, -5.2, 20.0, 1.5, 0, sang, "khong");
          net(-9.4, -3.5, 9.4, -3.5, "ratManh", "#2F485E");
          elip(6.2, -3.5, 0.75, 0.75, "#F3AF45", "ratManh");
        }
        // Miếng vải nhỏ ghi tên góc trái
        hcn(-7.8, -2.4, 5.2, 1.6, 0.4, "#FFF5D8", "ratManh");
        c.restore();
        hcn(-10.0, -7.0, 20.0, 7.0, 1.5, null, "chinh");

        // Nắp trên bật mở theo góc mo (bản lề ở mép trên y = -7.0)
        if (mo > 0.08) {
          c.save();
          c.translate(-9.8, -7.0);
          c.rotate(-mo * 0.62);
          hcn(0, -1.7, 19.6, 1.9, 0.6, sang, "chinh");
          hcn(13.6, -1.7, 5.8, 1.9, 0.5, mau, "khong");
          hcn(0, -1.7, 19.6, 1.9, 0.6, null, "chinh");
          c.restore();
        }
      },
    },

    // 16. Quyển vở ô ly mở trên bàn (30x21 cm, 2 trang A5 ghép lại)
    voGhi: {
      ten: "voGhi",
      rong: 30,
      cao: 21,
      kieu: "nam",
      diemCam: [-10, -10.5],
      ve(c, o = {}) {
        const mauBia = o.mauBia || "#5FB7A5";
        const w = 30.0;
        const h = 21.0;
        // Bìa cứng lòi nhẹ 0.5 cm mỗi cạnh
        hcn(-w / 2, -h, w, h, 0.5, mauBia, "chinh");
        // Hai trang giấy kem nằm phẳng
        hcn(-w / 2 + 0.6, -h + 0.6, w / 2 - 0.6, h - 1.2, 0.25, "#FFFDF4", "phu");
        hcn(0, -h + 0.6, w / 2 - 0.6, h - 1.2, 0.25, "#FAF4E2", "phu");
        // Dòng kẻ ngang xanh nhạt & lề đỏ mỗi trang
        const lineCol = "rgba(90,140,185,0.34)";
        for (let gy = -h + 2.6; gy <= -1.6; gy += 1.6) {
          net(-w / 2 + 1.2, gy, -0.5, gy, "ratManh", lineCol);
          net(0.5, gy, w / 2 - 1.2, gy, "ratManh", lineCol);
        }
        net(-w / 2 + 3.4, -h + 0.8, -w / 2 + 3.4, -0.8, "ratManh", "rgba(212,71,56,0.42)");
        net(2.8, -h + 0.8, 2.8, -0.8, "ratManh", "rgba(212,71,56,0.42)");
        // Gáy giữa sẫm màu
        net(0, -h + 0.6, 0, -0.6, "phu", "#8A7D69");
        // Dải giấy nhỏ phía trên có ghi đề bài ngắn
        if (o.tieuDe) {
          ghiChu(o.tieuDe, -7.2, -h + 2.0, 0.9, { color: "#272849", weight: 800 });
        }
      },
    },

    // 17. Bản đồ công viên dã ngoại (34x24 cm mở rộng; hoặc 12x24 cm khi gapGon: true)
    banDoCongVien: {
      ten: "banDoCongVien",
      rong: 34,
      cao: 24,
      kieu: "nam",
      diemCam: [-14.0, -10.0],
      ve(c, o = {}) {
        const w = 34.0;
        const h = 24.0;
        const gapGon = !!o.gapGon;
        const nhanManhTiLe = clamp(Number(o.nhanManhTiLe ?? 0), 0, 1);
        const nhanManhDuongTat = clamp(Number(o.nhanManhDuongTat ?? 0), 0, 1);
        const tiLeText = o.tiLeText || "1 : 10 000";

        if (gapGon) {
          // Bản đồ gấp gọn 3 nếp (12x24 cm)
          hcn(-6.0, -24.0, 12.0, 24.0, 0.7, "#FAF0D3", "chinh");
          hcn(-5.0, -23.0, 10.0, 22.0, 0.4, "#E9F0DA", "khong");
          // Dải cỏ + đường nhỏ + mái lều biểu tượng trên bìa gấp
          hinh("M-5.0 -8.5Q0 -13.5 5.0 -7.5L5.0 -1.0L-5.0 -1.0Z", "#B9CB93", "khong");
          hinh("M-4.2 -19.2Q1.0 -15.0 3.6 -9.0", null, "dam", "#E2C890");
          hinh("M-4.2 -19.2Q1.0 -15.0 3.6 -9.0", null, "ratManh", "#B89B62");
          daGiac([[0.6, -15.4], [3.6, -15.4], [2.1, -18.2]], "#D44738", "phu");
          net(-1.5, -23.8, -1.5, -0.2, "ratManh", "rgba(120,96,64,0.35)");
          hcn(-5.2, -5.2, 10.4, 3.2, 0.35, "#FFF7E2", "phu");
          ghiChu("BẢN ĐỒ", 0, -3.5, 1.85, { color: "#272849", weight: 900 });
          return;
        }

        // Bóng viền giấy nhẹ
        hcn(-w / 2 + 0.5, -h + 0.5, w, h, 0.7, "rgba(56,40,43,0.14)", "khong");
        // Nền giấy kem ấm chia 3 nếp gấp dọc
        hcn(-w / 2, -h, w, h, 0.65, "#FAF0D3", "chinh");
        c.save();
        const clip = new Path2D();
        clip.roundRect(-w / 2 + 0.7, -h + 0.7, w - 1.4, h - 1.4, 0.4);
        c.clip(clip);

        // Nền cỏ xanh dịu trong lòng bản đồ
        hcn(-w / 2, -h, w, h, 0, "#DCE5C3", "khong");
        // Bãi cỏ rộng & gò đồi nhạt
        hinh("M-17 -19Q-8 -24 2 -18Q10 -14 17 -20L17 -24L-17 -24Z", "#C7D5A7", "khong");
        hinh("M-17 -7Q-6 -12 5 -5Q12 -1 17 -6L17 0L-17 0Z", "#C2D1A0", "khong");
        // Hồ nước xanh ngọc nhỏ phía trên phải
        elip(4.2, -17.6, 5.4, 3.0, "#8CC0CA", "phu", "#5C8994", -0.18);
        elip(3.2, -18.2, 2.2, 0.85, "rgba(255,253,245,0.42)", "khong", null, -0.18);

        // Đường đi vòng chính (từ CỔNG trái dưới -> vòng lên -> KHU CẮM TRẠI phải trên)
        const duongChinh = "M-11.2 -8.2C-7.8 -14.8 -2.5 -13.5 0.6 -11.0C3.8 -8.6 7.8 -9.2 10.6 -15.2";
        c.save();
        c.lineCap = "round";
        c.lineJoin = "round";
        c.strokeStyle = "#B69C6B";
        c.lineWidth = doDayNet("chinh") + 2.0;
        c.stroke(new Path2D(duongChinh));
        c.strokeStyle = "#F0DCAC";
        c.lineWidth = doDayNet("chinh") + 0.9;
        c.stroke(new Path2D(duongChinh));
        c.restore();

        // Đường tắt thẳng nét đứt xanh ngọc (gần hơn hẳn!)
        const duongTat = "M-10.6 -8.4L10.2 -15.0";
        c.save();
        c.setLineDash([1.15, 0.9]);
        c.lineCap = "round";
        c.strokeStyle = nhanManhDuongTat > 0.1 ? "#D44738" : "#4E9A8A";
        c.lineWidth = doDayNet(nhanManhDuongTat > 0.2 ? "dam" : "phu") * (1 + nhanManhDuongTat * 0.45);
        c.stroke(new Path2D(duongTat));
        c.restore();

        // Cụm cây nhỏ rải trên bản đồ (xếp bất đối xứng)
        const trees = [
          [-13.0, -17.8, 1.8], [-9.2, -19.2, 1.5], [-4.8, -19.6, 1.6],
          [-2.6, -5.8, 1.7], [2.4, -4.8, 1.5], [12.4, -10.8, 1.8],
          [13.6, -18.8, 1.5], [-13.4, -3.8, 1.4],
        ];
        for (const [tx, ty, tr] of trees) {
          elip(tx, ty, tr, tr * 0.85, "#7E9C57", "ratManh", "#4B6334");
          elip(tx - tr * 0.25, ty - tr * 0.22, tr * 0.42, tr * 0.36, "#98B46E", "khong");
        }

        // Bóng nếp gấp 3 phần (một mảng hơi tối giữa, một mảng sáng bên phải)
        hcn(-5.6, -h, 11.2, h, 0, "rgba(110,88,52,0.06)", "khong");
        net(-5.6, -h, -5.6, 0, "ratManh", "rgba(110,88,52,0.28)");
        net(5.6, -h, 5.6, 0, "ratManh", "rgba(110,88,52,0.28)");

        // Điểm CỔNG (bên trái dưới)
        elip(-11.2, -8.2, 1.35, 1.35, "#4F7CA8", "phu");
        elip(-11.2, -8.2, 0.55, 0.55, "#FFF8E6", "khong");
        hcn(-14.6, -6.4, 6.8, 2.3, 0.45, "#FFF8E6", "ratManh");
        ghiChu("CỔNG", -11.2, -5.2, 1.15, { color: "#272849", weight: 900 });

        // Điểm KHU CẮM TRẠI (bên phải trên — biểu tượng lều nhỏ)
        elip(10.6, -15.2, 1.35, 1.35, "#D44738", "phu");
        daGiac([[8.7, -16.8], [12.5, -16.8], [10.6, -19.6]], "#D44738", "phu");
        daGiac([[10.0, -16.8], [11.2, -16.8], [10.6, -18.2]], "#38282B", "khong");
        hcn(6.2, -14.0, 8.8, 2.3, 0.45, "#FFF8E6", "ratManh");
        ghiChu("TRẠI", 10.6, -12.8, 1.15, { color: "#9C2F24", weight: 900 });

        // La bàn mini góc trên trái
        const bx = -13.6, by = -20.8;
        elip(bx, by, 1.65, 1.65, "#FFF8E6", "ratManh");
        daGiac([[bx, by - 1.35], [bx + 0.45, by], [bx - 0.45, by]], "#D44738", "khong");
        daGiac([[bx, by + 1.35], [bx + 0.45, by], [bx - 0.45, by]], "#6E7B82", "khong");
        ghiChu("B", bx, by - 2.15, 0.9, { color: "#272849", weight: 900 });

        // Ô ghi chú TỈ LỆ góc dưới phải (làm nổi bật khi nhanManhTiLe > 0)
        const scaleFill = nhanManhTiLe > 0.1 ? "#FFE799" : "#FFF8E6";
        const scaleBorder = nhanManhTiLe > 0.1 ? "#D44738" : INK_CHUAN;
        hcn(4.2, -5.0, 11.6, 3.8, 0.55, scaleFill, nhanManhTiLe > 0.1 ? "dam" : "phu", scaleBorder);
        ghiChu("TỈ LỆ", 10.0, -3.9, 0.95, { color: "#8F2A20", weight: 900 });
        ghiChu(tiLeText, 10.0, -2.35, 1.35, { color: "#272849", weight: 900 });

        // Viền trong bản đồ
        c.restore();
        hcn(-w / 2, -h, w, h, 0.65, null, "chinh");
      },
    },

    // 18. Lều cắm trại (175x125 cm, gốc (0,0) chạm đất, y âm hướng lên)
    leuCamTrai: {
      ten: "leuCamTrai",
      rong: 175,
      cao: 125,
      kieu: "dung",
      diemCam: [0, -60],
      ve(c, o = {}) {
        const mau = o.mau || "#DF7E48";
        const toi = K.shadeHex(mau, -0.22);
        const sang = o.mauPhu || "#FFF3D2";
        const xanh = o.mauVien || "#4E9A8A";
        // Bóng chạm đất
        bongCham(0, 1.5, 92, 10.5, 0.22);

        // Cờ tam giác nhỏ trên đỉnh lều (đỉnh y = -125 cm)
        net(0, -104, 0, -124.5, "dam", "#5E4335");
        daGiac([[0, -124.5], [22, -118.0], [0, -111.5]], "#D44738", "phu");

        // Dây chằng & cọc gỗ hai bên
        net(-78, -28, -94, -1.5, "phu", "#7B5E42");
        net(78, -28, 94, -1.5, "phu", "#7B5E42");
        hcn(-96, -8, 4.2, 8.5, 1.0, "#75513E", "phu");
        hcn(91.8, -8, 4.2, 8.5, 1.0, "#75513E", "phu");

        // Thân lều vòm lớn (rộng 175 cm: x=-87.5..+87.5, cao tới -105)
        const than = "M-84 0L-70 -56Q-48 -104 0 -106Q48 -104 70 -56L84 0Z";
        hinh(than, mau, "khong");
        c.save();
        c.clip(new Path2D(than));
        // Mảng tối bên phải tạo khối giấy cắt 3D
        hinh("M14 -110Q62 -82 88 4L24 4Q12 -52 14 -110Z", toi, "khong");
        // Sọc ngang kem & xanh ngọc đặc trưng lều dã ngoại
        hcn(-90, -28, 180, 12, 0, sang, "khong");
        hcn(-90, -16, 180, 7, 0, xanh, "khong");
        // Sọc mái trên
        daGiac([[-42, -110], [-18, -110], [-52, -28], [-82, -28]], sang, "khong");
        c.restore();
        hinh(than, null, "chinh");

        // Cửa lều tam giác mở tối màu + hai vạt rèm kéo sang hai bên
        daGiac([[-34, 0], [34, 0], [0, -76]], "#3E2E2B", "chinh");
        // Thảm trải nhỏ lộ ra bên trong cửa lều
        daGiac([[-24, 0], [24, 0], [18, -10], [-18, -10]], "#E7C67A", "phu");
        // Hai vạt cửa vén sang hai bên + dây buộc
        daGiac([[-34, 0], [-16, -24], [0, -76], [-48, -18]], sang, "phu");
        daGiac([[34, 0], [16, -24], [0, -76], [48, -18]], "#EFE0B8", "phu");
        // Đường sống giữa mái lều
        net(0, -106, 0, -76, "phu", INK_CHUAN);
        // Đường viền đáy lều chạm đất
        hcn(-86, -4.5, 172, 4.5, 1.5, xanh, "chinh");
      },
    },

    // 19. Nhãn giá giấy dán trên vở và hộp bút màu (11x5.2 cm, gốc (0,0) chạm đáy nhãn)
    nhanGia: {
      ten: "nhanGia",
      rong: 11,
      cao: 5.2,
      kieu: "nam",
      diemCam: [0, -2.6],
      ve(c, o = {}) {
        const gia = String(o.gia || "11.000đ");
        const mau = o.mau || "#FFF8DC";
        const vien = o.mauVien || "#D44738";
        // Bóng dán nhẹ
        hcn(-5.3, -4.9, 11.0, 5.1, 0.7, "rgba(56,40,43,0.16)", "khong");
        // Miếng giấy nhãn giá vát góc kiểu cửa hàng VPP
        hcn(-5.5, -5.2, 11.0, 5.2, 0.7, mau, "phu", vien);
        // Đường viền trang trí phía trên màu đỏ/xanh
        hcn(-5.5, -5.2, 11.0, 1.15, 0.5, vien, "khong");
        // Lỗ xỏ dây nhỏ bên trái
        elip(-4.2, -2.4, 0.45, 0.45, "#E8D7B2", "ratManh", vien);
        // Chữ giá tiền sắc nét
        ghiChu(gia, 0.45, -2.05, Number(o.coChu || 2.15), {
          color: o.mauChu || "#38282B",
          weight: 900,
        });
      },
    },

    // 20. Vở đóng gáy có nhãn giá 11.000đ (18x24 cm, gốc (0,0) chạm đáy, hỗ trợ xếp chồng soQuyen)
    voDongBia: {
      ten: "voDongBia",
      rong: 18,
      cao: 24,
      kieu: "dung",
      diemCam: [0, -10.5],
      ve(c, o = {}) {
        const mauBia = o.mauBia || "#5A8CB9";
        const toi = K.shadeHex(mauBia, -0.22);
        const sang = K.shadeHex(mauBia, 0.14);
        const soQuyen = clamp(Math.round(o.soQuyen ?? 1), 1, 3);
        const hienGia = o.hienGia !== false;
        const gia = String(o.gia || "11.000đ");
        const veMotQuyen = (ox, oy, col, idx) => {
          const d = K.shadeHex(col, -0.2);
          const l = K.shadeHex(col, 0.14);
          c.save();
          c.translate(ox, oy);
          // Cạnh trang giấy bên phải (độ dày thật ~1.2 cm)
          hcn(7.4, -23.4, 1.5, 22.8, 0.25, "#FFF9EA", "phu");
          net(8.0, -23.0, 8.0, -1.0, "ratManh", "#C8BA99");
          // Mặt bìa trước (x=-9..+7.6, y=-24..0)
          hcn(-9.0, -24.0, 16.8, 24.0, 0.8, col, "chinh");
          // Gáy vải đóng sách bên trái
          hcn(-9.0, -24.0, 3.0, 24.0, 0.7, d, "phu");
          // Dải sáng trang trí + 3 đường ô kẻ trên bìa
          hcn(-5.4, -22.2, 11.4, 1.6, 0.4, l, "khong");
          // Khung nhãn tên vở kem
          hcn(-4.6, -18.8, 10.2, 5.4, 0.6, "#FFF8E6", "phu");
          ghiChu(o.tieuDe || "VỞ Ô LY", 0.5, -16.9, 1.6, { color: "#272849", weight: 900 });
          net(-3.6, -14.8, 4.6, -14.8, "ratManh", "rgba(90,140,185,0.55)");
          // Góc bóng nhẹ dưới phải
          hcn(-9.0, -1.4, 16.8, 1.4, 0.3, "rgba(56,40,43,0.12)", "khong");
          // Nhãn giá dán ở góc dưới phải (chỉ rõ trên quyển trước cùng)
          if (hienGia && idx === soQuyen - 1) {
            c.save();
            c.translate(1.4, -3.6);
            c.rotate(-0.08);
            ITEMS.nhanGia.ve(c, { gia, mau: "#FFF8DC", mauVien: "#D44738", coChu: 2.05 });
            c.restore();
          }
          c.restore();
        };

        const cols = [mauBia, "#6BA89B", "#E07A5F"];
        for (let i = 0; i < soQuyen; i++) {
          const ox = (i - (soQuyen - 1) * 0.5) * 1.8;
          const oy = -i * 1.4;
          veMotQuyen(ox, oy, cols[i % cols.length], i);
        }
        void toi;
        void sang;
      },
    },

    // 21. Hộp bút màu có nhãn giá 19.000đ (20x16 cm, gốc (0,0) chạm đáy)
    hopButMau: {
      ten: "hopButMau",
      rong: 20,
      cao: 16,
      kieu: "dung",
      diemCam: [0, -7.8],
      ve(c, o = {}) {
        const mau = o.mau || "#F3AF45";
        const toi = K.shadeHex(mau, -0.20);
        const sang = K.shadeHex(mau, 0.16);
        const hienGia = o.hienGia !== false;
        const gia = String(o.gia || "19.000đ");

        // Hàng 6 cây bút màu nhô đầu lên khỏi miệng hộp (đỉnh tới y = -16 cm)
        const mauBut = ["#D44738", "#E67E51", "#F2C94C", "#5FB7A5", "#4F7CA8", "#8A63B0"];
        for (let i = 0; i < mauBut.length; i++) {
          const bx = -7.0 + i * 2.8;
          hcn(bx - 1.05, -13.2, 2.1, 4.4, 0.3, mauBut[i], "phu");
          daGiac([[bx - 1.05, -13.2], [bx, -16.0], [bx + 1.05, -13.2]], "#EDD9B2", "ratManh");
          daGiac([[bx - 0.38, -15.0], [bx, -16.0], [bx + 0.38, -15.0]], mauBut[i], "khong");
        }

        // Thân hộp bút màu giấy cứng (x = -10..+10, y = -11.4..0)
        hcn(-10.0, -11.4, 20.0, 11.4, 1.0, mau, "khong");
        c.save();
        const clip = new Path2D();
        clip.roundRect(-10.0, -11.4, 20.0, 11.4, 1.0);
        c.clip(clip);
        // Mảng tối bên phải + dải trang trí cầu vồng
        hcn(4.2, -11.6, 6.2, 11.8, 0, toi, "khong");
        hcn(-10.2, -11.6, 20.4, 2.0, 0, sang, "khong");
        // Sọc 3 màu nhỏ mặt trước
        hcn(-10.2, -8.4, 20.4, 1.0, 0, "#D44738", "khong");
        hcn(-10.2, -7.2, 20.4, 0.9, 0, "#5FB7A5", "khong");
        // Chữ tiêu đề hộp
        ghiChu("BÚT MÀU", -3.2, -4.4, 1.9, { color: "#38282B", weight: 900 });
        c.restore();
        hcn(-10.0, -11.4, 20.0, 11.4, 1.0, null, "chinh");

        // Nhãn giá 19.000đ góc phải dưới
        if (hienGia) {
          c.save();
          c.translate(3.8, -1.6);
          c.rotate(0.06);
          ITEMS.nhanGia.ve(c, { gia, mau: "#FFF8DC", mauVien: "#4F7CA8", coChu: 2.0 });
          c.restore();
        }
      },
    },

    // 22. Kệ gỗ văn phòng phẩm bày vở và hộp bút màu (146x168 cm, gốc (0,0) chạm sàn)
    keVanPhongPham: {
      ten: "keVanPhongPham",
      rong: 146,
      cao: 168,
      kieu: "dung",
      diemCam: [0, -84],
      ve(c, o = {}) {
        const w = 146;
        const h = 168;
        const x0 = -w / 2;
        const y0 = -h;
        const soVo = o.soVo !== undefined ? clamp(Math.round(o.soVo), 0, 3) : 3;
        const coHopBut = o.coHopBut !== false;
        const hienGia = o.hienGia !== false;

        // Bóng chạm sàn
        bongCham(0, 1.2, w * 0.52, 6.2, 0.2);
        // Biển tên kệ nhỏ trên đỉnh
        hcn(-36, y0 - 13, 72, 14, 2.2, "#5FB7A5", "chinh");
        ghiChu("VĂN PHÒNG PHẨM", 0, y0 - 5.5, 5.2, { color: "#FFF8E6", weight: 900 });

        // Thân kệ gỗ ấm
        hcn(x0, y0, w, h, 3.2, "#9B6D4B", "chinh");
        hcn(x0 + 6, y0 + 7, w - 12, h - 14, 1.8, "#6E4A30", "phu");

        // 3 tầng kệ gỗ
        const tangY = [-116, -64, -12];
        for (const ty of tangY) {
          hcn(x0 + 5, ty, w - 10, 6.2, 0.8, "#B88458", "chinh");
          hcn(x0 + 5, ty + 4.0, w - 10, 2.2, 0, "#7E563B", "khong");
        }

        // Tầng trên (-116): hộp bút dự phòng, lọ bút & chồng sổ trang trí
        const backCols = ["#5FB7A5", "#D44738", "#F3AF45", "#4F7CA8", "#8EA767"];
        for (let i = 0; i < 6; i++) {
          const bx = -58 + i * 11;
          hcn(bx, -148, 8.5, 32, 1.0, backCols[i % backCols.length], "phu");
          net(bx + 1.5, -142, bx + 7.0, -142, "ratManh", "rgba(255,248,230,0.7)");
        }
        // Ống cắm bút nhỏ bên phải tầng trên
        hcn(26, -138, 16, 22, 1.5, "#E8D7B2", "phu");
        for (let i = 0; i < 4; i++) {
          net(29 + i * 3.4, -138, 28 + i * 3.8, -152 - (i % 2) * 3, "dam", backCols[i % backCols.length]);
        }
        // Gấu nhỏ/chậu cây mini trang trí kệ trên cùng
        c.save();
        c.translate(54, -116);
        c.scale(0.85, 0.85);
        ITEMS.chauCay.ve(c, { muc: 0.78 });
        c.restore();

        // Tầng giữa (-64): CHÍNH LÀ VỞ 11.000đ & HỘP BÚT MÀU 19.000đ tương tác!
        const voCols = ["#5A8CB9", "#6BA89B", "#E07A5F"];
        for (let i = 0; i < soVo; i++) {
          c.save();
          c.translate(-46 + i * 24, -64);
          ITEMS.voDongBia.ve(c, {
            mauBia: voCols[i % voCols.length],
            soQuyen: 1,
            hienGia: hienGia && i === 1,
            gia: "11.000đ",
          });
          c.restore();
        }
        if (coHopBut) {
          c.save();
          c.translate(38, -64);
          c.scale(1.15, 1.15);
          ITEMS.hopButMau.ve(c, { hienGia, gia: "19.000đ" });
          c.restore();
        }

        // Tầng dưới (-12): cặp sách, xấp giấy màu, lọ hồ dán
        c.save();
        c.translate(-44, -12);
        c.scale(0.95, 0.95);
        ITEMS.capSach.ve(c, { mau: "#D76343" });
        c.restore();
        c.save();
        c.translate(6, -12);
        ITEMS.capSach.ve(c, { mau: "#4F7CA8" });
        c.restore();
        c.save();
        c.translate(46, -12);
        c.scale(1.4, 1.4);
        ITEMS.hoDan.ve(c, {});
        c.restore();
      },
    },

    // 23. Quầy thanh toán có máy tính tiền (165x92 cm, gốc (0,0) chạm sàn)
    quayThanhToan: {
      ten: "quayThanhToan",
      rong: 165,
      cao: 92,
      kieu: "dung",
      diemCam: [0, -78],
      ve(c, o = {}) {
        const w = 165;
        const h = 92;
        const x0 = -w / 2;
        const lop = o.lop || "all";

        if (lop === "all" || lop === "than") {
          bongCham(0, 1.5, w * 0.52, 6.8, 0.22);
          // Thân quầy gỗ ấm + ốp nan dọc tinh tế
          hcn(x0, -h + 8, w, h - 8, 3.0, "#C99666", "chinh");
          hcn(x0 + 8, -h + 18, w - 16, h - 26, 2.0, "#A9764C", "phu");
          for (let gx = x0 + 20; gx < x0 + w - 16; gx += 18) {
            net(gx, -h + 20, gx, -10, "ratManh", "rgba(76,55,43,0.28)");
          }
          // Dải biển "THANH TOÁN" chính diện quầy
          hcn(-44, -56, 88, 22, 2.8, "#3D678A", "chinh");
          ghiChu("THANH TOÁN", 0, -45, 7.6, { color: "#FFF8E6", weight: 900 });
          // Mặt bàn quầy dày rộng hơn thân
          hcn(x0 - 5, -h, w + 10, 10.5, 2.2, "#DCAC7B", "chinh");
          hcn(x0 - 5, -h + 7.2, w + 10, 3.3, 0.8, "#A9764C", "khong");
          hcn(x0 - 5, -h, w + 10, 10.5, 2.2, null, "chinh");
        }

        if (lop === "all" || lop === "may") {
          // Máy tính tiền cổ điển đặt trên mép phải quầy (x = 40, y = -92)
          const mx = 42;
          const my = -h;
          hcn(mx - 20, my - 10, 40, 10, 1.5, "#6E7B82", "chinh");
          // Khe ngăn kéo tiền
          net(mx - 15, my - 5, mx + 15, my - 5, "ratManh", "#38282B");
          elip(mx, my - 3, 1.6, 1.0, "#F3AF45", "khong");
          // Thân phím nghiêng
          daGiac([[mx - 18, my - 10], [mx + 18, my - 10], [mx + 14, my - 24], [mx - 14, my - 24]], "#8E9CA3", "chinh");
          for (let r = 0; r < 2; r++) {
            for (let col = 0; col < 4; col++) {
              hcn(mx - 11 + col * 6.2, my - 21 + r * 4.8, 4.4, 3.2, 0.6, "#FFF8E6", "ratManh");
            }
          }
          // Cột & màn hình số tiền
          hcn(mx - 2.5, my - 36, 5, 13, 0.8, "#6E7B82", "phu");
          hcn(mx - 16, my - 46, 32, 13, 1.6, "#476050", "chinh");
          ghiChu(String(o.manHinh || "41.000"), mx, my - 39.2, 5.2, { color: "#C8F59C", weight: 900 });
        }
      },
    },

    // 24. Cô nhân viên bán hàng đứng quầy thanh toán (cao ~160 cm, gốc (0,0) chạm sàn)
    nhanVienBanHang: {
      ten: "nhanVienBanHang",
      rong: 56,
      cao: 160,
      kieu: "dung",
      diemCam: [-20, -96],
      ve(c, o = {}) {
        const mauAo = o.mauAo || "#FFF7E6";
        const mauTapDe = o.mauTapDe || "#5FB7A5";
        const toiTapDe = K.shadeHex(mauTapDe, -0.2);
        const da = o.mauDa || "#F8D2BA";
        const toiDa = K.shadeHex(da, -0.14);
        const toc = o.mauToc || "#3C2722";
        const bieuCam = o.bieuCam || "vui"; // vui | binhThuong
        const noi = !!o.noi;
        const vayTay = Number(o.vayTay ?? 0);
        const camTien = !!o.camTien;
        const mouthOpen = noi ? Math.abs(Math.sin(_t * 14.5)) * 4.2 + 1.2 : 0;
        const bob = Math.sin(_t * 2.4) * 0.9;

        c.save();
        c.translate(0, bob);
        // Bóng chạm đất
        bongCham(0, -bob + 0.8, 22, 4.2, 0.16);

        // Chân & giày
        hcn(-11, -56, 8.5, 52, 2.5, "#3D4456", "chinh");
        hcn(2.5, -56, 8.5, 52, 2.5, "#3D4456", "chinh");
        elip(-8, -3.5, 9.0, 4.2, "#4B352D", "chinh");
        elip(8, -3.5, 9.0, 4.2, "#4B352D", "chinh");

        // Thân áo sơ mi trắng + tạp dề xanh ngọc cửa hàng
        daGiac([[-18, -116], [18, -116], [22, -52], [-22, -52]], mauAo, "chinh");
        // Dây đeo cổ tạp dề
        net(-9, -116, -9, -104, "dam", toiTapDe);
        net(9, -116, 9, -104, "dam", toiTapDe);
        // Thân tạp dề
        daGiac([[-14, -104], [14, -104], [20, -48], [-20, -48]], mauTapDe, "chinh");
        hcn(4, -104, 14, 56, 1.0, toiTapDe, "khong");
        // Túi tạp dề trước bụng + bảng tên nhỏ
        hcn(-10, -76, 20, 12, 1.5, K.shadeHex(mauTapDe, 0.12), "phu");
        hcn(-10, -98, 12, 4.8, 0.8, "#FFF8E6", "ratManh");
        net(-8, -95.6, 0, -95.6, "ratManh", "#3D678A");

        // Tay phải (bên trái người xem — hướng về bạn nam!)
        c.save();
        c.translate(-18, -112);
        c.rotate(vayTay * 0.45 + (camTien ? 0.48 : 0.12));
        daGiac([[-4, 0], [5, 0], [7, 30], [-3, 30]], mauAo, "chinh");
        elip(1.5, 32, 5.2, 5.2, da, "chinh");
        if (camTien) {
          c.save();
          c.translate(-4, 34);
          c.rotate(-0.35);
          hcn(-12, -5, 16, 8.5, 0.8, "#7CC5A2", "phu", "#2F5E48");
          ghiChu("9K", -4, -0.8, 3.6, { color: "#1F4232", weight: 900 });
          c.restore();
        }
        c.restore();

        // Tay trái (bên phải người xem — đặt nhẹ trên quầy/máy tính tiền)
        c.save();
        c.translate(18, -112);
        c.rotate(-0.18);
        daGiac([[-5, 0], [4, 0], [5, 30], [-4, 30]], mauAo, "chinh");
        elip(0.5, 32, 5.0, 5.0, toiDa, "chinh");
        c.restore();

        // Cổ
        hcn(-5.5, -124, 11, 11, 2.5, toiDa, "phu");

        // Tóc búi sau + mái tóc gọn gàng
        elip(0, -144, 19.5, 20.5, toc, "chinh");
        elip(12, -158, 7.5, 7.5, toc, "chinh");
        elip(8, -154, 4.0, 2.0, "#D44738", "ratManh"); // dây buộc tóc đỏ nhỏ

        // Khuôn mặt
        elip(0, -138, 15.5, 17.5, da, "chinh");
        elip(-14.8, -136, 3.2, 4.6, da, "phu");
        elip(14.8, -136, 3.2, 4.6, toiDa, "phu");
        // Má hồng dịu
        elip(-8.5, -132, 3.8, 2.0, "rgba(244,158,140,0.45)", "khong");
        elip(8.5, -132, 3.8, 2.0, "rgba(244,158,140,0.45)", "khong");

        // Mái tóc trước
        hinh("M-16 -140Q-12 -158 6 -156Q16 -152 16 -138Q6 -148 -6 -145Q-12 -144 -16 -140Z", toc, "chinh");

        // Mắt & lông mày
        const eyeOpen = Math.sin(_t * 0.9 + 1.2) > 0.96 ? 0.15 : 1;
        for (const side of [-1, 1]) {
          const ex = side * 6.2;
          if (eyeOpen < 0.3) {
            net(ex - 2.6, -138, ex + 2.6, -138, "phu");
          } else {
            elip(ex, -138, 2.4, 3.0, "#38282B", "khong");
            elip(ex - 0.7, -139.1, 0.85, 0.95, "#FFFDF5", "khong");
          }
          hinh(`M${ex - 3.2} -144.5Q${ex} -146.5 ${ex + 3.2} -144.5`, null, "phu", toc);
        }

        // Miệng (mỉm cười hoặc nói theo cờ `noi`)
        if (mouthOpen > 0.6) {
          elip(0, -128.5, 3.8, clamp(mouthOpen * 0.65, 1.4, 3.6), "#D96A5C", "phu");
        } else if (bieuCam === "vui") {
          hinh("M-4.6 -129.5Q0 -125.0 4.6 -129.5", null, "phu");
        } else {
          net(-3.6, -128.5, 3.6, -128.5, "phu");
        }

        c.restore();
      },
    },

    // 25. Bánh flan caramen trên đĩa (16x10 cm, gốc (0,0) chạm mặt đặt, y âm hướng lên)
    banhFlan: {
      ten: "banhFlan",
      rong: 16,
      cao: 10,
      kieu: "dung",
      diemCam: [0, -4.0],
      ve(c, o = {}) {
        const mauBanh = o.mau || "#F4C95D";
        const toiBanh = K.shadeHex(mauBanh, -0.18);
        const mauCaramel = o.mauCaramel || "#8C421C";
        const sangCaramel = "#BA612A";
        const hienDia = o.hienDia !== false;

        if (hienDia) {
          // Bóng đĩa chạm mặt đặt
          bongCham(0, 0.25, 7.8, 1.4, 0.2);
          // Đế đĩa sứ & vành đĩa bo tròn (rộng 16 cm: x = -8..+8)
          elip(0, -1.0, 7.9, 1.85, "#E8DFC8", "chinh");
          elip(0, -1.35, 7.4, 1.5, "#FFFDF5", "phu", "#B8AC92");
          elip(0, -1.35, 5.2, 0.95, "#EDE4CF", "khong");
        }

        // Vũng sốt caramen quanh chân bánh
        elip(0.2, -1.55, 5.7, 1.15, mauCaramel, "phu", "#56250D");
        elip(-1.8, -1.65, 1.8, 0.36, "rgba(255,222,175,0.45)", "khong");

        // Thân bánh flan hình nón cụt mềm (y = -1.6..-8.8)
        const than = "M-4.6 -1.6L-3.6 -8.4Q0 -9.4 3.6 -8.4L4.6 -1.6Q0 -0.6 -4.6 -1.6Z";
        hinh(than, mauBanh, "khong");
        c.save();
        c.clip(new Path2D(than));
        // Mảng tối cắt phẳng bên phải
        daGiac([[1.2, -9.8], [5.4, -9.8], [5.4, -0.4], [0.4, -0.4]], toiBanh, "khong");
        // Vệt bóng sáng mịn bên trái
        elip(-2.2, -4.6, 0.68, 1.85, "#FCE8A4", "khong", null, -0.08);
        // Lớp caramen phủ đỉnh & giọt sốt chảy xuống sườn bánh
        hinh(
          "M-5.0 -9.8L5.0 -9.8L4.2 -6.8Q3.0 -5.6 2.2 -6.9Q1.2 -4.8 0.2 -6.6Q-0.9 -5.4 -1.9 -6.8Q-3.1 -5.8 -4.0 -7.2Z",
          mauCaramel,
          "khong"
        );
        hinh("M-3.5 -8.5Q0 -9.2 3.2 -8.2Q0 -7.5 -3.5 -8.5Z", sangCaramel, "khong");
        c.restore();
        hinh(than, null, "chinh");

        // Viền caramen đỉnh bánh (tổng cao chạm đúng -10 cm nhờ lá bạc hà)
        elip(0, -8.35, 3.6, 0.9, mauCaramel, "phu", "#56250D");
        elip(-1.2, -8.5, 1.15, 0.28, "rgba(255,222,175,0.5)", "khong");

        // Lá bạc hà nhỏ trên đỉnh (-10.0 cm)
        if (o.coLa !== false) {
          hinh("M-0.2 -8.7Q-2.0 -10.2 -3.1 -9.0Q-1.8 -8.0 -0.2 -8.7Z", "#6E9A54", "ratManh", "#38522D");
          hinh("M0.1 -8.7Q1.8 -10.4 2.8 -9.1Q1.6 -8.0 0.1 -8.7Z", "#567E41", "ratManh", "#38522D");
        }
      },
    },

    // 26. Thẻ kết quả tìm kiếm (68x17 cm, gốc (0,0) chạm đáy thẻ, y âm hướng lên)
    theKetQuaTimKiem: {
      ten: "theKetQuaTimKiem",
      rong: 68,
      cao: 17,
      kieu: "dung",
      diemCam: [0, -8.5],
      ve(c, o = {}) {
        const w = Number(o.rong || 68);
        const h = Number(o.cao || 17);
        const x0 = -w / 2;
        const y0 = -h;
        const loai = o.loai || "quanAn"; // 'quanAn' | 'quaTang' | 'duLich' | 'congThuc' | 'video'
        const noiBat = loai === "congThuc" || loai === "video" || !!o.noiBat;

        const presets = {
          quanAn: {
            url: "amthuc.vn › quan-ngon",
            tieuDe: "Top 10 quán ăn ngon cuối tuần",
            moTa: "Địa chỉ ăn vặt, lẩu nướng giá rẻ...",
            vien: "#C89B7B",
            nenTag: "#F6DFD2",
            tag: "QUÁN ĂN",
            mauTag: "#A84A2F",
          },
          quaTang: {
            url: "shopqua.vn › tang-me",
            tieuDe: "Quà tặng mẹ ý nghĩa cuối tuần",
            moTa: "Hoa tươi, túi xách giảm giá 20%...",
            vien: "#C99A8E",
            nenTag: "#F8E1DA",
            tag: "QUÀ TẶNG",
            mauTag: "#B84738",
          },
          duLich: {
            url: "dulich.vn › review",
            tieuDe: "Review du lịch 2 ngày cuối tuần",
            moTa: "Lịch trình Đà Lạt, Vũng Tàu cực vui...",
            vien: "#8DA8B8",
            nenTag: "#DDEBF2",
            tag: "DU LỊCH",
            mauTag: "#3D678A",
          },
          congThuc: {
            url: "bepnha.vn › banh-flan-it-duong",
            tieuDe: "Cách làm bánh flan ít đường",
            moTa: "Bước 1: Trộn trứng sữa • Hấp 20 phút",
            vien: "#4E9A8A",
            nenTag: "#DCF2EC",
            tag: "CÔNG THỨC",
            mauTag: "#2B6E60",
          },
          video: {
            url: "video.hoc.vn › lam-banh-flan",
            tieuDe: "Video: Làm bánh flan ít đường",
            moTa: "Hướng dẫn chi tiết từng bước cho em",
            vien: "#D44738",
            nenTag: "#FCE4DD",
            tag: "VIDEO 4:30",
            mauTag: "#A62F23",
          },
        };
        const p = presets[loai] || presets.quanAn;
        const tieuDe = o.tieuDe || p.tieuDe;
        const url = o.url || p.url;
        const moTa = o.moTa || p.moTa;
        const tag = o.nhan || p.tag;

        // Bóng thẻ giấy nhẹ
        hcn(x0 + 0.7, y0 + 0.7, w, h, 1.8, "rgba(56,40,43,0.14)", "khong");
        // Nền thẻ trắng kem
        hcn(x0, y0, w, h, 1.8, noiBat ? "#FFFDF5" : "#FAF6EB", "chinh", noiBat ? p.vien : "#8E7F6B");
        // Dải nhấn bên trái
        hcn(x0 + 0.25, y0 + 0.4, 1.6, h - 0.8, 0.8, p.mauTag, "khong");

        // Khung minh họa bên trái (hoặc khung video cho loai === 'video')
        const ix = x0 + 3.4;
        const iy = y0 + 2.2;
        const iw = loai === "video" ? 17.5 : 13.0;
        const ih = h - 4.4;
        hcn(ix, iy, iw, ih, 1.2, loai === "video" ? "#2E3A4A" : p.nenTag, "phu", p.vien);

        if (loai === "quanAn") {
          // Biểu tượng bát mì / quán ăn
          elip(ix + iw * 0.5, iy + ih * 0.62, 4.2, 2.2, "#D46343", "phu");
          hcn(ix + iw * 0.5 - 4.0, iy + ih * 0.48, 8.0, 1.5, 0.5, "#FFF8E6", "ratManh");
          net(ix + iw * 0.5 - 2.0, iy + ih * 0.34, ix + iw * 0.5 - 1.6, iy + ih * 0.20, "ratManh", "#8E6F58");
          net(ix + iw * 0.5 + 0.6, iy + ih * 0.34, ix + iw * 0.5 + 1.0, iy + ih * 0.18, "ratManh", "#8E6F58");
        } else if (loai === "quaTang") {
          // Biểu tượng hộp quà nhỏ
          hcn(ix + iw * 0.5 - 3.6, iy + ih * 0.38, 7.2, 5.4, 0.6, "#E07A5F", "phu");
          hcn(ix + iw * 0.5 - 0.7, iy + ih * 0.38, 1.4, 5.4, 0, "#F3AF45", "khong");
          hcn(ix + iw * 0.5 - 3.9, iy + ih * 0.28, 7.8, 1.6, 0.4, "#F3AF45", "phu");
        } else if (loai === "duLich") {
          // Biểu tượng núi & mặt trời
          elip(ix + iw * 0.7, iy + ih * 0.3, 1.5, 1.5, "#F3AF45", "khong");
          daGiac([[ix + 1.2, iy + ih - 1.2], [ix + 5.6, iy + 2.8], [ix + 9.8, iy + ih - 1.2]], "#5D8FA3", "phu");
          daGiac([[ix + 5.8, iy + ih - 1.2], [ix + 8.8, iy + 4.4], [ix + 11.8, iy + ih - 1.2]], "#7BA382", "phu");
        } else if (loai === "congThuc") {
          c.save();
          c.translate(ix + iw * 0.5, iy + ih - 1.3);
          c.scale(0.68, 0.68);
          ITEMS.banhFlan.ve(c, { coLa: true });
          c.restore();
        } else if (loai === "video") {
          // Nền màn hình video ấm + bánh flan + nút Play
          hcn(ix + 0.8, iy + 0.8, iw - 1.6, ih - 3.4, 0.8, "#F8EBD0", "khong");
          c.save();
          c.translate(ix + iw * 0.5 - 1.6, iy + ih - 3.1);
          c.scale(0.58, 0.58);
          ITEMS.banhFlan.ve(c, { coLa: true });
          c.restore();
          // Nút Play tròn đỏ
          elip(ix + iw * 0.5 + 3.4, iy + ih * 0.46, 3.0, 3.0, "#D44738", "phu", "#FFFDF5");
          daGiac([
            [ix + iw * 0.5 + 2.5, iy + ih * 0.46 - 1.5],
            [ix + iw * 0.5 + 2.5, iy + ih * 0.46 + 1.5],
            [ix + iw * 0.5 + 4.8, iy + ih * 0.46],
          ], "#FFFDF5", "khong");
          // Thanh tiến trình video phía dưới
          hcn(ix + 1.2, iy + ih - 2.0, iw - 2.4, 0.9, 0.4, "#5E6B70", "khong");
          hcn(ix + 1.2, iy + ih - 2.0, (iw - 2.4) * 0.42, 0.9, 0.4, "#D44738", "khong");
        }

        // Phần chữ bên phải
        const tx = ix + iw + 2.8;
        const maxTw = x0 + w - 2.8 - tx;
        // Nhãn tag nhỏ + URL
        hcn(tx, y0 + 2.0, 12.6, 3.0, 0.8, p.nenTag, "ratManh", p.vien);
        ghiChu(tag, tx + 6.3, y0 + 3.55, 1.55, { color: p.mauTag, weight: 900 });
        ghiChu(url, tx + 14.0, y0 + 3.55, 1.65, { color: "#5F6C70", weight: 700, align: "left" });

        // Tiêu đề chính
        ghiChu(tieuDe, tx, y0 + 8.3, 2.75, {
          color: noiBat ? "#272849" : "#3E3631",
          weight: 900,
          align: "left",
        });

        // Mô tả ngắn
        ghiChu(moTa, tx, y0 + 12.6, 1.95, {
          color: "#6C5D52",
          weight: 700,
          align: "left",
        });

        // Dấu tích xanh ở góc phải trên cho thẻ đúng kết quả
        if (noiBat && maxTw > 12) {
          elip(x0 + w - 4.2, y0 + 3.6, 2.1, 2.1, "#4E9A8A", "phu", "#FFFDF5");
          daGiac([
            [x0 + w - 5.1, y0 + 3.6],
            [x0 + w - 4.4, y0 + 4.35],
            [x0 + w - 3.2, y0 + 2.85],
          ], null, "dam", "#FFFDF5", false);
        }
      },
    },

    // --- Đạo cụ bổ sung: Chủ đề chăm hoa ngoài ban công ---

    // Ban công nhà ngập nắng sáng (360×210 cm, gốc (0,0) chạm mặt sàn ban công)
    banCong: {
      ten: "banCong",
      rong: 360,
      cao: 210,
      kieu: "dung",
      diemCam: [0, -80],
      ve(c, o = {}) {
        const w = o.rong ?? 360;
        const h = o.cao ?? 210;
        const x0 = -w / 2;
        const y0 = -h;
        const beCao = o.beCao ?? 58; // chiều cao bệ tường/lan can ban công (cm)
        const sunShift = Number(o.sunShift ?? 0);
        // Nền trời buổi sáng ấm dịu
        K.washBackdrop(x0, y0, w, h - beCao + 6, "#B9DCE3", "#F4ECCF", 0.4);
        // Mặt trời sáng ấm góc trên phải
        elip(w * 0.30 + sunShift, -h + 38, 22, 22, "#F9D67F", "khong");
        elip(w * 0.30 + sunShift, -h + 38, 16, 16, "#FFE8A8", "khong");
        // Mây mềm không viền
        K.drawSoftCloud(-w * 0.28 + sunShift * 0.3, -h + 44, 0.30, "#FFFDF4");
        K.drawSoftCloud(w * 0.08 + sunShift * 0.2, -h + 56, 0.24, "#FFFBE8");
        // Dãy nhà & tán cây xa sau lan can
        hinh(`M${x0} ${-beCao - 8}Q${-w * 0.22} ${-beCao - 54} 0 ${-beCao - 32}Q${w * 0.25} ${-beCao - 58} ${x0 + w} ${-beCao - 14}L${x0 + w} ${-beCao + 2}L${x0} ${-beCao + 2}Z`, "#9DB382", "khong");
        hcn(-132, -beCao - 68, 48, 68, 1, "#E8D7BC", "khong");
        daGiac([[-136, -beCao - 68], [-108, -beCao - 86], [-80, -beCao - 68]], "#C96A52", "khong");
        hcn(68, -beCao - 58, 56, 58, 1, "#DCE3D3", "khong");
        hcn(82, -beCao - 44, 10, 14, 0.5, "#B0CBD0", "khong");
        hcn(102, -beCao - 44, 10, 14, 0.5, "#B0CBD0", "khong");
        // Tán cây xanh nhô gần sau lan can
        K.drawScallopedCrown(-16, -beCao - 24, 34, 24, "#7A9455", "#4E6838", 17);
        K.drawScallopedCrown(142, -beCao - 28, 38, 26, "#85A15C", "#526C3B", 41);
        // Lan can sắt mảnh phía trên bệ tường
        const railTop = -beCao - 34;
        hcn(x0, railTop, w, 4.2, 1.0, "#5E6B70", "chinh");
        for (let rx = x0 + 18; rx <= x0 + w - 18; rx += 22) {
          net(rx, railTop + 4, rx, -beCao, "phu", "#4B565A");
        }
        // Bệ tường gạch thấp đặt chậu hoa
        hcn(x0, -beCao, w, beCao, 0, "#EAE0CC", "khong");
        hcn(x0, -beCao - 3.5, w, 8.5, 1.5, "#F5EFE0", "chinh");
        hcn(x0, -beCao + 5, w, 3.2, 0, "#C9BAA0", "khong");
        for (let bx = x0 + 20; bx < x0 + w; bx += 44) {
          net(bx, -beCao + 12, bx, -6, "ratManh", "rgba(130,112,88,0.22)");
        }
        // Đường chân tường & nền gạch ban công
        hcn(x0, -5, w, 6, 0, "#B89A78", "phu", "#5E4735");
        if (o.veSan !== false) {
          hcn(x0, 0, w, 26, 0, "#C99F78", "khong");
          for (let tx = x0; tx <= x0 + w; tx += 36) {
            net(tx, 0, tx + (tx * 0.14), 26, "ratManh", "rgba(92,62,38,0.26)");
          }
          net(x0, 12, x0 + w, 12, "ratManh", "rgba(92,62,38,0.18)");
        }
      },
    },

    // Nhân vật Mẹ (~158 cm, gốc (0,0) chạm đất)
    nhanVatMe: {
      ten: "nhanVatMe",
      rong: 54,
      cao: 158,
      kieu: "dung",
      diemCam: [16, -86],
      ve(c, o = {}) {
        const skin = o.mauDa || "#F7D3BB";
        const skinShade = K.shadeHex(skin, -0.14);
        const hair = o.mauToc || "#452D28";
        const ao = o.mauAo || "#5BA398";
        const aoToi = K.shadeHex(ao, -0.18);
        const vay = o.mauVay || "#384B66";
        const bieuCam = o.bieuCam || "vui";
        const eyeOpen = clamp(Number(o.eyeOpen ?? 1), 0.08, 1);
        const headTilt = Number(o.headTilt ?? 0);
        const noi = !!o.noi;
        const breathe = Number(o.breathe ?? 0);
        const gazeX = Number(o.gazeX ?? 0);
        const gazeY = Number(o.gazeY ?? 0);
        const mouthWave = noi ? Math.abs(Math.sin(_t * 14)) : 0;

        // Bóng chạm đất
        bongCham(0, 0.8, 18, 4.2, 0.18);
        // Giày & chân
        for (const side of [-1, 1]) {
          hcn(side * 6.5 - 3.6, -54, 7.2, 48, 2.2, skin, "chinh");
          elip(side * 6.5 + side * 1.2, -3.2, 6.2, 3.6, "#694330", "chinh");
        }
        // Chân váy chữ A gọn gàng
        daGiac([[-14, -92 + breathe], [14, -92 + breathe], [20, -44], [-20, -44]], vay, "khong");
        daGiac([[3, -92 + breathe], [14, -92 + breathe], [20, -44], [5, -44]], K.shadeHex(vay, -0.2), "khong");
        daGiac([[-14, -92 + breathe], [14, -92 + breathe], [20, -44], [-20, -44]], null, "chinh");
        // Áo sơ mi dịu dàng
        const torsoY = -124 + breathe;
        hcn(-15, torsoY, 30, 38, 6, ao, "khong");
        hcn(3, torsoY + 1, 12, 36, 4, aoToi, "khong");
        hcn(-15, torsoY, 30, 38, 6, null, "chinh");
        // Cổ áo trắng kem & nút áo
        daGiac([[-7, torsoY - 1], [0, torsoY + 8], [-11, torsoY + 6]], "#FFF8EA", "phu");
        daGiac([[7, torsoY - 1], [0, torsoY + 8], [11, torsoY + 6]], "#FFF8EA", "phu");
        for (let by = torsoY + 14; by <= torsoY + 28; by += 7) elip(0, by, 1.1, 1.1, "#FFF8EA", "khong");

        // Cánh tay (hỗ trợ nâng nhẹ tay trái/phải qua tayTraiGoc / tayPhaiGoc)
        const armL = Number(o.tayTraiGoc ?? 0.22);
        const armR = Number(o.tayPhaiGoc ?? -0.26);
        // Tay trái
        c.save();
        c.translate(-14, torsoY + 8);
        c.rotate(armL);
        hcn(-4.5, -2, 9, 28, 4.2, ao, "chinh");
        elip(0, 29, 4.2, 4.6, skin, "chinh");
        c.restore();
        // Tay phải
        c.save();
        c.translate(14, torsoY + 8);
        c.rotate(armR);
        hcn(-4.5, -2, 9, 28, 4.2, aoToi, "chinh");
        elip(0, 29, 4.2, 4.6, skin, "chinh");
        c.restore();

        // Cổ & đầu
        hcn(-4.8, -131 + breathe, 9.6, 11, 2.5, skinShade, "phu");
        c.save();
        c.translate(0, -142 + breathe);
        c.rotate(headTilt);
        // Búi tóc thấp phía sau
        elip(-12, 4, 8.5, 8.5, hair, "chinh");
        // Khối tóc sau
        elip(0, -2, 16.5, 17.5, hair, "chinh");
        // Khuôn mặt trái xoan ấm áp
        elip(0, 2, 13.8, 15.2, skin, "chinh");
        // Má hồng
        elip(-7.8, 5.5, 3.2, 1.8, "rgba(240,148,132,0.38)", "khong");
        elip(7.8, 5.5, 3.2, 1.8, "rgba(240,148,132,0.38)", "khong");
        // Mắt
        for (const side of [-1, 1]) {
          const ex = side * 5.2;
          if (eyeOpen < 0.25) {
            net(ex - 2.4, 0.2, ex + 2.4, 0.2, "phu");
          } else {
            elip(ex, 0.2, 2.1, 2.4 * eyeOpen, "#2D211E", "khong");
            elip(ex - 0.6 + gazeX * 0.4, -0.6 + gazeY * 0.4, 0.75, 0.75, "#FFFDF5", "khong");
          }
          const bOff = bieuCam === "loLang" ? -1.2 : 0;
          net(ex - 2.5, -4.4 + bOff, ex + 2.5, -4.2, "ratManh", hair);
        }
        // Mũi nhỏ
        net(0.2, 1.6, 1.2, 4.2, "ratManh", "#B87A62");
        // Miệng (nhép miệng theo cue)
        if (noi && mouthWave > 0.28) {
          elip(0, 8.2, 2.8, 1.4 + mouthWave * 2.1, "#9E4640", "phu");
        } else if (bieuCam === "loLang") {
          hinh("M-3.0 9.0Q0 6.8 3.0 9.0", null, "phu");
        } else {
          hinh("M-3.6 7.4Q0 10.6 3.6 7.4", null, "phu");
        }
        // Tóc mái chẻ nhẹ dịu dàng
        hinh("M-15.2 -2Q-12 -16 0 -16Q12 -16 15.2 -2Q6 -10 0 -7Q-8 -11 -15.2 -2Z", hair, "chinh");
        c.restore();
      },
    },

    // Nhân vật Bố (~170 cm, gốc (0,0) chạm đất)
    nhanVatBo: {
      ten: "nhanVatBo",
      rong: 60,
      cao: 170,
      kieu: "dung",
      diemCam: [20, -96],
      ve(c, o = {}) {
        const skin = o.mauDa || "#F0C3A4";
        const skinShade = K.shadeHex(skin, -0.14);
        const hair = o.mauToc || "#362825";
        const ao = o.mauAo || "#4B6E94";
        const aoToi = K.shadeHex(ao, -0.18);
        const quan = o.mauQuan || "#5D5A52";
        const eyeOpen = clamp(Number(o.eyeOpen ?? 1), 0.08, 1);
        const headTilt = Number(o.headTilt ?? 0);
        const noi = !!o.noi;
        const breathe = Number(o.breathe ?? 0);
        const mouthWave = noi ? Math.abs(Math.sin(_t * 13)) : 0;

        bongCham(0, 0.8, 20, 4.5, 0.20);
        // Quần kaki & giày
        for (const side of [-1, 1]) {
          hcn(side * 8 - 5.2, -74, 10.4, 68, 2.2, side > 0 ? K.shadeHex(quan, -0.16) : quan, "chinh");
          elip(side * 8 + side * 1.4, -3.5, 7.6, 4.0, "#4E3A30", "chinh");
        }
        // Thắt lưng da
        hcn(-17, -78 + breathe, 34, 5.2, 1, "#4E3324", "phu");
        hcn(-3.2, -77.6 + breathe, 6.4, 4.4, 0.6, "#F3AF45", "ratManh");
        // Áo polo khỏe khoắn
        const torsoY = -132 + breathe;
        hcn(-18.5, torsoY, 37, 56, 6.5, ao, "khong");
        hcn(4.5, torsoY + 1, 14, 54, 5, aoToi, "khong");
        hcn(-18.5, torsoY, 37, 56, 6.5, null, "chinh");
        // Cổ áo bẻ
        daGiac([[-9, torsoY - 1], [0, torsoY + 10], [-13, torsoY + 7]], "#E8EFF4", "phu");
        daGiac([[9, torsoY - 1], [0, torsoY + 10], [13, torsoY + 7]], "#E8EFF4", "phu");
        net(0, torsoY + 10, 0, torsoY + 24, "phu", "#2B445E");

        // Cánh tay
        const armL = Number(o.tayTraiGoc ?? 0.16);
        const armR = Number(o.tayPhaiGoc ?? -0.22);
        c.save();
        c.translate(-18, torsoY + 9);
        c.rotate(armL);
        hcn(-5.4, -2, 10.8, 34, 4.8, ao, "chinh");
        elip(0, 35, 4.8, 5.2, skin, "chinh");
        c.restore();
        c.save();
        c.translate(18, torsoY + 9);
        c.rotate(armR);
        hcn(-5.4, -2, 10.8, 34, 4.8, aoToi, "chinh");
        elip(0, 35, 4.8, 5.2, skin, "chinh");
        c.restore();

        // Cổ & đầu
        hcn(-5.8, -140 + breathe, 11.6, 12, 2.5, skinShade, "phu");
        c.save();
        c.translate(0, -153 + breathe);
        c.rotate(headTilt);
        // Khuôn mặt chữ điền hiền hậu
        hcn(-14.5, -15.5, 29, 31, 11.5, skin, "chinh");
        // Tai
        elip(-15.5, 1, 3.2, 4.8, skinShade, "phu");
        elip(15.5, 1, 3.2, 4.8, skin, "phu");
        // Tóc ngắn gọn gàng
        hinh("M-16.2 -2Q-16.5 -17.5 0 -17.5Q16.5 -17.5 16.2 -2Q10 -10 2 -8Q-6 -12 -16.2 -2Z", hair, "chinh");
        // Mắt & lông mày
        for (const side of [-1, 1]) {
          const ex = side * 5.6;
          if (eyeOpen < 0.25) {
            net(ex - 2.6, 0, ex + 2.6, 0, "phu");
          } else {
            elip(ex, 0, 2.1, 2.2 * eyeOpen, "#2D211E", "khong");
            elip(ex - 0.6, -0.7, 0.7, 0.7, "#FFFDF5", "khong");
          }
          net(ex - 3.2, -4.8, ex + 3.2, -4.8, "dam", hair);
        }
        // Mũi
        net(0.2, 1.5, 1.4, 4.6, "phu", "#A67054");
        // Miệng
        if (noi && mouthWave > 0.28) {
          elip(0, 8.6, 3.2, 1.4 + mouthWave * 2.2, "#9E4640", "phu");
        } else {
          hinh("M-4.0 7.6Q0 11.0 4.0 7.6", null, "phu");
        }
        c.restore();
      },
    },

    // Chậu cây úng nước (15×24 cm, lá vàng rũ, đất nhão đọng nước)
    chauCayUngNuoc: {
      ten: "chauCayUngNuoc",
      rong: 15,
      cao: 24,
      kieu: "dung",
      diemCam: [0, -5.2],
      ve(c, o = {}) {
        const mauChau = o.mauChau || "#C96A4C";
        const toiChau = K.shadeHex(mauChau, -0.22);
        const mucUng = clamp(Number(o.mucUng ?? 1), 0, 1);
        const mauLa1 = K.shadeHex("#7E9C57", -0.02);
        const laVang1 = lerp(0, 1, mucUng) > 0.5 ? "#C9AE4B" : mauLa1;
        const laVang2 = lerp(0, 1, mucUng) > 0.5 ? "#B59438" : "#6B8847";
        const laVang3 = lerp(0, 1, mucUng) > 0.5 ? "#D6BE5C" : "#8EA767";

        // Đĩa/đáy chậu chạm đất
        hcn(-6.2, -1.0, 12.4, 1.0, 0.35, "#9C4A33", "phu");
        // Thân chậu gốm
        daGiac([[-5.7, -8.5], [5.7, -8.5], [4.5, -1.0], [-4.5, -1.0]], mauChau, "khong");
        daGiac([[1.2, -8.5], [5.7, -8.5], [4.5, -1.0], [0.5, -1.0]], toiChau, "khong");
        // Vệt ẩm sẫm do úng nước thấm ngang thân chậu
        daGiac([[-4.8, -3.8], [4.8, -3.8], [4.5, -1.0], [-4.5, -1.0]], "rgba(62,42,30,0.28)", "khong");
        daGiac([[-5.7, -8.5], [5.7, -8.5], [4.5, -1.0], [-4.5, -1.0]], null, "chinh");
        net(-4.9, -4.6, 4.9, -4.6, "ratManh", "#8E3D29");
        // Miệng chậu + mặt đất sũng bùn đọng nước
        hcn(-6.5, -10.5, 13.0, 2.2, 0.55, mauChau, "chinh");
        hcn(2.2, -10.4, 4.1, 2.0, 0.4, toiChau, "khong");
        hcn(-6.5, -10.5, 13.0, 2.2, 0.55, null, "chinh");
        hcn(-5.6, -11.2, 11.2, 1.2, 0.4, "#4A3528", "phu");
        // Vũng nước ánh xanh xám đọng lấp lánh trên mặt đất
        elip(-1.2, -10.6, 3.6, 0.42, "#8BB7C2", "khong");
        elip(2.8, -10.5, 1.8, 0.30, "#A9CCD4", "khong");

        // Thân cây hơi cong rũ sang một bên
        const droop = lerp(0, 2.2, mucUng);
        hinh(`M0 -10.6Q${0.8 + droop * 0.4} -15.5 ${1.2 + droop} -19.2`, null, "dam", "#6E6A36");
        // Lá vàng rũ xuống thấp dần
        const laTrai = `M-0.2 -13.6Q-4.8 -14.8 -7.2 ${-11.2 + droop * 0.6}Q-4.6 -11.0 -0.2 -13.6Z`;
        hinh(laTrai, laVang1, "chinh");
        net(-0.8, -13.6, -6.0, -11.6 + droop * 0.5, "ratManh", "#7A6424");

        const laPhai = `M0.5 -14.4Q5.2 -15.2 7.5 ${-10.8 + droop * 0.6}Q4.8 -10.8 0.5 -14.4Z`;
        hinh(laPhai, laVang2, "chinh");
        net(0.8, -14.2, 6.2, -11.4 + droop * 0.5, "ratManh", "#6B561F");

        const laTren = `M${0.6 + droop * 0.5} -16.8Q${-2.8 + droop * 0.4} -17.8 ${-4.2 + droop * 0.4} ${-14.6 + droop * 0.5}Q-1.8 -14.8 ${0.6 + droop * 0.5} -16.8Z`;
        hinh(laTren, laVang3, "phu");

        // Bông hoa héo rũ nhẹ xuống cạnh thân
        const hx = 1.6 + droop;
        const hy = -18.2 + droop * 0.8;
        for (let i = 0; i < 5; i++) {
          const a = PI * 0.2 + (i * TAU) / 5;
          elip(hx + Math.cos(a) * 1.0, hy + Math.sin(a) * 0.9, 0.82, 0.72, "#DEC0A4", "ratManh");
        }
        elip(hx, hy, 0.6, 0.6, "#B88C3F", "ratManh");
      },
    },

    // Que gỗ kiểm tra đất chậu (18×1.2 cm, gốc (0,0) ở đầu cắm dưới)
    queGo: {
      ten: "queGo",
      rong: 1.4,
      cao: 18,
      kieu: "dung",
      diemCam: [0, -14.5],
      ve(c, o = {}) {
        const bamBun = clamp(Number(o.bamBun ?? 0), 0, 1); // 0 = sạch/đất khô, 1 = ướt sũng bùn nhão
        const datToi = !!o.datToi;
        // Thân que gỗ dẹt bo tròn hai đầu
        hcn(-0.65, -18.0, 1.3, 18.0, 0.55, "#E0BC88", "chinh");
        hcn(0.05, -17.8, 0.55, 17.6, 0.25, "#C9A16B", "khong");
        // Vạch chia độ ẩm nhỏ
        for (const vy of [-5, -9, -13]) net(-0.5, vy, 0.15, vy, "ratManh", "rgba(92,62,38,0.45)");
        // Phần đầu cắm dưới dính đất/bùn
        if (bamBun > 0.08) {
          const hMud = lerp(2.0, 7.6, bamBun);
          hcn(-0.66, -hMud, 1.32, hMud, 0.45, "#4E3728", "khong");
          elip(-0.2, -hMud + 1.2, 0.4, 0.65, "#6E503B", "khong");
          // Giọt nước bùn lấp lánh rỉ ra ở đầu que
          if (bamBun > 0.65) {
            elip(0.15, 0.4, 0.55, 0.72, "#79AFC0", "ratManh");
          }
        } else if (datToi) {
          // Vài hạt đất tơi xốp bám nhẹ
          elip(-0.3, -2.1, 0.35, 0.25, "#6E503B", "khong");
          elip(0.25, -3.4, 0.32, 0.22, "#7A5B44", "khong");
          elip(-0.15, -4.6, 0.28, 0.20, "#6E503B", "khong");
        }
      },
    },

    // Máy khoan cầm tay mini (24×18 cm, gốc (0,0) chạm mặt dưới tay cầm)
    mayKhoanCamTay: {
      ten: "mayKhoanCamTay",
      rong: 24,
      cao: 18,
      kieu: "nam",
      diemCam: [-5.5, -6.5],
      ve(c, o = {}) {
        const mau = o.mau || "#3C7D8C";
        const toi = K.shadeHex(mau, -0.22);
        const chay = !!o.chay;
        // Tay cầm đứng chạm y = 0
        daGiac([[-8.2, -10.5], [-2.8, -10.5], [-4.2, 0], [-9.4, 0]], "#474B4E", "chinh");
        // Nút cò bấm đỏ
        hcn(-4.0, -9.8, 2.2, 3.2, 0.6, "#D44738", "phu");
        // Thân máy khoan ngang
        hcn(-10.8, -17.5, 14.5, 7.6, 2.4, mau, "chinh");
        hcn(-10.6, -12.6, 14.2, 2.6, 1.0, toi, "khong");
        hcn(-10.8, -17.5, 14.5, 7.6, 2.4, null, "chinh");
        // Khe tản nhiệt
        for (const gx of [-8.2, -6.4, -4.6]) net(gx, -16.0, gx, -13.6, "ratManh", "#244D57");
        // Đầu kẹp mũi khoan
        daGiac([[3.7, -16.0], [7.2, -15.2], [7.2, -12.2], [3.7, -11.4]], "#8C9496", "chinh");
        // Mũi khoan kim loại xoay
        const spin = chay ? Math.sin(_t * 40) * 0.45 : 0;
        hcn(7.2, -14.3, 6.8, 1.2, 0.4, "#CED4D6", "phu");
        for (let sx = 8.4; sx <= 13.0; sx += 1.4) {
          net(sx + spin, -14.3, sx - 0.5 + spin, -13.1, "ratManh", "#525B5E");
        }
        // Dấu hiệu rung khi đang chạy
        if (chay) {
          net(14.5, -15.2, 16.0, -16.2, "ratManh", "#8CA8B0");
          net(14.6, -12.2, 16.1, -11.2, "ratManh", "#8CA8B0");
        }
        // Pin đáy tay cầm màu vàng ấm
        hcn(-10.2, -2.6, 7.0, 2.6, 0.8, "#F3AF45", "phu");
      },
    },

    // Khay hứng nước gốm (18×3.2 cm, gốc (0,0) chạm mặt đặt)
    khayHungNuoc: {
      ten: "khayHungNuoc",
      rong: 18,
      cao: 3.2,
      kieu: "dung",
      diemCam: [0, -1.6],
      ve(c, o = {}) {
        const mau = o.mau || "#C27556";
        const toi = K.shadeHex(mau, -0.22);
        const mucNuoc = clamp(Number(o.mucNuoc ?? 0), 0, 1);
        // Lòng khay + nước đọng (nếu có)
        elip(0, -2.4, 8.2, 0.85, "#7A4532", "khong");
        if (mucNuoc > 0.04) {
          elip(0, -2.45, lerp(4.0, 7.4, mucNuoc), 0.55, "#83BFD0", "khong");
          elip(-2.2, -2.55, 2.0, 0.22, "rgba(255,253,245,0.65)", "khong");
        }
        // Thành khay hình thang thấp
        daGiac([[-9.0, -2.8], [9.0, -2.8], [7.2, 0], [-7.2, 0]], mau, "khong");
        daGiac([[1.8, -2.8], [9.0, -2.8], [7.2, 0], [1.2, 0]], toi, "khong");
        daGiac([[-9.0, -2.8], [9.0, -2.8], [7.2, 0], [-7.2, 0]], null, "chinh");
        // Vành miệng khay bo tròn
        hcn(-9.2, -3.2, 18.4, 1.0, 0.45, K.shadeHex(mau, 0.12), "phu");
      },
    },

    // --- Đạo cụ bổ sung: Chủ đề Tin học · Bảo vệ tài khoản và mật khẩu ---

    // Mảnh giấy nhớ màu vàng (~7×7 cm, gốc (0,0) chạm cạnh dưới giữa, có trạng thái dán/bóc/gấp/viết)
    manhGiayNho: {
      ten: "manhGiayNho",
      rong: 7,
      cao: 7,
      kieu: "nam",
      diemCam: [0, -3.5],
      ve(c, o = {}) {
        const w = Number(o.rong ?? 7);
        const h = Number(o.cao ?? 7);
        const mau = o.mau || "#FCE374";
        const mauKeo = K.shadeHex(mau, -0.10);
        const mauMatSau = K.shadeHex(mau, -0.18);
        const boc = clamp(Number(o.boc ?? 0), 0, 1);
        const gap = clamp(Number(o.gap ?? 0), 0, 1);
        const viet = clamp(Number(o.viet ?? 1), 0, 1);
        const dong1 = o.dong1 !== undefined ? String(o.dong1) : "Minh";
        const dong2 = o.dong2 !== undefined ? String(o.dong2) : "12/05";
        const mauChu = o.mauChu || "#2F2A3A";
        const x0 = -w * 0.5;
        const y0 = -h;
        const curH = lerp(h, h * 0.52, gap);
        const curY0 = -curH;
        const peel = boc * w * 0.48;

        // Bóng đổ phẳng nhẹ tăng dần khi góc giấy bị bóc lên
        const shAlpha = lerp(0.16, 0.28, boc);
        const shOff = lerp(0.22, 0.65, boc);
        daGiac([
          [x0 + shOff, curY0 + shOff],
          [x0 + w + shOff, curY0 + shOff],
          [x0 + w + shOff * 0.7 - peel * 0.25, shOff * 1.1],
          [x0 + shOff, shOff],
        ], `rgba(56,40,43,${shAlpha.toFixed(2)})`, "khong");

        // Thân mảnh giấy nhớ (góc dưới phải bị cắt vát khi bóc cong lên)
        const than = peel > 0.05
          ? `M${x0} ${curY0}L${x0 + w} ${curY0}L${x0 + w} ${-peel}Q${x0 + w - peel * 0.25} ${-peel * 0.45} ${x0 + w - peel} 0L${x0} 0Z`
          : `M${x0} ${curY0}L${x0 + w} ${curY0}L${x0 + w} 0L${x0} 0Z`;
        hinh(than, mau, "khong");

        // Dải keo dính đậm màu phía mép trên
        c.save();
        c.clip(new Path2D(than));
        hcn(x0, curY0, w, curH * 0.22, 0, mauKeo, "khong");
        // Hai dòng kẻ mờ gợi giấy viết tay
        if (gap < 0.6) {
          net(x0 + w * 0.12, curY0 + curH * 0.54, x0 + w * 0.88, curY0 + curH * 0.54, "ratManh", "rgba(130,108,38,0.22)");
          net(x0 + w * 0.12, curY0 + curH * 0.82, x0 + w * 0.88, curY0 + curH * 0.82, "ratManh", "rgba(130,108,38,0.22)");
        }
        // Nội dung viết tay (cắt theo tiến độ viết `viet`)
        if (viet > 0.02 && gap < 0.55) {
          const line1U = clamp(viet / 0.48, 0, 1);
          const line2U = clamp((viet - 0.48) / 0.52, 0, 1);
          if (dong1 && line1U > 0.01) {
            c.save();
            c.beginPath();
            c.rect(x0, curY0, w * line1U, curH * 0.6);
            c.clip();
            ghiChu(dong1, 0, curY0 + curH * 0.44, Number(o.coChu1 ?? curH * 0.22), {
              color: mauChu, weight: 800, font: K.FONT_SANS,
            });
            c.restore();
          }
          if (dong2 && line2U > 0.01) {
            c.save();
            c.beginPath();
            c.rect(x0, curY0 + curH * 0.54, w * line2U, curH * 0.46);
            c.clip();
            ghiChu(dong2, 0, curY0 + curH * 0.72, Number(o.coChu2 ?? curH * 0.21), {
              color: "#A83328", weight: 900, font: K.FONT_SANS,
            });
            c.restore();
          }
        }
        // Nếp gấp khi gập đôi giấy
        if (gap > 0.2) {
          hcn(x0, curY0 + curH * 0.5, w, curH * 0.5, 0, K.shadeHex(mau, -0.07), "khong");
          net(x0, curY0 + curH * 0.5, x0 + w, curY0 + curH * 0.5, "ratManh", "rgba(120,96,32,0.45)");
        }
        c.restore();
        hinh(than, null, "chinh");

        // Mép giấy uốn cong mặt sau khi đang bóc (boc > 0)
        if (peel > 0.05) {
          const curl = `M${x0 + w - peel} 0Q${x0 + w - peel * 0.85} ${-peel * 0.72} ${x0 + w} ${-peel}Q${x0 + w - peel * 0.25} ${-peel * 0.35} ${x0 + w - peel} 0Z`;
          hinh(curl, mauMatSau, "phu");
        }
      },
    },

    // Bình lọc nước uống đặt góc phòng máy (34×132 cm, gốc (0,0) chạm sàn)
    binhLocNuoc: {
      ten: "binhLocNuoc",
      rong: 34,
      cao: 132,
      kieu: "dung",
      diemCam: [-10, -68],
      ve(c, o = {}) {
        const mauThan = o.mau || "#F4EEE0";
        const toiThan = K.shadeHex(mauThan, -0.14);
        const mauBinh = o.mauBinh || "#87C4D8";
        const toiBinh = K.shadeHex(mauBinh, -0.20);
        const mucNuoc = clamp(Number(o.mucNuoc ?? 0.72), 0.15, 0.96);
        const rotNuoc = !!o.rotNuoc;

        // Bóng chạm sàn
        bongCham(0, 1.0, 18.5, 4.2, 0.20);

        // Chân cao su & thân tủ máy lọc nước (x: -16..16, y: -86..0)
        hcn(-14.2, -2.5, 5.2, 2.5, 0.6, "#55504A", "phu");
        hcn(9.0, -2.5, 5.2, 2.5, 0.6, "#55504A", "phu");
        hcn(-16.0, -86.0, 32.0, 84.0, 2.8, mauThan, "khong");
        c.save();
        const bodyClip = new Path2D();
        bodyClip.roundRect(-16.0, -86.0, 32.0, 84.0, 2.8);
        c.clip(bodyClip);
        // Mảng tối cắt phẳng bên phải
        hcn(6.5, -86.0, 10.0, 84.0, 0, toiThan, "khong");
        // Dải nhấn xanh mát phía trên tủ
        hcn(-16.0, -86.0, 32.0, 11.0, 0, "#5DA3B0", "khong");
        hcn(6.5, -86.0, 10.0, 11.0, 0, "#468390", "khong");
        // Hai đèn báo nóng/lạnh nhỏ
        elip(-9.0, -80.5, 1.35, 1.35, "#D44738", "ratManh");
        elip(-4.2, -80.5, 1.35, 1.35, "#3BA66B", "ratManh");
        // Khe cửa tủ dưới đựng cốc + tay nắm lõm
        hcn(-12.6, -34.0, 25.2, 28.0, 1.4, "#EAE2CE", "phu");
        hcn(-4.5, -31.0, 9.0, 2.2, 0.9, "#B6AB95", "ratManh");
        // Đường chia giữa
        net(-15.5, -37.0, 15.5, -37.0, "ratManh", "rgba(92,76,62,0.35)");
        c.restore();
        hcn(-16.0, -86.0, 32.0, 84.0, 2.8, null, "chinh");

        // Hốc lấy nước lõm & khay hứng nước (y: -69..-41)
        hcn(-12.8, -69.0, 25.6, 28.0, 1.8, "#C6D2D6", "phu");
        hcn(4.0, -69.0, 8.8, 28.0, 1.0, "#AAB8BD", "khong");
        hcn(-12.8, -69.0, 25.6, 28.0, 1.8, null, "phu");
        // Hai vòi bấm nóng (đỏ trái) & lạnh (xanh phải)
        hcn(-8.6, -69.0, 5.2, 7.6, 1.0, "#D44738", "phu");
        hcn(-7.0, -61.8, 2.0, 3.0, 0.5, "#EAE6DC", "ratManh");
        hcn(3.4, -69.0, 5.2, 7.6, 1.0, "#3D7EA6", "phu");
        hcn(5.0, -61.8, 2.0, 3.0, 0.5, "#EAE6DC", "ratManh");
        // Tia nước lạnh chảy xuống khi đang rót
        if (rotNuoc) {
          const wob = Math.sin(_t * 22) * 0.3;
          hinh(`M5.5 -58.8Q${6.0 + wob} -52.5 5.8 -44.2`, null, "dam", "#6AC2DE");
        }
        // Khay hứng nước nhô nhẹ phía trước
        hcn(-14.2, -43.5, 28.4, 3.2, 0.8, "#6E7B82", "chinh");
        for (let gx = -10; gx <= 10; gx += 4) net(gx, -42.8, gx, -41.1, "ratManh", "#384348");

        // Vòng cổ giữ bình úp ngược (y: -90..-86)
        hcn(-11.4, -90.0, 22.8, 4.4, 1.4, "#5DA3B0", "chinh");

        // Bình nước 19L úp ngược trên đỉnh (y: -132..-90, rộng 28 cm)
        const jug = "M-10.2 -90.0L-13.8 -96.0L-13.8 -124.0Q-13.8 -131.6 -5.4 -132.0L5.4 -132.0Q13.8 -131.6 13.8 -124.0L13.8 -96.0L10.2 -90.0Z";
        hinh(jug, "#CFE7EF", "khong");
        c.save();
        c.clip(new Path2D(jug));
        // Mực nước xanh bên trong bình
        const waterTop = lerp(-92.0, -127.0, mucNuoc);
        const wave = Math.sin(_t * 3.2) * (rotNuoc ? 0.9 : 0.3);
        hinh(`M-15 ${waterTop}Q0 ${waterTop + wave * 2.2} 15 ${waterTop - wave}L15 -89L-15 -89Z`, mauBinh, "khong");
        // Mảng tối bên phải bình
        hcn(4.8, -132.5, 10.0, 44.0, 0, toiBinh, "khong");
        // Gân nổi ngang đặc trưng bình nước 19L
        for (const gy of [-103.5, -112.0, -120.5]) {
          net(-13.8, gy, 13.8, gy, "ratManh", "rgba(56,108,128,0.34)");
        }
        // Dải sáng phản chiếu bên trái
        hcn(-10.2, -126.0, 3.0, 29.0, 1.4, "rgba(255,253,245,0.52)", "khong");
        c.restore();
        hinh(jug, null, "chinh");
      },
    },

    // Thanh trạng thái độ mạnh mật khẩu (mặc định 42×7 cm, xây theo nhịp thanhTienTrinh)
    thanhTrangThaiBaoMat: {
      ten: "thanhTrangThaiBaoMat",
      rong: 42,
      cao: 7,
      kieu: "dung",
      diemCam: [0, -3.5],
      ve(c, o = {}) {
        const w = Number(o.rong ?? 42);
        const h = Number(o.cao ?? 7);
        const p = clamp(Number(o.muc ?? o.tienDo ?? 0.25), 0, 1);
        const x0 = -w * 0.5;
        const y0 = -h;
        const hienNhan = o.hienNhan !== false;

        // Xác định màu & nhãn theo 3 mức rõ ràng (không dùng gradient)
        let mau = "#D44738";
        let nhan = "YẾU";
        if (p >= 0.72) {
          mau = "#3BA66B";
          nhan = "AN TOÀN";
        } else if (p >= 0.36) {
          mau = "#E89B2D";
          nhan = "TRUNG BÌNH";
        }
        if (o.mau) mau = o.mau;
        if (o.nhan) nhan = String(o.nhan);

        const r = Math.min(h * 0.48, 3.2);
        // Nền rãnh thanh
        hcn(x0, y0, w, h, r, "#E6DFCE", "chinh");
        // Phần lấp đầy theo độ mạnh mật khẩu
        const pad = h * 0.14;
        const innerW = Math.max(0, w - pad * 2);
        const fillW = innerW * p;
        if (fillW > h * 0.25) {
          const fw = Math.max(Math.min(innerW, h * 0.72), fillW);
          hcn(x0 + pad, y0 + pad, fw, h - pad * 2, Math.max(0.4, r - pad * 0.6), mau, "khong");
          // Dải sáng phẳng mép trên
          hcn(x0 + pad + r * 0.25, y0 + pad + 0.1, Math.max(0, fw - r * 0.5), (h - pad * 2) * 0.28, 0.3, "rgba(255,253,245,0.28)", "khong");
        }
        // 3 vạch chia 4 nấc tiêu chí
        for (let i = 1; i <= 3; i++) {
          const dx = x0 + (w * i) / 4;
          net(dx, y0 + pad * 0.5, dx, y0 + h - pad * 0.5, "ratManh", "rgba(56,40,43,0.25)");
        }
        hcn(x0, y0, w, h, r, null, "phu");

        // Nhãn trạng thái ngắn gọn nằm giữa thanh
        if (hienNhan) {
          ghiChu(nhan, 0, y0 + h * 0.52, Math.max(1.2, h * 0.42), {
            color: p >= 0.48 ? "#FFFDF5" : "#38282B",
            weight: 900,
          });
        }
      },
    },

    // Giao diện trang điểm số cá nhân (mặc định 50×28 cm, gốc (0,0) chạm đáy giữa — nhúng được trong veManHinh!)
    bangDiemCaNhan: {
      ten: "bangDiemCaNhan",
      rong: 50,
      cao: 28,
      kieu: "dung",
      diemCam: [0, -14],
      ve(c, o = {}) {
        const w = Number(o.rong ?? 50);
        const h = Number(o.cao ?? 28);
        const x0 = -w * 0.5;
        const y0 = -h;
        const moKhoa = clamp(Number(o.moKhoa ?? 1), 0, 1);
        const tieuDe = o.tieuDe || "BẢNG ĐIỂM · MINH";
        const dsDiem = Array.isArray(o.diem) && o.diem.length ? o.diem : [
          { mon: "Toán", diem: "9.5", tiLe: 0.95, mau: "#3BA66B" },
          { mon: "Tin học", diem: "10", tiLe: 1.0, mau: "#4F7CA8" },
          { mon: "Tiếng Việt", diem: "9.0", tiLe: 0.90, mau: "#E89B2D" },
        ];

        // Khung cửa sổ kem sáng
        hcn(x0, y0, w, h, h * 0.06, "#FFFDF5", "phu", "#2F485E");
        // Thanh tiêu đề xanh navy đậm
        const hdrH = h * 0.24;
        hcn(x0, y0, w, hdrH, h * 0.04, "#2F4F6E", "khong");
        hcn(x0, y0 + hdrH * 0.5, w, hdrH * 0.5, 0, "#2F4F6E", "khong");

        // Biểu tượng đại diện nhỏ bên trái + tiêu đề
        elip(x0 + w * 0.08, y0 + hdrH * 0.5, hdrH * 0.30, hdrH * 0.30, "#F3AF45", "khong");
        ghiChu(tieuDe, x0 + w * 0.14, y0 + hdrH * 0.52, Math.max(1.4, hdrH * 0.44), {
          color: "#FFFDF5", weight: 900, align: "left",
        });

        // Huy hiệu nhỏ cảnh báo "ĐÃ MỞ" góc phải trên
        if (o.hienTrangThai !== false) {
          const bw = w * 0.22;
          const bh = hdrH * 0.58;
          hcn(x0 + w - bw - w * 0.04, y0 + (hdrH - bh) * 0.5, bw, bh, bh * 0.45, "#D44738", "khong");
          ghiChu(o.nhanTrangThai || "ĐÃ MỞ", x0 + w - bw * 0.5 - w * 0.04, y0 + hdrH * 0.52, Math.max(1.1, bh * 0.52), {
            color: "#FFFDF5", weight: 900,
          });
        }

        // Các dòng điểm môn học + thanh ngang trực quan
        const bodyTop = y0 + hdrH + h * 0.08;
        const rowH = (h - hdrH - h * 0.14) / dsDiem.length;
        dsDiem.forEach((item, idx) => {
          const ry = bodyTop + idx * rowH;
          const barProg = clamp((moKhoa - idx * 0.12) / 0.65, 0.15, 1);
          hcn(x0 + w * 0.05, ry + rowH * 0.08, w * 0.90, rowH * 0.80, rowH * 0.16, "#F4EEE0", "khong");
          ghiChu(item.mon, x0 + w * 0.09, ry + rowH * 0.49, Math.max(1.2, rowH * 0.36), {
            color: "#38282B", weight: 800, align: "left",
          });
          // Thanh điểm
          const bx = x0 + w * 0.42;
          const bw = w * 0.36;
          const bh = rowH * 0.36;
          hcn(bx, ry + (rowH - bh) * 0.5, bw, bh, bh * 0.45, "#DFD6C2", "khong");
          hcn(bx, ry + (rowH - bh) * 0.5, bw * clamp(item.tiLe ?? 0.8, 0.1, 1) * barProg, bh, bh * 0.45, item.mau || "#3BA66B", "khong");
          // Điểm số bên phải
          ghiChu(String(item.diem), x0 + w * 0.90, ry + rowH * 0.50, Math.max(1.3, rowH * 0.42), {
            color: item.mau || "#272849", weight: 900, align: "right",
          });
        });
      },
    },

    // Giao diện cài đặt đổi mật khẩu kèm 4 nhãn tiêu chí & thanhTrangThaiBaoMat (50×30 cm)
    giaoDienDoiMatKhau: {
      ten: "giaoDienDoiMatKhau",
      rong: 50,
      cao: 30,
      kieu: "dung",
      diemCam: [0, -15],
      ve(c, o = {}) {
        const w = Number(o.rong ?? 50);
        const h = Number(o.cao ?? 30);
        const x0 = -w * 0.5;
        const y0 = -h;
        const p = clamp(Number(o.muc ?? o.tienDo ?? 0.2), 0, 1);
        const tc = o.tieuChi || {
          hoa: p >= 0.24,
          thuong: p >= 0.48,
          so: p >= 0.72,
          dacBiet: p >= 0.94,
        };
        const soCham = clamp(Math.round(o.soKyTu ?? (p * 10)), 0, 10);
        const daKhoa = o.daKhoa !== undefined ? !!o.daKhoa : p >= 0.94;
        const dangGo = !!o.dangGo;

        // Khung hộp thoại sáng sạch
        hcn(x0, y0, w, h, h * 0.055, "#FFFDF5", "phu", "#2F4F6E");
        // Thanh tiêu đề
        const hdrH = h * 0.18;
        hcn(x0, y0, w, hdrH, h * 0.04, daKhoa ? "#2F7D55" : "#355C7D", "khong");
        hcn(x0, y0 + hdrH * 0.5, w, hdrH * 0.5, 0, daKhoa ? "#2F7D55" : "#355C7D", "khong");
        ghiChu(o.tieuDe || "ĐỔI MẬT KHẨU", x0 + w * 0.06, y0 + hdrH * 0.52, Math.max(1.3, hdrH * 0.50), {
          color: "#FFFDF5", weight: 900, align: "left",
        });

        // Ô mật khẩu che bằng dấu chấm tròn bảo mật
        const inX = x0 + w * 0.05;
        const inY = y0 + hdrH + h * 0.045;
        const inW = w * 0.90;
        const inH = h * 0.155;
        hcn(inX, inY, inW, inH, inH * 0.26, "#F5EFE0", "phu", daKhoa ? "#3BA66B" : "#5D6970");
        const dotStep = Math.min(inW * 0.072, inH * 0.68);
        const dotR = inH * 0.14;
        for (let i = 0; i < soCham; i++) {
          elip(inX + inW * 0.08 + i * dotStep, inY + inH * 0.5, dotR, dotR, "#272849", "khong");
        }
        // Con trỏ nháy nhẹ khi đang gõ
        if (dangGo && Math.sin(_t * 9) > -0.15 && soCham < 10) {
          const cx = inX + inW * 0.08 + soCham * dotStep - dotR * 0.4;
          net(cx, inY + inH * 0.24, cx, inY + inH * 0.76, "phu", "#272849");
        }
        // Biểu tượng con mắt bị gạch chéo (luôn che mật khẩu)
        const ex = inX + inW - inH * 0.72;
        const ey = inY + inH * 0.5;
        elip(ex, ey, inH * 0.30, inH * 0.18, "#FFFDF5", "ratManh", "#38282B");
        elip(ex, ey, inH * 0.09, inH * 0.09, "#272849", "khong");
        net(ex - inH * 0.28, ey + inH * 0.20, ex + inH * 0.28, ey - inH * 0.20, "ratManh", "#D44738");

        // 4 nhãn tiêu chí mật khẩu mạnh xếp lưới 2×2 rõ ràng
        const tags = [
          { ma: "A", nhan: "Chữ hoa", on: !!tc.hoa },
          { ma: "a", nhan: "Chữ thường", on: !!tc.thuong },
          { ma: "0-9", nhan: "Số", on: !!tc.so },
          { ma: "!@#", nhan: "Đặc biệt", on: !!tc.dacBiet },
        ];
        const gTop = inY + inH + h * 0.05;
        const gGapX = w * 0.03;
        const gGapY = h * 0.04;
        const cw = (w * 0.90 - gGapX) * 0.5;
        const ch = h * 0.135;
        tags.forEach((tg, i) => {
          const col = i % 2;
          const row = Math.floor(i / 2);
          const px = inX + col * (cw + gGapX);
          const py = gTop + row * (ch + gGapY);
          const bg = tg.on ? "#3BA66B" : "#E8E1D0";
          const bd = tg.on ? "#247247" : "#ABA28E";
          hcn(px, py, cw, ch, ch * 0.32, bg, "ratManh", bd);
          // Ô ký hiệu nhỏ nổi bật bên trái mỗi nhãn
          const badgeW = cw * 0.28;
          hcn(px + ch * 0.12, py + ch * 0.14, badgeW, ch * 0.72, ch * 0.22, tg.on ? "#257849" : "#D6CEBB", "khong");
          ghiChu(tg.ma, px + ch * 0.12 + badgeW * 0.5, py + ch * 0.52, Math.max(1.0, ch * 0.44), {
            color: tg.on ? "#FFFDF5" : "#4A4338", weight: 900,
          });
          ghiChu(tg.nhan, px + ch * 0.20 + badgeW, py + ch * 0.52, Math.max(1.0, ch * 0.40), {
            color: tg.on ? "#FFFDF5" : "#5A5246", weight: 800, align: "left",
          });
        });

        // Hàng dưới: nhúng thanhTrangThaiBaoMat (cách rõ hàng nhãn trên!) + ổ khóa an toàn bên phải
        const botY = y0 + h - h * 0.055;
        const barH = h * 0.135;
        const lockSpace = w * 0.12;
        const barW = w * 0.90 - lockSpace;
        c.save();
        c.translate(inX + barW * 0.5, botY);
        ITEMS.thanhTrangThaiBaoMat.ve(c, { rong: barW, cao: barH, muc: p, hienNhan: true });
        c.restore();

        // Biểu tượng ổ khóa nhỏ ở góc dưới phải (mở khi yếu, khóa chặt xanh lá khi an toàn)
        const lx = x0 + w * 0.95 - lockSpace * 0.42;
        const ly = botY - barH * 0.42;
        const sLock = barH * 0.24;
        c.save();
        c.translate(lx, ly);
        // Còng khóa
        const lift = daKhoa ? 0 : -sLock * 1.1;
        hinh(`M${-sLock * 0.9} ${-sLock * 0.2 + lift}L${-sLock * 0.9} ${-sLock * 1.4 + lift}A${sLock * 0.9} ${sLock * 0.9} 0 0 1 ${sLock * 0.9} ${-sLock * 1.4 + lift}L${sLock * 0.9} ${daKhoa ? -sLock * 0.2 : -sLock * 0.9 + lift}`, null, "phu", daKhoa ? "#247247" : "#6E7B82");
        // Thân khóa
        hcn(-sLock * 1.5, -sLock * 0.35, sLock * 3.0, sLock * 2.4, sLock * 0.45, daKhoa ? "#3BA66B" : "#E89B2D", "ratManh", INK_CHUAN);
        elip(0, sLock * 0.72, sLock * 0.34, sLock * 0.34, "#272849", "khong");
        c.restore();
      },
    },

    // 27. Viên sỏi nhỏ lồi lõm, hình dạng kỳ quái cầm vừa tay (5x4 cm, gốc (0,0) chạm mặt đặt)
    vienSoi: {
      ten: "vienSoi",
      rong: 5,
      cao: 4,
      kieu: "dung",
      diemCam: [0, -2.0],
      ve(c, o = {}) {
        const mau = o.mau || "#8F969A";
        const toi = K.shadeHex(mau, -0.26);
        const sang = K.shadeHex(mau, 0.22);
        const dam = K.shadeHex(mau, -0.38);
        // Đường bao lồi lõm kỳ quái bất đối xứng, nằm gọn trong x=[-2.5, 2.5], y=[-4.0, 0]
        const soi =
          "M-2.42 -1.25" +
          "C-2.62 -2.35 -1.92 -3.48 -1.05 -3.18" +
          "C-0.55 -3.02 -0.32 -2.72 -0.02 -3.28" +
          "C0.38 -4.02 1.38 -4.10 1.98 -3.25" +
          "C2.36 -2.70 1.92 -2.18 1.72 -1.86" +
          "C1.96 -1.58 2.60 -1.30 2.38 -0.58" +
          "C2.18 0.04 1.32 0.08 0.72 -0.22" +
          "C0.24 -0.46 -0.22 -0.62 -0.62 -0.20" +
          "C-1.08 0.12 -1.98 0.04 -2.28 -0.55" +
          "C-2.42 -0.82 -2.38 -1.05 -2.42 -1.25Z";
        hinh(soi, mau, "khong");
        c.save();
        c.clip(new Path2D(soi));
        // Mảng tối cắt phẳng phía phải-dưới tạo cảm giác gồ ghề 3D
        daGiac([[0.15, -4.3], [2.9, -4.3], [2.9, 0.4], [-0.45, 0.4], [-0.15, -1.65], [0.68, -2.5]], toi, "khong");
        // Mảng sáng trên đỉnh u lồi trái và chóp phải
        elip(-1.25, -2.55, 0.72, 0.44, sang, "khong", null, -0.35);
        elip(0.88, -3.35, 0.56, 0.34, sang, "khong", null, 0.25);
        // Đường lõm / rãnh đá & 3 chấm khoáng chất đặc trưng
        hinh("M-0.95 -1.95Q-0.18 -1.55 0.58 -1.88", null, "ratManh", dam);
        hinh("M-1.55 -0.95Q-1.05 -1.18 -0.58 -0.88", null, "ratManh", dam);
        elip(-0.98, -2.18, 0.18, 0.13, "#D9D6CC", "khong");
        elip(1.22, -1.22, 0.21, 0.14, dam, "khong");
        elip(0.32, -0.88, 0.14, 0.11, "#E5E2D8", "khong");
        c.restore();
        hinh(soi, null, "chinh");
      },
    },

    // 28. Bình chia độ thủy tinh trong suốt có vạch 200 ml & 250 ml (11x24 cm, gốc (0,0) chạm mặt đặt)
    binhChiaDo: {
      ten: "binhChiaDo",
      rong: 11,
      cao: 24,
      kieu: "dung",
      diemCam: [0, -11.5],
      ve(c, o = {}) {
        const lop = o.lop || "all";
        const veSau = lop === "all" || lop === "sau";
        const veNuoc = lop === "all" || lop === "nuoc";
        const veTruoc = lop === "all" || lop === "truoc";

        const mucMl = clamp(Number(o.mucMl ?? 200), 0, 300);
        const songNuoc = Number(o.songNuoc ?? 0);
        const phaSong = Number(o.phaSong ?? _t * 6.5);
        const coSoi = !!o.coSoi;
        const soiBay = o.soiBay || null; // { x, y, rot } tính theo cm trong hệ bình
        const botKhi = clamp(Number(o.botKhi ?? 0), 0, 1);
        const highlightTu = typeof o.highlightTu === "number" ? clamp(o.highlightTu, 0, 300) : null;
        const highlightDen = typeof o.highlightDen === "number" ? clamp(o.highlightDen, 0, 300) : null;
        const nhanMuc = typeof o.nhanMuc === "number" ? o.nhanMuc : null;
        const hienSo = o.hienSo !== false;

        // Tỉ lệ hình học chuẩn lòng bình: 0 ml ở y = -1.9, 300 ml ở y = -20.8 (0.063 cm / ml)
        const xL = -3.6;
        const xR = 3.6;
        const wIn = xR - xL;
        const y0 = -1.9;
        const cmPerMl = 0.063;
        const yOfMl = (ml) => y0 - clamp(ml, 0, 300) * cmPerMl;
        const yTop = -23.1;
        const yNuoc = yOfMl(mucMl);

        if (veSau) {
          // Chân đế thủy tinh dày (x = -5.5..+5.5, chạm đúng y = 0)
          daGiac([[-5.5, 0], [5.5, 0], [4.9, -1.25], [-4.9, -1.25]], "#C9DEE2", "chinh", "#4C6A73");
          hcn(-4.9, -1.6, 9.8, 0.5, 0.2, "#E4F1F3", "phu", "#4C6A73");
          // Lòng ống thủy tinh trong suốt (nền rất nhẹ)
          hcn(xL, yTop, wIn, y0 - yTop + 0.5, 0.35, "rgba(225,244,247,0.52)", "khong");
          // Miếng kính dày ở đáy trong bình
          hcn(xL, y0, wIn, 0.72, 0.25, "rgba(176,214,222,0.78)", "khong");
          // Mép miệng sau hình elip nhẹ cho chiều sâu 3D
          elip(0, yTop + 0.1, 3.85, 0.55, "rgba(195,226,232,0.68)", "phu", "#4C6A73");
        }

        // Clip toàn bộ phần nước, bọt khí & viên sỏi trong lòng ống
        if (veNuoc) {
          c.save();
          const clipTube = new Path2D();
          clipTube.rect(xL + 0.12, yTop + 0.15, wIn - 0.24, y0 - yTop - 0.05);
          c.clip(clipTube);

          // Vùng nước xanh trong suốt có gợn sóng nhẹ
          if (mucMl > 0.5) {
            const amp = Math.max(0, songNuoc);
            const pW = new Path2D();
            pW.moveTo(xL, y0 + 0.2);
            pW.lineTo(xL, yNuoc + Math.sin(phaSong) * amp * 0.65);
            const segs = 12;
            for (let i = 1; i <= segs; i++) {
              const u = i / segs;
              const wx = lerp(xL, xR, u);
              const wave = Math.sin(phaSong + u * PI * 2.4) * amp * Math.sin(u * PI);
              pW.lineTo(wx, yNuoc + wave);
            }
            pW.lineTo(xR, y0 + 0.2);
            pW.closePath();
            c.fillStyle = "rgba(92,182,208,0.56)";
            c.fill(pW);
            // Mảng nước tối hơn bên phải cho khối trụ tròn
            hcn(1.45, yNuoc - amp, xR - 1.45, y0 - yNuoc + amp + 0.2, 0, "rgba(56,126,154,0.28)", "khong");
          }

          // Dải nhấn khoảng chênh lệch (ví dụ 200 -> 250 ml = +50 ml)
          if (highlightTu !== null && highlightDen !== null && highlightDen > highlightTu) {
            const hyTop = yOfMl(highlightDen);
            const hyBot = yOfMl(highlightTu);
            hcn(xL, hyTop, wIn, hyBot - hyTop, 0, "rgba(243,175,69,0.34)", "khong");
            net(xL + 0.1, hyTop, xR - 0.1, hyTop, "ratManh", "#D44738");
            net(xL + 0.1, hyBot, xR - 0.1, hyBot, "ratManh", "#C87A20");
          }

          // Viên sỏi chìm dưới đáy (nằm rõ bên trong lớp nước!)
          if (coSoi) {
            c.save();
            c.translate(0.15, y0 - 0.05);
            c.rotate(-0.08);
            c.scale(0.95, 0.92);
            ITEMS.vienSoi.ve(c, { mau: "#7A8287" });
            c.restore();
            // Lớp màng nước phủ mỏng trước sỏi để nhìn thật sự đang nằm trong nước
            hcn(xL, Math.max(yNuoc, y0 - 4.4), wIn, Math.min(4.4, y0 - yNuoc), 0, "rgba(95,186,214,0.28)", "khong");
          }

          // Viên sỏi đang rơi bên trong bình (tùy chọn `soiBay`)
          if (soiBay) {
            c.save();
            c.translate(soiBay.x ?? 0, soiBay.y ?? -16);
            c.rotate(soiBay.rot ?? 0);
            c.scale(0.95, 0.95);
            ITEMS.vienSoi.ve(c, { mau: soiBay.mau || "#8F969A" });
            c.restore();
            if (soiBay.y > yNuoc - 1.5) {
              hcn(xL, Math.max(yNuoc, soiBay.y - 4.2), wIn, 4.8, 0, "rgba(95,186,214,0.24)", "khong");
            }
          }

          // Bọt khí nhỏ nổi lên từ sỏi
          if (botKhi > 0.02) {
            const bubbles = [
              { dx: -1.1, base: 1.6, spd: 8.5, r: 0.28 },
              { dx: 0.9, base: 2.2, spd: 10.2, r: 0.34 },
              { dx: -0.25, base: 3.1, spd: 11.4, r: 0.22 },
              { dx: 1.55, base: 1.2, spd: 7.4, r: 0.24 },
              { dx: -1.75, base: 2.6, spd: 9.2, r: 0.20 },
              { dx: 0.35, base: 0.9, spd: 12.0, r: 0.30 },
            ];
            for (const b of bubbles) {
              const by = y0 - 0.8 - b.base - ((_t * b.spd + b.base * 1.7) % Math.max(1.5, y0 - yNuoc - 0.8));
              if (by <= yNuoc + 0.35) continue;
              const bx = b.dx + Math.sin(_t * 7 + b.base * 4) * 0.22;
              c.save();
              c.globalAlpha = clamp(botKhi, 0, 1) * 0.85;
              elip(bx, by, b.r, b.r, "rgba(255,253,245,0.78)", "ratManh", "#3E8CA4");
              c.restore();
            }
          }

          // Mặt thoáng meniscus (elip mảnh sáng ở đúng mực nước)
          if (mucMl > 0.5) {
            const ryM = 0.42;
            elip(0, yNuoc + Math.sin(phaSong) * songNuoc * 0.25, wIn * 0.5, ryM, "rgba(182,235,246,0.78)", "phu", "#2F7B94");
            // Đường vạch sáng sắc trên mặt nước
            net(xL + 0.5, yNuoc - 0.08, xR - 0.5, yNuoc - 0.08, "ratManh", "rgba(255,255,255,0.72)");
          }

          c.restore();
        }

        if (veTruoc) {
          // Dải phản quang kính dọc bên trái-trên & mảng bóng mờ kính phải
          hcn(xL + 0.48, yTop + 0.9, 0.72, y0 - yTop - 1.2, 0.3, "rgba(255,255,255,0.44)", "khong");
          hcn(xL + 1.55, yTop + 1.2, 0.26, y0 - yTop - 1.8, 0.1, "rgba(255,255,255,0.28)", "khong");
          hcn(xR - 0.95, yTop + 0.9, 0.58, y0 - yTop - 1.2, 0.2, "rgba(86,128,142,0.16)", "khong");

          // Vạch chia độ chính xác (10..300 ml; làm đậm & rõ mốc 200 và 250 ml!)
          for (let ml = 10; ml <= 300; ml += 10) {
            const ty = yOfMl(ml);
            const laMocChinh = ml % 50 === 0;
            const laMocNoiBat = ml === 200 || ml === 250;
            const xTickR = laMocNoiBat ? xL + 2.35 : laMocChinh ? xL + 1.9 : xL + 0.95;
            const mauTick = (nhanMuc === ml) ? "#D44738" : laMocNoiBat ? "#272849" : "#3E5863";
            net(xL + 0.08, ty, xTickR, ty, laMocNoiBat ? "chinh" : laMocChinh ? "phu" : "ratManh", mauTick);
            if (hienSo && laMocChinh && ml >= 50) {
              const mauSo = (nhanMuc === ml) ? "#C83B2E" : laMocNoiBat ? "#272849" : "#3E5863";
              const coSo = laMocNoiBat ? 1.52 : 1.08;
              c.save();
              c.font = `${laMocNoiBat ? 900 : 800} ${coSo}px ${K.FONT_SANS}`;
              c.textAlign = "left";
              c.textBaseline = "middle";
              c.lineJoin = "round";
              c.lineWidth = laMocNoiBat ? 0.42 : 0.30;
              c.strokeStyle = "rgba(255,253,245,0.88)";
              c.strokeText(String(ml), xTickR + 0.32, ty + 0.06);
              c.fillStyle = mauSo;
              c.fillText(String(ml), xTickR + 0.32, ty + 0.06);
              c.restore();
            }
          }
          // Đơn vị ml nhỏ gọn góc trên phải thân bình
          if (hienSo) {
            ghiChu("ml", xR - 0.45, yTop + 1.55, 1.15, { color: "#3E5863", weight: 900, align: "right" });
          }

          // Thành ngoài bình thủy tinh + vòi rót nhẹ bên trái (đỉnh chạm đúng y = -24.0 cm)
          const outer =
            `M${xL} ${y0 + 0.55}` +
            `L${xL} ${yTop + 0.55}` +
            `L${xL - 0.78} ${yTop - 0.55}` +
            `Q${xL - 0.85} -24.0 ${xL - 0.2} -23.9` +
            `L${xR + 0.35} -23.85` +
            `Q${xR + 0.75} -23.5 ${xR + 0.38} ${yTop + 0.25}` +
            `L${xR} ${yTop + 0.55}` +
            `L${xR} ${y0 + 0.55}`;
          hinh(outer, null, "chinh", "#38282B");
          // Đường cong mép trước miệng bình
          hinh(`M${xL - 0.2} ${yTop + 0.25}Q0 ${yTop + 0.9} ${xR + 0.22} ${yTop + 0.25}`, null, "phu", "#4C6A73");
          // Gờ chân nối ống & đế
          net(xL - 0.25, y0 + 0.65, xR + 0.25, y0 + 0.65, "phu", "#4C6A73");
        }
      },
    },
  };

  // --- MẢNH LỚP HỌC BẰNG CM (Bước 5) ---
  function tuong(x, y, o = {}) {
    const c = ensureCtx();
    const w = o.rong ?? 640;
    const h = o.cao ?? 280;
    const dado = o.caoDado ?? 92;
    const x0 = x - w / 2;
    const y0 = y - h;
    K.washBackdrop(x0, y0, w, h + 4, CLASSROOM_PAL.wallTop, CLASSROOM_PAL.wallBot, 0.38);
    // Tường ốp gỗ nhạt phía dưới (dado) + phào nẹp
    hcn(x0, y - dado, w, dado + 4, 0, CLASSROOM_PAL.dado, "khong");
    hcn(x0, y - dado - 2, w, 4.2, 0, CLASSROOM_PAL.dadoTrim, "phu", "#8A774A");
    // Vạch ốp gỗ dọc rất dịu
    for (let gx = x0 + 28; gx < x0 + w; gx += 48) {
      net(gx, y - dado + 4, gx, y, "ratManh", "rgba(138,119,74,0.22)");
    }
    void c;
  }

  function san(x, y, o = {}) {
    const w = o.rong ?? 640;
    const d = o.sau ?? 280;
    const x0 = x - w / 2;
    K.washBackdrop(x0, y, w, d, CLASSROOM_PAL.floorTop, CLASSROOM_PAL.floorBot, 0.32);
    // Đường ghép ván sàn tỏa phối cảnh
    for (let gx = -w * 0.5; gx <= w * 0.5; gx += 42) {
      net(x + gx, y, x + gx * 1.24, y + d, "ratManh", "rgba(86,52,30,0.20)");
    }
    for (let gy = 26; gy < d; gy += 34) {
      net(x0, y + gy, x0 + w, y + gy, "ratManh", "rgba(86,52,30,0.12)");
    }
    hcn(x0, y - 3, w, 5, 0, "#7E563B", "phu", "#4C372B");
  }

  function cuaSo(x, y, o = {}) {
    // Gốc (x, y) là tâm dưới cửa sổ
    const c = ensureCtx();
    const w = o.rong ?? 116;
    const h = o.cao ?? 126;
    const x0 = x - w / 2;
    const y0 = y - h;
    const sway = Math.sin(_t * 1.35) * 2.2;
    // Khung ngoài gỗ
    hcn(x0 - 4, y0 - 4, w + 8, h + 10, 4, CLASSROOM_PAL.boardFrame, "chinh");
    c.save();
    c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    K.washBackdrop(x0, y0, w, h, CLASSROOM_PAL.winSky, CLASSROOM_PAL.winSkyBot, 0.25);
    K.drawSoftCloud(x0 + 36 + Math.sin(_t * 0.25) * 4, y0 + 28, 0.22, "#FFFBE8");
    hinh(`M${x0 - 6} ${y - 24}Q${x0 + w * 0.45} ${y - 52} ${x0 + w + 8} ${y - 20}V${y + 6}H${x0 - 6}Z`, CLASSROOM_PAL.hill, "khong");
    // Tán cây ngoài cửa sổ
    elip(x0 + 18, y - 24, 18, 16, "#7A9255", "khong");
    elip(x0 + w - 20, y - 16, 22, 18, "#6A844A", "khong");
    // Nan kính trắng kem
    hcn(x - 1.6, y0, 3.2, h, 0, "#F5EED8", "phu", "#7B6B56");
    hcn(x0, y0 + h * 0.44, w, 3.2, 0, "#F5EED8", "phu", "#7B6B56");
    c.restore();
    // Rèm vải mềm hai bên có sóng bay nhẹ
    hinh(`M${x0 - 2} ${y0 - 2}L${x0 + 22} ${y0 - 2}Q${x0 + 14 + sway} ${y - 56} ${x0 + 24 + sway} ${y + 2}L${x0 - 2} ${y + 2}Z`, CLASSROOM_PAL.curtain, "phu", "#8A775A");
    hinh(`M${x0 + 11} ${y0}Q${x0 + 6 + sway * 0.6} ${y - 52} ${x0 + 14 + sway} ${y}`, null, "ratManh", CLASSROOM_PAL.curtainShade);
    hinh(`M${x0 + w + 2} ${y0 - 2}L${x0 + w - 22} ${y0 - 2}Q${x0 + w - 14 + sway} ${y - 56} ${x0 + w - 24 + sway} ${y + 2}L${x0 + w + 2} ${y + 2}Z`, CLASSROOM_PAL.curtain, "phu", "#8A775A");
    hinh(`M${x0 + w - 11} ${y0}Q${x0 + w - 6 + sway * 0.6} ${y - 52} ${x0 + w - 14 + sway} ${y}`, null, "ratManh", CLASSROOM_PAL.curtainShade);
    // Bậu cửa sổ dưới cùng
    hcn(x0 - 8, y, w + 16, 7.5, 2, "#9B6D4B", "chinh");
  }

  function bangTranh(x, y, o = {}) {
    // Gốc (x, y) là tâm bảng xanh
    const w = o.rong ?? 214;
    const h = o.cao ?? 112;
    const x0 = x - w / 2;
    const y0 = y - h / 2;
    bongCham(x + 2, y + 3, w * 0.5, h * 0.5, 0.14);
    hcn(x0, y0, w, h, 4.5, CLASSROOM_PAL.boardFrame, "chinh");
    K.drawWoodGrain(x0 + 2, y0 + 2, w - 4, h - 4, "rgba(58,36,24,0.28)", 29, 8);
    hcn(x0 + 8, y0 + 8, w - 16, h - 16, 1.8, CLASSROOM_PAL.board, "phu", "#2B3D32");
    hcn(x0 + 8, y0 + h - 22, w - 16, 14, 0, CLASSROOM_PAL.boardDeep, "khong");
    // Khay phấn + viên phấn + giẻ lau
    hcn(x0 - 3, y0 + h - 2, w + 6, 6.5, 2, "#6F4930", "chinh");
    hcn(x - 42, y0 + h - 4.8, 12, 2.8, 0.8, "#FFF8E6", "ratManh");
    hcn(x + 56, y0 + h - 8.2, 16, 6.2, 1.0, "#D49E62", "phu");
    if (o.tieuDe) {
      ghiChu(o.tieuDe, x, y0 + 27, 11.5, { color: "#F6CB72", weight: 800 });
    }
    if (o.noiDung) {
      ghiChu(o.noiDung, x, y + (o.tieuDe ? 9 : 0), o.coChu ?? 19, {
        color: CLASSROOM_PAL.chalk, weight: 800, font: K.FONT_SERIF,
      });
    }
  }

  function dongHo(x, y, o = {}) {
    // Gốc (x, y) là tâm đồng hồ treo tường Ø 32 cm
    const r = (o.duongKinh ?? 32) * 0.5;
    const gio = (o.gio ?? 8) % 12;
    const phut = (o.phut ?? 15) % 60;
    const giay = o.giay ?? (Math.floor(_t) % 60);
    elip(x + 1.2, y + 1.5, r, r, "rgba(56,40,43,0.14)", "khong");
    elip(x, y, r, r, "#83593E", "chinh");
    elip(x, y, r - 2.6, r - 2.6, "#FFF9EA", "phu");
    for (let i = 0; i < 12; i++) {
      const a = -PI / 2 + (i * TAU) / 12;
      net(x + Math.cos(a) * (r - 5.8), y + Math.sin(a) * (r - 5.8), x + Math.cos(a) * (r - 3.6), y + Math.sin(a) * (r - 3.6), i % 3 === 0 ? "phu" : "ratManh");
    }
    const ag = -PI / 2 + ((gio + phut / 60) * TAU) / 12;
    const ap = -PI / 2 + ((phut + giay / 60) * TAU) / 60;
    net(x, y, x + Math.cos(ag) * r * 0.46, y + Math.sin(ag) * r * 0.46, "dam");
    net(x, y, x + Math.cos(ap) * r * 0.68, y + Math.sin(ap) * r * 0.68, "phu");
    if (o.chayGiay !== false) {
      const as = -PI / 2 + (giay * TAU) / 60;
      net(x, y, x + Math.cos(as) * r * 0.72, y + Math.sin(as) * r * 0.72, "ratManh", "#D44738");
    }
    elip(x, y, 1.4, 1.4, "#D44738", "khong");
  }

  function keSach(x, y, o = {}) {
    // Gốc (x, y) là tâm chân kệ sách chạm sàn (76 x 148 cm)
    const w = o.rong ?? 76;
    const h = o.cao ?? 148;
    const x0 = x - w / 2;
    const y0 = y - h;
    bongCham(x, y + 1, w * 0.52, 4.5, 0.18);
    hcn(x0, y0, w, h, 3, "#8E6142", "chinh");
    hcn(x0 + 4.5, y0 + 5, w - 9, h - 10, 1.5, "#67432C", "phu");
    const r = K.rng(o.seed ?? 307);
    const cols = ["#D44738", "#5A8CB9", "#F3AF45", "#5FB7A5", "#8EA767", "#E6D5B2"];
    const tang = 4;
    const kh = (h - 14) / tang;
    for (let s = 0; s < tang; s++) {
      const sy = y0 + 8 + (s + 1) * kh - 4;
      hcn(x0 + 4.5, sy, w - 9, 4.2, 0, "#9F6E4A", "phu");
      let bx = x0 + 8;
      while (bx < x0 + w - 16) {
        const bw = 4.6 + r() * 4.4;
        const bh = kh * (0.58 + r() * 0.24);
        const col = cols[Math.floor(r() * cols.length)];
        hcn(bx, sy - bh, bw, bh, 0.7, col, "ratManh");
        net(bx + 1.1, sy - bh + 2.5, bx + bw - 1.1, sy - bh + 2.5, "ratManh", "rgba(255,248,230,0.65)");
        bx += bw + 1.2 + r() * 2.2;
      }
    }
  }

  function dayCo(x, y, o = {}) {
    const w = o.rong ?? 280;
    const drop = o.doVong ?? 14;
    const n = o.soLa ?? 9;
    const sway = Math.sin(_t * 1.45) * 2.0;
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const cols = ["#D44738", "#F3AF45", "#3C678F", "#6B9252", "#E67E51"];
    hinh(`M${x0} ${y}Q${x} ${y + drop + sway} ${x1} ${y}`, null, "phu", "#6B574E");
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const bx = lerp(x0, x1, u);
      const by = (1 - u) * (1 - u) * y + 2 * (1 - u) * u * (y + drop + sway) + u * u * y;
      daGiac([[bx - 8.5, by], [bx + 8.5, by], [bx, by + 13]], cols[i % cols.length], "phu", "#574640");
    }
  }

  function ghe(x, y, o = {}) {
    // Ghế học sinh tiểu học chuẩn cm (rộng 38, mặt ghế cao 38, tựa lưng tới 68 cm)
    const w = o.rong ?? 38;
    const seatH = o.caoGhe ?? 38;
    const backH = o.caoTua ?? 68;
    const colSeat = CLASSROOM_PAL.chairSeat;
    const colLeg = CLASSROOM_PAL.chairFrame;
    bongCham(x, y + 0.8, w * 0.54, 4.0, 0.16);
    // Chân sắt ghế
    net(x - w * 0.42, y - seatH, x - w * 0.44, y, "dam", colLeg);
    net(x + w * 0.42, y - seatH, x + w * 0.44, y, "dam", colLeg);
    net(x - w * 0.36, y - backH + 10, x - w * 0.38, y - seatH, "dam", colLeg);
    net(x + w * 0.36, y - backH + 10, x + w * 0.38, y - seatH, "dam", colLeg);
    // Thanh ngang chân
    net(x - w * 0.42, y - 12, x + w * 0.42, y - 12, "phu", colLeg);
    // Tựa lưng gỗ bo tròn (lộ rõ phía sau vai học sinh)
    hcn(x - w * 0.44, y - backH, w * 0.88, 17, 2.5, colSeat, "chinh");
    hcn(x - w * 0.44, y - backH + 11.5, w * 0.88, 5.5, 1.5, K.shadeHex(colSeat, -0.14), "khong");
    hcn(x - w * 0.44, y - backH, w * 0.88, 17, 2.5, null, "chinh");
    // Mặt ghế gỗ
    hcn(x - w * 0.49, y - seatH - 3.6, w * 0.98, 6.2, 1.8, CLASSROOM_PAL.deskTopLight, "chinh");
  }

  // Mô tả thông số bàn học chuẩn (rộng 112, cao 62, sâu 50 cm, nhìn hơi chếch từ trên xuống)
  function banTao(cx, floorY, tiLe, opts = {}) {
    const rong = opts.rong ?? 112;
    const cao = opts.cao ?? 62;
    const sau = opts.sau ?? 50;
    const trenXuong = !!opts.trenXuong;
    const matSauTiLe = trenXuong ? 1.0 : (opts.matSauTiLe ?? 0.28);
    const thuNhoSau = trenXuong ? 0 : (opts.thuNhoSau ?? 0.14);
    const namFlat = trenXuong ? 1.0 : (opts.namFlat ?? 0.44);
    const frontTopY = trenXuong ? floorY : floorY - cao * tiLe;
    const depthPx = sau * matSauTiLe * tiLe;
    const backTopY = trenXuong ? floorY - sau * 0.5 * tiLe : frontTopY - depthPx;
    const ban = { cx, floorY, tiLe, rong, cao, sau, matSauTiLe, thuNhoSau, namFlat, frontTopY, backTopY, depthPx, trenXuong };
    if (isAuditActive()) {
      _audit.surfaces.push({
        kind: trenXuong ? "matBanTrenXuong" : "ban",
        cx,
        floorY,
        frontTopY,
        backTopY,
        halfW: rong * 0.5 * tiLe,
      });
    }
    return ban;
  }

  function diemTrenBan(ban, xCm = 0, sauCm = 20, nhacCm = 0) {
    const u = clamp(sauCm / ban.sau, 0, 1);
    const persp = lerp(1.0, 1.0 - ban.thuNhoSau, u);
    const ax = ban.cx + xCm * persp * ban.tiLe;
    const ay = ban.frontTopY - u * ban.depthPx;
    const objY = ay - nhacCm * persp * ban.tiLe;
    return { ax, ay, objY, persp, tiLe: ban.tiLe, u };
  }

  // Vẽ bàn học bằng cm (khi gọi trong context đã scale cm hoặc truyền tiLe qua ban)
  function banHoc(x, y, o = {}) {
    // Mặc định 1 đơn vị = 1 cm (tiLe = 1); khi dùng trong ngoiSauBan truyền tiLe = 1 trong khối đã scale
    const rong = o.rong ?? 112;
    const cao = o.cao ?? 62;
    const sau = o.sau ?? 50;
    const matSau = sau * (o.matSauTiLe ?? 0.28);
    const thuNho = 1 - (o.thuNhoSau ?? 0.14);
    const lop = o.lop || "all";
    const hwF = rong * 0.5;
    const hwB = hwF * thuNho;
    const topF = y - cao;
    const topB = topF - matSau;

    if (lop === "all" || lop === "sau") {
      // Bóng đất + 2 chân sau hơi ngắn mờ
      bongCham(x, y + 1.2, hwF * 0.98, 6.2, 0.19);
      hcn(x - hwB + 3, topB + 6, 4.4, cao - 6, 0.9, K.shadeHex(CLASSROOM_PAL.deskLeg, -0.22), "phu");
      hcn(x + hwB - 7.4, topB + 6, 4.4, cao - 6, 0.9, K.shadeHex(CLASSROOM_PAL.deskLeg, -0.22), "phu");
    }
    if (lop === "all" || lop === "truoc") {
      // Chân trước + thanh giằng + mặt bàn hình thang thấy rõ bề mặt gỗ
      hcn(x - hwF + 3.5, topF + 5, 5.2, cao - 5, 1.0, K.shadeHex(CLASSROOM_PAL.deskLeg, -0.10), "chinh");
      hcn(x + hwF - 8.7, topF + 5, 5.2, cao - 5, 1.0, K.shadeHex(CLASSROOM_PAL.deskLeg, -0.10), "chinh");
      hcn(x - hwF + 8.5, y - 16, rong - 17, 3.6, 0.6, K.shadeHex(CLASSROOM_PAL.deskLeg, -0.18), "phu");
      // Yếm bàn trước (tủ ngăn dưới mặt bàn)
      hcn(x - hwF + 2, topF + 3.8, rong - 4, 15.5, 1.0, K.shadeHex(CLASSROOM_PAL.deskTop, -0.16), "chinh");
      // Mặt bàn trên (hình thang phối cảnh nhẹ)
      daGiac([[x - hwB, topB], [x + hwB, topB], [x + hwF, topF], [x - hwF, topF]], CLASSROOM_PAL.deskTop, "chinh");
      if (isAuditActive()) _audit.banHocCount = (_audit.banHocCount || 0) + 1;
      // Vệt sáng cạnh trước & vân gỗ
      daGiac([[x - hwF + 1.5, topF - 3.6], [x + hwF - 1.5, topF - 3.6], [x + hwF, topF], [x - hwF, topF]], CLASSROOM_PAL.deskTopLight, "khong");
      for (let i = 1; i <= 4; i++) {
        const u = i / 5;
        const gy = lerp(topB, topF, u);
        const hwi = lerp(hwB, hwF, u) - 4;
        net(x - hwi, gy, x + hwi, gy, "ratManh", "rgba(76,55,43,0.16)");
      }
      // Viền độ dày mặt bàn trước
      hcn(x - hwF, topF, rong, 4.4, 0.8, K.shadeHex(CLASSROOM_PAL.deskTop, -0.06), "chinh");
    }
  }

  // Mặt bàn nhìn thẳng từ trên xuống cho cảnh cận (Bước 5.3)
  function matBanTrenXuong(W, H, o = {}) {
    const tiLe = o.tiLe ?? 22; // px / cm
    const camX = o.camX ?? 0;  // cm
    const camY = o.camY ?? 0;  // cm (0 = giữa mặt bàn theo chiều sâu!)
    const rong = o.rong ?? 112;
    const sau = o.sau ?? 50;
    const c = ensureCtx();
    // Nền sàn lớp học rất dịu quanh rìa nếu máy lùi xa thấy mép bàn
    K.washBackdrop(0, 0, W, H, "#B28661", "#986E4E", 0.3);
    c.save();
    c.translate(W * 0.5 - camX * tiLe, H * 0.5 - camY * tiLe);
    c.scale(tiLe, tiLe);
    // Bóng bàn đổ trên sàn
    bongCham(0.8, 1.0, rong * 0.51, sau * 0.51, 0.16);
    // Mặt bàn gỗ phẳng (tâm (0, 0))
    hcn(-rong / 2, -sau / 2, rong, sau, 1.6, CLASSROOM_PAL.deskTop, "chinh");
    if (isAuditActive()) _audit.banHocCount = (_audit.banHocCount || 0) + 1;
    // Vệt ánh sáng cửa sổ chiếu xéo từ trái-trên
    daGiac([[-rong / 2 + 2, -sau / 2 + 2], [-8, -sau / 2 + 2], [-22, sau / 2 - 2], [-rong / 2 + 2, sau / 2 - 2]], "rgba(255,248,220,0.14)", "khong");
    // Mép gỗ bo + vân gỗ dọc ngang
    hcn(-rong / 2, sau / 2 - 1.6, rong, 1.6, 0.4, K.shadeHex(CLASSROOM_PAL.deskTop, -0.14), "khong");
    K.drawWoodGrain(-rong / 2 + 2, -sau / 2 + 2, rong - 4, sau - 4, "rgba(86,52,30,0.14)", 83, 18);
    c.restore();
    // Trả về đối tượng `ban` chuẩn để dùng datLen/xepDo trực tiếp (frontTopY ứng với mép dưới sau/2)
    return {
      cx: W * 0.5 - camX * tiLe,
      floorY: H * 0.5 + (sau * 0.5 - camY) * tiLe,
      tiLe,
      rong,
      cao: 0,
      sau,
      matSauTiLe: 1.0,
      thuNhoSau: 0,
      namFlat: 1.0,
      frontTopY: H * 0.5 + (sau * 0.5 - camY) * tiLe,
      depthPx: sau * tiLe,
      trenXuong: true,
    };
  }

  // Hàm ghép phòng lớp học hoàn chỉnh (dùng chung cho 16:9, 9:16, cảnh toàn & trung, KHÔNG kéo giãn!)
  function lopHoc(o = {}) {
    const c = ensureCtx();
    const W = o.W ?? 1200;
    const H = o.H ?? 675;
    const tiLe = o.tiLe ?? 3.1; // px / cm
    const camX = o.camX ?? 0;   // tâm máy quay theo cm
    const camY = o.camY ?? -96; // cm (0 = chân tường)
    const nuaRongCm = (W * 0.5) / tiLe;
    const halfAboveCm = Math.max(250, (camY + 60) * -1 + (H * 0.5) / tiLe + 120);
    const wallW = Math.max(680, nuaRongCm * 2 + Math.abs(camX) * 2 + 260);
    const wallH = Math.max(270, (H * 0.65) / tiLe + Math.max(0, -camY) + 120, halfAboveCm * 0.8);
    const floorD = Math.max(260, (H * 0.65) / tiLe + Math.max(0, camY) + 160);

    c.save();
    c.translate(W * 0.5 - camX * tiLe, H * 0.5 - camY * tiLe);
    c.scale(tiLe, tiLe);

    tuong(0, 0, { rong: wallW, cao: wallH, caoDado: 92 });
    san(0, 0, { rong: wallW, sau: floorD });

    // Bố trí đạo cụ kiến trúc trong cm (tự giữ tỷ lệ vuông vắn dù 16:9 hay 9:16)
    const isPortrait = H > W;
    if (isPortrait) {
      dayCo(0, -248, { rong: 228, doVong: 13, soLa: 8 });
      bangTranh(0, -186, { rong: 184, cao: 90, tieuDe: o.tieuDeBang || "THỦ CÔNG LỚP 3", noiDung: o.noiDungBang || "" });
      cuaSo(-102, -38, { rong: 68, cao: 88 });
      dongHo(84, -110, { gio: o.gio ?? 8, phut: o.phut ?? 15, duongKinh: 26 });
      keSach(106, 2, { rong: 56, cao: 92 });
    } else {
      cuaSo(-194, -108, { rong: 112, cao: 122 });
      bangTranh(8, -168, { rong: 214, cao: 112, tieuDe: o.tieuDeBang || "THỦ CÔNG LỚP 3", noiDung: o.noiDungBang || "" });
      dongHo(154, -206, { gio: o.gio ?? 8, phut: o.phut ?? 15, duongKinh: 32 });
      keSach(194, 4, { rong: 76, cao: 146 });
      dayCo(8, -238, { rong: 290, doVong: 13, soLa: 9 });
    }
    c.restore();

    // Tính vị trí màn hình bàn học chuẩn để ghép nhân vật và đạo cụ ngay lập tức
    const deskFloorCm = o.banYCm ?? 36;
    const deskScreenX = W * 0.5 + ((o.banXCm ?? 0) - camX) * tiLe;
    const deskScreenY = H * 0.5 + (deskFloorCm - camY) * tiLe;
    return banTao(deskScreenX, deskScreenY, tiLe, o.banOpts || {});
  }

  // --- BỐN HÀM GHÉP CHUẨN (Bước 3) ---

  // 1. datLen(ten, ban, { x, sau, rot, nhac, ...thamSo })
  function datLen(ten, ban, opts = {}) {
    const spec = ITEMS[ten];
    const c = ensureCtx();
    const x = Number(opts.x ?? 0);
    const sau = Number(opts.sau ?? ban.sau * 0.45);
    const rot = Number(opts.rot ?? 0);
    const nhac = Math.max(0, Number(opts.nhac ?? 0));
    const pt = diemTrenBan(ban, x, sau, nhac);

    if (!spec) {
      c.save();
      c.translate(pt.ax, pt.objY);
      c.scale(pt.persp * ban.tiLe / 3, pt.persp * ban.tiLe / 3);
      I[ten](0, 0, { s: 0.4 });
      c.restore();
      return pt;
    }

    const sX = pt.persp * ban.tiLe * (opts.flip ? -1 : 1);
    const sY = pt.persp * ban.tiLe * (spec.kieu === "nam" ? ban.namFlat : 1);
    // Bóng tiếp xúc trên mặt bàn (mờ hơn/rộng nhẹ khi nhấc lên)
    const liftFade = clamp(1 - nhac / 18, 0.25, 1);
    const liftExpand = 1 + nhac * 0.03;
    const sRadX = (spec.rong * 0.46) * pt.persp * ban.tiLe * liftExpand;
    const sRadY = (spec.kieu === "nam" ? spec.cao * 0.42 * ban.namFlat : Math.max(1.2, spec.rong * 0.14)) * pt.persp * ban.tiLe * liftExpand;
    bongCham(pt.ax + (nhac > 0 ? nhac * 0.15 * ban.tiLe : 0.6 * pt.persp * ban.tiLe * 0.5), pt.ay - (spec.kieu === "nam" ? spec.cao * 0.35 * Math.abs(sY) : 0), sRadX, sRadY, (spec.kieu === "nam" ? 0.14 : 0.20) * liftFade);

    c.save();
    c.translate(pt.ax, pt.objY);
    if (rot) c.rotate(rot);
    c.scale(sX, sY);
    spec.ve(c, opts);
    c.restore();

    if (isAuditActive()) {
      _audit.items.push({
        ten,
        kieu: "datLen",
        x: pt.ax,
        y: pt.objY,
        groundY: pt.ay,
        nhac,
        dangBay: !!opts.dangBay,
        banBackTopY: ban && typeof ban.backTopY === "number" ? ban.backTopY : null,
      });
    }

    // Tọa độ thế giới của điểm cầm để bàn tay có thể với đúng vào!
    const gx = spec.diemCam[0];
    const gy = spec.diemCam[1];
    const lx = gx * sX;
    const ly = gy * sY;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    return {
      ...pt,
      worldGrip: [pt.ax + lx * cs - ly * sn, pt.objY + lx * sn + ly * cs],
    };
  }

  // 2. xepDo(ban, danhSach): vẽ món ở xa (sau lớn) trước, món ở gần (sau nhỏ) sau
  function xepDo(ban, danhSach = []) {
    const sorted = [...danhSach].sort((a, b) => (b.sau ?? ban.sau * 0.45) - (a.sau ?? ban.sau * 0.45));
    const out = {};
    const list = [];
    for (const item of sorted) {
      const r = datLen(item.ten, ban, item);
      out[item.id || item.ten] = r;
      list.push(r);
    }
    return { map: out, list };
  }

  // 3. cam(ten, tay, tiLe, { rot, flip, ...thamSo }): đặt điểm cầm đúng vào bàn tay
  function cam(ten, tay, tiLe, opts = {}) {
    const spec = ITEMS[ten];
    const c = ensureCtx();
    if (!spec || !tay) return;
    const rot = Number(opts.rot ?? 0);
    const flip = !!opts.flip;
    const [gx, gy] = spec.diemCam;
    c.save();
    c.translate(tay[0], tay[1]);
    if (rot) c.rotate(rot);
    c.scale(flip ? -tiLe : tiLe, tiLe);
    c.translate(-gx, -gy);
    spec.ve(c, opts);
    c.restore();
    if (isAuditActive()) {
      _audit.items.push({ ten, kieu: "cam", x: tay[0], y: tay[1], dangBay: true });
    }
  }

  // Vẽ 1 món tự do theo cm tại (x, y) — dùng cho bảng kiểm tra tỉ lệ & cận cảnh
  function ve(ten, x, y, tiLe, opts = {}) {
    const spec = ITEMS[ten];
    const c = ensureCtx();
    if (!spec) return;
    c.save();
    c.translate(x, y);
    if (opts.rot) c.rotate(opts.rot);
    c.scale(opts.flip ? -tiLe : tiLe, tiLe);
    spec.ve(c, opts);
    c.restore();
    if (isAuditActive()) {
      _audit.items.push({
        ten,
        kieu: "ve",
        x,
        y,
        tiLe,
        kieuVat: spec.kieu,
        cao: spec.cao,
        rong: spec.rong,
        dangBay: !!opts.dangBay,
        matDat: typeof opts.matDat === "number" ? opts.matDat : null,
      });
    }
  }

  // 4. ngoiSauBan(nhanVat, ban, tuThe, danhSachDo)
  // Thứ tự Z chuẩn: ghế -> thân người (lop "sau") -> bàn -> đồ trên bàn -> (đồ cầm ->) hai tay (lop "truoc")
  function ngoiSauBan(nhanVat, ban, tuThe = {}, danhSachDo = []) {
    const c = ensureCtx();
    const fn = typeof nhanVat === "function" ? nhanVat : (I[nhanVat] || I.banNam);
    const tiLe = ban.tiLe;
    const charS = tiLe / UNITS_PER_CM;
    const seatX = ban.cx + Number(tuThe.x ?? 0) * tiLe;
    const seatFloorY = ban.floorY - 14 * tiLe; // ghế đặt lùi sau mép trước bàn
    const seatH = 46; // nâng cao hợp lý theo tỉ lệ vai/thân của item.js để lộ trọn áo trắng, khăn quàng & 2 vai trên mặt bàn!

    // Vị trí chân nhân vật để hông (hipY = -56 units trong dáng ngoi) ngồi ĐÚNG lên mặt ghế
    const seatTopY = seatFloorY - seatH * tiLe;
    const charY = seatTopY + 56 * charS;

    // Tính vị trí tay mặc định trên mặt bàn nếu không truyền tay riêng
    const defL = diemTrenBan(ban, Number(tuThe.x ?? 0) - 22, 16, 0);
    const defR = diemTrenBan(ban, Number(tuThe.x ?? 0) + 22, 16, 0);
    const lHandWorld = tuThe.lHandWorld
      || (tuThe.lHandOnDesk ? (() => { const p = diemTrenBan(ban, ...tuThe.lHandOnDesk); return [p.ax, p.objY]; })() : [defL.ax, defL.objY]);
    const rHandWorld = tuThe.rHandWorld
      || (tuThe.rHandOnDesk ? (() => { const p = diemTrenBan(ban, ...tuThe.rHandOnDesk); return [p.ax, p.objY]; })() : [defR.ax, defR.objY]);

    // huong "thang": để item.js tự thu ngắn đùi hướng về phía người xem (không ép gập 2 gối cùng bên <<).
    // huong "ngang"/"cheo": kneeBend = -1 để đầu gối gập về phía trước (+x), không gập ngược ra sau ghế!
    const huongChon = tuThe.huong || "thang";
    const isFront = huongChon === "thang";
    const charPose = Object.assign({
      hipX: 0,
      hipY: -56,
      torsoLean: 0.02,
      elbowBendL: 1,
      elbowBendR: isFront ? -1 : 1,
      kneeBend: -1,
    }, tuThe.pose || {});
    const charOpts = Object.assign({}, tuThe, {
      s: charS,
      hanhDong: "ngoi",
      huong: huongChon,
      tayTrenBan: true,
      cam: null, // tránh vẽ đạo cụ mini cũ của item.js
      pose: charPose,
      lHandWorld,
      rHandWorld,
      lFootWorld: tuThe.lFootWorld || [seatX - 9 * tiLe, seatFloorY - 4 * tiLe],
      rFootWorld: tuThe.rFootWorld || [seatX + 9 * tiLe, seatFloorY - 4 * tiLe],
    });

    // Bước 1: Ghế (đặt sau lưng học sinh, tựa lưng cao hơn vai nhẹ)
    c.save();
    c.translate(seatX, seatFloorY);
    c.scale(tiLe, tiLe);
    ghe(0, 0, { caoGhe: seatH, caoTua: 78 });
    c.restore();

    // Bước 2: Thân người (lop "sau": chân + thân + đầu + khăn + tóc, chưa vẽ 2 tay!)
    let capturedAnchors = null;
    I.begin(c, _t, { strokeComp: true });
    fn(seatX, charY, Object.assign({}, charOpts, {
      lop: "sau",
      onAnchors: (a) => { capturedAnchors = a; },
    }));

    // Bước 3: Bàn học (che chân/đùi phía sau, lộ mặt bàn phía trước!)
    c.save();
    c.translate(ban.cx, ban.floorY);
    c.scale(tiLe, tiLe);
    banHoc(0, 0, { rong: ban.rong, cao: ban.cao, sau: ban.sau, matSauTiLe: ban.matSauTiLe, thuNhoSau: ban.thuNhoSau, lop: "all" });
    c.restore();

    // Bước 4: Đồ vật xếp trên mặt bàn (xa trước, gần sau)
    const placed = xepDo(ban, danhSachDo);

    // Bước 5: Đồ cầm tay (nếu có) -> VẼ TRƯỚC CÁNH TAY để bàn tay che lên cán!
    const anchors = capturedAnchors || K.humanAnchors(seatX, charY, charOpts);
    if (tuThe.camTrai && tuThe.camTrai.ten) {
      cam(tuThe.camTrai.ten, anchors.lHand, tiLe, tuThe.camTrai);
    }
    I.begin(c, _t, { strokeComp: true });
    fn(seatX, charY, Object.assign({}, charOpts, { lop: "tayTrai" }));

    if (tuThe.camPhai && tuThe.camPhai.ten) {
      cam(tuThe.camPhai.ten, anchors.rHand, tiLe, tuThe.camPhai);
    }
    I.begin(c, _t, { strokeComp: true });
    fn(seatX, charY, Object.assign({}, charOpts, { lop: "tayPhai" }));

    // Khôi phục lại ngữ cảnh Chuan
    _ctx = c;
    return { anchors, placed, charY, seatX, charS };
  }

  // Xuất API toàn cục `window.Chuan`
  global.Chuan = {
    BOY_HEIGHT_CM,
    BOY_HEIGHT_UNITS,
    UNITS_PER_CM,
    INK: INK_CHUAN,
    PAL: CLASSROOM_PAL,
    ITEMS,
    begin,
    doDayNet,
    banTao,
    diemTrenBan,
    ve,
    datLen,
    xepDo,
    cam,
    ngoiSauBan,
    // Các mảnh lớp học bằng cm
    tuong,
    san,
    cuaSo,
    bangTranh,
    dongHo,
    keSach,
    dayCo,
    ghe,
    banHoc,
    lopHoc,
    matBanTrenXuong,
    // API kiểm tra QA (chỉ ghi khi bật enableAudit hoặc __CHUAN_AUDIT_ENABLED__)
    enableAudit,
    resetAudit,
    getAudit,
  };
})(typeof window !== "undefined" ? window : globalThis);
