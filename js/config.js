// Cấu hình app — sheet 04 mục B.
// Cấu hình Firebase web là thông tin công khai theo thiết kế (không phải mật khẩu).
// KHÔNG BAO GIỜ đưa mật khẩu, PIN hay khóa bí mật vào file này.

export const APP_VERSION = '1.0.0';

export const APP_NAME_DEFAULT = 'Quản Lý Nhà Trọ'; // Q-12

// Dán đoạn firebaseConfig lấy từ Firebase console (Project settings → Your apps → Web app) vào đây.
// Để null thì app hiện màn hình "Chưa kết nối máy chủ".
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDFgRzMszyeqyx1NJFRX9j4dnvs4byXGus",
  authDomain: "quan-ly-nha-tro-469c8.firebaseapp.com",
  projectId: "quan-ly-nha-tro-469c8",
  storageBucket: "quan-ly-nha-tro-469c8.firebasestorage.app",
  messagingSenderId: "525419636928",
  appId: "1:525419636928:web:5146a0b35c84835524a525"
};

// Phiên bản thư viện (CDN, ghim phiên bản) — sheet 04 mục A.
export const LIBS = {
  firebase: '13.4.0',
};

// Đuôi email ẩn cho tài khoản đăng nhập bằng tên (User, Chủ nhà – chỉ xem). Admin dùng email thật (Q-26).
export const HIDDEN_EMAIL_DOMAIN = 'nhatro.local';

// Khóa trên máy sau 5 lần sai PIN trong 5 phút — FR-AUTH-01, NFR-06.
export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MINUTES = 5;
