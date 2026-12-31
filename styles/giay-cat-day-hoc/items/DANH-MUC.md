# Danh mục Item, Góc máy & Mẫu cảnh — `giay-cat-day-hoc`

> Tự sinh bằng [tao-danh-muc.mjs](./tao-danh-muc.mjs) (riêng mục **Đạo cụ chuẩn** quản lý trong [chuan.js](./chuan.js)). Tổng cộng: **16 đạo cụ chuẩn cm** (`chuan.js`) + **128 item cũ** (`item.js`) + **7 góc máy dựng riêng** (`shots.js`) + **5 mẫu cảnh chuỗi cú máy** (`scenes.js`).
> Hệ tọa độ: `1200×675` (`16:9`). Nạp lần lượt bằng `<script src=".../item.js"></script>`, `<script src=".../chuan.js"></script>`, `<script src=".../chuyen-dong.js"></script>`, `<script src=".../shots.js"></script>`, `<script src=".../scenes.js"></script>`.

## Đạo cụ chuẩn (`Chuan` trong `chuan.js` — ưu tiên dùng!)
> **1 đơn vị vẽ = 1 cm thật** (`UNITS_PER_CM = 216 / 125 = 1.728` đơn vị `item.js` ứng với 1 cm; bạn nam cao `125 cm`). Gốc `(0, 0)` chạm mặt đặt, `y` âm hướng lên. Viền `#38282B` tự giữ đồng đều theo màn hình qua `Chuan.doDayNet`. Xem trực quan tại [xem-chuan.html](./xem-chuan.html).

| tên | cỡ cm | kiểu | tham số | dùng khi nào |
| --- | --- | --- | --- | --- |
| `tao` | 8×9 | `dung` | `mau` | Quả táo (tính cả cuống) đặt bàn, cầm tay, đếm |
| `binhNuoc` | 7×22 | `dung` | `mau, mauNap, mucNuoc (0..1)` | Bình nước học sinh trên bàn hoặc cầm tay |
| `denHoc` | 32×42 | `dung` | `bat (true\|false), mau` | Đèn học bàn học sinh, bật/tắt được |
| `laptop` | 34×23 | `dung` | `mau` | Máy tính xách tay nhìn từ mặt sau |
| `chauCay` | 15×24 | `dung` | `muc (0.15..1), mauChau, mauHoa` | Chậu cây trang trí trên bàn học, lớn dần được |
| `hoDan` | 5×12 | `dung` | `mau, mauNap` | Lọ hồ dán thủ công tiểu học |
| `butChi` | 17×0.85 | `nam` | `mau, daoChu` | Bút chì dài 17 cm nằm trên bàn hoặc cầm tay |
| `thuocKe` | 20 (20.6×3.4) | `nam` | `mau` | Thước kẻ 20 cm có vạch `0..20` và `mm` đúng tỉ lệ |
| `giayMau` | 21×15 | `nam` | `mau, catTienDo (0..1), xoayTren, daCat ('tim'), chiMotTo, huongDanCat` | Xấp giấy màu A5, cắt & xoay giấy thủ công |
| `keo` | 14×6.4 | `nam` | `mo (0..1), mau` | Kéo học sinh dài 14 cm, mở và khép lưỡi được |
| `gioTao` | 28×24 | `dung` | `soTao (0..8), anTao ([]), lop ('all'\|'sau'\|'truoc'\|'tao'), mau` | Giỏ mây đựng tối đa 8 quả táo, tách lớp sau/trước |
| `honDa` | 11×5.5 | `dung` | `mau` | Hòn đá nhỏ trên đường làm vấp chân |
| `ranhDat` | 56×12 | `nam` | `mau, mauBun, mauCo` | Rãnh đất/bùn nhỏ ven đường |
| `capSach` | 28×34 | `dung` | `mau` | Cặp sách học sinh tiểu học đeo lưng hoặc đặt đứng |
| `hopBut` | 20×7 | `nam` | `mau, mo (0..1), coBut (true\|false)` | Hộp bút học sinh, mở/đóng nắp được |
| `voGhi` | 30×21 | `nam` | `mauBia, tieuDe` | Quyển vở ô ly mở đôi trên bàn học |
| `manhGiayNho` | 7×7 | `nam` | `mau, boc (0..1), gap (0..1), viet (0..1), dong1, dong2` | Mảnh giấy nhớ màu vàng dán/bóc dưới góc màn hình |
| `binhLocNuoc` | 34×132 | `dung` | `mau, mauBinh, mucNuoc (0..1), rotNuoc` | Bình lọc nước uống 19L đặt góc phòng máy tính |
| `bangDiemCaNhan` | 50×28 | `dung` | `rong, cao, tieuDe, diem, moKhoa, hienTrangThai` | Giao diện bảng điểm học tập nhúng trong `veManHinh` |
| `giaoDienDoiMatKhau` | 50×30 | `dung` | `rong, cao, muc, tieuChi, soKyTu, daKhoa, dangGo` | Giao diện đổi mật khẩu kèm 4 nhãn tiêu chí & thanh bảo mật |
| `thanhTrangThaiBaoMat` | 42×7 | `dung` | `rong, cao, muc, hienNhan, mau, nhan` | Thanh độ mạnh mật khẩu đỏ (yếu) → xanh lá (an toàn) |

