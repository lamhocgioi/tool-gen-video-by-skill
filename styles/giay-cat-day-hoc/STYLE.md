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

## Quy trình bắt buộc khi làm video tiểu học bằng `items/` (Cập nhật Giai đoạn 5)

**Nguyên tắc cốt lõi:** Item chỉ là nguyên liệu. **Cấm** dựng cả video trên 1 phông nền, 1 góc nhìn rồi thả item lơ lửng vào chỗ trống. Mỗi cú máy phải có bố cục, góc nhìn, tương tác và biến chuyển động riêng.

### Bộ tài liệu trong `styles/giay-cat-day-hoc/items/`
- [`KY-THUAT.md`](items/KY-THUAT.md) — giải phẫu kỹ thuật rút từ `demo/index.html` (kèm số dòng).
- [`DANH-MUC.md`](items/DANH-MUC.md) — **128 item** (`item.js`), **7 góc máy dựng riêng** (`shots.js`), **5 mẫu cảnh chuỗi cú máy** (`scenes.js`).
- [`canh-mau.html`](items/canh-mau.html) — cảnh mẫu chuẩn 22 giây (6 cú máy, `far/mid/main/front`, IK, cận mặt/cận đồ vật).
- [`xem-item.html`](items/xem-item.html) — xem trực quan toàn bộ item.

### Quy trình 4 bước bắt buộc
1. **a. Đọc tài liệu trước:** Đọc [`items/KY-THUAT.md`](items/KY-THUAT.md), [`items/canh-mau.html`](items/canh-mau.html), và [`items/DANH-MUC.md`](items/DANH-MUC.md). **Không cần đọc hết `item.js`.**
2. **b. Viết bảng danh sách cú máy trước khi code:**
   ```text
   giây | góc máy | thấy gì | biến chung | sự kiện | ai chạm vào gì | máy di chuyển
   ```
3. **c. Thiết kế nhịp & góc máy:**
   - **Chỉ làm khung `16:9` (`1200×675` / `1920×1080`)**, chữ to, mỗi lần một câu ngắn.
   - **Video 30 giây có 6–8 cú máy**, dùng **ít nhất 3 loại góc** trong 4 góc chuẩn:
     - **Toàn:** người cao 25–35% khung, thấy rõ địa điểm, bố cục lệch tâm.
     - **Trung:** từ hông trở lên, thấy rõ tay đang làm gì.
     - **Cận mặt:** mặt chiếm 50–60% chiều cao, vẽ lại mắt/tóc chi tiết, nền vài mảng màu nước loang.
     - **Cận đồ vật:** vật và bàn tay lớn, mặt bàn ~50% khung, có bóng tiếp xúc thật.
   - **Hai cú máy liền nhau phải khác góc rõ rệt**, chuyển bằng **cắt cứng (`K.cutShot`)**.
   - **Góc cận phải vẽ lại nền và thêm chi tiết**, không chỉ phóng to góc toàn. Mỗi địa điểm có ít nhất 3 góc dựng riêng giữ nguyên bảng màu tường/gỗ/đồng phục.
   - **Máy đứng yên khi học sinh đọc câu hỏi, đếm và trả lời**; lúc đó được giữ cú máy lâu hơn.
4. **d. Viết code, tự chấm & sửa rồi mới render bản cuối:**
   - Ưu tiên `items/scenes.js` (chuỗi cú máy) và `items/shots.js`; thiếu món thì vẽ thêm bằng `Items.kit` rồi chạy `node styles/giay-cat-day-hoc/items/tao-danh-muc.mjs`.
   - Chụp ảnh kiểm tra trước khi render MP4 và **tự chấm 6 tiêu chí**:
     1. 6 frame đi bộ cách `0.1s`: chân chạm đất không trượt (`walkDist`).
     2. Lớp xa trôi chậm hơn lớp gần (`far/mid/main/front`), không hở mép nền (vẽ dư `±340px`).
     3. Tay chạm đúng đồ vật (IK `rHandWorld`/`lHandWorld`), đồ vật che nhau hợp lý (tách lớp `sau`/`truoc`).
     4. Không có vật lơ lửng, không thiếu bóng tiếp xúc, chữ không đè hình.
     5. Ghép 1 frame giữa mỗi cú máy: hai frame liền nhau khác góc rõ rệt.
     6. Đặt cạnh frame demo trông cùng một bộ phim (màu phẳng, thớ giấy cố định, 3–5 màu chủ đạo/cú máy).

### Quy tắc kỹ thuật bắt buộc
- Hình chỉ phụ thuộc `t` — **cấm** `Math.random`, `Date`, `setTimeout`.
- **Cấm `Math.round(x) % ...`** để chọn độ cao/biến thể vật đang trôi (gây giật frame); luôn dùng mảng layout cố định có `period` khớp bước lặp.
- Chữ, phụ đề, đếm ngược, thẻ đáp án và **1 lớp thớ giấy** (`applyPaperGrain`) luôn vẽ **ngoài camera** (`K.withScreenOverlay`).
- **Không dùng bong bóng thoại che khung hình**; dùng thanh phụ đề gọn phía dưới ngoài camera (chiều cao tự giãn).
- Không xếp item thành hàng ngang đều nhau, trừ khi để đếm. Khi học sinh ngồi bàn, bắt buộc có **ghế + mặt bàn đúng góc nghiêng 90°** và thứ tự Z `sau → bàn/mặt bàn → tay trước`.
- Font tiếng Việt an toàn: `Inter`, `Segoe UI`, `Cambria`, `Palatino Linotype` — **cấm `Georgia`**.
- **Âm thanh / TTS:** mặc định tạo giọng đọc local bằng **OmniVoice GGUF `Q8_0` + Vulkan** (`studio/tts-worker.py` / `core/audio/tts_align.py`, dùng giọng mẫu `studio/voices/nam.wav` và `nu.wav` + `.txt`, cấu hình `OMNIVOICE_DIR` trong `.env`) + trộn SFX `-14 LUFS` qua `core/audio/mix_master.py`; nếu chỉ xuất video câm kiểm tra hình thì phải nói rõ.
