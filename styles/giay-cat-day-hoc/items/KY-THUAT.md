# KY-THUAT.md — Giải phẫu kỹ thuật `styles/giay-cat-day-hoc/demo/index.html`

> Tài liệu này ghi lại chính xác các kỹ thuật **đang có** trong `demo/index.html` (743 dòng), kèm số dòng thực tế. Mục nào demo không có ghi rõ **`không có`**, không suy đoán.

- Nguồn phân tích: `styles/giay-cat-day-hoc/demo/index.html` (743 dòng)
- Bộ runtime dùng kèm: `/core/runtime/stage.js` (dòng 10), `/core/runtime/motion.js` (dòng 11), `three` (`Vector2`, `CubicBezierCurve`, dòng 12)
- Hệ tọa độ vẽ nội bộ: scale cố định `1.6` (`W = st.W / 1.6`, `H = st.H / 1.6`, `X`, `Y`, dòng 706–708 và 721), `c.lineCap = 'round'; c.lineJoin = 'round'` (dòng 722)

---

## 1. Biến điều khiển chung (theo từng cú máy)

Mỗi cú máy có 1–3 biến tiến độ `u` / sự kiện, rồi **nhiều phần tử cùng đọc biến đó** thay vì tự nhúc nhích rời rạc:

| Cú máy | Dòng | Biến điều khiển chung | Những gì cùng phản ứng |
|---|---|---|---|
| `orchard(t)` | 347–413 | `blow = ease(2.22,2.66,t)*(1-ease(3.66,4.55,t))` (348)<br>`push = ease(0,4.6,t)` (348) | Cây gần dịch `-45 - 27*push` (353); đầu `gardener` ngẩng `-.09 + .19*blow` (299); má phồng `ease(1.2,2.36,t)*(1-blow)` (302); mắt nhắm `blink*(1-.94*blow)` (310); miệng mở `5+blow*6` (319); tay gõ cổ tay `.07*blow` (387); hơi thở gió (392–395); hoa bồ công anh nghiêng `fx - 16*blow` (396); hạt bay tách `u = ease(2.58+rng()*.83,4.73,t)` (405); `traveler` bị kéo đi `pull = ease(3.34,4.64,t)` (410–411). |
| `launch(t)` | 431–468 | `gust = ease(.78,3.5,t)` (432)<br>`lift = ease(3.15,4.84,t)` (432)<br>`open = ease(1.48,3.35,t)` (459) | Gò cỏ hạ xuống `floor + lift*(P?238:170)` (444); bồ công anh xung quanh nghiêng theo `drift = gust*(1+sin(x))*.17` (446); bóng thu nhỏ `120 - 80*lift` (457); dù bung `tuft(sail, wind)` (110–139); `traveler` nén dọc `sy = s*(1 - .093*sin(open*PI))` rồi bật lên (463–466). |
| `crossing(t)` | 507–527 | `u = t/5.2` (508) | Mặt trời trượt `-u*58` (511); 5 đám mây `-310*u` (513); `village(u*178)` gồm 3 hàng đồi dịch `-pan*(j+1)` (474, 516); 11 hạt bay `-418*u` (518); 3 nét gió `-u*820` (521); nhân vật bay theo đường Bézier `arc(...)` (522); đám mây tiền cảnh quét qua `W + 160 - 700*u` (526). |
| `encounter(t)` | 573–596 | `u = t/4.6`, `bank = ease(2.04,3.13,t)`, `dive = ease(2.23,3.71,t)` (574) | Đường chân trời `rooftops` trượt `-650*u` và hạ `+64*bank` (579); chim én bổ nhào/gấp cánh/mở mỏ `ease(.46,2.04,t)*(1-bank)` (586); `traveler` cúi né, nghiêng người, đổi hướng nhìn `look = 1 - 2*ease(.08,.56,t) + 2*ease(2.92,4.19,t)` (587–594). |
| `landing(t)` | 676–701 | `u = ease(0,2.65,t)`, `rest = ease(2.46,3.37,t)`, `squash` dùng `spring(t-2.38, ...)` (677, 690–693) | `grassBack` dịch `-34*u` (680); hoa dịch `-20*u` (681); ốc sên bò `+105*u` (683); bóng đáp rộng dần `53 + 62*u` (694); nhân vật đáp theo `arc(...)` + nén `squash` + xếp dù `sail = 1 - ease(2.37,3.55,t)` + vẫy tay `wave: rest` (690–698); `grassFront` trượt `-178*u` (699). |