**Hàm ghép & mảnh lớp học trong `Chuan`:**
- `Chuan.begin(ctx, t, { refScale })`, `Chuan.banTao(cx, floorY, tiLe, opts)`, `Chuan.diemTrenBan(ban, xCm, sauCm, nhacCm)`
- `Chuan.datLen(ten, ban, { x, sau, rot, nhac, ... })` — đặt đồ theo cm từ giữa bàn & mép trước, tự tính bóng và phối cảnh
- `Chuan.xepDo(ban, danhSach)` — tự vẽ món xa trước, món gần sau
- `Chuan.cam(ten, tay, tiLe, { rot, flip, ... })` — đặt điểm cầm đúng bàn tay (vẽ giữa `lop: 'sau'` và `lop: 'tayPhai'/'tayTrai'`)
- `Chuan.ngoiSauBan(nhanVat, ban, tuThe, danhSachDo)` — ghép đủ thứ tự `ghế → thân → bàn → đồ → đồ cầm/hai tay`
- Mảnh lớp học cm: `tuong`, `san`, `cuaSo`, `bangTranh`, `dongHo`, `keSach`, `dayCo`, `ghe`, `banHoc (112×62×50)`, `lopHoc({ W, H, tiLe, camX, camY, ... })` (phủ kín cả `16:9` lẫn `9:16` không kéo giãn), `matBanTrenXuong(W, H, { tiLe, camX, camY })`

## Nền tảng dựng cảnh (Giai đoạn 2–5)
- `Items.begin(ctx, t, { camZoom, strokeComp })` gọi đầu mỗi khung hình. Nét viền tự bù theo `s * camZoom` để đồng đều giữa vật lớn và nhỏ.
- Mọi item gọi dạng `Items.<tên>(x, y, { s, rot, flip, alpha, ... })`. Gọi item không tồn tại vẽ ô `Thiếu: <tên>`, không crash.
- Nhân vật hỗ trợ IK mục tiêu ngoài (`lHandWorld`, `rHandWorld`, `lFootWorld`, `rFootWorld`, `lookAtWorld`, `pose`, `eyeSparkle`), `walkDist` (chân trụ khóa đất không trượt), và tách lớp `lop: 'all'|'sau'|'truoc'|'tayTrai'|'tayPhai'`.
- Tất cả **14 bối cảnh** (nhóm F) đều hỗ trợ `lop: 'all'|'far'|'mid'|'main'|'front'`, `scroll`, và vẽ dư `±340px` mỗi bên (`1880×675`).
- Helpers trong `Items.kit`: `walkCycle`, `spring`, `cubicBezier`, `eventPulse`, `cutShot`, `humanAnchors`, `getAnchor`, `withCamera`, `drawLayers`, `withScreenOverlay`, `SHOT_PALETTES`, `applyPaperGrain`.

## Hành động, biểu cảm & hướng cơ thể (nhóm A)
- **Hành động (`hanhDong`, 15):** `dung`, `di`, `chay`, `nhay`, `ngoi`, `goPhim`, `vayTay`, `gioTay`, `chiTay`, `gioiThieu`, `suyNghi`, `voTay`, `vietBang`, `camDo`, `reoMung`
- **Biểu cảm (`bieuCam`, 8):** `binhThuong`, `vui`, `ngacNhien`, `buon`, `gian`, `buonNgu`, `thacMac`, `tuHao`
- **Hướng cơ thể (`huong`, 4):** `auto`, `thang`, `cheo`, `ngang` (kết hợp `flip: true` để quay trái)

