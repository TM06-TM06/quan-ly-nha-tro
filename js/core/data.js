// Đọc/ghi Firestore dùng chung: tự thêm createdAt/By, updatedAt/By (sheet 08) và ghi nhật ký (FR-SYS-02).
import { getFirebase } from './firebase.js';
import { writeAudit } from './audit.js';

/** Đọc cả collection → [{id, ...}]. */
export async function listAll(col) {
  const { db, fb } = await getFirebase();
  const snap = await fb.getDocs(fb.collection(db, col));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Đọc 1 bản ghi (null nếu chưa có). */
export async function getOne(col, id) {
  const { db, fb } = await getFirebase();
  const s = await fb.getDoc(fb.doc(db, col, id));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}

const stamp = (fb, uid, isNew) => ({
  ...(isNew ? { createdAt: fb.serverTimestamp(), createdBy: uid } : {}),
  updatedAt: fb.serverTimestamp(), updatedBy: uid,
});

/** Thêm bản ghi mới (id tự sinh hoặc id cho trước). Trả về id. */
export async function addRecord(col, data, id = null) {
  const { db, auth, fb } = await getFirebase();
  const uid = auth.currentUser.uid;
  let ref;
  if (id) { ref = fb.doc(db, col, id); await fb.setDoc(ref, { ...data, ...stamp(fb, uid, true) }); }
  else { ref = await fb.addDoc(fb.collection(db, col), { ...data, ...stamp(fb, uid, true) }); }
  await writeAudit({ collection: col, docId: ref.id, action: 'create', newValue: summarize(data) });
  return ref.id;
}

/** Sửa bản ghi; ghi nhật ký từng trường thay đổi. old = bản ghi trước khi sửa. */
export async function updateRecord(col, id, old, patch, reason = null) {
  const { db, auth, fb } = await getFirebase();
  const changed = Object.keys(patch).filter(k => JSON.stringify(old?.[k] ?? null) !== JSON.stringify(patch[k] ?? null));
  if (!changed.length) return 0;
  const diff = Object.fromEntries(changed.map(k => [k, patch[k]]));
  const ref = fb.doc(db, col, id);
  if (old) await fb.updateDoc(ref, { ...diff, ...stamp(fb, auth.currentUser.uid, false) });
  else await fb.setDoc(ref, { ...diff, ...stamp(fb, auth.currentUser.uid, true) });
  for (const k of changed) {
    await writeAudit({ collection: col, docId: id, action: old ? 'update' : 'create', field: k,
      oldValue: summarize(old?.[k] ?? null), newValue: summarize(patch[k]), reason });
  }
  return changed.length;
}

// Không ghi ảnh base64 vào nhật ký.
function summarize(v) {
  if (typeof v === 'string' && v.startsWith('data:')) return '[ảnh]';
  if (v && typeof v === 'object') {
    const out = Array.isArray(v) ? [] : {};
    for (const [k, x] of Object.entries(v)) out[k] = summarize(x);
    return out;
  }
  return v;
}

/** Lỗi Firestore → câu tiếng Việt dễ hiểu. */
export function errText(e) {
  if (e?.code === 'permission-denied') return 'Bạn không có quyền thực hiện thao tác này.';
  if (e?.code === 'unavailable') return 'Mất mạng. Dữ liệu sẽ tự gửi khi có mạng.';
  return e?.message || String(e);
}

/** Đọc các bản ghi có field == value (vd hóa đơn của 1 hợp đồng). */
export async function listWhere(col, field, value) {
  const { db, fb } = await getFirebase();
  const snap = await fb.getDocs(fb.query(fb.collection(db, col), fb.where(field, '==', value)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