---

## 2. Các lớp xa gần & parallax

- **API tách lớp `far / mid / main / front` dùng chung:** `không có` (mỗi cú máy tự viết thứ tự lớp ngay trong hàm của nó).
- **Parallax thực tế theo từng cú máy:**
  - `orchard` (347–413): `sky` (260, 352) → đồi xa + mây không viền (261–264) → cây xa & bò (266–286, tỉ lệ nhỏ) → cây vườn gần dịch `-27*push` (353) → bụi cỏ (355–358) → `gardener` (364) → **hàng rào che ngang hông** (366–378) → **bàn tay vẽ đè lên thanh rào trên** (381–389) → bông bồ công anh tiền cảnh (396–413).
  - `crossing` (470–527): trời/mặt trời/mây → **3 dải đồi `j = 0,1,2`** với scale `.65 + j*.27` và tốc độ `-pan*(j+1)` (472–505) → hạt bay & nét gió → `traveler` → mây tiền cảnh cỡ lớn `s = 2.2` cắt mép dưới phải (526).
  - `encounter` (531–596): trời/mây → ảnh offscreen `rooftops` độ phân giải thấp `560×122` **không viền** (531–548, vẽ dòng 579) → lớp sương mờ `wash('#ECF0E600','#E2EAE6B0',...)` (580) → nét gió → chim én khổng lồ tiền cảnh → `traveler`.
  - `landing` (600–701): trời → `grassBack` offscreen giảm phân giải `k = 3`, **không viền** (600–626, vẽ dòng 680) → bụi hoa → mặt cỏ → ốc sên & `traveler` → `grassFront` offscreen giảm phân giải `k = 4`, màu đậm/tối hơn, tốc độ `-178*u` (626, 699).
- **Vẽ dư mép khung (overdraw):**
  - `village` lặp `i = -1..7` với bước `365` (476–477).
  - Thanh rào ngang `rect(-10, y, W+20, ...)` (371–372).
  - `rooftops` vẽ rộng `2020` (579); `grassBack`/`grassFront` rộng `1560` (680, 699).
  - Quy chuẩn chung "vẽ dư tối thiểu 300px mỗi bên": `không có` (demo chỉ vẽ dư tùy cú máy).

---

## 3. Camera

- Gọi qua `st.useCamera({ zoom, t }, () => { ... })` (719–723).
- Mảng `zoom` riêng cho từng cú máy (712–718), biên độ nhỏ (±3.5% đến ±8.4%), hoàn toàn ease mượt:
  - Shot 0 (`orchard`): `1 + (P ? .047 : .084) * ease(.74, 3.85, local)`
  - Shot 1 (`launch`): `1.05 - .05 * ease(1.55, 4.7, local)`
  - Shot 2 (`crossing`): `1 + .036 * ease(1.2, 4.54, local)`
  - Shot 3 (`encounter`): `1 + .078 * ease(.45, 2.48, local) - .064 * ease(2.6, 4.33, local)`
  - Shot 4 (`landing`): `1.035 - .035 * ease(.24, 2.49, local) + .059 * ease(2.67, 4.84, local)`
- Lia camera `(x, y)` trong `useCamera`: `không có` (chỉ truyền `{ zoom, t }`; hiệu ứng trượt ngang đến từ việc từng lớp tự cộng/trừ `u` hoặc `pan*(j+1)`).
- Hệ số parallax tự động theo lớp bên trong `useCamera`: `không có`.
- Lớp nằm **ngoài** camera: `c.drawImage(stock.grain, 0, 0)` (724) luôn đứng yên trên màn hình.

---

## 4. Cách đổi góc máy

