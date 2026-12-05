// Nhật ký sửa đổi — FR-SYS-02. Chỉ ghi thêm, không sửa, không xóa (rules chặn).
import { getFirebase } from './firebase.js';

/**
 * Ghi 1 dòng nhật ký.
 * @param {{collection:string, docId:string, action:'create'|'update'|'cancel', field?:string, oldValue?:any, newValue?:any, reason?:string}} e
 */
export async function writeAudit(e) {
  const { db, auth, fb } = await getFirebase();
  await fb.addDoc(fb.collection(db, 'auditLogs'), {
    at: fb.serverTimestamp(),
    userId: auth.currentUser.uid,
    collection: e.collection, docId: e.docId, action: e.action,
    field: e.field ?? null, oldValue: e.oldValue ?? null, newValue: e.newValue ?? null,
    reason: e.reason ?? null,
  });
}
