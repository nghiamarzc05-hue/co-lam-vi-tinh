# ♟️ Cờ Lam Vi Tinh — Pet Auto-Chess

Game **cờ thú tự động** (auto-chess) chạy trên trình duyệt, lấy bối cảnh hành tinh **Lam Vi Tinh A2** — nơi 10 thế lực tranh nhau một ngôi vương sau khi hoà ước trăm năm sắp hết hạn, và mọi tranh chấp được phân thắng bại trên bàn cờ thay vì chiến trường.

Người chơi mua tướng từ cửa hàng ngẫu nhiên bằng vàng, sắp xếp đội hình trên bàn cờ 9×4, kích hoạt sức mạnh phe/nghề, gộp 3 tướng giống nhau để lên sao — rồi xem đội hình tự động chiến đấu qua từng vòng quái và boss.

> Dự án cá nhân phục vụ học tập và rèn luyện kỹ năng lập trình web (HTML / CSS / JavaScript thuần, không dùng framework).

---

## 🎮 Luật chơi cốt lõi

- **Cửa hàng:** tướng xuất hiện ngẫu nhiên, giá theo cấp bậc **1 / 2 / 3 / 4 vàng**. Tướng 4 vàng là chỉ huy của mỗi phe.
- **Lên sao:** 3 tướng giống nhau tự gộp thành 1 tướng sao cao hơn (tối đa 3 sao). Sao chỉ đổi **hào quang và kích thước** — không tiến hoá.
  - 2 sao: mạnh **×2,5** so với 1 sao · 3 sao: mạnh **×9** so với 1 sao (HP và công).
- **Đội hình:** tối đa **9 tướng** ra trận (bằng cấp người chơi), hàng chờ 10 ô, bàn cờ hai bên 9×4.
- **Mana:** +10 mỗi đòn đánh, +5 khi trúng đòn — đầy thanh thì tung **chiêu cuối** riêng của từng tướng.
- **Sát thương:** `ATK × 100 / (100 + giáp)`.

## 🔥 Kích hoạt phe & nghề

Mỗi tướng thuộc 1 **phe** và 1 **nghề**. Đủ số tướng cùng phe/nghề trên sân sẽ bật mốc sức mạnh — buff chỉ áp dụng cho tướng thuộc phe/nghề đó:

| Loại | Số loài | Mốc kích hoạt | Buff HP/công |
|------|---------|---------------|--------------|
| Phe lớn | 8 loài | **3 – 5 – 8** | +10% / +20% / +35% + **kích ẩn** ở mốc 8 |
| Phe mở rộng | 5 loài | **3 – 4 – 5** | +10% / +20% / +30% + **kích ẩn** ở mốc 5 |
| Nghề (10 nghề) | — | **2 – 3 – 4** | Theo từng nghề |

Đội tối đa 9 tướng nên mỗi đội hình chỉ mở được **đúng 1 kích ẩn phe** — chọn phe chủ lực là quyết định chiến thuật quan trọng nhất.

## 🌍 Các phe

**6 phe chính (Lam Vi Tinh A2):** Khoa Học · Ma Pháp · Sa Mạc · Rồng · Băng Giá · Hải Tộc
**4 phe mở rộng:** Vân Lưu (A1) · Hàn Tinh (A3) · Thiên Sứ · Hỗn Mang
*(Thiên Sứ ↔ Hỗn Mang gây ×2 sát thương lên nhau)*

**10 nghề:** Thuẫn Vệ · Đấu Tướng · Thần Xạ · Ảnh Sát · Thuật Sĩ · Hộ Pháp · Hoá Linh · Chú Sư · Phong Ấn · Cơ Tượng

Tổng cộng **68 loài tướng**, mỗi tướng có sprite, chỉ số và chiêu cuối riêng.

> 🚧 **Sắp ra mắt (Big Update):** Phe 11 — **Dị Thú tộc (Thuần Thú)**: bầy thú hoang hấp thụ năng lượng dị biến sau trăm năm đại chiến, dần sinh linh trí và lên bàn cờ tự tranh ngôi vương. 5 tướng (Chuột – Sói – Gấu – Quạ – Hổ Vương), nội tại phe "dị biến khi còn 50% HP", kích ẩn **Đại Dị Biến**.

## 👹 Vòng quái & boss

- Vòng quái nhỏ: **13 / 17 / 23 / 27** — vòng 1 rớt đồ phe đảm bảo + 1 đồ thường.
- HP boss theo vòng: **V5: 10.000 · V10: 20.000 · V15: 30.000 · V20: 40.000 · V25: 50.000 · V30: 100.000**.
- HP người chơi: **100**, thua vòng mất máu theo mốc vòng + số tướng địch còn sống (tính theo sao).

## 🏆 Hệ thống khác

- **Rank theo điểm:** 300 điểm mỗi bậc, điểm thắng/thua theo bậc rank; bậc **Người Giữ Cửa** có luật cổng riêng (không tính điểm, hạng 1–3 mới qua được Cao Thủ).
- **Chế độ chơi:** đấu đơn 1v1 · đấu 8 người · **luyện tập** tự do xếp 2 đội · giải đấu nhỏ 3 trận.
- **Trang bị:** 25 món (linh kiện + đồ ghép + đồ phe) có hiệu ứng nội tại riêng, xem được mô tả chi tiết trong game.
- **Nhiệm vụ hằng ngày & thành tựu** dài hạn, phần thưởng là vật phẩm trang trí (khung, avatar, danh hiệu).
- **Bot** có tên ngẫu nhiên kiểu game thủ Việt, avatar theo phe, huy hiệu rank quanh rank người chơi.
- Tốc độ trận ×1/×2/×4, tạm dừng, bỏ qua; xem thống kê từng tướng sau trận và MVP.
- Nhạc nền xuyên suốt, hiệu ứng âm thanh và hình ảnh chiêu cuối cho từng tướng.
- Giao diện tối ưu cho **điện thoại nằm ngang** (844×390) và máy tính.
- Toàn bộ dữ liệu (rank, lịch sử trận, cài đặt) lưu ở **localStorage** của trình duyệt.

## 🛠️ Công nghệ

- HTML5 / CSS3 / JavaScript thuần (ES6) — không framework, không thư viện ngoài.
- Toàn bộ logic game (shop, chiến đấu tự động, AI bot, tính điểm rank) viết bằng JavaScript phía client.

## 📁 Cấu trúc thư mục

```
├── index.html      # Trang chính
├── style.css       # Giao diện
├── config.js       # Cấu hình & hằng số game
├── data.js         # Dữ liệu tướng, phe, nghề, trang bị
├── game.js         # Luồng game chính (shop, vòng đấu, rank)
├── battle.js       # Hệ thống chiến đấu tự động
├── bot.js          # AI đối thủ
├── ui.js           # Điều khiển giao diện
├── assets/         # Nhạc nền, hình ảnh
├── items/          # Icon trang bị
└── sprites/        # Sprite tướng
```

## ▶️ Cách chạy

Mở trực tiếp file `index.html` bằng trình duyệt, hoặc chạy qua một máy chủ tĩnh bất kỳ:

```bash
npx serve .
```

## 👤 Tác giả

**Tran Le Hieu Nghia (ギア)** — sinh viên ngành Web/App tại Nhật Bản.
Portfolio: https://nghiamarzc05-hue.github.io/portfolio/
