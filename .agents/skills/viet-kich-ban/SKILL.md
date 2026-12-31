---
name: viet-kich-ban
description: Hướng dẫn viết kịch bản JSON (`kich-ban.json`) cho video giáo dục tiểu học & kể chuyện ngắn trong Explainer Video Studio (`giay-cat-day-hoc`). Chỉ viết cấu trúc kịch bản & cú máy, KHÔNG viết code HTML/JS.
---

# Skill Viết Kịch Bản (`kich-ban.json`)

> Dùng cho **lần gọi AGY thứ nhất** của Studio. **Tuyệt đối không viết `index.html`, không chạy TTS, không render MP4.** Chỉ đọc `styles/giay-cat-day-hoc/items/DANH-MUC.md` (để biết đạo cụ nào đã có) rồi ghi đúng **1 file** `projects/<slug>/kich-ban.json`.

## 1. Nguyên tắc cốt lõi
- **Kể bằng hành động là chính**, câu thoại ngắn gọn, tự nhiên như lời trẻ em / giáo viên tiểu học (thường **5–14 từ mỗi câu** để vừa tối đa 2 dòng phụ đề `35px` ở `16:9` / `46px` ở `9:16`).
- **Hai cú máy liền nhau BẮT BUỘC khác `gocMay`** (chọn từ 10 góc chuẩn ở mục 3). `can-mat` chỉ dùng khi cảm xúc mạnh, **tối đa 1 lần mỗi video**, không bắt buộc có.
- **Nhịp cú máy theo thời lượng:**
  - Video ~30 giây: **6–8 cú máy** (tỉ lệ tương ứng cho 15s: 4–5 cú; 45s: 9–11 cú; 60s: 11–14 cú).
  - Mỗi cú máy có **`thoiLuongToiThieu`** hợp lý (thường `2.2`–`4.5` giây) để khán giả kịp nhìn hành động kể cả khi không có lời.
- **Giữ nguyên mạch vật lý & địa điểm:** nói tới vật gì (táo, giỏ, thước, kéo, bàn...) thì ghi rõ trong `thayGi`, `tuongTac`, và `daoCu`.

## 2. Hai loại video (`loaiVideo`)

### A. Khởi động tiết học (`khoi-dong`)
- Một **tình huống đời thường chạy liền mạch**, dẫn thẳng vào tên bài học (`tenBaiHoc`).
- **Có hành động ngay từ cú máy đầu tiên** (không mở màn bằng đứng nói suông).
- Nhân vật **gặp một khó khăn / tình huống bất ngờ liên quan trực tiếp tới bài học**.
- Câu thoại & cú máy cuối **nối tự nhiên vào câu hỏi / chủ đề bài học** (không giảng sẵn toàn bộ lời giải của tiết học).

### B. Kể chuyện (`ke-chuyen`)
- Đi đủ 4 nhịp rõ ràng: **Mở đầu → Biến cố → Cao trào → Kết**.
- Hành động nhân vật thể hiện cảm xúc (vẻ mặt, dáng đi, cầm/rơi/nhặt đồ vật) thay vì kể lể bằng chữ.

## 3. Khung hình & góc máy
- `khungHinh`: `"16:9"` hoặc `"9:16"` theo đúng lựa chọn người dùng.
- Với **`9:16`**: ưu tiên `trung`, `can-nua-nguoi`, `can-hai-nguoi`, `qua-vai`, `can-tay`, `tu-tren-xuong`, `sat-dat`, `can-do-vat`; góc `toan` tối đa 1–2 nhân vật xếp chiều sâu.
- Danh sách 10 giá trị `gocMay` hợp lệ (**tên | dùng khi nào**):
  - `toan` | mở bối cảnh, thấy rõ địa điểm (người 25–35% chiều cao khung)
  - `trung` | hành động thân trên từ hông trở lên, thấy rõ tay đang làm gì
  - `can-mat` | chỉ khi cảm xúc mạnh (ngạc nhiên, vỡ oà, lo lắng sâu), tối đa 1 lần mỗi video, không bắt buộc có
  - `can-do-vat` | cận đồ vật chính đặt trên bàn/đất có bóng rõ
  - `can-nua-nguoi` | một nhân vật nói/phản ứng từ ngực lên, vẫn thấy bối cảnh sau lưng
  - `can-hai-nguoi` | hai nhân vật đối thoại, hợp tác, hoặc trao đồ trực tiếp
  - `qua-vai` | góc nhìn qua vai nhân vật phụ sang nhân vật chính khi lắng nghe hoặc chỉ vào vật
  - `can-tay` | bàn tay chạm, cầm, mở, bấm hoặc thao tác chi tiết trên đạo cụ
  - `tu-tren-xuong` | nhìn thẳng xuống mặt bàn, vở, thước, giấy cắt hoặc đồ vật để đếm/đo
  - `sat-dat` | máy sát mặt đất khi vật rơi lăn, bước chân vấp hoặc dừng cạnh mũi giày