## Góc máy dựng riêng (`Shots` trong `shots.js`)
| hàm | loại góc | mô tả |
| --- | --- | --- |
| `Shots.lopHoc.toan(t, opts)` | Toàn (người 28–33% H) | Lớp học lệch tâm, ghế+bàn+học sinh nghiêng 90° chuẩn, cô giáo cạnh bảng |
| `Shots.lopHoc.gocBang(t, opts)` | Trung (từ hông lên) | Bảng xanh vẽ cận + khay phấn/áp-phích, cô giáo chỉ `5 − 2`, bóng học sinh tiền cảnh |
| `Shots.lopHoc.matBan(t, opts)` | Cận đồ vật (bàn ~52% H) | Mặt bàn gỗ + 5 táo có bóng tiếp xúc + vở/bút + bàn tay nhặt táo 5 rồi 4 |
| `Shots.lopHoc.canMat(t, opts)` | Cận mặt (mặt ~52% H) | Bạn nam chi tiết mắt/tóc cao trên nền màu nước dịu (`suyNghi` / `eyeSparkle`) |
| `Shots.duongDiHoc.toan(t, opts)` | Toàn (người ~31% H) | Đường làng 4 lớp parallax bất đối xứng, mây mượt, chân khóa theo `walkDist` |
| `Shots.duongDiHoc.trung(t, opts)` | Trung (từ hông lên) | Hàng rào gỗ + cây bụi nhiều cao độ, cành tiền cảnh góc trên phải |
| `Shots.duongDiHoc.canMat(t, opts)` | Cận mặt (mặt ~52% H) | Cận mặt bạn nam nhìn theo chim, gió nhẹ lay tóc/khăn quàng |
| `Shots.canNuaNguoi(ctx, t, opts)` | Nửa người (mặt ~27% H) | Góc cận 1 nhân vật `item.js`, nhận nền/đồ vật từ ngoài, hỗ trợ `16:9` & `9:16` |
| `Shots.canHaiNguoi(ctx, t, opts)` | Hai người (mặt ~25–27% H) | Góc cận 2 nhân vật `item.js` đối diện nhau (xếp chéo trên `9:16`) |
| `Shots.quaVai(ctx, t, opts)` | Qua vai (mặt chính ~26% H) | Quay qua vai nhân vật phụ mép khung nhìn vào nhân vật chính `item.js` |
| `Shots.canTay(ctx, t, opts)` | Cận bàn tay | Tay & vật đang cầm/chạm, tay áo kéo dài quá mép khung không cụt |
| `Shots.tuTrenXuong(ctx, t, opts)` | Từ trên xuống | Mặt bàn/vở nhìn thẳng từ trên, tay vươn từ mép ngoài vào |
| `Shots.satDat(ctx, t, opts)` | Sát đất | Góc thấp đường chân trời cao, vật lăn dừng cạnh giày, chừa phụ đề |

## Động tác trọn gói (`ChuyenDong` trong `chuyen-dong.js`)
| hàm | mô tả ngắn | mốc trả về chính |
| --- | --- | --- |
| `ChuyenDong.vapGuong(t, opts)` | Đang đi (`diBo`) → mũi chân khựng → lao tới vung tay → 2 bước vội → đứng vững | `tVap, tKhung, tLao, tBuoc1, tBuoc2, tVung, tXong` |
| `ChuyenDong.giatMinh(t, opts)` | Giật nảy rụt tay che ngực → bước lùi 2 nhịp → ổn định | `tGiat, tLui, tDung, tXong` |
| `ChuyenDong.nhatDo(ten, t, opts)` | Cúi nhặt bằng tay phải chạm vật → đứng dậy cầm (đổi chủ như `voiLay`) | `tCham, tNam, tDung, tXong` |
| `ChuyenDong.ngoiXuong(t, opts)` | Chồm nhẹ đưa hông lùi xuống ghế 90°, hai chân đứng yên 0 trượt | `tHa, tNgoi, tXong` |
| `ChuyenDong.dungLen(t, opts)` | Chồm người về trước đạp chân đứng thẳng từ ghế, 0 trượt | `tChom, tDung, tXong` |
| `ChuyenDong.chayDung(t, opts)` | Đang chạy (`diBo` run) → chân trước cắm phanh ngả sau → đứng vững | `tPhanh, tPhanh1, tDung, tXong` |

