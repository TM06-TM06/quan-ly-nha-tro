// SCR-17 Sao lưu & khôi phục — FR-SYS-04, RPT-12. CHỈ ADMIN (D-19). Excel không kèm ảnh; JSON đầy đủ kèm ảnh.
import { esc, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { listAll, getOne, updateRecord } from '../../core/data.js';
import { writeXlsx, download } from '../../core/xlsxwrite.js';
import { getFirebase } from '../../core/firebase.js';
import { verifyOwnPin } from '../../core/auth.js';
import { writeAudit } from '../../core/audit.js';
import { formModal } from '../../core/form.js';

export const COLLECTIONS = ['settings', 'users', 'houseGroups', 'rooms', 'roomTypes', 'roomTypePrices', 'priceRules', 'electricTariffs', 'bankAccounts',
  'tenants', 'tenantPhotos', 'contracts', 'contractMembers', 'meterReadings', 'invoices', 'payments', 'adjustments', 'expenseCategories', 'expenses',
  'settlements', 'periodLocks', 'auditLogs'];

// Timestamp Firestore → chuỗi ISO để lưu JSON/Excel.
const plainify = v => v && typeof v === 'object'
  ? (typeof v.toDate === 'function' ? v.toDate().toISOString() : Array.isArray(v) ? v.map(plainify) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainify(x)])))
  : v;
const noPhotos = v => typeof v === 'string' && v.startsWith('data:') ? '[ảnh]' : v;

async function dumpAll() {
  const out = {};
  for (const c of COLLECTIONS) out[c] = (await listAll(c)).map(plainify);
  return out;
}

export async function renderBackup(root, ctx) {
  const { go } = ctx;
  const s = await getOne('settings', 'app');
  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Sao lưu & khôi phục</h1>
    <div class="card"><p>Sao lưu gần nhất: <b>${s?.lastBackupAt ? esc(s.lastBackupAt) : 'chưa có'}</b>. Nên sao lưu mỗi tuần và cất file ở máy tính hoặc Google Drive riêng.</p>
      <p class="muted">File sao lưu chứa dữ liệu cá nhân của khách: giữ kín, không gửi cho người khác.</p>
      <div class="row"><button class="btn primary" data-xlsx>📊 Xuất Excel (không ảnh)</button><button class="btn primary" data-json>💾 Xuất JSON đầy đủ (kèm ảnh)</button></div></div>
    <div class="card"><h2>Khôi phục từ file JSON</h2><p class="muted">Ghi đè dữ liệu hiện có bằng dữ liệu trong file (trừ nhật ký). Chỉ dùng khi mất dữ liệu.</p>
      <label class="btn danger file-btn">♻️ Chọn file JSON để khôi phục<input type="file" accept=".json,application/json" hidden data-restore></label></div>
  </section>`;
  const mark = async () => { await updateRecord('settings', 'app', s, { lastBackupAt: todayVN() }); };
  root.querySelector('[data-back]').onclick = () => go('settings');
  root.querySelector('[data-xlsx]').onclick = async () => {
    toast('Đang chuẩn bị file…', 'info');
    const data = await dumpAll();
    const sheets = COLLECTIONS.filter(c => c !== 'tenantPhotos').map(c => {
      const rows = data[c]; const keys = [...new Set(rows.flatMap(r => Object.keys(r)))];
      return { name: c, rows: [keys, ...rows.map(r => keys.map(k => noPhotos(r[k])))] };
    });
    download(writeXlsx(sheets), `Sao luu nha tro ${todayVN()}.xlsx`); await mark(); toast('Đã xuất Excel.');
  };
  root.querySelector('[data-json]').onclick = async () => {
    toast('Đang chuẩn bị file…', 'info');
    const data = await dumpAll();
    download(new Blob([JSON.stringify({ app: 'quan-ly-nha-tro', exportedAt: new Date().toISOString(), data })], { type: 'application/json' }), `Sao luu nha tro ${todayVN()}.json`);
    await mark(); toast('Đã xuất JSON.');
  };
  root.querySelector('[data-restore]').onchange = async ev => {
    const file = ev.target.files[0]; ev.target.value = ''; if (!file) return;
    let json; try { json = JSON.parse(await file.text()); } catch { return toast('File không đọc được.', 'err'); }
    if (json.app !== 'quan-ly-nha-tro' || !json.data) return toast('Không phải file sao lưu của app này.', 'err');
    const n = Object.entries(json.data).filter(([c]) => c !== 'auditLogs').reduce((s2, [, l]) => s2 + l.length, 0);
    if (!await confirmBox('Khôi phục dữ liệu?', `Ghi ${n} bản ghi từ file ngày ${json.exportedAt?.slice(0, 10)}. Dữ liệu cùng mã sẽ bị ghi đè.`, 'Khôi phục')) return;
    formModal('Xác nhận bằng PIN', [{ key: 'pin', label: 'PIN của bạn', required: true }], {}, async v => {
      await verifyOwnPin(v.pin);
      const { db, fb } = await getFirebase();
      for (const [c, list] of Object.entries(json.data)) {
        if (c === 'auditLogs' || !COLLECTIONS.includes(c)) continue;
        for (const { id, ...rest } of list) await fb.setDoc(fb.doc(db, c, id), rest);
      }
      await writeAudit({ collection: 'settings', docId: 'restore', action: 'update', reason: `Khôi phục từ file ${file.name}` });
      toast('Đã khôi phục. Mở lại app.', 'ok', 6000);
    });
  };
}
