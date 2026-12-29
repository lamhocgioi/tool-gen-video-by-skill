/*
 * styles/giay-cat-day-hoc/items/shots.js
 * Bespoke Multi-Angle Camera Shot Library for Primary School Teaching Videos (1200 x 675, 16:9).
 * Loaded via plain <script> after item.js. Exposes global `Shots`.
 *
 * Design principles (Phase 3):
 * - 4 distinct camera types: `toan` (person 25-35% H), `trung` (waist/hips up, hands visible),
 *   `canMat` (face 50-60% H, richer eyes/hair, minimal wash BG), `canDoVat` (big prop & hand, tabletop ~50% H).
 * - Close-ups redraw their own background with richer detail (NEVER just zoomed-in wide!).
 * - Each location keeps identical wall, wood, furniture, and outfit colors across every angle.
 * - Off-center overlapping compositions with foreground framing; NO lineup rows except counting.
 * - Deterministic pure function of `t` (NO Math.random, NO Date, NO setTimeout).
 */
(function (global) {
  "use strict";

  const W = 1200;
  const H = 675;

  // Shared DNA color palettes per location so every cut feels like the exact same physical room/street
  const LOCATIONS = {
    lopHoc: {
      wallTop: "#F1E3C1",
      wallBot: "#E6D0A1",
      dado: "#D5C38A",
      dadoTrim: "#B5A26B",
      board: "#476050",
      boardDeep: "#364C3F",
      boardFrame: "#83593E",
      deskTop: "#C99666",
      deskTopLight: "#DCAC7B",
      deskLeg: "#7A5033",
      floorTop: "#BA8C66",
      floorBot: "#9C704E",
      winSky: "#B8D6DB",
      winSkyBot: "#E2E9D4",
      hill: "#A9B582",
      teacherAo: "#7FAEA0",
      boyShirt: "#FEFAF0",
      boyPants: "#272849",
      boyHair: "#573226",
      boySkin: "#F8D2BA",
      girlHair: "#38282B",
      scarf: "#D44738",
      chalk: "#FFF7E2",
    },
    duongDiHoc: {
      skyTop: "#A4B8AC",
      skyBot: "#DCE0C4",
      sun: "#F6CB72",
      farHill: "#AEB888",
      midHill: "#8F9D68",
      treeTop: "#7E9454",
      treeBot: "#435936",
      trunk: "#75513E",
      fence: "#8D564E",
      fenceHi: "#B57E71",
      wallHouse: "#F3E6C8",
      roof: "#C65F46",
      roadTop: "#E8DCC2",
      roadBot: "#D2C29E",
      grassFront: "#4C6740",
      grassFrontDark: "#385235",
      boyShirt: "#FEFAF0",
      boyPants: "#272849",
      boyHair: "#573226",
      boySkin: "#F8D2BA",
      bag: "#D76343",
      scarf: "#D44738",
    },
  };

  // Documented framing standards (% of 675px frame height)
  const FRAMING = {
    toan: { minPct: 25, maxPct: 35, note: "Người cao 25-35% khung (169-236px), thấy rõ địa điểm" },
    trung: { minPct: 60, maxPct: 80, note: "Từ hông/đùi trở lên, thấy rõ tay đang tương tác" },
    canMat: { minPct: 50, maxPct: 60, note: "Khuôn mặt chiếm 50-60% khung (338-405px), nền tối giản" },
    canDoVat: { tabletopRatio: 0.52, note: "Mặt bàn chiếm ~50% khung, vật & bàn tay lớn có bóng tiếp xúc" },
  };

  function kit() {
    if (!global.Items || !global.Items.kit) {
      throw new Error("Hãy nạp item.js trước shots.js.");
    }
    return global.Items.kit;
  }

  // Soft deterministic floating dust motes in sunlight
  function drawSunMotes(c, t, count = 14, seed = 404, bounds = [0, 0, W, H], col = "rgba(255,248,220,0.34)") {
    const K = kit();
    const r = K.rng(seed);
    const [bx, by, bw, bh] = bounds;
    c.save();
    c.fillStyle = col;
    for (let i = 0; i < count; i++) {
      const px = bx + ((r() * bw + t * (6 + r() * 9)) % bw);
      const py = by + r() * bh + Math.sin(t * (0.9 + r() * 0.7) + i) * 10;
      const rad = 1.6 + r() * 2.8;
      const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 2.1));
      c.globalAlpha = a;
      c.beginPath();
      c.arc(px, py, rad, 0, K.TAU);
      c.fill();
    }
    c.restore();
  }

  // Reusable editorial close-up hand reaching onto a desk/object (sleeve matches uniform shirt!)
  function drawCloseupHand(c, tipX, tipY, opts = {}) {
    const K = kit();
    const skin = opts.skin || "#F8D2BA";
    const skinShade = K.shadeHex(skin, -0.14);
    const sleeve = opts.sleeve || "#FEFAF0";
    const sleeveShade = K.shadeHex(sleeve, -0.11);
    const rot = opts.rot ?? -0.45; // angle approaching from right-bottom toward object
    const s = opts.s ?? 1;
    const pinch = K.clamp(opts.pinch ?? 0.5, 0, 1); // 0 = open palm hovering, 1 = gripping prop
    const flip = opts.flip ? -1 : 1;

    c.save();
    c.translate(tipX, tipY);
    c.rotate(rot);
    c.scale(s * flip, s);

    // Wrist & fingers reaching toward (0, 0) where grip point sits
    const spread = K.lerp(18, 4, pinch);
    // Thumb behind/lower
    K.shape(
      `M12 ${4 + spread * 0.3}Q-8 ${10 + spread * 0.5} -16 ${4 + spread * 0.2}Q-18 -6 -6 -2L16 -6Z`,
      skinShade,
      K.INK.wood,
      2.2
    );
    // Back index & middle fingers curving cleanly over object top
    K.shape(
      `M48 -36L2 -30Q-14 -26 -16 ${-10 - spread * 0.25}Q-10 0 8 -8L42 -10Z`,
      skin,
      K.INK.wood,
      2.2
    );
    // Palm mass
    K.shape(
      "M118 -26Q74 -46 30 -32Q12 -22 14 2Q18 22 48 22Q90 22 122 10Z",
      skin,
      K.INK.wood,
      2.3
    );
    // Flat cut-paper shadow on lower palm edge
    K.shape(
      "M118 4Q84 22 42 21Q20 20 15 4Q40 12 118 -4Z",
      skinShade,
      null,
      0
    );
    // Finger crease ticks
    K.strokeLine(8, -22, 6, -12, "#A65E49", 1.6);
    K.strokeLine(26, -18, 24, -6, "#A65E49", 1.4);
    K.strokeLine(28, -26, 26, -18, "#A65E49", 1.3);

    // Forearm + crisp white uniform cuff extending well off the viewport edge!
    K.shape("M112 -32L320 -52L320 28L112 16Z", skin, K.INK.wood, 2.3);
    K.shape("M112 2L320 12L320 28L112 16Z", skinShade, null, 0);
    // Shirt cuff
    K.shape("M156 -38L188 -42L192 22L156 20Z", K.shadeHex(sleeve, -0.06), K.INK.soft, 2.2);
    K.shape("M184 -44L420 -72L420 50L184 28Z", sleeve, K.INK.soft, 2.4);
    K.shape("M184 10L420 26L420 50L184 28Z", sleeveShade, null, 0);
    K.oval(172, -10, 4, 4, "#C5B89E", K.INK.soft, 1.2);
    c.restore();
  }

  // Rich editorial close-up portrait (face = 50-60% of 675px height, richer eyes, hair strands, blush hatches, scarf)
  function drawCloseupPortrait(c, t, opts = {}) {
    const K = kit();
    const I = global.Items;
    const cx = opts.x ?? 560;
    const cy = opts.y ?? 322;
    const faceRx = opts.faceRx ?? 154;
    const faceRy = opts.faceRy ?? 176; // 2 * 176 = 352px (~52.1% of 675px!)
    const skin = opts.skin || LOCATIONS.lopHoc.boySkin;
    const skinShade = K.shadeHex(skin, -0.14);
    const hair = opts.hair || LOCATIONS.lopHoc.boyHair;
    const hairHi = K.shadeHex(hair, 0.34);
    const hairDeep = K.shadeHex(hair, -0.35);
    const shirt = opts.shirt || LOCATIONS.lopHoc.boyShirt;
    const scarf = opts.scarf !== undefined ? opts.scarf : LOCATIONS.lopHoc.scarf;
    const expr = opts.expr || "suyNghi"; // 'suyNghi' | 'vui' | 'ngacNhien' | 'tuHao' | 'binhThuong'
    const sparkle = K.clamp(opts.eyeSparkle ?? 0, 0, 1);
    const gazeX = K.clamp(opts.gazeX ?? 0, -18, 18);
    const gazeY = K.clamp(opts.gazeY ?? 0, -14, 14);
    const headTilt = opts.headTilt ?? 0;
    const breathe = Math.sin(t * 2.1) * 3.5;
    const blinkPhase = ((t + (opts.blinkOffset ?? 0.5)) % 3.6 + 3.6) % 3.6;
    const blinkOpen = 1 - 0.94 * K.smoothstep(0.14, 0.02, Math.abs(blinkPhase - 3.15));
    const hairSway = Math.sin(t * 2.9) * (opts.wind ? 9 : 2.5);

    c.save();
    // Shoulders & neck (anchor smoothly off bottom edge of frame)
    const shY = cy + faceRy + 72 + breathe * 0.5;
    K.shape(
      `M${cx - 295} ${H + 30}Q${cx - 270} ${shY + 12} ${cx - 88} ${shY - 26}L${cx + 88} ${shY - 26}Q${cx + 270} ${shY + 12} ${cx + 295} ${H + 30}Z`,
      shirt,
      K.INK.soft,
      3.0
    );
    K.shape(
      `M${cx - 295} ${H + 30}Q${cx - 268} ${shY + 12} ${cx - 88} ${shY - 26}L${cx - 48} ${H + 30}Z`,
      K.shadeHex(shirt, -0.09),
      null,
      0
    );
    // Neck
    K.roundRect(cx - 48, cy + faceRy - 38 + breathe * 0.5, 96, 126, 22, skinShade, K.INK.wood, 2.4);
    // Neck cast shadow from chin
    K.oval(cx, cy + faceRy - 4 + breathe * 0.5, 52, 20, "rgba(130,82,66,0.22)", null, 0);
    // Crisp shirt collar + red pioneer scarf
    K.poly([[cx - 96, shY - 28], [cx - 10, shY + 18], [cx - 122, shY + 34]], "#FFFBF0", K.INK.soft, 2.4);
    K.poly([[cx + 96, shY - 28], [cx + 10, shY + 18], [cx + 122, shY + 34]], "#FFFBF0", K.INK.soft, 2.4);
    if (scarf) {
      const sf = hairSway * 1.4;
      K.shape(
        `M${cx - 86} ${shY - 20}Q${cx} ${shY + 62} ${cx + 92} ${shY - 22}L${cx + 68} ${shY - 38}Q${cx} ${shY + 16} ${cx - 64} ${shY - 36}Z`,
        scarf,
        K.INK.terra,
        2.6
      );
      K.shape(
        `M${cx - 18} ${shY + 16}L${cx + 22} ${shY + 14}Q${cx + 38 + sf * 0.4} ${shY + 115} ${cx + 14 + sf} ${H + 20}L${cx - 32 + sf * 0.6} ${H + 20}Z`,
        K.shadeHex(scarf, -0.1),
        K.INK.terra,
        2.4
      );
      K.strokeLine(cx - 46, shY + 8, cx - 10, shY + 32, "rgba(255,212,188,0.45)", 3.0);
    }

    // Head group
    c.save();
    c.translate(cx, cy + breathe);
    c.rotate(headTilt);

    // Back hair volume (gives lush silhouette even on tilt)
    K.shape(
      `M${-faceRx - 18} ${-20 + hairSway * 0.2}C${-faceRx - 34} ${-faceRy - 48} -40 ${-faceRy - 78} 20 ${-faceRy - 68}C${faceRx + 42} ${-faceRy - 44} ${faceRx + 36} ${-20} ${faceRx + 14} 18L${-faceRx - 12} 14Z`,
      hair,
      K.INK.hero,
      2.8
    );

    // Ears (with warm inner ear curves!)
    for (const side of [-1, 1]) {
      const ex = side * (faceRx + 4);
      const ey = 14;
      K.oval(ex, ey, 30, 44, side < 0 ? skinShade : skin, K.INK.wood, 2.6, side * 0.14);
      K.shape(`M${ex - side * 8} ${ey - 16}Q${ex + side * 8} ${ey - 2} ${ex - side * 4} ${ey + 18}`, null, "#B86E58", 2.2);
      K.strokeLine(ex - side * 2, ey + 2, ex + side * 9, ey + 4, "#B86E58", 1.8);
    }

    // Main face shape (editorial slightly tapered oval chin — NOT sterile perfect circle!)
    K.shape(
      `M${-faceRx} -10C${-faceRx - 4} ${-faceRy * 0.92} ${-faceRx * 0.56} ${-faceRy} 0 ${-faceRy}C${faceRx * 0.56} ${-faceRy} ${faceRx + 4} ${-faceRy * 0.92} ${faceRx} -10C${faceRx - 4} ${faceRy * 0.72} ${faceRx * 0.44} ${faceRy} 0 ${faceRy}C${-faceRx * 0.44} ${faceRy} ${-faceRx + 4} ${faceRy * 0.72} ${-faceRx} -10Z`,
      skin,
      K.INK.wood,
      2.8
    );
    // Warm cut-paper cheek shadow on left side
    K.shape(
      `M${-faceRx + 2} -10C${-faceRx} ${-faceRy * 0.72} ${-faceRx * 0.5} ${-faceRy + 12} ${-faceRx * 0.24} ${-faceRy + 20}C${-faceRx * 0.62} ${-16} ${-faceRx * 0.58} ${faceRy * 0.58} ${-faceRx * 0.08} ${faceRy - 4}C${-faceRx * 0.46} ${faceRy - 4} ${-faceRx + 2} ${faceRy * 0.68} ${-faceRx + 2} -10Z`,
      skinShade,
      null,
      0
    );

    // Rich blush cheeks + delicate editorial diagonal hatch lines
    for (const side of [-1, 1]) {
      const bx = side * 92;
      const by = 46;
      K.oval(bx, by, 38, 20, "rgba(244,158,140,0.44)", null, 0);
      for (let h = -2; h <= 2; h++) {
        K.strokeLine(bx + h * 11, by - 9, bx + h * 11 - 7, by + 10, K.INK.cheek, 1.9);
      }
    }

    // Subtle sculpted nose
    K.shape("M-4 8Q18 32 -2 44", null, K.shadeHex(skin, -0.34), 2.5);
    K.oval(-1, 35, 7, 4.5, "rgba(255,244,228,0.45)", null, 0);

    // Rich layered close-up eyes (sclera, warm dark iris, upper lid, lashes, double catchlights!)
    const eyeY = -10;
    const isSmileEye = expr === "vui" && sparkle < 0.25;
    for (const side of [-1, 1]) {
      const ex = side * 66;
      if (isSmileEye) {
        K.shape(`M${ex - 30} ${eyeY + 6}Q${ex} ${eyeY - 28} ${ex + 30} ${eyeY + 6}`, null, K.INK.hero, 6.2);
      } else {
        const erY = Math.max(2, (34 + (expr === "ngacNhien" ? 10 : sparkle * 6)) * blinkOpen);
        const erX = 28 + (expr === "ngacNhien" ? 4 : 0);
        if (blinkOpen < 0.2) {
          K.shape(`M${ex - 28} ${eyeY + 4}Q${ex} ${eyeY + 12} ${ex + 28} ${eyeY + 4}`, null, K.INK.hero, 5.2);
        } else {
          // Cream sclera with delicate lid shadow
          K.oval(ex, eyeY, erX, erY, "#FFFDF5", K.INK.hero, 2.8);
          // Clipped iris + pupil + gleams
          c.save();
          c.beginPath();
          c.ellipse(ex, eyeY, erX - 1.5, erY - 1.5, 0, 0, K.TAU);
          c.clip();
          const px = ex + gazeX * 0.55;
          const py = eyeY + gazeY * 0.55;
          // Warm dark espresso iris
          K.oval(px, py, 16.5 + sparkle * 2.5, 22 + sparkle * 2.5, "#3E2A26", null, 0);
          K.oval(px, py + 4, 13, 14, "#5C3D34", null, 0);
          // Pupil
          K.oval(px, py - 1, 8.8, 12.2, "#241918", null, 0);
          // Upper lid tint band inside eye
          K.roundRect(ex - 34, eyeY - erY - 2, 68, 14, 0, "rgba(56,40,43,0.12)", null, 0);
          // Primary cream catchlight
          K.oval(px - 6.5, py - 9, 5.6 + sparkle * 2.6, 6.4 + sparkle * 2.8, "#FFFDF5", null, 0);
          // Secondary bright gold sparkle gleam when discovering an idea!
          if (sparkle > 0.08) {
            K.oval(px + 8.5, py + 7.5, 4.2 * sparkle, 4.2 * sparkle, "#F9DE86", null, 0);
            if (sparkle > 0.45) {
              I.ngoiSao(px - 2, py - 4, { s: 0.22 * sparkle, mau: "#FFFDF5" });
            }
          } else {
            K.oval(px + 7.5, py + 8.5, 2.6, 2.6, "rgba(255,253,245,0.7)", null, 0);
          }
          c.restore();
          // Expressive thick upper lid line + outer lash flick
          K.shape(`M${ex - erX - 4} ${eyeY - 4}Q${ex} ${eyeY - erY - 12} ${ex + erX + 5} ${eyeY - 4}`, null, K.INK.hero, 4.8);
          K.strokeLine(ex + side * (erX + 2), eyeY - 6, ex + side * (erX + 9), eyeY - 14, K.INK.hero, 3.0);
        }
      }

      // Expressive sculpted eyebrows
      const browY = eyeY - 56 - (expr === "ngacNhien" ? 16 : sparkle * 10);
      if (expr === "suyNghi") {
        if (side < 0) K.shape(`M${ex - 26} ${browY + 6}Q${ex} ${browY - 2} ${ex + 26} ${browY + 2}`, null, hair, 5.8);
        else K.shape(`M${ex - 26} ${browY - 2}Q${ex} ${browY - 20} ${ex + 28} ${browY + 2}`, null, hair, 5.8);
      } else if (expr === "vui" || expr === "tuHao") {
        K.shape(`M${ex - 28} ${browY + 4}Q${ex} ${browY - 16} ${ex + 28} ${browY}`, null, hair, 5.8);
      } else {
        K.shape(`M${ex - 26} ${browY + 2}Q${ex} ${browY - 10} ${ex + 26} ${browY + 2}`, null, hair, 5.6);
      }
    }

    // Mouth
    const my = 96;
    const talkOpen = opts.speaking ? (Math.sin(t * 15) * 0.5 + 0.5) * 18 + 6 : 0;
    if (opts.speaking && talkOpen > 10) {
      if (expr === "vui" || expr === "tuHao") {
        // Warm happy talking D-smile instead of startled round "O" mouth
        const mh = Math.min(34, 18 + talkOpen * 0.9);
        K.shape(`M-38 ${my - 6}Q0 ${my + mh + 18} 38 ${my - 6}Q0 ${my + 4} -38 ${my - 6}Z`, "#9E4039", K.INK.hero, 2.8);
        K.shape(`M-28 ${my - 4}Q0 ${my + 4} 28 ${my - 4}L24 ${my + 5}Q0 ${my + 11} -24 ${my + 5}Z`, "#FFF7E2", null, 0);
        K.oval(0, my + mh * 0.45, 16, Math.max(5, mh * 0.28), "#F4AC9C", null, 0);
      } else {
        K.oval(0, my, 28, talkOpen * 0.9, "#9E4039", K.INK.hero, 2.8);
        K.oval(0, my + talkOpen * 0.35, 16, talkOpen * 0.32, "#F4AC9C", null, 0);
      }
    } else if (expr === "vui" || expr === "tuHao") {
      K.shape(`M-44 ${my - 8}Q0 ${my + 58} 44 ${my - 8}Q0 ${my + 8} -44 ${my - 8}Z`, "#FFF7E2", K.INK.hero, 3.0);
      K.shape(`M-28 ${my + 12}Q0 ${my + 36} 28 ${my + 12}Q0 ${my + 18} -28 ${my + 12}Z`, "#E08474", null, 0);
    } else if (expr === "ngacNhien") {
      K.oval(0, my + 4, 20, 26, "#9E4039", K.INK.hero, 2.8);
    } else if (expr === "suyNghi") {
      K.shape(`M-22 ${my + 6}Q0 ${my - 4} 28 ${my - 8}`, null, K.INK.hero, 4.0);
    } else {
      K.shape(`M-30 ${my}Q0 ${my + 20} 30 ${my}`, null, K.INK.hero, 3.6);
    }

    // Rich front hair bangs + layered strands + flat ribbon highlight!
    const crownMid = opts.noSpike
      ? `Q-4 ${-faceRy - 62} 36 ${-faceRy - 48}`
      : `L-4 ${-faceRy - 86}L36 ${-faceRy - 48}`;
    K.shape(
      `M${-faceRx - 8} -16C${-faceRx - 18} ${-faceRy - 36} ${-faceRx * 0.5} ${-faceRy - 66} -22 ${-faceRy - 48}${crownMid}C${faceRx * 0.72} ${-faceRy - 58} ${faceRx + 24} ${-faceRy - 20} ${faceRx + 10} -14Q${faceRx * 0.5} -84 18 -64Q-24 -102 -84 -58Q${-faceRx * 0.75} -88 ${-faceRx - 8} -16Z`,
      hair,
      K.INK.hero,
      2.8
    );
    // Warm flat highlight arc across crown
    K.shape(
      `M-104 ${-faceRy + 12}Q-16 ${-faceRy - 24} 96 ${-faceRy + 18}Q-10 ${-faceRy - 4} -104 ${-faceRy + 12}Z`,
      hairHi,
      null,
      0
    );
    // Hand-drawn loose hair strands swaying gently
    K.shape(`M-112 ${-faceRy + 42}Q-86 ${-108 + hairSway} -52 ${-82 + hairSway * 0.6}`, null, hairDeep, 2.4);
    K.shape(`M-28 ${-faceRy + 28}Q-8 ${-116} 18 ${-78}`, null, hairDeep, 2.4);
    K.shape(`M56 ${-faceRy + 32}Q90 ${-118} 118 ${-74 - hairSway * 0.4}`, null, hairDeep, 2.4);
    K.shape(`M${-faceRx - 6} -6Q${-faceRx - 22 + hairSway} 16 ${-faceRx - 10 + hairSway} 34`, null, hair, 5.5);

    // Optional thinking hand resting snugly beside/under chin (natural forearm from right shoulder!)
    if (opts.thinkingHand > 0.02) {
      const th = K.clamp(opts.thinkingHand, 0, 1);
      c.save();
      c.translate(28, faceRy - 18 + (1 - th) * 160);
      c.rotate(0.24);
      // Forearm & sleeve emerging cleanly from lower-right shoulder area
      K.shape("M16 42L126 168L52 214L-18 68Z", K.shadeHex(shirt, -0.04), K.INK.soft, 2.5);
      K.shape("M-12 52Q10 42 36 52L46 68Q18 58 -6 66Z", "#FFFDF6", K.INK.soft, 1.8);
      // Exposed wrist + cupped hand + curled index finger under chin
      K.shape("M-18 56Q-28 24 -22 2Q-12 -18 8 -14Q28 -10 30 16L22 58Z", skin, K.INK.wood, 2.4);
      // Curled thumb & knuckle creases for realistic hand silhouette
      K.shape("M-20 8Q-4 -6 14 2Q10 18 -14 24Z", skinShade, K.INK.wood, 1.9);
      K.strokeLine(2, -10, 4, 4, "#B56F59", 1.8);
      K.strokeLine(14, -6, 16, 10, "#B56F59", 1.8);
      c.restore();
    }

    c.restore(); // head group
    c.restore();
  }

  // --- LOCATION 1: LỚP HỌC TIỂU HỌC (4 distinct bespoke camera angles!) ---
  const lopHoc = {
    /**
     * 1. Góc TOÀN: cả lớp tiểu học, lệch tâm theo 1/3, học sinh ngồi xen bàn học, cô giáo cạnh bảng (~33% H).
     */
    toan(t, opts = {}) {
      const K = kit();
      const I = global.Items;
      const P = LOCATIONS.lopHoc;
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };
      const boardText = opts.boardText ?? "5 − 2 = ?";
      const boardSub = opts.boardSub ?? "TOÁN LỚP 1";
      const teacherPose = opts.teacherOpts || {};
      const studentOpts = opts.studentOpts || {};

      K.drawLayers(cam, {
        far: () => I.lopHoc(600, 337.5, { lop: "far" }),
        mid: () => {
          I.lopHoc(600, 337.5, { lop: "mid", tieuDeBang: "" });
          // Chalkboard content positioned crisply inside slate
          K.drawText(boardSub, 677, 174, { size: 22, weight: 800, color: "#F6CB72" });
          K.drawText(boardText, 677, 250, { size: 68, weight: 800, font: K.FONT_SERIF, color: P.chalk });
          // Wall clock hanging right of board
          I.dongHo(1082, 168, { s: 0.62, gio: 8, phut: 15, giay: Math.floor(t) % 60, chayGiay: true });
        },
        main: () => {
          I.lopHoc(600, 337.5, { lop: "main", banGhe: false });
          // Teacher standing off-center right of board (~33% frame height at s=0.92 * 1.12)
          // Pointing arm stays naturally within reach toward the board equation!
          const tOpts = Object.assign(
            {
              s: 0.92,
              huong: "cheo",
              flip: true,
              hanhDong: "chiTay",
              bieuCam: "vui",
              mauAo: P.teacherAo,
              rHandWorld: [840, 392],
              lookAtWorld: [680, 260],
            },
            teacherPose
          );
          I.coGiao(892, 586, tOpts);

          // Potted plant near left window grounding the room
          I.chauCay(110, 560, { s: 0.66, muc: 0.92 });

          // Helper: grounded primary-school side-view chair + desk + student (ZERO floating, 90° ergonomic knees!)
          const drawSeatedStudent = (c, bx, floorY, s, drawChar, optsDesk = {}) => {
            const K2 = kit();
            const P2 = LOCATIONS.lopHoc;
            const seatY = floorY - 46 * s;      // right under horizontal thigh
            const deskTopY = floorY - 78 * s;   // right under resting forearm/hand
            const chairBackX = bx - 30 * s;
            const deskL = bx + 20 * s;
            const deskW = 84 * s;
            const deskR = deskL + deskW;

            // Ground contact shadow unifying chair + student + desk on the wood floor
            K2.oval(bx + 30 * s, floorY + 2, 86 * s, 9 * s, "rgba(56,40,43,0.18)", null, 0);

            // 1. Far chair legs & far desk leg (behind student's lower legs)
            K2.roundRect(chairBackX - 2 * s, seatY, 7 * s, 46 * s, 2, K2.shadeHex(P2.deskLeg, -0.18), K2.INK.wood, 1.5);
            K2.roundRect(bx + 8 * s, seatY, 7 * s, 46 * s, 2, K2.shadeHex(P2.deskLeg, -0.18), K2.INK.wood, 1.5);
            K2.roundRect(deskL + 6 * s, deskTopY + 12 * s, 8 * s, 66 * s, 2, K2.shadeHex(P2.deskLeg, -0.18), K2.INK.wood, 1.5);
            K2.roundRect(deskR - 14 * s, deskTopY + 12 * s, 8 * s, 66 * s, 2, K2.shadeHex(P2.deskLeg, -0.18), K2.INK.wood, 1.5);

            // 2. Wooden chair seat slab + slightly reclined backrest behind torso
            K2.shape(
              `M${chairBackX - 2 * s} ${seatY}L${chairBackX - 8 * s} ${seatY - 58 * s}L${chairBackX + 2 * s} ${seatY - 58 * s}L${chairBackX + 8 * s} ${seatY}Z`,
              P2.deskLeg,
              K2.INK.wood,
              1.6
            );
            K2.roundRect(chairBackX - 10 * s, seatY - 56 * s, 14 * s, 22 * s, 3, P2.deskTop, K2.INK.wood, 1.6);
            K2.roundRect(chairBackX - 6 * s, seatY - 4 * s, 48 * s, 10 * s, 3, P2.deskTop, K2.INK.wood, 1.7);

            // 3. Student back layer (hips solidly ON chair seat, knees bent 90°, feet flat on floor!)
            const studentOptsBase = {
              s,
              huong: "ngang",
              hanhDong: "ngoi",
              tayTrenBan: true,
              pose: {
                hipX: -10,
                hipY: -56,
                torsoLean: 0.08,
                lFoot: [26, -8],
                rFoot: [34, -8],
                lHand: [32, -80],
                rHand: [44, -80],
                elbowBendL: 1,
                elbowBendR: 1,
                kneeBend: -1,
              },
              lookAtWorld: [840, 260],
            };
            drawChar({ ...studentOptsBase, lop: "sau" });

            // 4. Desk tabletop + drawer apron + near front leg (in front of lap/shins, clear legroom!)
            K2.roundRect(deskL + 4 * s, deskTopY + 10 * s, deskW - 8 * s, 15 * s, 2, K2.shadeHex(P2.deskTop, -0.18), K2.INK.wood, 1.6);
            K2.roundRect(deskR - 10 * s, deskTopY + 12 * s, 9 * s, 66 * s, 2, P2.deskLeg, K2.INK.wood, 1.6);
            K2.roundRect(deskL, deskTopY, deskW, 12 * s, 4, P2.deskTop, K2.INK.wood, 1.8);
            K2.roundRect(deskL + 3 * s, deskTopY + 2 * s, deskW - 6 * s, 4 * s, 2, P2.deskTopLight, null, 0);

            // Open notebook resting flat on the desk surface
            if (optsDesk.notebook !== false) {
              K2.roundRect(deskL + 22 * s, deskTopY - 5 * s, 32 * s, 6 * s, 2, "#FFF9EC", K2.INK.soft, 1.2);
              K2.strokeLine(deskL + 26 * s, deskTopY - 3 * s, deskL + 50 * s, deskTopY - 3 * s, "#5A8CB9", 1.1);
            }

            // Optional basket resting on far edge of desk
            if (optsDesk.basket) {
              I.gioTao(deskR - 18 * s, deskTopY, { s: 0.34, soTao: 3 });
            }

            // 5. Student near arm resting comfortably ON TOP of the tabletop/notebook!
            drawChar({ ...studentOptsBase, lop: "truoc" });
          };

          const cDraw = cRef();
          // Rear-left boy seated properly on chair at desk (facing right toward chalkboard & teacher!)
          drawSeatedStudent(
            cDraw,
            286,
            606,
            0.92,
            (o) => I.banNam(286, 606, Object.assign({ bieuCam: "binhThuong" }, o, studentOpts)),
            { basket: true }
          );

          // Forward-right girl seated properly on chair at desk (diagonal depth overlap!)
          drawSeatedStudent(
            cDraw,
            564,
            638,
            0.94,
            (o) => I.banNu(564, 638, Object.assign({ bieuCam: "vui" }, o)),
            { notebook: true }
          );

          drawSunMotes(global.Items ? cRef() : null, t, 12, 111, [40, 90, 560, 480]);
        },
        front: () => {
          I.lopHoc(600, 337.5, { lop: "front" });
        },
      });
    },

    /**
     * 2. Góc TRUNG — Góc bảng (nền vẽ lại riêng!): từ hông trở lên, cô giáo chỉ trúng phép tính trên bảng.
     */
    gocBang(t, opts = {}) {
      const K = kit();
      const I = global.Items;
      const P = LOCATIONS.lopHoc;
      const c = opts.ctx || cRef();
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };
      const eqMain = opts.eqMain ?? "5 − 2 = ?";
      const targetPt = opts.targetPt || [690, 272];
      const pointProgress = K.clamp(opts.pointProgress ?? 1, 0, 1);

      K.drawLayers(cam, {
        far: () => {
          // Redrawn warm classroom wall behind chalkboard edge (richer plaster bloom!)
          K.washBackdrop(-340, -100, 1880, 900, P.wallTop, P.wallBot, 0.46);
          K.washBackdrop(-340, 520, 1880, 260, P.dado, K.shadeHex(P.dado, -0.07), 0.34);
          K.roundRect(-340, 514, 1880, 12, 0, P.dadoTrim, K.INK.cream, 1.4);
          // Subtle diagonal sunlight shaft from left window
          K.poly([[-200, -40], [320, -40], [660, 740], [80, 740]], "rgba(255,249,224,0.14)", null, 0);
        },
        mid: () => {
          // Large close-up chalkboard occupying left-center ~74% width!
          K.roundRect(14, 62, 916, 444, 12, "rgba(56,40,43,0.16)", null, 0);
          K.roundRect(0, 48, 922, 446, 12, P.boardFrame, K.INK.wood, 2.8);
          K.drawWoodGrain(4, 52, 914, 438, "rgba(58,36,24,0.34)", 29, 14);
          K.roundRect(26, 74, 870, 394, 4, P.board, K.INK.slate, 2.0);
          // Chalk dust texture smudges & soft erased strokes
          K.oval(280, 220, 230, 92, "rgba(255,245,216,0.055)", null, 0, -0.14);
          K.oval(640, 310, 190, 76, "rgba(255,245,216,0.04)", null, 0, 0.18);
          // Chalk ledge with chalk sticks & wooden eraser!
          K.roundRect(-24, 486, 972, 26, 6, "#6F4930", K.INK.wood, 2.2);
          K.roundRect(130, 472, 54, 14, 3, "#FFF8E6", K.INK.soft, 1.3);
          K.roundRect(198, 472, 42, 14, 3, "#F3C96E", K.INK.wood, 1.3);
          K.roundRect(680, 464, 92, 24, 4, "#A9754D", K.INK.wood, 1.7);
          K.roundRect(680, 456, 92, 10, 3, "#4A4847", K.INK.soft, 1.2);

          // Chalk heading + highlighted equation (5 − 2 = ?)
          K.drawText("BÀI MỚI · PHÉP TRỪ", 420, 134, { size: 30, weight: 800, color: "#F6CB72" });
          K.strokeLine(160, 166, 720, 166, "rgba(255,247,226,0.34)", 2.4);
          // Subtle chalk underline beneath equation as pointer lands
          if (pointProgress > 0.1) {
            const lw = K.lerp(0, 420, pointProgress);
            K.strokeLine(270, 342, 270 + lw, 342, "#F6CB72", 4.5);
          }
          K.drawText(eqMain, 480, 264, { size: 118, weight: 800, font: K.FONT_SERIF, color: P.chalk });

          // Optional small hand-drawn wall chart edge peeking top right
          K.roundRect(962, 68, 280, 240, 8, "#FFF8E6", K.INK.cream, 2.0);
          K.drawText("ĐẾM NHANH", 1102, 108, { size: 22, weight: 800, color: "#C55551" });
          I.tao(1038, 186, { s: 0.72 });
          I.tao(1118, 186, { s: 0.72 });
          I.tao(1198, 186, { s: 0.72 });

          drawSunMotes(c, t, 14, 222, [40, 60, 820, 400]);
        },
        main: () => {
          // Teacher framed from waist/hips up (`s = 2.05 * 1.12 = 2.30`), pointing directly at targetPt!
          const restHand = [848, 396];
          const handNow = [
            K.lerp(restHand[0], targetPt[0], pointProgress),
            K.lerp(restHand[1], targetPt[1], pointProgress),
          ];
          const tOpts = Object.assign(
            {
              s: 2.05,
              huong: "cheo",
              flip: true,
              mauAo: P.teacherAo,
              hanhDong: "chiTay",
              bieuCam: "vui",
              noi: opts.speaking,
              cam: "but",
              rHandWorld: handNow,
              lookAtWorld: pointProgress > 0.35 ? targetPt : [520, 260],
            },
            opts.teacherOpts || {}
          );
          I.coGiao(976, 752, tOpts);
        },
        front: () => {
          // Single unified soft silhouette (NO double-exposure oval overlap!)
          const c = opts.ctx || cRef();
          c.save();
          c.globalAlpha = 0.56;
          K.shape(
            "M-90 710Q12 588 68 584Q52 558 56 534Q64 498 110 498Q156 498 164 534Q168 558 152 584Q208 588 250 710Z",
            "#38282B",
            null,
            0
          );
          c.restore();
        },
      });
    },

    /**
     * 3. Cận ĐỒ VẬT — Mặt bàn nhìn gần (~52% khung là mặt bàn gỗ!): 5 quả táo nằm chắc trên bàn,
     *    một bàn tay học sinh lớn vươn vào nhặt đi 2 quả (đếm có bóng tiếp xúc thật!).
     */
    matBan(t, opts = {}) {
      const K = kit();
      const I = global.Items;
      const P = LOCATIONS.lopHoc;
      const c = opts.ctx || cRef();
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };
      const deskTopY = 324; // Tabletop occupies 324..675 (~52% of 675px!)
      const removed = opts.removed ?? 0; // 0, 1, or 2 (or fractional grab progress via grab1/grab2!)
      const grab1 = K.clamp(opts.grab1 ?? (removed >= 1 ? 1 : 0), 0, 1);
      const grab2 = K.clamp(opts.grab2 ?? (removed >= 2 ? 1 : 0), 0, 1);

      K.drawLayers(cam, {
        far: () => {
          // Soft minimal lower classroom wall + out-of-focus chair hint above desk horizon
          K.washBackdrop(-340, -80, 1880, 440, "#EFE2C1", "#D8C692", 0.38);
          K.roundRect(140, 120, 260, 210, 24, "rgba(122,80,51,0.16)", null, 0);
          K.roundRect(780, 86, 320, 240, 14, "rgba(71,96,80,0.16)", null, 0);
          // Soft warm morning sun patch
          K.poly([[-120, -40], [420, -40], [640, 350], [20, 350]], "rgba(255,249,224,0.18)", null, 0);
        },
        mid: () => {
          // Perspective wooden tabletop (occupies y = 324..675 -> 52% of frame height!)
          K.shape("M-360 324L1560 324L1680 740L-480 740Z", P.deskTop, K.INK.wood, 2.8);
          // Sunlit lighter rear oak strip
          K.shape("M-360 324L1560 324L1580 416L-380 416Z", P.deskTopLight, null, 0);
          // Soft window light reflection pool across tabletop
          K.shape("M180 324L690 324L590 710L-30 710Z", "rgba(255,248,224,0.18)", null, 0);
          // Perspective plank seams & wood grain
          for (let px = -300; px <= 1500; px += 220) {
            K.strokeLine(px, 324, px + (px - 600) * 0.24, 740, "rgba(92,58,34,0.22)", 2.0);
          }
          K.drawWoodGrain(-320, 336, 1840, 360, "rgba(86,52,30,0.18)", 81, 22);
          // Warm front edge bevel of tabletop
          K.roundRect(-360, 314, 1920, 14, 0, "#B07C50", K.INK.wood, 2.2);

          // Grounded corner props (notebook edge on far left, yellow pencil diagonal right)
          c.save();
          c.translate(105, 420);
          c.rotate(-0.18);
          K.roundRect(-140, -100, 220, 180, 6, "rgba(56,40,43,0.14)", null, 0);
          K.roundRect(-146, -106, 220, 180, 6, "#5A8CB9", K.INK.blue, 2.2);
          K.roundRect(-132, -94, 194, 156, 4, "#FFF9EC", K.INK.cream, 1.5);
          for (let ly = -60; ly <= 42; ly += 24) {
            K.strokeLine(-114, ly, 42, ly, "rgba(90,140,185,0.32)", 1.6);
          }
          c.restore();
          // Subtle grounded contact shadow locked directly beneath rotated pencil barrel
          c.save();
          c.translate(996, 560);
          c.rotate(-0.32);
          K.oval(0, 18, 92, 11, "rgba(56,40,43,0.18)", null, 0);
          I.butChi(0, 0, { s: 1.55 });
          c.restore();
        },
        main: () => {
          // 5 crisp apples seated ON the tabletop with flat contact shadows!
          // (Counting arrangement allowed explicitly by Phase 3 rule!)
          const baseXs = [295, 455, 615, 775, 935];
          const baseYs = [494, 480, 498, 484, 494];
          const sApple = 1.95;

          const drawGroundedApple = (idx, ax, ay, lift = 0) => {
            const shS = K.lerp(1, 0.56, K.clamp(lift / 120, 0, 1));
            // Contact shadow stays pinned to tabletop!
            K.oval(ax, baseYs[idx] + 54, 58 * shS, 14 * shS, `rgba(56,40,43,${(0.22 * shS).toFixed(2)})`, null, 0);
            I.tao(ax, ay, { s: sApple });
          };

          // First 3 apples remain seated solidly on desk
          for (let i = 0; i < 3; i++) {
            drawGroundedApple(i, baseXs[i], baseYs[i], 0);
          }

          // Pick RIGHT-MOST apple (index 4) FIRST, then index 3 -> NEVER stacks over another apple!
          const a5x = baseXs[4] + grab1 * 380;
          const a5y = baseYs[4] - Math.sin(Math.min(1, grab1) * Math.PI) * 92 - grab1 * 48;
          const a4x = baseXs[3] + grab2 * 520;
          const a4y = baseYs[3] - Math.sin(Math.min(1, grab2) * Math.PI) * 96 - grab2 * 44;

          if (grab2 < 0.99) drawGroundedApple(3, a4x, a4y, Math.max(0, baseYs[3] - a4y));
          if (grab1 < 0.99) drawGroundedApple(4, a5x, a5y, Math.max(0, baseYs[4] - a5y));

          // Articulated student hand reaching in from bottom-right to pick up apples 5 then 4!
          if (opts.showHand !== false) {
            let hx = 1090, hy = 520, pinch = 0.2;
            if (grab1 > 0 && grab1 < 1) {
              hx = a5x + 12;
              hy = a5y - 12;
              pinch = 0.9;
            } else if (grab2 > 0 && grab2 < 1) {
              hx = a4x + 12;
              hy = a4y - 12;
              pinch = 0.9;
            } else if (opts.handTarget) {
              hx = opts.handTarget[0];
              hy = opts.handTarget[1];
              pinch = opts.handPinch ?? 0.5;
            }
            if (opts.handTarget || (grab1 > 0 && grab1 < 1) || (grab2 > 0 && grab2 < 1)) {
              drawCloseupHand(c, hx, hy, { rot: -0.36, s: 1.08, pinch, sleeve: P.boyShirt, skin: P.boySkin });
            }
          }
          void deskTopY;
        },
        front: () => {
          // Subtle soft desk-edge shadow vignette framing lower corners
          K.shape("M-80 618L140 675L-80 675Z", "rgba(76,48,30,0.22)", null, 0);
          K.shape("M1280 622L1060 675L1280 675Z", "rgba(76,48,30,0.18)", null, 0);
        },
      });
    },

    /**
     * 4. Cận MẶT — Bạn nam chiếm 50-60% chiều cao khung, nền chỉ vài mảng màu nước loang,
     *    chi tiết mắt/tóc cao hơn hẳn góc toàn!
     */
    canMat(t, opts = {}) {
      const K = kit();
      const P = LOCATIONS.lopHoc;
      const c = opts.ctx || cRef();
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };
      const expr = opts.expr || "suyNghi";
      const sparkle = K.clamp(opts.eyeSparkle ?? 0, 0, 1);

      K.drawLayers(cam, {
        far: () => {
          // Minimal calm watercolor wash background — ONLY 2-3 soft color shapes (never zoomed classroom!)
          K.washBackdrop(-340, -100, 1880, 900, "#E3E7D3", "#C7D2BA", 0.58);
          K.oval(980, 170, 290, 240, "rgba(246,203,114,0.22)", null, 0);
          K.oval(140, 560, 240, 200, "rgba(184,214,219,0.24)", null, 0);
          if (sparkle > 0.15) {
            K.oval(560, 290, 260 + sparkle * 90, 220 + sparkle * 70, `rgba(255,236,158,${(0.28 * sparkle).toFixed(2)})`, null, 0);
          }
        },
        main: () => {
          drawCloseupPortrait(c, t, {
            x: opts.x ?? 525, // slightly off-center left leaving breathing room on right for "aha" glance!
            y: opts.y ?? 322,
            faceRx: 154,
            faceRy: 176, // 352px = 52.1% of 675px!
            expr,
            eyeSparkle: sparkle,
            gazeX: opts.gazeX ?? (sparkle > 0.3 ? 6 : -4),
            gazeY: opts.gazeY ?? (sparkle > 0.3 ? -2 : -6),
            headTilt: opts.headTilt ?? (expr === "suyNghi" ? -0.05 : 0.02),
            speaking: opts.speaking,
            thinkingHand: opts.thinkingHand ?? (expr === "suyNghi" ? 1 : 0),
            skin: P.boySkin,
            hair: P.boyHair,
            shirt: P.boyShirt,
            scarf: P.scarf,
          });
          // Delicate idea spark rays near right temple when eyes light up
          if (sparkle > 0.3) {
            const a = (sparkle - 0.3) / 0.7;
            c.save();
            c.globalAlpha = a;
            for (let i = 0; i < 4; i++) {
              const ang = -0.7 + i * 0.42;
              const r1 = 228;
              const r2 = 266 + Math.sin(t * 9 + i) * 6;
              K.strokeLine(
                (opts.x ?? 525) + Math.cos(ang) * r1,
                250 + Math.sin(ang) * r1,
                (opts.x ?? 525) + Math.cos(ang) * r2,
                250 + Math.sin(ang) * r2,
                "#F3AF45",
                5.0
              );
            }
            c.restore();
          }
          drawSunMotes(c, t, 8, 333, [0, 0, W, H], "rgba(255,250,224,0.4)");
        },
      });
    },
  };

  // --- LOCATION 2: ĐƯỜNG ĐẾN TRƯỜNG (3 distinct bespoke camera angles!) ---
  const duongDiHoc = {
    /**
     * 1. Góc TOÀN: nhiều lớp parallax, bạn nam đeo cặp (~31% H), mặt đất cuộn đúng bằng `walkDist`!
     */
    toan(t, opts = {}) {
      const K = kit();
      const I = global.Items;
      const P = LOCATIONS.duongDiHoc;
      const walkDist = opts.walkDist ?? t * 105;
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };
      const s = 0.96; // ~208px = 30.8% of 675px!
      const boyX = opts.boyX ?? 420; // off-center left third
      const groundY = 548;

      K.drawLayers(cam, {
        far: () => {
          // Far pale watercolor sky + sun + slow drifting soft hills (zero dark ink!)
          K.washBackdrop(-340, -100, 1880, 780, P.skyTop, P.skyBot, 0.42);
          K.oval(980 - walkDist * 0.02, 138, 62, 62, P.sun, null, 0);
          // Smooth seamless clouds (fixed per-cloud y/scale, period matches tile width — ZERO jitter!)
          const cloudPeriod = 1560;
          const clOff = ((walkDist * 0.08) % cloudPeriod + cloudPeriod) % cloudPeriod;
          const clouds = [
            { dx: 120, y: 152, s: 0.72 },
            { dx: 640, y: 184, s: 0.64 },
            { dx: 1140, y: 140, s: 0.78 },
          ];
          for (let tile = -1; tile <= 2; tile++) {
            for (const cl of clouds) {
              const cx = tile * cloudPeriod + cl.dx - clOff;
              if (cx < -480 || cx > 1760) continue;
              K.drawSoftCloud(cx, cl.y, cl.s, "#FFFBE8");
            }
          }
          const hOff = ((walkDist * 0.14) % 720 + 720) % 720;
          let d = `M-360 410`;
          for (let hx = -360 - hOff; hx <= 1980; hx += 360) {
            d += `Q${hx + 180} 312 ${hx + 360} 404`;
          }
          K.shape(`${d}L1980 620L-360 620Z`, P.farHill, null, 0);
        },
        mid: () => {
          // Organic asymmetrical village scenery (varied trees + houses + power pole — NO uniform row!)
          const period = 1280;
          const mOff = ((walkDist * 0.45) % period + period) % period;
          const layout = [
            { kind: "house", dx: 180, w: 150, h: 100 },
            { kind: "tree", dx: 410, rx: 94, ry: 68, h: 162, seed: 11 },
            { kind: "tree", dx: 515, rx: 64, ry: 48, h: 124, seed: 23 },
            { kind: "bush", dx: 720, rx: 92, ry: 44, seed: 37 },
            { kind: "house", dx: 960, w: 126, h: 86 },
            { kind: "tree", dx: 1140, rx: 108, ry: 74, h: 178, seed: 53 },
          ];
          for (let tile = -1; tile <= 2; tile++) {
            for (const item of layout) {
              const x = tile * period + item.dx - mOff;
              if (x < -460 || x > 1680) continue;
              if (item.kind === "tree") {
                const topY = 474 - item.h;
                K.shape(`M${x - 13} 474Q${x - 9} ${topY + 90} ${x - 10} ${topY + 26}L${x + 12} ${topY + 26}Q${x + 8} ${topY + 90} ${x + 15} 474Z`, P.trunk, K.INK.wood, 1.8);
                K.drawScallopedCrown(x, topY, item.rx, item.ry, P.treeTop, P.treeBot, item.seed);
              } else if (item.kind === "house") {
                K.roundRect(x - item.w / 2, 474 - item.h, item.w, item.h, 2, P.wallHouse, K.INK.cream, 1.7);
                K.poly([[x - item.w * 0.62, 474 - item.h], [x, 474 - item.h - 58], [x + item.w * 0.62, 474 - item.h]], P.roof, K.INK.terra, 1.8);
                K.roundRect(x - 18, 424, 36, 50, 3, "#8D5E44", K.INK.wood, 1.4);
                K.roundRect(x + 28, 474 - item.h + 26, 26, 28, 2, "#B8D6DB", K.INK.wood, 1.3);
              } else {
                K.drawScallopedCrown(x, 456, item.rx, item.ry, "#89A060", "#4F693D", item.seed);
              }
            }
          }
          // Wooden low fence scrolling smoothly at 0.72x
          const fOff = ((walkDist * 0.72) % 120 + 120) % 120;
          K.roundRect(-340, 444, 1880, 11, 2, P.fence, K.INK.terra, 1.5);
          K.roundRect(-340, 474, 1880, 11, 2, P.fence, K.INK.terra, 1.5);
          for (let fx = -360 - fOff; fx <= 1620; fx += 120) {
            K.roundRect(fx - 7, 426, 14, 72, 2, P.fenceHi, K.INK.terra, 1.4);
          }
        },
        main: () => {
          // Ground path moving at EXACT 1:1 `walkDist` so planted foot NEVER slips!
          K.washBackdrop(-360, 492, 1920, 220, P.roadTop, P.roadBot, 0.25);
          K.strokeLine(-360, 492, 1560, 492, "#9E8D68", 2.4);
          const step = 120;
          const off = ((walkDist % step) + step) % step;
          for (let gx = -360 - off; gx <= 1560; gx += step) {
            K.oval(gx + 34, 548, 8, 3.2, "rgba(110,92,62,0.3)", null, 0);
            K.oval(gx + 92, 586, 12, 4, "rgba(110,92,62,0.22)", null, 0);
            K.strokeLine(gx + 10, 502, gx + 10, 514, "rgba(110,92,62,0.22)", 1.6);
          }
          // Walking boy locked to `walkDist`
          const bOpts = Object.assign(
            {
              s,
              huong: "ngang",
              walkDist,
              capSach: true,
              mauCap: P.bag,
              bieuCam: "binhThuong",
            },
            opts.boyOpts || {}
          );
          I.banNam(boyX, groundY, bOpts);
          if (typeof opts.onMainOverlay === "function") opts.onMainOverlay(cRef());
        },
        front: () => {
          // Fast darker edge-cropped foreground grass silhouettes (1.42x scroll!)
          const fgOff = ((walkDist * 1.42) % 380 + 380) % 380;
          for (let fx = -420 - fgOff; fx <= 1620; fx += 380) {
            K.shape(`M${fx - 34} 700Q${fx - 20} 612 ${fx + 4} 574Q${fx - 4} 628 ${fx + 18} 700Z`, P.grassFront, null, 0);
            K.shape(`M${fx + 20} 700Q${fx + 38} 626 ${fx + 62} 596Q${fx + 52} 642 ${fx + 74} 700Z`, P.grassFrontDark, null, 0);
          }
          // Framing tree bough edge-cropped top right
          K.oval(1195, 18, 120, 74, "rgba(67,89,54,0.88)", null, 0);
          K.oval(1110, -24, 96, 56, "rgba(86,109,65,0.84)", null, 0);
        },
      });
    },

    /**
     * 2. Góc TRUNG — Đường đến trường: từ hông trở lên, thấy rõ cặp sách, vung tay và hướng nhìn theo chim.
     */
    trung(t, opts = {}) {
      const K = kit();
      const I = global.Items;
      const P = LOCATIONS.duongDiHoc;
      const walkDist = opts.walkDist ?? t * 145;
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };

      K.drawLayers(cam, {
        far: () => {
          K.washBackdrop(-340, -100, 1880, 900, P.skyTop, P.skyBot, 0.44);
          K.drawSoftCloud(920 - walkDist * 0.08, 130, 0.9, "#FFFBE8");
          K.oval(1040, 150, 70, 70, P.sun, null, 0);
        },
        mid: () => {
          // Redrawn lush varied hedge & wooden fence right behind waist
          const period = 840;
          const hOff = ((walkDist * 0.55) % period + period) % period;
          const bushes = [
            { dx: 110, y: 404, rx: 148, ry: 114, seed: 51 },
            { dx: 340, y: 378, rx: 176, ry: 142, seed: 63 },
            { dx: 600, y: 416, rx: 138, ry: 108, seed: 71 },
            { dx: 760, y: 392, rx: 162, ry: 128, seed: 83 },
          ];
          for (let tile = -1; tile <= 2; tile++) {
            for (const b of bushes) {
              const hx = tile * period + b.dx - hOff;
              if (hx < -420 || hx > 1680) continue;
              K.drawScallopedCrown(hx, b.y, b.rx, b.ry, "#839A58", "#4D663B", b.seed);
            }
          }
          const fOff = ((walkDist * 0.9) % 180 + 180) % 180;
          K.roundRect(-340, 496, 1880, 22, 3, P.fence, K.INK.terra, 2.0);
          K.roundRect(-340, 560, 1880, 22, 3, P.fence, K.INK.terra, 2.0);
          for (let fx = -360 - fOff; fx <= 1620; fx += 180) {
            K.roundRect(fx - 12, 462, 24, 156, 4, P.fenceHi, K.INK.terra, 2.0);
          }
        },
        main: () => {
          const bOpts = Object.assign(
            {
              s: 2.38,
              huong: "ngang",
              walkDist: walkDist * 1.15,
              capSach: true,
              mauCap: P.bag,
              bieuCam: "vui",
            },
            opts.boyOpts || {}
          );
          I.banNam(470, 756, bOpts);
          if (typeof opts.onMainOverlay === "function") opts.onMainOverlay(cRef());
        },
        front: () => {
          // Grounded edge-cropped foreground branch framing top-right corner (never floating!)
          K.shape("M1260 -20Q1170 28 1090 48", null, "#5B4030", 8);
          K.drawScallopedCrown(1196, 18, 116, 62, "#5E7B46", "#395232", 97);
          K.drawScallopedCrown(1092, -8, 72, 44, "#6C894D", "#435C36", 101);
        },
      });
    },

    /**
     * 3. Cận MẶT — Bạn nam nhìn theo chim và mỉm cười, nền trời + lá mềm tối giản!
     */
    canMat(t, opts = {}) {
      const K = kit();
      const P = LOCATIONS.duongDiHoc;
      const c = opts.ctx || cRef();
      const cam = opts.cam || { x: 0, y: 0, zoom: 1.0 };

      K.drawLayers(cam, {
        far: () => {
          K.washBackdrop(-340, -100, 1880, 900, "#B7CEBE", "#E4E6CE", 0.56);
          K.oval(940, 140, 260, 210, "rgba(246,203,114,0.28)", null, 0);
          K.oval(180, 580, 220, 160, "rgba(126,148,84,0.22)", null, 0);
        },
        main: () => {
          drawCloseupPortrait(c, t, {
            x: opts.x ?? 490,
            y: opts.y ?? 328,
            faceRx: 152,
            faceRy: 174,
            expr: opts.expr || "vui",
            eyeSparkle: opts.eyeSparkle ?? 0.65,
            gazeX: opts.gazeX ?? 14,
            gazeY: opts.gazeY ?? -9,
            headTilt: opts.headTilt ?? -0.04,
            wind: true,
            skin: P.boySkin,
            hair: P.boyHair,
            shirt: P.boyShirt,
            scarf: P.scarf,
          });
          drawSunMotes(c, t, 8, 555, [0, 0, W, H], "rgba(255,250,224,0.42)");
        },
      });
    },
  };

  // Track active ctx safely for helper calls inside drawLayers closures
  let _curCtx = null;
  function cRef() {
    return _curCtx;
  }
  function bind(ctx, t, opts = {}) {
    _curCtx = ctx;
    global.Items.begin(ctx, t, opts);
  }

  global.Shots = {
    W,
    H,
    FRAMING,
    LOCATIONS,
    bind,
    drawSunMotes,
    drawCloseupHand,
    drawCloseupPortrait,
    lopHoc,
    duongDiHoc,
  };
})(typeof window !== "undefined" ? window : globalThis);