## Mẫu cảnh khởi động dạng chuỗi cú máy (`Scenes` trong `scenes.js`)
| tên | cấu trúc cú máy | tham số chính |
| --- | --- | --- |
| `Scenes.cauDo(t, cfg)` | 4 cú máy (Toàn → Trung yên → Cận mặt/mở đáp án → Toàn ăn mừng) | `boiCanh, nhanVat, mon, tieuDe, cauHoi, luaChon, dapAnDung, dungTu, moDapAn` |
| `Scenes.tinhHuong(t, cfg)` | 3 cú máy (Toàn → Trung B + phụ đề sạch → Toàn yên hỏi lớp) | `boiCanh, thoiGian, mua, nhanVatA, nhanVatB, thoaiA, thoaiB, cauHoi, hoiTu, minhHoa` |
| `Scenes.demNhanh(t, cfg)` | 4 cú máy (Toàn → Cận đồ vật yên → Cận mặt sáng mắt → Toàn chúc mừng) | `boiCanh, loai, tong, gachBot, gachTu, moDapAn, tieuDe` |
| `Scenes.dungSai(t, cfg)` | 3 cú máy (Toàn → Trung yên khẳng định + Đ/S → Toàn giải thích) | `boiCanh, phatBieu, dapAn, giaiThich, dungTu, moDapAn` |
| `Scenes.vanDong(t, cfg)` | Chuỗi luân phiên Toàn (3 nhân vật giãn ≥260px) ↔ Trung (học sinh mẫu) | `boiCanh, tieuDe, buoc, moiBuoc` |

## Danh sách toàn bộ item

### A. Nhân vật (8 item)
| tên | tham số | điểm đặt | kích thước | dùng khi nào |
| --- | --- | --- | --- | --- |
| `banNam` | hanhDong, bieuCam, huong ('auto'\|'thang'\|'cheo'\|'ngang'), noi, toc, mauDa, mauAo, mauQuan, mauGiay, khanQuang, mauKhan, kinh, capSach, mauCap, cam | Chạm đất (chân) | 68×196 | Học sinh nam tiểu học, đeo khăn quàng đỏ |
| `banNu` | hanhDong, bieuCam, huong, noi, toc ('haiBim'\|'duoiNgua'\|'tocDai'), mauNo, vay, mauVay, mauDa, mauAo, khanQuang, kinh, capSach, cam | Chạm đất (chân) | 72×196 | Học sinh nữ tiểu học (áo trắng, khăn quàng đỏ) |
| `coGiao` | hanhDong, bieuCam, huong, noi, toc ('buiToc'\|'tocDai'), mauAo, mauQuan, aoDai, kinh, cam | Chạm đất (chân) | 76×220 | Cô giáo mặc áo dài đứng lớp giảng bài |
| `thayGiao` | hanhDong, bieuCam, huong, noi, mauAo, mauQuan, caVat, mauCaVat, kinh, cam | Chạm đất (chân) | 78×228 | Thầy giáo hướng dẫn học sinh khởi động |
| `trauCon` | hanhDong, bieuCam, huong, noi, mau, khanQuang, mauKhan | Chạm đất (chân) | 96×168 | Linh vật trâu con thân thiện đồng hành |
| `roBot` | hanhDong, bieuCam, huong, noi, mau, mauPhu | Chạm đất (chân) | 96×198 | Linh vật rô-bốt cho môn Tin học & Công nghệ |
| `cho` | hanhDong ('dung'\|'di'\|'chay'\|'ngoi'\|'nhay'), bieuCam, mau, mauTai, vongCo | Chạm đất (chân) | 110×88 | Nhân vật động vật vui nhộn, tình huống đời sống |
| `meo` | hanhDong ('dung'\|'di'\|'chay'\|'nhay'\|'vayTay'), mau | Chạm đất (chân) | 88×98 | Nhân vật mèo con, tình huống & bài đếm |