## 4. Đạo cụ (`daoCu`)
- Trước khi ghi `daoCu`, đối chiếu danh mục `styles/giay-cat-day-hoc/items/DANH-MUC.md`:
  - **`daCo`**: liệt kê tên đúng định danh trong `chuan.js` (ưu tiên: `tao`, `binhNuoc`, `denHoc`, `laptop`, `chauCay`, `hoDan`, `butChi`, `thuocKe`, `giayMau`, `keo`) hoặc `item.js` (`banNam`, `banNu`, `coGiao`, `thayGiao`, `gioTao`, `duongPho`, `langQue`, `lopHoc`...).
  - **`conThieu`**: liệt kê trung thực những vật/nhân vật chưa có (hoặc chưa đúng tỉ lệ `cm` trong `chuan.js`) để bước dựng hình bổ sung theo quy ước `cm`.

## 5. Cấu trúc JSON bắt buộc của `kich-ban.json`
```json
{
  "ten": "Tiêu đề ngắn gọn (<= 60 ký tự)",
  "loaiVideo": "khoi-dong",
  "khungHinh": "16:9",
  "thoiLuongMucTieu": 30,
  "tenBaiHoc": "Toán lớp 1 · Phép trừ trong phạm vi 10",
  "loiThoai": [
    { "ma": "c1", "nguoiNoi": "nam", "noiDung": "Câu thoại ngắn gọn tiếng Việt." }
  ],
  "cuMay": [
    {
      "ma": "m1",
      "gocMay": "toan",
      "diaDiem": "langQue",
      "thayGi": "Mô tả cụ thể cảnh vật, vị trí nhân vật và đạo cụ.",
      "hanhDong": "Hành động chính diễn ra trong cú máy.",
      "tuongTac": "Ai chạm vào vật gì (hoặc 'không có').",
      "mayDiChuyen": "Đứng yên / lia nhẹ phải / phóng chậm...",
      "cauThoai": ["c1"],
      "thoiLuongToiThieu": 2.8
    }
  ],
  "daoCu": {
    "daCo": ["banNam", "tao", "gioTao"],
    "conThieu": []
  }
}
```

### Quy tắc kiểm tra tự động (backend sẽ từ chối nếu vi phạm)
1. Mọi mã `loiThoai[].ma` (vd `c1`, `c2`...) phải **duy nhất**, không rỗng; `nguoiNoi` chỉ nhận `"nam"` hoặc `"nu"` (khớp giọng OmniVoice).
2. Mọi mã `cuMay[].ma` (vd `m1`, `m2`...) phải **duy nhất**, không rỗng; `gocMay` chỉ nhận 1 trong 10 góc: `toan`, `trung`, `can-mat`, `can-do-vat`, `can-nua-nguoi`, `can-hai-nguoi`, `qua-vai`, `can-tay`, `tu-tren-xuong`, `sat-dat`. Riêng `can-mat` tối đa **1 lần** mỗi video (không bắt buộc có).
3. **Không có hai cú máy liền nhau trùng `gocMay`.**
4. Mọi mã trong `cuMay[].cauThoai` phải tồn tại trong `loiThoai[].ma`; mọi câu thoại nên được gán vào đúng một cú máy.
5. `thoiLuongToiThieu` là số dương (`>= 0.8` giây).
6. Nếu người dùng yêu cầu chế độ không giọng đọc (`voiceMode === "none"`), đặt `"loiThoai": []` và `"cauThoai": []` cho mọi cú máy.
