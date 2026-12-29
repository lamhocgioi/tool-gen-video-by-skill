# tool-gen-video-by-skill

Studio tạo video hoạt hình giấy cắt dạy học tiểu học chạy local/LAN bằng code (Canvas 2D + Three.js + FFmpeg), tích hợp **AGY** và **Web Studio**.

## Bắt đầu nhanh
1. Cài đặt dependency:
   ```bash
   npm install
   ```
2. Tạo file `.env` từ `.env.example` (mặc định trỏ sẵn `OMNIVOICE_DIR` tới bộ OmniVoice GGUF `Q8_0` + Vulkan local; đổi `OMNIVOICE_DEVICE=CPU` nếu máy không có GPU Vulkan).
3. Khởi chạy Web Studio (mở trình duyệt hoặc chia sẻ qua Wi-Fi/LAN):
   - Windows: chạy `start-studio.bat`
   - Hoặc bằng lệnh: `npm run studio`

## Cấu trúc chính
- `.agents/skills/explainer-video/` — skill tạo video mặc định cho Antigravity.
- `styles/giay-cat-day-hoc/` — style **Giấy Cắt · Dạy Học** (`demo/`, `items/`, `STYLE.md`, `DANH-MUC.md`, `KY-THUAT.md`).
- `studio/` — giao diện web tạo, xem trước, sửa bằng prompt, theo dõi thời gian từng công đoạn, token tiêu tốn, hạn mức AGY còn lại; chứa `tts-worker.py` và giọng mẫu `studio/voices/{nam,nu}.{wav,txt}`.
- `core/` — runtime (`Canvas 2D`/`Three.js`), render MP4 (`Playwright` + `FFmpeg`), giọng đọc **OmniVoice GGUF `Q8_0` + Vulkan** offline (`omnivoice_engine.py`, `tts_align.py`) & trộn âm `-14 LUFS`, QA `readcheck.mjs`, và `cli.mjs`.
- `docs/` — tài liệu kiến trúc và hướng dẫn hoạt động (`HUONG_DAN_HOAT_DONG.md`, `ARCHITECTURE.md`).