### B. Tương tác (18 item)
| tên | tham số | điểm đặt | kích thước | dùng khi nào |
| --- | --- | --- | --- | --- |
| `bongBongThoai` | noiDung, rong, coChu, mau, mauChu, duoi ('trai'\|'phai'\|'giua'\|'khong') | Tâm | 260×84 | Lời thoại nhân vật, tự động xuống dòng |
| `bongBongSuyNghi` | noiDung, rong, coChu, mau, mauChu, duoi ('trai'\|'phai') | Tâm | 220×110 | Nhân vật đang suy nghĩ câu hỏi |
| `dauHoi` | mau, mauNen, huyHieu, dong | Tâm | 76×76 | Nhấn mạnh câu hỏi mở đầu tiết học |
| `demNguoc` | tu, tg, so | Tâm | 104×104 | Khoảng dừng đếm ngược để học sinh trả lời |
| `dongHoCat` | tienDo (0..1), mauCat | Tâm | 70×114 | Thời gian suy nghĩ trực quan |
| `theDapAn` | nhan ('A'\|'B'\|'C'\|'D'), noiDung, trangThai ('thuong'\|'dung'\|'sai'\|'chon'), rong, coChu | Tâm | 280×68 | Phương án trắc nghiệm có trạng thái đúng/sai |
| `dauDung` | mau, huyHieu | Tâm | 72×72 | Phản hồi đáp án chính xác |
| `dauSai` | mau, huyHieu | Tâm | 72×72 | Phản hồi đáp án chưa đúng |
| `hopQua` | mo (0..1\|boolean), mau, mauNo | Tâm | 96×92 | Mở quà bí mật hoặc phần thưởng |
| `ngoiSao` | mau, lapLanh | Tâm | 74×74 | Khen thưởng, đánh dấu đáp án nổi bật |
| `phaoGiay` | tienDo (0..1), soManh, seed | Tâm | 240×200 | Chúc mừng học sinh trả lời đúng |
| `bongDen` | sang (true\|false) | Tâm | 96×112 | Khoảnh khắc nảy ra ý tưởng mới |
| `cup` | mau, nhan | Tâm | 96×90 | Trao thưởng đội chiến thắng |
| `loa` | mau, phat (true\|false) | Tâm | 110×80 | Thông báo, câu đố có âm thanh |
| `muiTen` | huong ('phai'\|'trai'\|'len'\|'xuong'), dai, mau, nhan, dong | Tâm | 110×56 | Chỉ dẫn hướng chú ý tới chi tiết trên màn hình |
| `bangTenBai` | tieuDe, mon, rong, mau | Tâm | 504×104 | Bảng tiêu đề mở đầu tiết học |
| `bangDiem` | tenA, diemA, tenB, diemB, mauA, mauB | Tâm | 320×118 | So điểm hai đội chơi khởi động |
| `bangLop` | tieuDe, noiDung, dong, rong, cao, coChu | Tâm | 452×244 | Bảng xanh lớp học tự viết & xuống dòng chữ |