- **Cắt cứng (hard cut):**
  - `const cuts = [0, 4.6, 9.4, 14.6, 19.2]` (703)
  - `const shots = [orchard, launch, crossing, encounter, landing]` (704)
  - `const shot = cuts.findLastIndex(start => start <= t)` (709)
  - `const local = t - cuts[shot]` (710)
- Fade / dissolve / wipe chuyển cảnh giữa 2 shot: `không có` (duy nhất cuối `crossing` dòng 526 có đám mây tiền cảnh quét nhẹ ngang mép dưới, không dùng để che điểm cắt).
- Mỗi cú máy là một hàm độc lập (`orchard`, `launch`, `crossing`, `encounter`, `landing`), **vẽ lại nền và góc nhìn riêng** (không phóng to từ một cảnh nền cố định).

---

## 5. Cách nhân vật gắn với đồ vật

- **Phân lớp kẹp đồ vật (split layering) ở `orchard`:**
  - Thân/áo `gardener` vẽ trước (364) → thanh rào gỗ vẽ **đè lên ngang hông** (366–378) → **hai bàn tay vẽ tách riêng đè lên trên thanh rào** (381–389).
- **Tâm xoay tay cầm vali ở `traveler`:**
  - Vali (`baggage`, 141–152) được vẽ tại điểm nắm tay `(handX, handY)` (200–205), rồi mới vẽ bàn tay nắm lấy quai, nên khi gió thổi hay vung tay, quai vali không tách rời khỏi tay.
- **Tư thế bàn chân chạm đất:**
  - `traveler` nhận cờ `grounded` (155, 160) để khi đứng trên đất (`launch` dòng 466) gót giày không nghiêng theo gió.
- **Bộ giải Inverse Kinematics (IK) cho khuỷu tay / đầu gối:** `không có` (demo dùng đường cong Bézier bậc hai vẽ tay: dòng 146–147, 193–200).
- **Hệ điểm bám tổng quát (anchor API trên từng item):** `không có`.

---

## 6. Thứ tự vẽ & thớ giấy

- Thứ tự painter's algorithm từ xa tới gần trong mỗi hàm cú máy.
- **Hai thang thớ giấy tách biệt (`paper()`, dòng 47–74):**
  1. `stock.pools` (`640×640`, loang màu nước nhiều tầng `noise2D`, dòng 60–64): vẽ trong `sky()` (75–78) **nằm dưới nét mực** để mặt nhân vật luôn sạch.
  2. `stock.grain` (`1920×1920`, nhiễu mịn + `9700` sợi giấy ngắn, dòng 65–70): vẽ dòng 724 **ngoài `useCamera`** đè lên toàn khung cuối cùng.
- Độ dày nét vẽ nhân hệ số cố định `w * .91` trong `paint()` (28–31).
  - Bù độ dày nét theo tỉ lệ phóng `s` (screen-space stroke width): `không có`.

---

## 7. Chuyển động phụ (secondary motion)

- **Chớp mắt:** `blink(t, when)` (90), dùng ở `traveler` (177), `gardener` (310), `swallow` (561), `snail` (659).
- **Khăn quàng phấp phới:** `flutter = sin(7*t)` (156, 167–172).
- **Đuôi & đầu bò:** `.39*sin(t*4)` (274) và `.13*sin(t*2)` (280).
- **Cành hoa / đài hoa lắc:** `.036*sin(2.6*t)` (631) và `.12*sin(t*2.1+a)` (634).
- **Ốc sên rướn thân & mắt:** `stretch = sin(t*3.9)*(1-up)` (647, 655).
- **Chim én vỗ cánh:** `flap = sin(t*6.3)*(1-bank)` (554).
- **Chuyển động dù / sợi bồ công anh:** `.046*sin(3*t)` (165), `drift` (446).

---

## 8. Hàm ease & chuyển động

