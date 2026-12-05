// Đăng nhập, khóa tài khoản, đổi PIN — FR-AUTH-01…07, D-16, NFR-06.
import { HIDDEN_EMAIL_DOMAIN, PIN_MAX_FAILS, PIN_LOCK_MINUTES } from '../config.js';
import { getFirebase, getSecondaryAuth } from './firebase.js';

const DEVICE_USERS_KEY = 'qlnt.deviceUsers';
const FAIL_KEY = 'qlnt.pinFails.';

export const ROLES = { admin: 'Admin', user: 'User', viewer: 'Chủ nhà – chỉ xem' };

/** Tên đăng nhập → email đăng nhập. Admin nhập email thật (Q-26); người khác nhập tên. */
export function toLoginEmail(input) {
  const s = String(input || '').trim().toLowerCase();
  return s.includes('@') ? s : `${s}@${HIDDEN_EMAIL_DOMAIN}`;
}
export const isHiddenEmail = email => String(email).endsWith('@' + HIDDEN_EMAIL_DOMAIN);

/** PIN hợp lệ: đúng 6 chữ số, không quá dễ đoán — FR-AUTH-06. */
export function pinProblem(pin) {
  if (!/^\d{6}$/.test(pin)) return 'PIN phải gồm đúng 6 chữ số.';
  if (/^(\d)\1{5}$/.test(pin)) return 'PIN không được là 6 số giống nhau.';
  if ('0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'PIN không được là dãy số liên tiếp.';
  return null;
}

// ---- Danh sách người đã đăng nhập trên máy này (thẻ tên ở màn hình đăng nhập) ----
export function deviceUsers() {
  try { return JSON.parse(localStorage.getItem(DEVICE_USERS_KEY)) || []; } catch { return []; }
}
function rememberDeviceUser(profile) {
  const list = deviceUsers().filter(u => u.loginEmail !== profile.loginEmail);
  list.unshift({ loginEmail: profile.loginEmail, displayName: profile.displayName, role: profile.role });
  localStorage.setItem(DEVICE_USERS_KEY, JSON.stringify(list.slice(0, 8)));
}
export function forgetDeviceUser(loginEmail) {
  localStorage.setItem(DEVICE_USERS_KEY, JSON.stringify(deviceUsers().filter(u => u.loginEmail !== loginEmail)));
}

// ---- Khóa trên máy sau nhiều lần sai PIN — FR-AUTH-01 ----
function failState(email) {
  try { return JSON.parse(localStorage.getItem(FAIL_KEY + email)) || { count: 0, until: 0 }; } catch { return { count: 0, until: 0 }; }
}
export function lockRemainingMs(email) {
  return Math.max(0, failState(email).until - Date.now());
}
function recordFail(email) {
  const s = failState(email);
  s.count += 1;
  if (s.count >= PIN_MAX_FAILS) { s.until = Date.now() + PIN_LOCK_MINUTES * 60000; s.count = 0; }
  localStorage.setItem(FAIL_KEY + email, JSON.stringify(s));
}
const clearFails = email => localStorage.removeItem(FAIL_KEY + email);

/** Đọc hồ sơ users/{uid}. */
export async function loadProfile(uid) {
  const { db, fb } = await getFirebase();
  const snap = await fb.getDoc(fb.doc(db, 'users', uid));
  return snap.exists() ? { uid, ...snap.data() } : null;
}

/**
 * Đăng nhập bằng tên/email + PIN. Ném lỗi có .code dễ hiểu:
 * LOCKED_DEVICE, WRONG_PIN, NO_PROFILE, DISABLED, NETWORK.
 */
export async function signIn(nameOrEmail, pin) {
  const email = toLoginEmail(nameOrEmail);
  if (lockRemainingMs(email) > 0) throw Object.assign(new Error('LOCKED_DEVICE'), { code: 'LOCKED_DEVICE' });
  const { auth, fb } = await getFirebase();
  let cred;
  try {
    cred = await fb.signInWithEmailAndPassword(auth, email, pin);
  } catch (e) {
    if (e.code === 'auth/network-request-failed') throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' });
    if (e.code === 'auth/too-many-requests') throw Object.assign(new Error('TOO_MANY'), { code: 'TOO_MANY' });
    recordFail(email);
    throw Object.assign(new Error('WRONG_PIN'), { code: 'WRONG_PIN' });
  }
  clearFails(email);
  const profile = await loadProfile(cred.user.uid);
  if (!profile) { await fb.signOut(auth); throw Object.assign(new Error('NO_PROFILE'), { code: 'NO_PROFILE' }); }
  if (profile.active !== true) { await fb.signOut(auth); throw Object.assign(new Error('DISABLED'), { code: 'DISABLED' }); }
  rememberDeviceUser({ ...profile, loginEmail: email });
  return profile;
}

export async function signOut() {
  const { auth, fb } = await getFirebase();
  await fb.signOut(auth);
}

/** Tự đổi PIN: nhập PIN cũ rồi PIN mới — FR-AUTH-06, FR-AUTH-04. */
export async function changeOwnPin(oldPin, newPin) {
  const p = pinProblem(newPin);
  if (p) throw new Error(p);
  const { auth, fb } = await getFirebase();
  const u = auth.currentUser;
  try {
    await fb.reauthenticateWithCredential(u, fb.EmailAuthProvider.credential(u.email, oldPin));
  } catch {
    throw new Error('PIN cũ không đúng.');
  }
  await fb.updatePassword(u, newPin);
}

/** Admin quên PIN: Firebase gửi email đặt lại (miễn phí) — FR-AUTH-07, Q-26. */
export async function sendPinReset(email) {
  if (isHiddenEmail(email)) throw new Error('Tài khoản này không có email. Nhờ Admin tạo tài khoản mới (Q-16).');
  const { auth, fb } = await getFirebase();
  fb.useDeviceLanguage?.(auth);
  await fb.sendPasswordResetEmail(auth, email);
}

/**
 * Admin tạo người dùng mới qua app Firebase phụ — FR-AUTH-03.
 * Ghi hồ sơ users/{uid} bằng tài khoản Admin đang đăng nhập (rules cho phép Admin).
 */
export async function createUserAccount({ displayName, loginName, email, role, pin }) {
  const p = pinProblem(pin);
  if (p) throw new Error(p);
  const loginEmail = email ? email.trim().toLowerCase() : toLoginEmail(loginName);
  const auth2 = await getSecondaryAuth();
  const { db, auth, fb } = await getFirebase();
  let cred;
  try {
    cred = await fb.createUserWithEmailAndPassword(auth2, loginEmail, pin);
  } catch (e) {
    if (e.code === 'auth/email-already-in-use') throw new Error('Tên đăng nhập hoặc email này đã có người dùng.');
    throw new Error('Không tạo được tài khoản: ' + (e.code || e.message));
  }
  const now = fb.serverTimestamp();
  await fb.setDoc(fb.doc(db, 'users', cred.user.uid), {
    uid: cred.user.uid, displayName, loginName: loginName || null, loginEmail, role,
    active: true, groupIds: [],
    createdAt: now, createdBy: auth.currentUser.uid, updatedAt: now, updatedBy: auth.currentUser.uid,
  });
  await fb.signOut(auth2);
  return cred.user.uid;
}

/** Xác nhận lại PIN của người đang dùng (mở khóa sổ, khôi phục dữ liệu) — FR-SYS-03, 04. */
export async function verifyOwnPin(pin) {
  const { auth, fb } = await getFirebase();
  const u = auth.currentUser;
  try { await fb.reauthenticateWithCredential(u, fb.EmailAuthProvider.credential(u.email, pin)); }
  catch { throw new Error('PIN không đúng.'); }
}