### C. Toán (32 item)
| tên | tham số | điểm đặt | kích thước | dùng khi nào |
| --- | --- | --- | --- | --- |
| `chuSo` | kyTu ('0'..'9','+','−','×','÷','=','<','>','?'), mau, mauNen, the | Tâm | 64×72 | Hiển thị chữ số và dấu phép tính rời |
| `thePhepTinh` | a, dau, b, ketQua, hienKetQua, anSo, rong, mauNen | Tâm | 360×88 | Thẻ phép tính (vd: 5 − 2 = ?) có thể hiện đáp án |
| `soSanh` | trai, phai, dau ('auto'\|'<'\|'>'\|'='\|'?') | Tâm | 248×88 | So sánh hai số tự chọn dấu chính xác |
| `queTinh` | boChuc (0..5), donVi (0..9), mau | Tâm | 150×120 | Que tính lẻ và bó chục (đúng 10 que/bó) |
| `khoiSo` | tram (0..2), chuc (0..9), donVi (0..9), mau | Tâm | 210×120 | Khối trăm (10×10), chục (10), đơn vị (1) |
| `nhomDem` | loai ('tao'\|'keo'\|'ca'\|'hoa'\|'bong'\|'banh'), tong (0..20), gachBot, cot, khung, mau | Tâm | 380×96 | Nhóm đồ vật để đếm và gạch bớt khi làm phép trừ |
| `tao` | mau, cuong, la, gachBot | Tâm | 68×74 | Đếm đồ vật, phép cộng/trừ (gạch bớt) |
| `keo` | mau, gachBot | Tâm | 88×42 | Đồ vật đếm bài toán kẹo |
| `ca` | mau, gachBot | Tâm | 80×56 | Đồ vật đếm bài toán cá |
| `hoa` | mau, mauNhuy, cuong, gachBot | Tâm | 60×74 | Đồ vật đếm bài toán hoa |
| `bong` | mau, mauPhu, gachBot | Tâm | 64×64 | Đồ vật đếm bài toán quả bóng |
| `banh` | mau, mauDe, gachBot | Tâm | 60×70 | Đồ vật đếm bài toán bánh ngọt |
| `dongHo` | gio, phut, giay, chayGiay, mauVien, mauMat, matSo ('dayDu'\|true\|false) | Tâm | 152×152 | Dạy xem giờ, đồng hồ kim chính xác |
| `hinhPhang` | loai ('tron'\|'vuong'\|'chuNhat'\|'tamGiac'\|'binhHanh'\|'thoi'\|'thang'), mau, nhan | Tâm | 100×84 | Dạy nhận biết các hình phẳng tiểu học |
| `hinhKhoi` | loai ('lapPhuong'\|'hopChuNhat'\|'tru'\|'cau'\|'non'), mau, netDut | Tâm | 96×92 | Dạy hình khối không gian (không gradient) |
| `thuocKe` | dai (4..15 cm), mau | Tâm | 228×42 | Đo độ dài chính xác theo đơn vị cm |
| `eke` | mau | Tâm | 108×92 | Kiểm tra góc vuông 90° |
| `thuocDoGoc` | goc (0..180), mau | Tâm | 148×98 | Đo và minh họa góc theo độ |
| `comPa` | mo (0.14..0.78) | Tâm | 110×118 | Minh họa dụng cụ vẽ đường tròn |
| `canThangBang` | trai, phai, nhanTrai, nhanPhai | Tâm | 208×110 | So sánh khối lượng (bằng nhau thì nằm ngang) |
| `canDongHo` | giaTri, toiDa, mau | Tâm | 104×120 | Đọc số đo khối lượng trên mặt đồng hồ |
| `chaiNuoc` | muc (0..1), mauNuoc, nhan | Tâm | 52×118 | Minh họa dung tích, đo mực nước |
| `phanSoTron` | tu, mau, mauTo, hienSo | Tâm | 96×120 | Minh họa phân số trên hình tròn (đúng tu/mau) |
| `phanSoBang` | tu, mau, rong, mauTo, hienSo | Tâm | 220×74 | Minh họa phân số trên băng giấy (đúng tu/mau) |
| `tiaSo` | tu, den, rong, buocNhay ([{tu,den,nhan,mau}]) | Tâm | 400×92 | Tia số có cung bước nhảy cộng/trừ |
| `banTinh` | hang ([3,5,2]) | Tâm | 196×114 | Bàn tính 10 hạt/hàng đúng số hạt gạt trái |
| `mayTinh` | manHinh, mau | Tâm | 96×128 | Máy tính cầm tay hiển thị biểu thức/kết quả |
| `xucXac` | so (1..6), mauNen, mauCham | Tâm | 68×68 | Xúc xắc chuẩn bố cục chấm 1..6 |
| `tien` | menhGia, mau | Tâm | 128×64 | Tiền Việt minh họa bài toán mua bán |
| `toLich` | ngay, thang, nam, thu | Tâm | 96×122 | Tờ lịch treo tường dạy ngày tháng năm |
| `bieuDoCot` | tieuDe, duLieu ([{nhan,giaTri,mau}]), toiDa, rong | Tâm | 260×152 | Biểu đồ cột chính xác tỉ lệ số liệu |
| `gioTao` | soTao (0..5), anTao ([]), lop ('all'\|'sau'\|'truoc'), mau | Chạm mặt đặt (đáy giỏ) | 120×90 | Giỏ mây đựng táo tách lớp sau/trước và điểm bám tay cầm |