- `smoothstep as ease` (nhập từ `/core/runtime/motion.js`, dòng 11) — dùng cho hầu hết chuyển động.
- `lerp` (dòng 11).
- `spring(t - 2.38, { stiffness: 176, damping: 12 })` (dòng 11, 692) — dùng cho độ nảy `squash` khi đáp xuống cỏ.
- `CubicBezierCurve` qua hàm `arc(points, u)` (dòng 12, 41–43) — quỹ đạo bay của `traveler` ở `crossing` (522) và `landing` (690).
- `easeOutBack` / hàm ease tự viết khác: `không có`.

---

## 9. Phối màu (3–5 màu chủ đạo mỗi cú máy)

- **Hằng số chung (23):** `ink='#38282B'`, `navy='#272849'`, `milk='#FFF5D8'`, `red='#D44738'`, `gold='#F3AF45'`.
- **Orchard (259–399):** trời xanh xám `#A4B09F`/`#B7BA93`, đồi `#AAB07D`/`#ADA77E`, tán ô-liu `#8C9D62`/`#425937`, áo xanh `#5A8CB9`, rào gỗ `#7D4850`, táo `#BD5F5F`.
- **Launch (433–457):** trời xanh ngọc `#82AEA2`/`#84A99F`, rêu `#A3A670`/`#85ADA0`, nhân vật `#53B6A3`, dù sọc `#D44738`/`#FFF5D8`.
- **Crossing (475–526):** trời đào `#F09585`/`#F8AC96`, 3 dải đồi đất nung `#E7987D` → `#D67D64` → `#A24F4B`, mặt trời `#FFCF89`.
- **Encounter (531–595):** trời xanh phấn `#B5DAE3`/`#DFEBE8`, thành phố xa xám mờ `#839299`/`#98AAB0`, chim én `#272849`/`#D76343`/`#FFF1CC`.
- **Landing (600–700):** trời vàng rơm `#DACA80`/`#F0ED72`, đồng cỏ `#BECE74`/`#739254`, ốc sên `#F9DD82`/`#B6DBE2`, cỏ tiền cảnh tối `#54764A`/`#375742`.

---

## 10. Chữ, phụ đề, HUD, đếm ngược

- Chữ / phụ đề / bong bóng thoại / thẻ đáp án / đếm ngược trong `demo/index.html`: **`không có`** (demo hoàn toàn không lời).

---

## 11. Thư viện chuyển động `chuyen-dong.js` — ví dụ trích từ `canh-mau-2.html`

> Cảnh mẫu chính hiện hành là [canh-mau-2.html](canh-mau-2.html) (7 cú máy, 30 giây, `16:9` & `9:16`, dùng `chuan.js` + `chuyen-dong.js`). Bản `canh-mau.html` cũ được giữ lại để đối chiếu nhưng **không bắt buộc đọc**.

