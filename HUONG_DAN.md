# 🐼 NinLingo — Ứng Dụng Học Tiếng Trung Hằng Ngày (HSK 1 → HSK 4)

Ứng dụng web & PWA học tiếng Trung hằng ngày, tích hợp **3.181 từ vựng HSK 3.0 chuẩn quốc tế (Cấp 1–4)**, **518 từ lớp học HSK 1–2**, **300 mẫu câu giao tiếp thực chiến (30 ngày × 10 câu/ngày)**, **105 điểm ngữ pháp HSK 1–3**, **94 bộ thủ**, **10 truyện đọc**, **6 trò chơi**, **Shadowing Studio**, **Từ điển Pinyin**, **129 MP3 Khẩu ngữ I**, cùng **Đăng nhập Google + Nhiều hồ sơ người học** đồng bộ trực tiếp lên **GitHub Database riêng tư (`ninlingo-db`)**.

## 1. Đưa web NinLingo lên mạng + tạo Database trên GitHub (1 chạm)
1. Bấm đúp tệp **`Dang_Web_GitHub.bat`** (hoặc chạy `powershell -ExecutionPolicy Bypass -File deploy_github.ps1`).
2. Trình duyệt mở trang đăng nhập GitHub → xác nhận 1 lần là xong.
3. Kịch bản sẽ tự động:
   - Tạo repo công khai **`<github-của-anh>/ninlingo`** và phát hành web trực tuyến tại **`https://<github-của-anh>.github.io/ninlingo/`** (GitHub Actions tự build).
   - Tạo repo **riêng tư (Private)** **`<github-của-anh>/ninlingo-db`** làm cơ sở dữ liệu lưu tài khoản Google, danh sách nhiều người học và toàn bộ tiến độ (`db/accounts_store.json`).
4. Sau khi mở web NinLingo, vào mục **Tài khoản & GitHub DB (`#tai-khoan`)** → dán Fine-grained Token (chỉ cấp quyền `Contents: Read & Write` cho duy nhất repo `ninlingo-db`) → bấm **Kết nối GitHub Database**. Từ đó về sau mọi thiết bị (máy tính, iPhone, Android) tự động đồng bộ 2 chiều.

## 2. Chạy cục bộ trên Windows (phát 129 MP3 trực tiếp từ máy)
- Bấm đúp tệp **`Mo_App.bat`** (hoặc `python run_app.py --open`) → mở tại `http://127.0.0.1:8765/`.

## 3. Cài thành App trên điện thoại (PWA)
- Mở `https://<github-của-anh>.github.io/ninlingo/` bằng Safari (iOS) hoặc Chrome (Android) → chọn **Thêm vào màn hình chính (Add to Home Screen)**. Ứng dụng chạy mượt cả khi mất mạng và tự đồng bộ lại GitHub DB khi có mạng.
