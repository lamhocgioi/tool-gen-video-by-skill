# TED-Ed Rich Editorial Cutout Animation
## TED-Ed 艺术感扁平插画与纸艺剧场

[A One-Way Ticket on the Wind](demo/index.html) follows a dandelion seed with a suitcase. A gardener blows on the flower. Its white filaments spread into a striped parachute, carry the traveler past a swallow and fold back into a tuft beside a snail. The change of scale lets us see what makes the seed such a good passenger.

## Drawing from the reference

The six supplied [TED-Ed](https://www.youtube.com/@TEDEd) frames range from a sea-green miniature landscape to a peach stage, a quiet orchard and a yellow meadow. The common features are fine irregular contours, expressive profiles, flat pigment and long areas of uninterrupted color. Black strips around the source stills belong to the framing. The painting fills the stage in both formats.

| Scene element | Paint | Handling |
| --- | --- | --- |
| Orchard | `#A5AF9D` `#5C6D45` | Sage air, overlapping olive crowns, one blue coat |
| Seed close-up | `#86AEA2` `#5FB7A5` | Celadon wash, teal body, cream filaments |
| Village | `#F4AC9C` `#D76343` | Peach sky and terracotta contours behind the traveler |
| Swallow | `#B5DAE3` `#272849` | Powder-blue sky with a midnight-indigo silhouette |
| Landing | `#DACD7E` `#F3AF45` | Straw yellow, amber flower centers, cool foreground leaves |

The swatches are representative of the stills. Indigo and amber accents carry the warm and cool contrast across cuts. Shade the cheek, wing or jacket with a second cut shape. Keep perspective legible with differences in scale, value and travel speed. Reserve the darkest lines for eyes, hands and moving joints. The paper texture uses fixed noise at three scales plus short fibers. It stays stationary as the camera moves.

**Typography** follows the wordless frames. Character gestures and the striped canopy carry the explanation. The demo contains no visible text. If adapting it for a labeled lesson, keep a single short phrase in open sky with `st.drawText`, measure it inside `st.safe` and recheck both layouts.

## Timing at 30 fps

| Seconds | Frames inclusive | Direction |
| --- | --- | --- |
| 0–4.6 | 0–137 | Push toward the gardener. The cheek swells, the eyes close and the seeds break away in batches. |
| 4.6–9.4 | 138–281 | Cut to the seed's height. The white fan opens into seven alternating panels. Ease back as the flower drops away. |
| 9.4–14.6 | 282–437 | Track the passenger above a village. The sun barely moves while three ridges slide past at different speeds. |
| 14.6–19.2 | 438–575 | Cut to blue. The swallow banks, opens its beak and dives below the case. The traveler's gaze turns back. |
| 19.2–24 | 576–719 | Follow the descent into the meadow. Compress briefly at ground contact, then allow time for the tuft to return and the traveler to wave. |

These timings are original editorial choices. Still images convey composition and color but do not establish shot lengths. The music preset is `minimal_pad`. Stage events cue the breath, canopy, lift, close pass and landing.

## Reuse and layout

- The stage uses a scale of 1.6 pixels per drawing unit. The canvas is 1200 × 675 units in landscape and 675 × 1200 in portrait. The safe-area center anchors the flight.
- In portrait the flower sits below the gardener, the village horizon drops, the swallow approaches from below and the landing pair move closer together. Recompose each shot before adjusting its zoom.
- Keep `traveler()` shared across the five shots. Animate `sail` from 0 to 1 to open the canopy, use `wind` for limb and scarf drag and `alarm` for the startled expression. All pose inputs derive from the requested time.
- Three.js supplies the Bézier flight curves through the local import map. Canvas 2D draws the artwork. No image files, remote fonts or external services are needed.

Benchmark metadata points to [What happens if you accidentally eat moldy food?](https://www.youtube.com/watch?v=1IVlILdETAw) by Josephine Wee. The seed journey is an original demonstration.

## Quy trình bắt buộc khi làm video tiểu học bằng `items/` (Nguồn quy tắc dựng hình DUY NHẤT)

> **File này là nguồn quy tắc dựng hình duy nhất** cho style `giay-cat-day-hoc`. Mọi prompt của Studio, `SKILL.md`, hoặc hướng dẫn khác khi mâu thuẫn với file này thì **`STYLE.md` thắng**.

**Nguyên tắc cốt lõi:** Item chỉ là nguyên liệu. **Cấm** dựng cả video trên 1 phông nền, 1 góc nhìn rồi thả item lơ lửng vào chỗ trống. Mỗi cú máy phải có bố cục, góc nhìn, tương tác và biến chuyển động riêng.

### Bộ tài liệu & thư viện trong `styles/giay-cat-day-hoc/items/`
- [`KY-THUAT.md`](items/KY-THUAT.md) — giải phẫu kỹ thuật `demo/index.html` + ví dụ từng hàm `ChuyenDong.*` trích số dòng từ `canh-mau-2.html`.
- [`DANH-MUC.md`](items/DANH-MUC.md) — **16 đạo cụ chuẩn cm** (`chuan.js`, ưu tiên dùng), **128 item cũ** (`item.js`), **7 góc máy dựng riêng** (`shots.js`), **5 mẫu cảnh** (`scenes.js`).
- [`canh-mau-2.html`](items/canh-mau-2.html) — **cảnh mẫu CHÍNH & mức chất lượng tối thiểu** (30 giây, 7 cú máy, `16:9` & `9:16`, dùng `chuan.js` + `chuyen-dong.js`, mở trực tiếp không cần server). *(Bản [`canh-mau.html`](items/canh-mau.html) cũ vẫn giữ nhưng không bắt buộc đọc.)*
- [`xem-chuan.html`](items/xem-chuan.html) — kiểm tra đạo cụ & lớp học chuẩn `cm` (`chuan.js`).
- [`xem-item.html`](items/xem-item.html) — xem trực quan item cũ (`item.js`).
- **Nạp đủ 5 script trong `<head>` của `index.html`** (cho cả `16:9` lẫn `9:16`):
  ```html
  <script src="/styles/giay-cat-day-hoc/items/item.js"></script>
  <script src="/styles/giay-cat-day-hoc/items/chuan.js"></script>
  <script src="/styles/giay-cat-day-hoc/items/chuyen-dong.js"></script>
  <script src="/styles/giay-cat-day-hoc/items/shots.js"></script>
  <script src="/styles/giay-cat-day-hoc/items/scenes.js"></script>
  ```

### Quy tắc ưu tiên đạo cụ chuẩn cm (`chuan.js`) & chuyển động (`chuyen-dong.js`)
- **Luôn ưu tiên món trong `chuan.js`** (`tao`, `binhNuoc`, `denHoc`, `laptop`, `chauCay`, `hoDan`, `butChi`, `thuocKe`, `giayMau`, `keo`, `gioTao`, `honDa`, `ranhDat`, `capSach`, `hopBut`, `voGhi`) và lớp học cm (`Chuan.lopHoc`, `Chuan.matBanTrenXuong`). Đặt đồ bằng `Chuan.datLen`/`Chuan.xepDo`, cầm bằng `Chuan.cam` (vẽ giữa `lop: "sau"` và `lop: "tayPhai"/"tayTrai"`), ngồi bằng `Chuan.ngoiSauBan`.
- **Luôn dùng `ChuyenDong.*` thay vì tự nội suy tay:** `chuyenTuThe` (tay đi cung cong, không lật khớp), `chuoiTuThe` (có lấy đà & nhún khi dừng), `diBo` (khóa `walkDist` 1:1 mặt đường), `voiLay`/`datXuong`/`duaCho` (chạm rồi mới đổi chủ — luôn 1 món, 0px nhảy), `roiNay` (rơi, nảy, lăn khớp `quangDuongLan / r`), `songDong` (lệch nhịp từng nhân vật), `nhinTheo` (mắt nhìn trước, đầu theo sau), `mayQuay` (tự kẹp biên `overdraw` cho cả `16:9` & `9:16`).
- **Món chưa có trong `chuan.js` thì thêm vào `chuan.js`** theo `UNITS_PER_CM = 216 / 125 = 1.728`, gốc `(0, 0)` chạm mặt đặt (`y` âm hướng lên), khai báo `rong, cao, kieu, diemCam, ve` — không vẽ tạm trong file video.

### Quy tắc diễn xuất bắt buộc
1. **Mỗi cú máy có một hành động chính**, xem không cần tiếng vẫn hiểu.
2. **Nhân quả rõ ràng:** vấp đá → giỏ/hộp nghiêng → vật văng lăn → nhân vật phản ứng.
3. **Nét mặt đổi đúng lúc có sự việc**, không đổi ngẫu nhiên hay giật mình vô cớ.
4. **Không để ai cũng cử động cùng lúc:** người làm hành động chính đi trước, người nghe nhìn theo và phản ứng trễ `0.1–0.25s`.
5. **Vật nhỏ khó thấy thì đẩy máy lại gần hoặc cắt sang cận** — cấm phóng to vật sai tỉ lệ.
6. **Không lạm dụng bóng đèn, ngôi sao, pháo giấy** để thay cho diễn xuất thật.

### Quy trình 4 bước bắt buộc
1. **a. Đọc tài liệu trước khi viết code:** Đọc [`STYLE.md`](STYLE.md), [`items/KY-THUAT.md`](items/KY-THUAT.md), [`items/DANH-MUC.md`](items/DANH-MUC.md) và [`items/canh-mau-2.html`](items/canh-mau-2.html). **Không cần đọc hết `item.js`.**
2. **b. Viết bảng danh sách cú máy trước khi code:**
   ```text
   giây | góc máy | thấy gì | biến chung | sự kiện | ai chạm vào gì | máy di chuyển
   ```
3. **c. Thiết kế nhịp & góc máy:**
   - Hỗ trợ `16:9` (`1920×1080`, mặc định) và `9:16` (`1080×1920`), chữ to, mỗi lần một câu ngắn.
   - **Video 30 giây có 6–8 cú máy**, ít nhất **3 loại góc** (nên xen kẽ các góc cận mới trong `shots.js`). Ánh xạ `gocMay` → hàm `Shots.*`:
     - `can-nua-nguoi` → `Shots.canNuaNguoi(c, t, opts)`
     - `can-hai-nguoi` → `Shots.canHaiNguoi(c, t, opts)`
     - `qua-vai` → `Shots.quaVai(c, t, opts)`
     - `can-tay` → `Shots.canTay(c, t, opts)`
     - `tu-tren-xuong` → `Shots.tuTrenXuong(c, t, opts)`
     - `sat-dat` → `Shots.satDat(c, t, opts)`
     - `can-mat` → `Shots.drawCloseupPortrait(c, t, opts)` *(chỉ cảm xúc mạnh, tối đa 1 lần/video, không bắt buộc)*
     - `toan` / `trung` / `can-do-vat` → tự dựng bằng `Chuan.*`, `Items.*` hoặc `Shots.lopHoc.*` / `Shots.duongDiHoc.*` (nếu `16:9`).
   - **Hai cú máy liền nhau phải khác góc rõ rệt**, chuyển bằng **cắt cứng (`Items.kit.cutShot`)**. Góc cận phải vẽ lại nền và tăng chi tiết, không chỉ phóng to góc toàn.
   - **Máy đứng yên khi học sinh đọc câu hỏi, đếm và trả lời.**
4. **d. Viết code, tự chấm & sửa rồi mới render bản cuối:**
   - Chụp ảnh kiểm tra trước khi render MP4 và **tự chấm 7 tiêu chí**:
     1. Bàn chân đang chạm đất trượt `≤ 1px/frame` (`diBo` / `walkDist`).
     2. Lớp xa trôi chậm hơn lớp gần (`far/mid/main/front`), không hở mép nền (`overdraw ≥ 340px`).
     3. Tay chạm đúng đồ vật (IK), khuỷu không gập ngược/chéo ngực, đồ vật **luôn 1 món** và **không nhảy vị trí** khi nhặt/đưa/đặt.
     4. Mọi nhân vật & đồ vật cùng mặt phẳng dùng chung **một `tiLeCm`** (vật không to bất thường so với người).
     5. Mỗi cú máy có hành động rõ ràng (tắt tiếng vẫn hiểu), không có vật lơ lửng, không thiếu bóng, phụ đề không che mặt/tay/vật chính.
     6. Hai cú máy liền nhau khác góc rõ rệt (`≥ 3` loại góc máy).
     7. Đặt cạnh `demo/index.html` & `canh-mau-2.html` trông cùng một bộ phim (màu phẳng, thớ giấy cố định, 3–5 màu chủ đạo/cú máy).

### Quy tắc phụ đề chuẩn (Dùng chung DUY NHẤT `Items.kit.drawSubtitle`)
- **Không tự viết hàm vẽ phụ đề riêng** trong từng video; mọi video bật phụ đề đều gọi đúng 1 hàm dùng chung ngoài camera:
  ```js
  Items.kit.drawSubtitle(c, { speaker, text, W: st.W, H: st.H, isPortrait: st.isPortrait });
  ```
- Hàm tự nhận khung ngang/dọc theo kích thước thật của canvas (`1920×1080` hoặc `1080×1920`):
  - **Khung `16:9` (`1920×1080`):** chữ **`35px`** (`34–36px`), tên người nói nằm **cùng hàng** bên trái với chữ, khung cao **`70px`** (1 dòng) / tối đa 2 dòng **`110px`**, cách mép dưới **`24px`**.
  - **Khung `9:16` (`1080×1920`):** chữ **`46px`** (`44–48px`), tối đa **2 dòng**, rộng tối đa **`920px`**, cách mép dưới **`320px`** để không bị nút của ứng dụng video ngắn che.
- **Câu quá dài phải tách thành nhiều câu (cue) trong `captions.json` — cấm thu nhỏ chữ.**
- **Bàn chân, bàn tay và vật chính tuyệt đối không bị phụ đề che.**
- **Không hiện nhãn góc máy** (như `"TOÀN CẢNH"`, `"CẬN CẢNH"`, `"Lớp học · Toàn cảnh"`, `"Trên bàn · Cận đồ vật"`...) lên video.

### Quy tắc riêng cho khung dọc `9:16` (`1080×1920`)
- Tuân thủ đầy đủ quy tắc như `16:9`: đọc đủ 4 tài liệu, nạp `item.js`, `chuan.js`, `chuyen-dong.js`, `shots.js`, `scenes.js`, ưu tiên `Chuan.*` và `ChuyenDong.*`, có ít nhất 3 loại góc máy, cắt cứng, chuyển động mượt, phụ đề qua `Items.kit.drawSubtitle`.
- **Phạm vi tương thích của `scenes.js` và `shots.js`:** 5 mẫu trong `scenes.js` (`cauDo`, `tinhHuong`, `demNhanh`, `dungSai`, `vanDong`) và nhóm `Shots.lopHoc.*`, `Shots.duongDiHoc.*` cố định cho `1200×675` (`16:9`) — **ở `9:16` cấm ép gọi**. Riêng 6 góc cận tổng quát mới (`canNuaNguoi`, `canHaiNguoi`, `quaVai`, `canTay`, `tuTrenXuong`, `satDat`) và `drawCloseupPortrait` **chạy được cả `16:9` lẫn `9:16`**. Các góc còn lại ở `9:16` tự dựng bằng `Chuan.*`, `Items.*`, `Items.kit.drawLayers`, `Items.kit.withCamera`, `Items.kit.withScreenOverlay`.
- **Cấm cắt hai bên hoặc thu nhỏ khung ngang để làm khung dọc.** Bắt buộc xếp lại bố cục dọc:
  - Ưu tiên góc **trung**, **cận mặt**, **cận đồ vật**; góc **toàn** chỉ `1–2` nhân vật, xếp lệch nhau theo **chiều sâu**.
  - Chia 3 tầng rõ ràng: **bảng chữ / tiêu đề ở phần trên**, **nhân vật và hành động ở giữa**, **phụ đề ở phần dưới** (`y ≤ 1600`).
  - Lề an toàn bắt buộc: **phía trên chừa `200px`**, **hai bên chừa `80px`**, **phía dưới chừa `320px`** (không để chữ hay vật chính sát mép).

### Quy tắc kỹ thuật & dựng hình bắt buộc
- **Hàm thuần theo `t`:** tuyệt đối **cấm** `Math.random`, `Date`, `Date.now`, `setTimeout`; dùng `Items.kit.rng(seed)` / `noise2D`.
- **Cấm `Math.round(x) % ...`** để chọn độ cao/biến thể vật đang trôi (gây giật frame); luôn dùng mảng layout cố định có `period` khớp bước lặp.
- **Màu sắc & chất liệu giấy cắt:** phối màu phẳng theo `Items.kit.SHOT_PALETTES` / bảng màu TED-Ed, dùng `washBackdrop`, `drawSoftCloud`, `drawBreeze`, `drawScallopedCrown`, `drawWoodGrain` để nền có chiều sâu màu nước; **không** viền đen dày lên nền/mây/tường.
- **Thớ giấy cố định ngoài camera:** gọi `Items.kit.applyPaperGrain(c, W, H, 0.34, 0.10)` **MỘT LẦN** bên trong `Items.kit.withScreenOverlay(...)` (truyền `vanGiay: false` nếu gọi `Scenes.*`). Mọi chữ, phụ đề, đếm ngược, thẻ đáp án cũng luôn nằm ngoài camera.
- **Không dùng bong bóng thoại che khung hình:** cấm `bongBongThoai` và `bongBongSuyNghi` cho lời thoại; lời thoại chỉ đi qua `Items.kit.drawSubtitle`.
- **Tính hợp lý vật lý & giải phẫu nhân vật:**
  - **Đồng nhất MỘT tỉ lệ `tiLeCm` trong cùng cú máy:** mọi nhân vật và đạo cụ cùng mặt phẳng **bắt buộc** dùng chung một hằng số `tiLeCm` (`sNhanVat = tiLeCm / Chuan.UNITS_PER_CM`). **Cấm** kẹp riêng tỉ lệ nhân vật bằng `Math.min` / `Math.max` (dễ làm bút chì/quả táo to bằng cả bàn chân/người) và cấm phóng to đạo cụ rời.
  - **Đúng dấu gập khuỷu tay IK theo hướng nhìn (`huong`):** trong `item.js`, `huong: "thang"` **bắt buộc** `elbowBendL: 1, elbowBendR: -1` (hai khuỷu gập **ra ngoài** sườn; **cấm** đảo thành `-1 / 1` làm cánh tay gập chéo chữ X vào ngực). `huong: "ngang"` / `"cheo"` dùng `elbowBendL: 1, elbowBendR: 1`. Luôn ưu tiên `Chuan.ngoiSauBan` (đã tự chọn dấu đúng theo `huong`) và kiểm tra mắt trực tiếp khi nhân vật ngồi/cầm đồ.
  - Mọi hành động ngồi (`ngoi`, `goPhim`) **bắt buộc** có ghế ngồi ngay dưới hông và bàn/mặt bàn đúng góc nghiêng `90°` với thứ tự Z `sau → bàn/mặt bàn → tay trước` (ưu tiên `Items.hsNgoiMay` khi học sinh ngồi gõ máy tính). Tuyệt đối không để nhân vật ngồi lơ lửng hay gõ vào khoảng trống.
  - Không vẽ ngón tay rời rạc trôi lơ lửng trên bàn phím; nếu cần minh hoạ bàn phím/phím F-J thì vẽ thẻ minh hoạ gọn phía trên không đè nhân vật.
  - Đặt `bongDen` ngay cạnh đầu nhân vật đang nghĩ, `phaoGiay` ở khoảng trần/trời/tường trống (không đè bảng, cửa sổ, đồng hồ hay cờ).
  - Không xếp item thành hàng ngang đều nhau, trừ khi để đếm.
- **Đồng bộ lời & hình:** nói tới vật gì (táo, sách, đồng hồ, pizza, ghế đá...) **phải** hiện vật đó đúng cảnh.
- **Chuyển động mượt:** không để khung hình tĩnh hoàn toàn; lia/zoom nhẹ qua `Items.kit.drawLayers` / `Items.kit.withCamera` (nhưng **đứng yên** khi học sinh đọc câu hỏi, đếm và trả lời).
- **Đăng ký chữ chính với `readcheck.mjs`:** đăng ký chữ/nhãn chính bằng `st.drawText` / `st.drawChip` trong vùng an toàn để `readcheck.mjs` kiểm tra tràn/đè chữ.
- **Font tiếng Việt an toàn:** `Inter`, `Segoe UI`, `Cambria`, `Palatino Linotype` — **cấm `Georgia`**. Ngắt dòng cân đối, không để 1 từ lẻ loi rớt xuống dòng.
- **Âm thanh / TTS:** mặc định tạo giọng đọc local bằng **OmniVoice GGUF `Q8_0` + Vulkan** (`studio/tts-worker.py` / `core/audio/tts_align.py`, dùng giọng mẫu `studio/voices/nam.wav` và `nu.wav` + `.txt`, cấu hình `OMNIVOICE_DIR` trong `.env`) + trộn SFX `-14 LUFS` qua `core/audio/mix_master.py`; nếu chỉ xuất video câm kiểm tra hình thì phải nói rõ.