### D. Công nghệ (28 item)
| tên | tham số | điểm đặt | kích thước | dùng khi nào |
| --- | --- | --- | --- | --- |
| `butChi` | mau | Tâm | 126×22 | Dụng cụ học tập, thủ công |
| `keoCat` | mo (0.05..0.5), mau | Tâm | 110×58 | Cắt giấy thủ công (khác với keo = viên kẹo) |
| `hoDan` | mau, mauNap | Tâm | 50×102 | Dán giấy thủ công |
| `giayMau` | (không có) | Tâm | 88×86 | Vật liệu thủ công cắt dán |
| `denHoc` | bat (true\|false), mau | Tâm | 96×112 | Đồ dùng học tập & tiết kiệm điện |
| `quatDien` | quay (true\|false), mau | Tâm | 92×120 | Thiết bị điện gia dụng |
| `mayThuThanh` | mau, phat | Tâm | 108×98 | Nhận biết máy thu thanh (radio) |
| `mayThuHinh` | noiDung, veManHinh, mau, mauMan | Tâm | 128×96 | Nhận biết máy thu hình (TV), đổi được màn hình |
| `tuLanh` | mo (0..1\|boolean), mau | Tâm | 72×118 | Đồ gia dụng bảo quản thực phẩm, mở cửa được |
| `noiComDien` | nau (true\|false), mau, mauNap | Tâm | 108×96 | Thiết bị nấu ăn trong gia đình |
| `mayGiat` | chay (true\|false), mau | Tâm | 88×114 | Thiết bị gia dụng lồng giặt quay |
| `phichCam` | cam (true\|false) | Tâm | 126×70 | Minh họa an toàn điện cắm/rút phích |
| `pin` | mau, nhan | Tâm | 100×46 | Nguồn điện một chiều (cực +, −) |
| `machDien` | dong (true\|false) | Tâm | 180×110 | Mạch điện đơn giản (bóng sáng khi đóng công tắc) |
| `banhRang` | soRang (6..12), quay (true\|false), chieu (1\|-1), mau | Tâm | 90×90 | Truyền động cơ khí, bánh răng quay |
| `tuaVit` | mau | Tâm | 120×28 | Dụng cụ vặn ốc vít |
| `coLe` | mau | Tâm | 118×36 | Dụng cụ siết bu-lông, lắp ghép |
| `thanhLapGhep` | soLo (3..7), mau | Tâm | 130×28 | Thanh đục lỗ bộ lắp ghép kỹ thuật |
| `xeDoChoi` | chay (true\|false), mau | Tâm | 112×76 | Sản phẩm lắp ghép mô hình xe |
| `tuaBinGio` | quay (true\|false) | Tâm | 108×132 | Năng lượng gió sạch, tái tạo |
| `pinMatTroi` | (không có) | Tâm | 120×92 | Năng lượng mặt trời sạch |
| `chongChong` | quay (true\|false) | Tâm | 76×112 | Đồ chơi chong chóng thủ công |
| `dieu` | mau, mauPhu | Tâm | 80×128 | Đồ chơi con diều dân gian |
| `denOngSao` | (không có) | Tâm | 86×128 | Đèn ông sao thủ công Trung thu |
| `chauCay` | muc (0..1), mauHoa | Tâm | 70×132 | Minh họa quá trình lớn lên của cây |
| `binhTuoi` | tuoi (true\|false), mau | Tâm | 110×76 | Chăm sóc cây trồng |
| `denGiaoThong` | den ('do'\|'vang'\|'xanh'), nguoiDiBo (true\|false) | Tâm | 96×140 | An toàn giao thông (người đi bộ chỉ xanh khi xe đỏ) |
| `bienBao` | loai ('camNguocChieu'\|'nguoiDiBo'\|'camXeDap'\|'denTinHieu'\|'nguyHiemDien') | Tâm | 86×136 | Biển báo giao thông & cảnh báo điện |

