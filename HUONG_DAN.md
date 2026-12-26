# BaoLingo Studio — Ứng dụng học tiếng Trung hằng ngày (HSK 1 → HSK 4)

Ứng dụng web học tiếng Trung hằng ngày thiết kế theo phong cách **Baolingo**, tích hợp **3.181 từ vựng HSK 3.0 chuẩn quốc tế (Cấp 1–4)** (dữ liệu mở MIT `complete-hsk-vocabulary` kết hợp từ điển Hán–Việt mở `xue-hanzi`), **300 mẫu câu giao tiếp thực chiến (30 ngày × 10 câu/ngày)**, **105 điểm ngữ pháp HSK 1–3**, cùng trọn bộ dữ liệu lớp học của anh (23 bài New HSK1–HSK2, 518 từ vựng, 129 track MP3 giáo trình *Phát triển Hán ngữ Sơ cấp khẩu ngữ I*, 94 bộ thủ và 10 truyện đọc).

## Cách mở nhanh hằng ngày
1. **Cách nhanh nhất (Windows):** Bấm đúp tệp **`Mo_App.bat`** trong thư mục `App/` — máy chủ cục bộ sẽ tự chạy tại `http://127.0.0.1:8765/` và tự mở trình duyệt, đồng thời phát trực tiếp toàn bộ 129 tệp MP3 trên máy không cần mở Google Drive.
2. **Dòng lệnh:** `python run_app.py --open`

## Các kỹ năng chính trong ứng dụng
- **Hôm nay (`#home`):** Mục tiêu XP hằng ngày, chuỗi ngày liên tiếp (Streak), lộ trình 4 bước tự động tích xanh trong ngày, biểu đồ 7 ngày và kho lỗi sai cần ôn.
- **Mẫu câu 10 câu/ngày (`#mau-cau`):** 30 chủ đề thực chiến × 10 câu/ngày (300 mẫu câu từ chào hỏi, ăn uống, mua sắm đến họp dự án/kỹ thuật), có chế độ nghe lặp liên tục (Auto-Loop), Flashcard 10 câu, Nghe chép 10 câu và Kiểm tra 10 câu.
- **Lộ trình 23 bài (`#lo-trinh`):** Từ vựng, Ngữ pháp, Hội thoại (chạm từ để tra nhanh), Nghe MP3 theo bài, Kiểm tra bài (≥ 80% tự đánh dấu hoàn thành).
- **Nhập môn — Pinyin & Thanh điệu (`#pinyin`) + Bộ thủ (`#bo-thu`):** Bảng âm thanh 4 thanh điệu + 21 thanh mẫu + 36 vận mẫu, bài luyện nghe phân biệt thanh điệu, 94 bộ thủ kèm Flashcard và liên kết từ HSK1–2.
- **Luyện nghe — Nghe chép chính tả (`#luyen-nghe`):** Nghe câu mẫu rồi gõ Pinyin (không cần dấu) hoặc chữ Hán, chấm từng âm tiết, tự lưu câu sai vào Kho lỗi sai.
- **Luyện phát âm — Shadowing (`#luyen-noi`):** Nghe mẫu, bấm micro thu âm kèm sóng âm trực tiếp + nhận diện giọng `zh-CN`, nghe lại giọng mình so với giọng mẫu.
- **Từ vựng SRS & Bộ thẻ của tôi (`#tu-vung`):** Flashcard lặp lại ngắt quãng (phím tắt `Space`, `1–4`, `R`), tự thêm từ cá nhân, dán hàng loạt từ Excel và xuất tệp JSON sao lưu tiến độ.
- **Ngữ pháp HSK (`#ngu-phap`):** 85 điểm ngữ pháp lọc theo cấp độ và trạng thái nắm vững.
- **Viết & Dịch (`#viet-dich`):** Dịch câu Việt → Trung (gõ hoặc ghép khối từ) + bảng **ô chữ điền (田字格)** tập viết chữ Hán bằng chuột/cảm ứng.
- **Luyện thi thử HSK 1–2 (`#luyen-thi`):** Đề bấm giờ 3 phần Nghe – Đọc – Viết/Ngữ pháp, xem đáp án chi tiết và lưu lịch sử điểm.
- **Truyện đọc phân cấp (`#truyen`):** 10 truyện HSK 1–2 có âm thanh, ẩn/hiện Pinyin, chạm bất kỳ từ nào để tra nghĩa & lưu SRS.
- **Trò chơi (`#tro-choi`):** 6 trò chơi theo phong cách Baolingo — Luyện Gõ (Word Shooter), Mưa Từ Vựng (nhìn nghĩa nhớ từ), Ong Chính Tả (nghe & gõ Pinyin), Đoán Từ (Pinyin Wordle 6 lượt), Đấu Trường 60s và Nối Từ Thần Tốc.
- **Nghe thụ động MP3 (`#nghe-mp3`):** 129 track MP3 phát liên tiếp kèm thanh phát cố định, chỉnh tốc độ 0.75x–1.25x và hẹn giờ tắt.
- **Tra từ điển nhanh (`Ctrl + K`):** Tìm tức thì 518+ từ theo chữ Hán, Pinyin không dấu, nghĩa Việt hoặc âm Hán Việt ở bất kỳ màn hình nào.

## Cấu trúc thư mục
```
App/
  index.html, style.css      Giao diện BaoLingo Studio (Sáng/Tối, Desktop & Mobile)
  run_app.py, Mo_App.bat     Máy chủ cục bộ có streaming MP3 trực tiếp
  js/
    app.js                   Điều phối route, thanh bên, HUD và tải dữ liệu
    state.js                 Trạng thái, SRS, XP hằng ngày, tương thích dữ liệu v1
    speech.js                Giọng đọc zh-CN, âm thanh phản hồi, trình phát MP3
    ui.js                    Từ điển Ctrl+K, cửa sổ tra từ nhanh, tiện ích UI
    views/                   11 module màn hình độc lập
  data/
    lessons.json, vocab.json, audio.json    Dữ liệu lớp HSK1–HSK2 (tools/build_all.py)
    radicals.json, stories.json             94 bộ thủ cốt lõi & 10 truyện phân cấp
  backup_v1/                 Bản sao lưu giao diện v1 trước khi nâng cấp
```
