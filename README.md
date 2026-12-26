# 🐼 NinLingo — Ứng Dụng Học Tiếng Trung Hằng Ngày (HSK 1–4)

Ứng dụng web & PWA học tiếng Trung toàn diện mỗi ngày, lưu trữ cơ sở dữ liệu người dùng ngay trên **GitHub Private Repository** của riêng bạn (`ninlingo-db`).

## Tính năng nổi bật
- **💬 Mẫu câu hằng ngày (30 ngày × 10 câu = 300 mẫu câu):** Chào hỏi, đời sống, du lịch, mua sắm, công sở & dự án. Hỗ trợ Nghe lặp liên tục (Auto-Loop), Flashcard, Nghe chép và Kiểm tra.
- **🎙️ Shadowing Studio:** Pinyin tô màu 4 thanh điệu, Tự động nhại (Auto-Shadowing rảnh tay), ghi âm kèm sóng âm & nhận diện giọng `zh-CN`, nút So sánh A/B (Mẫu → Bạn).
- **🎧 Luyện nghe chép chính tả (Dictation):** Gõ Pinyin không dấu hoặc chữ Hán, chấm từng âm tiết, tự động lưu câu sai.
- **🔤 Từ điển Pinyin (3.222 từ HSK 1–4):** Tra theo Pinyin không dấu (`xuexi`), Pinyin số thanh (`ma3`, `shi4`), duyệt bảng chữ cái A–Z, lọc 4 thanh điệu và so sánh nhóm từ đồng âm.
- **🃏 Từ vựng SRS & Bộ thẻ HSK 3.0 (3.181 từ Cấp 1–4 + 518 từ lớp học):** Lặp lại ngắt quãng kèm Hán Việt, bộ thủ và sổ tay cá nhân.
- **📘 105 điểm Ngữ pháp HSK 1–3 · ✍️ Dịch câu & Tập viết chữ Hán (田字格) · 📝 Thi thử HSK 1–3 · 📖 10 Truyện đọc chạm từ tra nhanh · 🎮 6 Trò chơi tiếng Trung · 📻 129 MP3 Khẩu ngữ I.**
- **👤 1 Tài khoản Google → Nhiều Hồ sơ Người học:** Mỗi người học có lộ trình riêng (4 mẫu lộ trình) và tiến trình tách biệt 100%, đồng bộ đa thiết bị qua **GitHub Database (`ninlingo-db`)**.
- **📱 Cài như App điện thoại (PWA):** Mở link web trên iPhone/Android → chọn *Thêm vào màn hình chính*, dùng mượt cả khi mất mạng.

## Kiến trúc 2 kho lưu trữ trên GitHub
1. **Web App (Public):** `https://<username>.github.io/ninlingo/` — mã nguồn tĩnh + kho từ vựng/giáo trình mở.
2. **Database riêng tư (Private):** `<username>/ninlingo-db` → lưu `db/accounts_store.json` (tài khoản Google, hồ sơ người học & tiến trình học), đồng bộ an toàn qua Fine-grained Personal Access Token lưu cục bộ trên từng thiết bị.

## Chạy cục bộ trên Windows (phát MP3 trực tiếp từ máy)
Bấm đúp tệp `Mo_App.bat` (hoặc chạy `python run_app.py --open`).