### E. Tin học (27 item)
| tên | tham số | điểm đặt | kích thước | dùng khi nào |
| --- | --- | --- | --- | --- |
| `mayTinhBan` | noiDung, veManHinh, mauMan, nhanChuot | Tâm | 178×118 | Bộ máy tính để bàn trọn bộ |
| `manHinh` | noiDung, veManHinh, mauMan, mauChu | Tâm | 126×102 | Màn hình máy tính (đổi được nội dung) |
| `thanMay` | mau | Tâm | 58×114 | Thân máy tính (CPU case) |
| `banPhim` | mau | Tâm | 138×46 | Bàn phím máy tính |
| `chuotMayTinh` | nhan ('khong'\|'trai'\|'phai') | Tâm | 56×84 | Chuột máy tính (nhấn sáng nút trái/phải) |
| `laptop` | noiDung, veManHinh, mauMan | Tâm | 152×92 | Máy tính xách tay (đổi được màn hình) |
| `mayTinhBang` | noiDung, veManHinh, mauMan | Tâm | 98×126 | Máy tính bảng (tablet) |
| `dienThoai` | noiDung, veManHinh, mauMan | Tâm | 62×114 | Điện thoại thông minh |
| `loaMayTinh` | phat (true\|false), mau | Tâm | 98×82 | Loa máy tính (khác loa cầm tay) |
| `taiNghe` | mau | Tâm | 96×86 | Tai nghe chụp tai |
| `mayIn` | in (true\|false), mau | Tâm | 114×104 | Máy in (tờ giấy trượt ra khi đang in) |
| `usb` | mau, nhan | Tâm | 98×40 | Thiết bị lưu trữ dữ liệu USB |
| `boPhatWifi` | mau, phat | Tâm | 108×92 | Bộ phát Wi-Fi trong lớp học/nhà |
| `songWifi` | muc (0..3), mau | Tâm | 96×74 | Biểu tượng cường độ sóng Wi-Fi |
| `thuMuc` | mo (true\|false), nhan, mau | Tâm | 96×68 | Dạy sắp xếp thư mục máy tính |
| `tepTin` | loai ('vanBan'\|'anh'\|'amThanh'\|'phim'), ten | Tâm | 72×92 | Phân loại tệp văn bản, ảnh, âm thanh, phim |
| `cuaSoTrinhDuyet` | url, noiDung, veManHinh, rong, cao | Tâm | 220×146 | Giao diện trình duyệt web |
| `thanhTimKiem` | tuKhoa, tocDo, hienHet, rong | Tâm | 240×46 | Thanh tìm kiếm gõ chữ dần theo t |
| `conTroChuot` | nhan (true\|false) | Tâm | 46×62 | Con trỏ chuột kèm vòng nhấp |
| `thuDienTu` | moi (true\|false) | Tâm | 118×74 | Gửi/nhận thư điện tử (email) |
| `oKhoa` | mo (true\|false) | Tâm | 68×88 | An toàn thông tin & bảo mật |
| `oMatKhau` | che (true\|false), noiDung, rong | Tâm | 210×48 | Bảo vệ mật khẩu cá nhân |
| `thanhTienTrinh` | tienDo (0..1), mau, rong | Tâm | 240×34 | Tiến trình tải/cài đặt phần mềm |
| `khoiLenh` | loai ('suKien'\|'chuyenDong'\|'dieuKhien'\|'hienThi'), nhan, rong | Tâm | 180×48 | Khối lệnh lập trình trực quan |
| `chuongTrinhKhoi` | khoi ([{loai,nhan}]), rong | Tâm | 190×132 | Chương trình xếp nhiều khối lệnh nối nhau |
| `trangTrinhChieu` | tieuDe, noiDung, veManHinh, mau | Tâm | 214×128 | Trang trình chiếu (slide) bài học |
| `hsNgoiMay` | gioiTinh ('nam'\|'nu'), noiDung, bieuCam, kinh | Chạm đất (chân) | 184×172 | Minh họa tư thế ngồi máy tính đúng cách |

### F. Bối cảnh (15 item)
| tên | tham số | điểm đặt | kích thước | dùng khi nào |
| --- | --- | --- | --- | --- |
| `lopHoc` | thoiGian ('ngay'\|'hoangHon'\|'toi'), mua, tieuDeBang, banGhe, lop ('all'\|'far'\|'mid'\|'main'\|'front'), scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Bối cảnh lớp học tiểu học mở đầu tiết học |
| `phongMayTinh` | thoiGian, mua, tieuDeBang, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Bối cảnh phòng máy tính môn Tin học |
| `gocCongNghe` | thoiGian, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Bối cảnh góc thực hành môn Công nghệ |
| `sanTruong` | thoiGian, mua, tieuDe, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Sân trường ngoài trời (hỗ trợ trời mưa) |
| `trongNha` | thoiGian, mua, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Phòng khách ấm cúng trong gia đình |
| `duongPho` | thoiGian, mua, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Đường phố có vạch kẻ sang đường (hỗ trợ mưa) |
| `langQue` | thoiGian, mua, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Làng quê Việt Nam có đồng lúa & mái ngói |
| `vuTru` | thoiGian, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Không gian vũ trụ, hành tinh & sao lấp lánh |
| `phongHocOnha` | thoiGian, mua, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Góc học tập ấm cúng trong phòng học sinh |
| `thuVien` | thoiGian, mua, tieuDe, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Thư viện trường học nhiều kệ sách |
| `choNho` | thoiGian, mua, tieuDe, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Cửa hàng nhỏ dạy Toán tiền & mua bán |
| `congVien` | thoiGian, mua, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Công viên xanh, ghế gỗ, hoa cỏ |
| `ngaTu` | thoiGian, mua, den ('do'\|'vang'\|'xanh'), lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Ngã tư có đèn giao thông đúng luật & vạch qua đường |
| `bepGiaDinh` | thoiGian, mua, lop, scroll | Tâm (phủ 1200×675, dư ±340px) | 1880×675 | Nhà bếp gia đình (tủ lạnh, nồi cơm điện) |
| `banHoc` | lop ('all'\|'sau'\|'truoc'), rong, cao, mauMat, mauChan | Chạm đất (tâm chân bàn) | 220×86 | Bàn học tách lớp sau/trước để kẹp nhân vật và đồ vật |
