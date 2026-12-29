# Giải thích chi tiết cách hoạt động của Explainer Video Studio

Tài liệu này giải thích kiến trúc, cơ chế dựng hình, xử lý âm thanh, kiểm tra chất lượng tự động (QA) và luồng chạy thực tế của bộ tool `explainer-video` đang cài trong project này.

---

## 1. Bản chất cốt lõi: "Video bằng code thuần & quyết định theo thời gian `t`"

Khác với các công cụ AI sinh video (Sora, Runway, Kling...) hay quay màn hình thời gian thực, tool này hoạt động theo nguyên lý **Deterministic Frame-by-Frame Rendering**:

1. **Mỗi video là một trang web HTML5/JS** (`index.html`) vẽ bằng **Canvas 2D**, **SVG/DOM** và/hoặc **Three.js (WebGL)**.
2. **Mọi khung hình chỉ phụ thuộc vào tham số thời gian `t` (tính bằng giây):**
   - Engine cung cấp hàm `window.seekTo(t)`. Khi cần frame thứ `i` ở tốc độ `30 fps`, hệ thống tính chính xác `t = i / 30` và gọi `seekTo(t)`.
   - Vì vậy **cấm tuyệt đối** `Math.random()` hoặc `Date.now()` trong code cảnh quay. Mọi hiệu ứng ngẫu nhiên (mây, hạt bụi, vết giấy, rung camera) phải dùng hàm giả ngẫu nhiên có hạt giống cố định `createRng(seed)` và `noise2D(x, y, seed)` trong `core/runtime/motion.js`.
3. **Lợi ích:**
   - **Không bao giờ tụt FPS hay lệch tiếng**, dù máy đang tải nặng hay cảnh 3D rất phức tạp.
   - **Chi phí API tạo ảnh/video = $0**: 100% hình ảnh và hiệu ứng âm thanh (BGM/SFX) được sinh bằng code trên máy của bạn.
   - **Hai khung hình tự động (`16:9` và `9:16`)**: Cùng một file `index.html` có thể xuất cả video ngang YouTube (`1920×1080`) lẫn video dọc Shorts/TikTok/Reels (`1080×1920`).

---

## 2. Cấu trúc thư mục trong Project

```text
tool-gen-video-by-skill/
├── .agents/skills/explainer-video/   # Skill để AI Agent (Antigravity) tự động đọc và điều khiển
│   ├── SKILL.md                      # Quy trình 5 bước chuẩn từ kịch bản -> QA -> MP4
│   └── references/                   # Playbook đạo diễn, bảng màu, danh mục 132 style, hướng dẫn TTS
├── core/                             # Engine lõi
│   ├── build-film.mjs                # Pipeline 1 lệnh: QA -> TTS -> Mix âm thanh -> Render MP4
│   ├── cli.mjs                       # CLI đa năng (list, render, studio, biến GitHub repo thành video)
│   ├── repo-ingest.mjs               # Đọc dữ liệu GitHub repo để dựng video giới thiệu dự án
│   ├── runtime/                      # Thư viện JS chạy trong trình duyệt khi vẽ từng frame
│   │   ├── stage.js                  # ExplainerStage: quản lý canvas, camera, vùng an toàn, registry chữ
│   │   ├── motion.js                 # Toán học chuyển động: spring, Easing, createRng, noise2D
│   │   ├── physical-world.js         # Dựng thế giới 3D Three.js có ánh sáng/bóng đổ thực
│   │   ├── cinema.js / cinema-fx.js  # Nhịp cắt cảnh, phụ đề, hiệu ứng chuyển cảnh điện ảnh
│   │   ├── primitives.js / sketch-fx.js / shaders.js / three-helpers.js
│   │   └── player.js                 # Thanh tua tương tác khi xem trước trên trình duyệt
│   ├── render/                       # Hệ thống chạy trình duyệt ẩn & xuất video
│   │   ├── server.mjs                # HTTP server tĩnh nội bộ (zero-dependency)
│   │   ├── browser.mjs               # Tự tìm Chrome/Edge trên Windows/macOS/Linux & mở playwright-core
│   │   ├── readcheck.mjs             # Cổng QA tự động kiểm tra tràn chữ, đè chữ, frame đen/đứng hình
│   │   └── render-video.mjs          # Chụp từng frame JPEG & pipe vào FFmpeg tạo MP4 / WebP
│   └── audio/                        # Hệ thống giọng đọc & âm thanh 48kHz Stereo
│       ├── omnivoice_engine.py       # Quản lý `tts-server.exe` OmniVoice GGUF Q8_0 + Vulkan (nạp nhiều giọng vào VRAM)
│       ├── tts_align.py              # Tạo giọng đọc OmniVoice offline + căn mốc câu (.json, .srt)
│       ├── synth_audio.py            # Tổng hợp 14 SFX Foley & 6 nhạc nền BGM bằng NumPy/SciPy
│       └── mix_master.py             # Đặt SFX theo timeline, sidechain ducking (-9 dB), chuẩn -14 LUFS
├── studio/                           # Web Studio tạo/sửa/xem trước video (server.mjs, tts-worker.py, voices/)
├── styles/                           # Style giay-cat-day-hoc (STYLE.md + demo + items + INDEX.md)
├── projects/                         # Nơi lưu mã nguồn từng video (ví dụ: projects/bon-gio-tao-v2/)
└── out/                              # Thư mục xuất file .mp4, .srt, .webp thành phẩm
```

