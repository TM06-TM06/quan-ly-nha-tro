// Khởi tạo Firebase (Auth + Firestore có lưu offline) — D-02, FR-SYS-05, NFR-05.
// Nạp SDK từ CDN chỉ khi đã có FIREBASE_CONFIG, để app vẫn mở được khi chưa cấu hình.
import { FIREBASE_CONFIG, LIBS } from '../config.js';

const CDN = `https://www.gstatic.com/firebasejs/${LIBS.firebase}`;
let cache = null;

export function isConfigured() {
  return !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
}

/** Trả về { app, auth, db, fb } với fb là các hàm SDK đã nạp. */
export async function getFirebase() {
  if (cache) return cache;
  if (!isConfigured()) throw new Error('NOT_CONFIGURED');
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${CDN}/firebase-app.js`),
    import(`${CDN}/firebase-auth.js`),
    import(`${CDN}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(FIREBASE_CONFIG);
  const auth = authMod.getAuth(app);
  await authMod.setPersistence(auth, authMod.browserLocalPersistence);
  const db = fsMod.initializeFirestore(app, {
    localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() }),
  });
  cache = { app, auth, db, fb: { ...appMod, ...authMod, ...fsMod } };
  return cache;
}

/** App Firebase phụ để Admin tạo tài khoản mới mà không bị đăng xuất — sheet 04 mục A. */
export async function getSecondaryAuth() {
  const { fb } = await getFirebase();
  const existing = fb.getApps().find(a => a.name === 'secondary');
  const app2 = existing || fb.initializeApp(FIREBASE_CONFIG, 'secondary');
  return fb.getAuth(app2);
}
