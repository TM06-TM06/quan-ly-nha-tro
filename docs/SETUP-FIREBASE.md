# Cài đặt Firebase và GitHub (Bước 1 — làm 1 lần)

Gói **Spark miễn phí**, không gắn thẻ. Không bật Cloud Functions, Cloud Storage.

## A. Firebase
1. https://console.firebase.google.com → **Create a project** → tên `quan-ly-nha-tro` → tắt Google Analytics → Create.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable** (không bật Email link). Save.
3. **Authentication → Settings → User actions**: giữ bật *Email enumeration protection*.
4. **Build → Firestore Database → Create database** → vị trí `asia-southeast1` (Singapore) → **Start in production mode**.
5. **Firestore → Rules**: xóa hết, dán toàn bộ nội dung file `firestore.rules` → **Publish**.
6. **Project settings (bánh răng) → General → Your apps → biểu tượng `</>` (Web)** → tên `nha-tro-web` → không chọn Hosting → Register. Chép đoạn `firebaseConfig = { ... }`.
7. Mở `js/config.js`, thay `export const FIREBASE_CONFIG = null;` bằng `export const FIREBASE_CONFIG = { ...đoạn vừa chép... };`
8. **Authentication → Settings → Authorized domains → Add domain**: `<tên-github>.github.io`.

## B. Tạo Admin đầu tiên (chỉ làm 1 lần)
1. **Authentication → Users → Add user**: email Admin + mật khẩu = **PIN tạm 6 số** (Admin tự đổi trong app sau khi vào). Chép **User UID**.
2. **Firestore → Start collection** `users` → Document ID = **UID vừa chép** → các trường:
   - `uid` (string) = UID · `displayName` (string) = tên hiển thị · `loginName` (string) = tên đăng nhập
   - `loginEmail` (string) = email · `role` (string) = `admin` · `active` (boolean) = `true` · `groupIds` (array) = rỗng
3. Các tài khoản còn lại: Admin đăng nhập app → **Cài đặt → Quản lý người dùng → Thêm**.

## C. GitHub Pages
1. https://github.com → **New repository** → tên `quan-ly-nha-tro` → **Public** → Create.
2. **Add file → Upload files** → kéo thả **toàn bộ nội dung thư mục `app`** (giữ đúng thư mục con) → **Commit changes**.
3. **Settings → Pages → Branch: main / (root) → Save**. Sau 1–2 phút có link `https://<tên-github>.github.io/quan-ly-nha-tro/`.
4. Kiểm tra: mở `.../tests/calc.test.html` phải thấy **Đạt 25/25**.

> Tuyệt đối không tải file Excel dữ liệu khách hay ảnh CCCD lên GitHub (kho công khai).
