/**
 * styles/giay-cat-day-hoc/items/tao-danh-muc.mjs
 * Tự sinh DANH-MUC.md trực tiếp từ item.js (Items.kit.CATALOG), shots.js (Shots), và scenes.js (Scenes).
 * Chạy: node styles/giay-cat-day-hoc/items/tao-danh-muc.mjs
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const itemJsPath = path.join(__dirname, "item.js");
const shotsJsPath = path.join(__dirname, "shots.js");
const scenesJsPath = path.join(__dirname, "scenes.js");
const outPath = path.join(__dirname, "DANH-MUC.md");

const sandbox = { console, Math, Number, String, Array, Object, Map, Set, Proxy, Reflect };
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.createContext(sandbox);

vm.runInContext(fs.readFileSync(itemJsPath, "utf8"), sandbox, { filename: "item.js" });
if (fs.existsSync(shotsJsPath)) {
  vm.runInContext(fs.readFileSync(shotsJsPath, "utf8"), sandbox, { filename: "shots.js" });
}
vm.runInContext(fs.readFileSync(scenesJsPath, "utf8"), sandbox, { filename: "scenes.js" });

const I = sandbox.Items;
const K = I.kit;
const S = sandbox.Scenes || {};

const esc = (v) => String(v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

const lines = [];
lines.push("# Danh mục Item, Góc máy & Mẫu cảnh — `giay-cat-day-hoc`");
lines.push("");
lines.push(`> Tự sinh bằng [tao-danh-muc.mjs](./tao-danh-muc.mjs). Tổng cộng: **${K.CATALOG.length} item** + **7 góc máy dựng riêng** (\`shots.js\`) + **${Object.keys(S).length} mẫu cảnh chuỗi cú máy** (\`scenes.js\`).`);
lines.push("> Hệ tọa độ: `1200×675` (`16:9`). Nạp lần lượt bằng `<script src=\".../item.js\"></script>`, `<script src=\".../shots.js\"></script>`, `<script src=\".../scenes.js\"></script>`.");
lines.push("");
lines.push("## Nền tảng dựng cảnh (Giai đoạn 2–5)");
lines.push("- `Items.begin(ctx, t, { camZoom, strokeComp })` gọi đầu mỗi khung hình. Nét viền tự bù theo `s * camZoom` để đồng đều giữa vật lớn và nhỏ.");
lines.push("- Mọi item gọi dạng `Items.<tên>(x, y, { s, rot, flip, alpha, ... })`. Gọi item không tồn tại vẽ ô `Thiếu: <tên>`, không crash.");
lines.push("- Nhân vật hỗ trợ IK mục tiêu ngoài (`lHandWorld`, `rHandWorld`, `lFootWorld`, `rFootWorld`, `lookAtWorld`, `pose`, `eyeSparkle`), `walkDist` (chân trụ khóa đất không trượt), và tách lớp `lop: 'all'|'sau'|'truoc'|'tayTrai'|'tayPhai'`.");
lines.push("- Tất cả **14 bối cảnh** (nhóm F) đều hỗ trợ `lop: 'all'|'far'|'mid'|'main'|'front'`, `scroll`, và vẽ dư `±340px` mỗi bên (`1880×675`).");
lines.push("- Helpers trong `Items.kit`: `walkCycle`, `spring`, `cubicBezier`, `eventPulse`, `cutShot`, `humanAnchors`, `getAnchor`, `withCamera`, `drawLayers`, `withScreenOverlay`, `SHOT_PALETTES`, `applyPaperGrain`.");
lines.push("");
lines.push("## Hành động, biểu cảm & hướng cơ thể (nhóm A)");
lines.push(`- **Hành động (\`hanhDong\`, ${K.ACTIONS.length}):** ${K.ACTIONS.map((a) => `\`${a}\``).join(", ")}`);
lines.push(`- **Biểu cảm (\`bieuCam\`, ${K.EXPRESSIONS.length}):** ${K.EXPRESSIONS.map((e) => `\`${e}\``).join(", ")}`);
lines.push(`- **Hướng cơ thể (\`huong\`, ${K.VIEWS.length}):** ${K.VIEWS.map((v) => `\`${v}\``).join(", ")} (kết hợp \`flip: true\` để quay trái)`);
lines.push("");
lines.push("## Góc máy dựng riêng (`Shots` trong `shots.js`)");
lines.push("| hàm | loại góc | mô tả |");
lines.push("| --- | --- | --- |");
lines.push("| `Shots.lopHoc.toan(t, opts)` | Toàn (người 28–33% H) | Lớp học lệch tâm, ghế+bàn+học sinh nghiêng 90° chuẩn, cô giáo cạnh bảng |");
lines.push("| `Shots.lopHoc.gocBang(t, opts)` | Trung (từ hông lên) | Bảng xanh vẽ cận + khay phấn/áp-phích, cô giáo chỉ `5 − 2`, bóng học sinh tiền cảnh |");
lines.push("| `Shots.lopHoc.matBan(t, opts)` | Cận đồ vật (bàn ~52% H) | Mặt bàn gỗ + 5 táo có bóng tiếp xúc + vở/bút + bàn tay nhặt táo 5 rồi 4 |");
lines.push("| `Shots.lopHoc.canMat(t, opts)` | Cận mặt (mặt ~52% H) | Bạn nam chi tiết mắt/tóc cao trên nền màu nước dịu (`suyNghi` / `eyeSparkle`) |");
lines.push("| `Shots.duongDiHoc.toan(t, opts)` | Toàn (người ~31% H) | Đường làng 4 lớp parallax bất đối xứng, mây mượt, chân khóa theo `walkDist` |");
lines.push("| `Shots.duongDiHoc.trung(t, opts)` | Trung (từ hông lên) | Hàng rào gỗ + cây bụi nhiều cao độ, cành tiền cảnh góc trên phải |");
lines.push("| `Shots.duongDiHoc.canMat(t, opts)` | Cận mặt (mặt ~52% H) | Cận mặt bạn nam nhìn theo chim, gió nhẹ lay tóc/khăn quàng |");
lines.push("");
lines.push("## Mẫu cảnh khởi động dạng chuỗi cú máy (`Scenes` trong `scenes.js`)");
lines.push("| tên | cấu trúc cú máy | tham số chính |");
lines.push("| --- | --- | --- |");
lines.push("| `Scenes.cauDo(t, cfg)` | 4 cú máy (Toàn → Trung yên → Cận mặt/mở đáp án → Toàn ăn mừng) | `boiCanh, nhanVat, mon, tieuDe, cauHoi, luaChon, dapAnDung, dungTu, moDapAn` |");
lines.push("| `Scenes.tinhHuong(t, cfg)` | 3 cú máy (Toàn → Trung B + phụ đề sạch → Toàn yên hỏi lớp) | `boiCanh, thoiGian, mua, nhanVatA, nhanVatB, thoaiA, thoaiB, cauHoi, hoiTu, minhHoa` |");
lines.push("| `Scenes.demNhanh(t, cfg)` | 4 cú máy (Toàn → Cận đồ vật yên → Cận mặt sáng mắt → Toàn chúc mừng) | `boiCanh, loai, tong, gachBot, gachTu, moDapAn, tieuDe` |");
lines.push("| `Scenes.dungSai(t, cfg)` | 3 cú máy (Toàn → Trung yên khẳng định + Đ/S → Toàn giải thích) | `boiCanh, phatBieu, dapAn, giaiThich, dungTu, moDapAn` |");
lines.push("| `Scenes.vanDong(t, cfg)` | Chuỗi luân phiên Toàn (3 nhân vật giãn ≥260px) ↔ Trung (học sinh mẫu) | `boiCanh, tieuDe, buoc, moiBuoc` |");
lines.push("");

const grouped = new Map();
for (const entry of K.CATALOG) {
  if (!grouped.has(entry.group)) grouped.set(entry.group, []);
  grouped.get(entry.group).push(entry);
}

lines.push("## Danh sách toàn bộ item");
lines.push("");
for (const [groupName, items] of grouped) {
  lines.push(`### ${groupName} (${items.length} item)`);
  lines.push("| tên | tham số | điểm đặt | kích thước | dùng khi nào |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const it of items) {
    lines.push(`| \`${esc(it.name)}\` | ${esc(it.params || "(không có)")} | ${esc(it.anchor)} | ${esc(it.size)} | ${esc(it.when)} |`);
  }
  lines.push("");
}

fs.writeFileSync(outPath, lines.join("\n"), "utf8");
console.log(`Đã sinh ${outPath} (${K.CATALOG.length} item, ${Object.keys(S).length} mẫu cảnh).`);