| Hàm (`ChuyenDong.*`) | Số dòng thực tế | Ví dụ ngắn |
| --- | --- | --- |
| `chuyenTuThe(A, B, k, opts)` | Định nghĩa `chuyen-dong.js:127` (được `chuoiTuThe`, `diBo`, `vapGuong`, `nhatDo` gọi bên trong) | `CD.chuyenTuThe(poseDung, poseChi, u, { doCongTay: 18 })` — tay đi theo đường cong Bézier, giữ nguyên dấu khuỷu/gối |
| `chuoiTuThe(danhSach, t, opts)` | Định nghĩa `chuyen-dong.js` (dùng trong `CD.vapGuong` / `CD.nhatDo` ở `canh-mau-2.html:934`, `1218`) | `const pLan = CD.chuoiTuThe([{ t: 0, tuThe: ... }, { t: 0.94, tuThe: { hipY: -40, torsoLean: 1.02 }, layDa: 0.04 }, { t: 2.1, tuThe: ..., nhun: 0.55 }], local);` |
| `diBo(quangDuongHoacCauHinh, opts)` | `canh-mau-2.html:852` | `const di = CD.diBo(local * (P ? 140 : 120), { s: boyS, strideLocal: 36, tocDo: P ? 140 : 120 });` — khóa chân 1:1 mặt đường (`0.00 px/frame` trượt) |
| `vapGuong(t, opts)` | `canh-mau-2.html:934`, `936` | `const vap = CD.vapGuong(local, { s: boyS, flip: false, tocDo, soBuocVao: 2 });` — khớp `diBo`, làm rơi hộp bút đúng `vap.tVap` |
| `nhatDo(ten, t, opts)` | `canh-mau-2.html:1218`, `1219` | `const nhat = CD.nhatDo("butChi", local, nhatOpts);` — cúi nhặt rồi đứng, nối thẳng sang `duaCho` không nhảy |
| `voiLay(ten, tuDau, denDau, t, moc)` | `canh-mau-2.html:1423` | `const layThuoc = CD.voiLay("thuocKe", [thuocRest.ax, thuocRest.objY], [thuocLift.ax, thuocLift.objY], local, { tBatDau: 2.05, tCham: 2.85, tNam: 3.12, tDen: 4.10 });` — đồ chỉ rời mặt khi `t >= tNam` |
| `datXuong(ten, tuDau, denDau, t, moc)` | `canh-mau-2.html:1418` | `const dat = CD.datXuong("butChi", [butStart.ax, butStart.objY], [butRest.ax, butRest.objY], local, { tBatDau: 0.25, tDat: 1.15, tNha: 1.38, tXong: 1.92 });` |
| `duaCho(ten, tuTay, denTay, t, moc)` | `canh-mau-2.html:1226` | `const trao = CD.duaCho("butChi", lanHoldPt, namHoldPt, local, { diemTrao: midHand, tBatDau: 2.15, tCham: 3.05, tChuyen: 3.45, tXong: 4.55 });` — giữ chung rồi đổi chủ nguyên tử tại `diemTrao` |
| `roiNay(ten, tuDau, matDat, t, opts)` | `canh-mau-2.html:968`, `969`, `986`, `993`, `996`, `1094` | `const hop = CD.roiNay("hopBut", startHand, groundY, local, { ...hopOpts, theNam: "hop", tiLe: tiLeCm });` — rơi nảy, lăn và nằm phẳng `0°` (`hop` / `dai`) |
| `songDong(t, hatGiong, opts)` | `canh-mau-2.html:853`, `941`, `1210–1211`, `1321`, `1434` | `const lifeNam = CD.songDong(t, 11, { gio: 0.16 }); const lifeLan = CD.songDong(t, 29, { gio: 0.16 });` — hai nhân vật lệch nhịp thở/chớp mắt |
| `nhinTheo(vat, viTriDau, t, opts)` | `canh-mau-2.html:990`, `1243–1244`, `1433` | `const nhinNam = CD.nhinTheo(() => viTriBut, [namX, baseHeadY], local, { treDau: 0.18 });` — mắt nhìn trước, đầu quay sau `0.18s` |
| `mayQuay(moc, t, opts)` | `canh-mau-2.html:854`, `942` (`rung`), `1108`, `1328`, `1383`, `1473` | `const cam = CD.mayQuay([{ t: 0, x: -6, y: 0, zoom: 1.0 }, { t: 4.6, x: 10, y: 4, zoom: 1.035 }], local, { W: LW, H: LH, overdrawX: 340, overdrawY: 160 });` |
| Góc cận `Shots.canHaiNguoi` / `canNuaNguoi` | `canh-mau-2.html:1247`, `1338` | `S.canHaiNguoi(c, t, { W: LW, H: LH, s, veNen, veNhanVat });` · `S.canNuaNguoi(c, t, { W: LW, H: LH, ben: "trai", cam, veNen, veNhanVat });` |
| Tiện ích `easeTheoTen` / `diemCong` | `canh-mau-2.html:1507`, `1555`, `1557` | `const drawU = CD.easeTheoTen(K.clamp((local - 0.90) / 2.30, 0, 1), "muot");` · `penTip = CD.diemCong(restTip, [zeroX, rulerTopY - 2.0], enterU, 26, true);` |

---

## 12. Hàm chuyển động trọn gói, thế nằm `roiNay` & góc cận mới

