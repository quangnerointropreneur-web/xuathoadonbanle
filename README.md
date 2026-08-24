# Xuất hóa đơn bán lẻ

Webapp tạo, lưu và xuất hóa đơn bán lẻ cho nhiều đối tác. Admin quản lý tài khoản, hạn mức và thông tin hiển thị trên hóa đơn; mỗi đối tác chỉ truy cập được dữ liệu của mình.

## Cách hệ thống hoạt động

- Mã nguồn lưu trên GitHub.
- Website tĩnh được xuất bản bằng GitHub Pages.
- Firebase Authentication quản lý đăng nhập bằng ID và mật khẩu do Admin cấp.
- Cloud Firestore gói miễn phí lưu tài khoản, cấu hình, quota, hóa đơn và ảnh dung lượng nhỏ.
- Không sử dụng tài khoản ChatGPT và không cần dịch vụ máy chủ riêng.

## Chạy trên máy local

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`. Mặc định bản local kết nối cùng dự án Firebase thật. Muốn thử hoàn toàn tách biệt, đổi `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` trong `.env.local` rồi chạy `npm run firebase:emulators`.

## Kiểm tra và xuất bản

```bash
npm run lint
npm run build
```

Mỗi lần đẩy nhánh `main`, GitHub Actions tự build và cập nhật GitHub Pages tại:

`https://quangnerointropreneur-web.github.io/xuathoadonbanle/`

Toàn bộ tên doanh nghiệp, địa chỉ, số điện thoại, mã số thuế và thông tin thanh toán có sẵn trong repository đều là dữ liệu minh họa.