---

## 3. Sơ đồ luồng hoạt động End-to-End

```mermaid
flowchart TD
    A["Chủ đề / Kịch bản + Style (styles/*)"] --> B["Bước 1: Tạo giọng đọc TTS (tts_align.py)"]
    B --> C["voice.wav + captions.json + captions.srt"]
    C --> D["Bước 2: Code cảnh quay HTML/JS (index.html dùng ExplainerStage)"]
    D --> E["Bước 3: QA tự động (readcheck.mjs trên 16:9 & 9:16)"]
    E -- "Lỗi tràn chữ / đè chữ / đứng hình" --> D
    E -- "passed: true" --> F["Bước 4: Tổng hợp SFX + BGM & Mix -14 LUFS (mix_master.py)"]
    F --> G["mix.wav"]
    G --> H["Bước 5: Render từng frame (render-video.mjs + Chromium + FFmpeg)"]
    D --> H
    H --> I["Thành phẩm: .mp4 (H.264) + .srt + .webp"]
```

---

## 4. Giải thích chi tiết từng thành phần hoạt động

### 4.1. Lớp sân khấu & chuyển động (`core/runtime/stage.js` & `motion.js`)
Khi file `index.html` khởi tạo `new ExplainerStage({ duration, fps, events, captions })`:

- **Quản lý tỉ lệ khung hình kép (`ASPECT_PRESETS`):**
  - `16:9`: kích thước `1920×1080`, vùng an toàn (`safe`) chừa lề `x: 96px`, trên `72px`, dưới `92px`.
  - `9:16`: kích thước `1080×1920`, vùng an toàn chừa lề `x: 72px`, trên `140px`, dưới `220px` (tránh bị giao diện TikTok/Shorts/Reels che mất chữ).
- **Hệ thống lớp vẽ:**
  - `glContainer`: chứa canvas WebGL/Three.js (cho các cảnh 3D).
  - `domLayer`: chứa thẻ HTML/CSS/SVG nếu cần kết hợp UI (các phần tử gắn `data-rc` để QA đo tọa độ).
  - `canvas` (`ctx`): Canvas 2D độ phân giải thực (`1:1` pixel logic) nằm trên cùng để vẽ đồ họa vector, chữ và chuyển cảnh.
- **Camera ảo (`st.useCamera`):**
  - Biến đổi ma trận quanh tâm màn hình (`zoom`, `x`, `y`, `rotate`, `shake`) sử dụng `noise2D(t, ...)` để tạo độ rung/lia mượt mà liên tục, tránh cảm giác "slide ảnh tĩnh".
- **Tự động ghi nhận tọa độ chữ (`st.drawText`, `st.drawParagraph`):**
  - Mỗi khi vẽ chữ qua `st.drawText(...)`, hàm sẽ lấy ma trận biến đổi hiện tại (`ctx.getTransform()`) để chiếu 4 góc của khung chữ ra **tọa độ pixel thực tế trên màn hình**, lưu vào mảng `this.frameTexts`. Nhờ vậy hệ thống QA biết chính xác chữ đang nằm ở đâu dù camera đang zoom hay xoay.
- **Chuyển động vật lý (`motion.js`):**
  - Cung cấp `spring(dt, { stiffness, damping })` (dao động lò xo tắt dần giải tích), bộ `Easing` (`easeOutExpo`, `easeOutBack`...), `smoothstep`, `lerp`, `createRng(seed)`, `noise2D`.

---

