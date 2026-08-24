# Xuất hóa đơn bán lẻ

Webapp tạo, lưu và xuất hóa đơn bán lẻ cho nhiều đối tác. Admin quản lý tài khoản, hạn mức xuất hóa đơn và thông tin thương hiệu; mỗi đối tác chỉ truy cập được dữ liệu của mình.

## Chức năng chính

- Đăng nhập bằng ID và mật khẩu do Admin cấp.
- Tạo tài khoản đối tác, khóa tài khoản và đặt lại mật khẩu.
- Cấu hình logo, địa chỉ, chữ ký và thông tin thanh toán theo đối tác.
- Tạo hóa đơn, lưu lịch sử, xuất PDF, ảnh hoặc in.
- Quản lý hạn mức xuất hóa đơn.

## Nền tảng

- Firebase Authentication quản lý ID và mật khẩu đăng nhập.
- Cloud Firestore lưu tài khoản, cấu hình, quota và hóa đơn.
- Cloud Storage lưu logo, chữ ký và mã QR.
- Firebase App Hosting chạy ứng dụng Next.js.

## Chạy trên máy local bằng Firebase Emulator

```bash
npm install
npm run firebase:emulators
```

Mở một cửa sổ lệnh thứ hai rồi chạy:

```bash
copy .env.example .env.local
npm run dev
```

Mở `http://localhost:3000`. Ở lần chạy đầu tiên, ứng dụng yêu cầu mã khởi tạo, ID và mật khẩu Admin. Khi chạy local bằng Emulator, mã khởi tạo có thể để trống.

## Kiểm tra bản dựng

```bash
npm run build
npm run lint
```

Toàn bộ tên doanh nghiệp, địa chỉ, số điện thoại, mã số thuế và thông tin thanh toán có sẵn trong repository đều là dữ liệu minh họa.
