# Xuất hóa đơn bán lẻ

Webapp tạo, lưu và xuất hóa đơn bán lẻ cho nhiều đối tác. Admin quản lý tài khoản, hạn mức xuất hóa đơn và thông tin thương hiệu; mỗi đối tác chỉ truy cập được dữ liệu của mình.

## Chức năng chính

- Đăng nhập bằng ID và mật khẩu do Admin cấp.
- Tạo tài khoản đối tác, khóa tài khoản và đặt lại mật khẩu.
- Cấu hình logo, địa chỉ, chữ ký và thông tin thanh toán theo đối tác.
- Tạo hóa đơn, lưu lịch sử, xuất PDF, ảnh hoặc in.
- Quản lý hạn mức xuất hóa đơn.

## Chạy trên máy local

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`. Ở lần chạy đầu tiên, ứng dụng sẽ yêu cầu tự tạo ID và mật khẩu Admin.

## Kiểm tra bản dựng

```bash
npm run build
```

Toàn bộ tên doanh nghiệp, địa chỉ, số điện thoại, mã số thuế và thông tin thanh toán có sẵn trong repository đều là dữ liệu minh họa.