### 4.2. Cổng kiểm tra chất lượng tự động (`core/render/readcheck.mjs`)
Trước khi tốn thời gian render hàng nghìn frame ra MP4, lệnh:
```bash
node core/render/readcheck.mjs <file-hoặc-style> --aspect both
```
sẽ thực hiện tự động các bước sau:

1. Khởi chạy `startStaticServer()` (`server.mjs`) phục vụ project qua HTTP nội bộ (`127.0.0.1`).
2. Mở trình duyệt ẩn (`launchHeadlessBrowser()` trong `browser.mjs` — ưu tiên Chrome hoặc Edge có sẵn trên Windows qua `playwright-core`).
3. Lần lượt mở trang ở cả `16:9` và `9:16`, tua tới nhiều mốc thời gian `t` (`samples`) và gọi `window.__EXPLAINER_READCHECK__(t)`:
   - **Kiểm tra lỗi JS (`pageerror`):** Có lỗi runtime nào không.
   - **Kiểm tra tràn mép (`Text out of frame bounds`):** Mọi chữ hiển thị (`alpha >= 0.45`) phải nằm bên trong mép `14px` của khung hình.
   - **Kiểm tra đè chữ (`Text collision`):** Tính phần diện tích giao nhau giữa mọi cặp chữ; nếu chồng lấn **> 32%** sẽ đánh trượt.
4. Chụp nhanh 3 frame mẫu gửi qua Python (`PIL` + `NumPy`) tính:
   - `minPixelStd`: độ lệch chuẩn độ sáng. Nếu `< 4.5` -> báo lỗi khung hình trống/đen.
   - `maxMotionDiff`: mức thay đổi pixel giữa các mốc thời gian. Nếu `< 1.2` -> báo lỗi hình ảnh đứng yên (slideshow chết).

---

### 4.3. Hệ thống giọng đọc & âm thanh (`core/audio/`)
Engine âm thanh chạy bằng Python (`48kHz`, `stereo 16-bit WAV`), không cần mua sample pack bên ngoài:

1. **Giọng đọc & căn phụ đề (`omnivoice_engine.py`, `studio/tts-worker.py`, `tts_align.py`):**
   - Dùng **OmniVoice GGUF `Q8_0` + Vulkan** chạy hoàn toàn offline trên GPU AMD (`Vulkan0`, hoặc `OMNIVOICE_DEVICE=CPU` trong `.env`), dùng chung bộ runtime tại `OMNIVOICE_DIR`.
   - Clone từ cặp giọng mẫu `studio/voices/nam.{wav,txt}` và `studio/voices/nu.{wav,txt}` (nạp 1 lần vào VRAM cho toàn bộ câu hội thoại của video, cache từng câu theo `SHA-1` gồm fingerprint file giọng mẫu nên đổi giọng sẽ tự tạo lại).
   - Xuất ra `voice.wav` (`48kHz`), `captions.json` và `.srt` khớp thời lượng thật của từng câu.
   - Nếu thiếu bộ `omnivoice_vulkan/` hoặc GPU lỗi, hệ thống **báo lỗi rõ ràng** (không âm thầm rơi về `edge-tts` hay xuất video câm).

2. **Tổng hợp nhạc nền & hiệu ứng bằng toán học (`synth_audio.py`):**
   - **14 hiệu ứng Foley:** `whoosh`, `pop`, `click`, `keystroke`, `marker`, `riser`, `sub_drop`, `chime`, `radar_ping`, `paper_flip`, `data_tick`, `glitch`, `shutter`, `stamp`. Tất cả được sinh trực tiếp từ sóng sin, bộ lọc Butterworth (`scipy.signal.butter`) và envelope ADSR.
   - **6 bản nhạc nền BGM:** `editorial_pulse`, `minimal_pad`, `cyber_grid`, `docu_drone`, `bento_warm`, `finance_drive` (được lọc thông thấp `< 2200 Hz` để không át giọng người nói).

3. **Trộn âm & chuẩn hóa phát sóng (`mix_master.py`):**
   - Đặt từng hiệu ứng `events` (`[{ t, sfx, gain, pan }]`) vào đúng vị trí giây trên timeline.
   - **Sidechain Ducking (`-9 dB`):** Tự động đo biên độ giọng đọc `voice.wav` theo cửa sổ trượt 120ms/220ms; hễ có tiếng người nói là nhạc nền tự động nhỏ xuống êm ái.
   - **FFmpeg Loudnorm:** Chuẩn hóa file `mix.wav` cuối cùng đạt chuẩn phát hành YouTube/Shorts (**`-14 LUFS`**, true peak **`-1.5 dBTP`**).