> Kiểm tra trực quan cả `16:9` (`1200×675`) và `9:16` (`675×1200`) tại [xem-chuyen-dong.html](xem-chuyen-dong.html).

| Hàm | Ví dụ gọi ngắn |
| --- | --- |
| `CD.roiNay(..., { theNam, tiLe })` | `const pen = CD.roiNay("butChi", [x0, y0], groundY, t, { tBatDau: 0.2, vx: 180, vy: -140, tiLe, theNam: "dai" });` — tự chọn `"tron" \| "dai" \| "hop"`, chuyển mượt góc xoay về `0°`/`180°` và bù đáy không lún |
| `CD.vapGuong(t, opts)` | `const v = CD.vapGuong(t, { s: 1, flip: false, tocDo: 135 }); Items.banNam(baseX + v.dichX, groundY, { s: 1, flip: v.flip, huong: "ngang", pose: v.pose });` — khớp `diBo`, trả về `v.tVap` để làm rơi đồ |
| `CD.giatMinh(t, opts)` | `const g = CD.giatMinh(t, { s: 1, flip: false }); Items.banNam(baseX + g.dichX, groundY, { s: 1, huong: "ngang", bieuCam: g.bieuCam, pose: g.pose });` |
| `CD.nhatDo(ten, t, opts)` | `const nh = CD.nhatDo("butChi", t, { s: 1, flip: false, baseX, groundY, viTriVat });` — chỉ rời đất khi `t >= nh.tNam`, dùng chung cờ `oTrongTay / datTrenBan / doNam` như `voiLay` |
| `CD.ngoiXuong(t, opts)` | `const ng = CD.ngoiXuong(t, { s: 1, flip: false }); Items.banNam(baseX + ng.dichX, groundY, { s: 1, huong: "ngang", pose: ng.pose });` |
| `CD.dungLen(t, opts)` | `const dl = CD.dungLen(t, { s: 1, flip: false }); Items.banNam(baseX + dl.dichX, groundY, { s: 1, huong: "ngang", pose: dl.pose });` |
| `CD.chayDung(t, opts)` | `const cd = CD.chayDung(t, { s: 1, flip: false, tocDo: 230 }); Items.banNam(baseX + cd.dichX, groundY, { s: 1, huong: "ngang", pose: cd.pose });` |
| `Shots.canNuaNguoi(ctx, t, opts)` | `Shots.canNuaNguoi(ctx, t, { W, H, veNen, veNhanVat: (c, inf) => Items.banNam(inf.x, inf.y, { s: inf.s, huong: "cheo" }) });` — mặt chiếm ~27–28% H |
| `Shots.canHaiNguoi(ctx, t, opts)` | `Shots.canHaiNguoi(ctx, t, { W, H, veNen, veNhanVatA: (c, a) => ..., veNhanVatB: (c, b) => ... });` |
| `Shots.quaVai(ctx, t, opts)` | `Shots.quaVai(ctx, t, { W, H, ben: "trai", veNen, veNhanVatChinh: (c, ch) => ..., veNhanVatPhu: (c, ph) => ... });` |
| `Shots.canTay(ctx, t, opts)` | `Shots.canTay(ctx, t, { W, H, veNen, veDoVat, veTay: (c, inf) => inf.veCanTay(inf.cx, inf.cy, { pinch: 0.8 }) });` — tay áo dài ra ngoài khung |
| `Shots.tuTrenXuong(ctx, t, opts)` | `Shots.tuTrenXuong(ctx, t, { W, H, veNen, veDoVat, veTay: (c, inf) => inf.veCanTay(...) });` |
| `Shots.satDat(ctx, t, opts)` | `Shots.satDat(ctx, t, { W, H, veNen, veDoVat, veNhanVat, veTienCanh });` |
| `Shots.drawCloseupPortrait(c, t, opts)` | `Shots.drawCloseupPortrait(c, t, { x, y, faceRx, faceRy, gioiTinh: "nu", toc: "haiBim", expr: "suyNghi", speaking: false });` — mặc định 3/4, tỉ lệ mắt/mũi/miệng/tóc khớp `item.js`, bỏ lông mi |