---

### 4.4. Bộ xuất video MP4 (`core/render/render-video.mjs` & `core/build-film.mjs`)
1. `render-video.mjs` mở URL scene với tham số `?aspect=...&capture=1` (tắt giao diện player, kích thước viewport chuẩn `1080×1920` hoặc `1920×1080`).
2. Đợi `window.READY === true`, sau đó chạy vòng lặp `totalFrames = Math.round(duration * fps)`:
   - Gọi `window.seekTo(startTime + f / fps)`
   - Chụp ảnh JPEG (`quality: 92`) từ trình duyệt
   - Ghi thẳng luồng byte JPEG vào `stdin` của tiến trình `ffmpeg` (`-f image2pipe -vcodec mjpeg`) đang nén H.264 (`libx264`, `-preset fast`, `-crf 18`, `-pix_fmt yuv420p`, `+faststart`).
   - Vì stream từng frame qua pipe nên render video dài (60s = 1.800 frame) không bị tràn RAM.
3. Nếu có `--audio mix.wav`, FFmpeg mux thêm luồng âm thanh `AAC 192k` vào file `.mp4` cuối cùng.

---

## 5. Tài nguyên tiêu thụ: Token AI vs Phần cứng máy

| Thành phần | Tốn Token LLM? | Tốn API tạo ảnh/video? | Tốn CPU/RAM/Disk máy? |
| :--- | :---: | :---: | :---: |
| Render lại các style có sẵn (`styles/*`) | **Không (0)** | **Không ($0)** | Có (Chrome ẩn + FFmpeg) |
| Chạy QA (`readcheck.mjs`) | **Không (0)** | **Không ($0)** | Nhẹ (vài giây) |
| Mix âm thanh (`mix_master.py`) | **Không (0)** | **Không ($0)** | Rất nhẹ (NumPy + FFmpeg) |
| Nhờ AI Agent nghĩ kịch bản & viết `index.html` mới | **Có** (tốn token chat code bình thường) | **Không ($0)** | Không |

**Tốc độ tham khảo trên máy bạn (đã đo thực tế):**
- Video 20s @ 30fps (600 frame): ~49 giây.
- Video 60s dọc `9:16` @ 30fps (1.800 frame): ~2 phút 19 giây (file MP4 ~28.5 MB).

---

## 6. Sổ tay lệnh thường dùng

```powershell
# 1. Xem danh sách toàn bộ 132 template có sẵn
node core/cli.mjs list

# 2. Mở HTTP server xem trước trực tiếp trên trình duyệt (vd: http://127.0.0.1:4173/projects/f-corp-day/index.html hoặc /styles/<slug>/demo/index.html)
node core/render/server.mjs

# 3. Kiểm tra QA hai khung hình (16:9 và 9:16) cho 1 style hoặc file HTML tự viết
node core/render/readcheck.mjs projects/f-corp-day/index.html --aspect both --samples 12

# 4. Render nhanh 1 style có sẵn (tự chạy QA -> TTS -> Mix -14 LUFS -> MP4)
node core/build-film.mjs giay-cat-day-hoc --aspect 9:16 --out out/teded-demo.mp4

# 5. Tự tạo giọng đọc tiếng Việt với tốc độ tùy chỉnh (+10%) trước khi render
python core/audio/tts_align.py --script-file projects/f-corp-day/narration.txt --lang vi --rate "+10%" --out-wav projects/f-corp-day/voice.wav --out-json projects/f-corp-day/captions.json --out-srt projects/f-corp-day/captions.srt

# 6. Mix âm thanh & render từ file voice.wav đã tinh chỉnh sẵn
python core/audio/mix_master.py --duration 60 --bgm minimal_pad --events-json projects/f-corp-day/events.json --voice projects/f-corp-day/voice.wav --out projects/f-corp-day/mix.wav
node core/render/render-video.mjs projects/f-corp-day/index.html --aspect 9:16 --fps 30 --duration 60 --audio projects/f-corp-day/mix.wav --out out/f-corp-day-9x16.mp4

# 7. Biến bất kỳ GitHub repo nào thành video giới thiệu 3D (MacBook / Skyline / CLI)
node core/cli.mjs vercel/ai --style macbook --aspect 16:9 --out out/vercel-ai.mp4
```
