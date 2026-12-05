// SCR-16 Nhật ký & khóa sổ — FR-SYS-02, 03. Mọi vai trò xem nhật ký; Admin, User khóa sổ; mở khóa cần PIN + lý do.
import { esc, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { verifyOwnPin } from '../../core/auth.js';
import { getFirebase } from '../../core/firebase.js';
import { writeAudit } from '../../core/audit.js';

const COLL = { invoices: 'Hóa đơn', payments: 'Thu tiền', meterReadings: 'Chỉ số', contracts: 'Hợp đồng', tenants: 'Khách thuê', rooms: 'Phòng', expenses: 'Chi phí',
  settlements: 'Tất toán', priceRules: 'Đơn giá', electricTariffs: 'Biểu giá điện', roomTypePrices: 'Giá thuê', settings: 'Cài đặt', users: 'Người dùng', periodLocks: 'Khóa sổ',
  houseGroups: 'Nhóm nhà', bankAccounts: 'Ngân hàng', contractMembers: 'Người ở', adjustments: 'Điều chỉnh', tenantPhotos: 'Ảnh CCCD', roomTypes: 'Loại phòng', expenseCategories: 'Loại chi phí' };
const ACT = { create: 'Thêm', update: 'Sửa', cancel: 'Hủy' };
const fmtTs = t => { const d = t?.toDate ? t.toDate() : t?.seconds ? new Date(t.seconds * 1000) : null; return d ? d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : ''; };
const short = v => v == null ? '—' : typeof v === 'object' ? JSON.stringify(v).slice(0, 80) : String(v).slice(0, 80);

export async function renderAudit(root, ctx) {
  const { profile, go } = ctx;
  const [logs, users, locks, groups] = await Promise.all([listAll('auditLogs'), listAll('users').catch(() => []), listAll('periodLocks'), listAll('houseGroups')]);
  logs.sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
  const uname = id => users.find(u => u.uid === id || u.id === id)?.displayName || '…';
  let fc = '', fu = '';
  const draw = () => {
    const shown = logs.filter(l => (!fc || l.collection === fc) && (!fu || l.userId === fu)).slice(0, 300);
    root.innerHTML = `<section class="screen wide">
      <button class="btn link" data-back>← Cài đặt</button>
      <h1>Nhật ký & khóa sổ</h1>
      <div class="card"><h2>Khóa sổ tháng</h2>
        <p class="muted">Sau khi khóa, sửa chỉ số của tháng đó sẽ tạo điều chỉnh sang tháng sau thay vì sửa hóa đơn cũ.</p>
        ${locks.filter(l => l.locked !== false).sort((a, b) => b.period.localeCompare(a.period)).map(l => `<div class="row-between"><span>🔒 ${esc(groups.find(g => g.id === l.groupId)?.name || '')} · tháng ${l.period.slice(5)}/${l.period.slice(0, 4)}</span>
          ${can(profile, 'period.lock') ? `<button class="btn secondary" data-unlock="${l.id}">Mở khóa</button>` : ''}</div>`).join('') || '<p>Chưa khóa tháng nào.</p>'}
        ${can(profile, 'period.lock') ? '<button class="btn primary" data-lock>🔒 Khóa sổ một tháng</button>' : ''}</div>
      <div class="card"><h2>Nhật ký sửa đổi</h2>
        <div class="row"><select data-fc><option value="">Mọi loại dữ liệu</option>${Object.entries(COLL).map(([k, v]) => `<option value="${k}" ${k === fc ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <select data-fu><option value="">Mọi người</option>${users.map(u => `<option value="${u.uid || u.id}" ${(u.uid || u.id) === fu ? 'selected' : ''}>${esc(u.displayName)}</option>`).join('')}</select></div>
        <table class="tbl"><thead><tr><th>Lúc</th><th>Ai</th><th>Việc</th><th>Trường: cũ → mới</th><th>Lý do</th></tr></thead><tbody>
        ${shown.map(l => `<tr><td><small>${fmtTs(l.at)}</small></td><td>${esc(uname(l.userId))}</td><td>${ACT[l.action] || l.action} ${esc(COLL[l.collection] || l.collection)}<br><small>${esc(l.docId)}</small></td>
          <td><small>${l.field ? `${esc(l.field)}: ${esc(short(l.oldValue))} → ${esc(short(l.newValue))}` : esc(short(l.newValue))}</small></td><td><small>${esc(l.reason || '')}</small></td></tr>`).join('')}
        </tbody></table>${logs.length > 300 ? '<small class="muted">Hiện 300 dòng mới nhất.</small>' : ''}</div>
    </section>`;
    root.querySelector('[data-back]').onclick = () => go('settings');
    root.querySelector('[data-fc]').onchange = e => { fc = e.target.value; draw(); };
    root.querySelector('[data-fu]').onchange = e => { fu = e.target.value; draw(); };
    root.querySelector('[data-lock]')?.addEventListener('click', () => formModal('Khóa sổ tháng', [
      { key: 'groupId', label: 'Nhóm nhà', type: 'select', required: true, options: groups.map(g => [g.id, g.name]) },
      { key: 'period', label: 'Tháng (YYYY-MM)', required: true },
    ], { groupId: groups[0]?.id, period: todayVN().slice(0, 7) }, async v => {
      if (!/^\d{4}-\d{2}$/.test(v.period)) throw new Error('Tháng dạng YYYY-MM, vd 2026-11.');
      const { db, fb } = await getFirebase();
      const id = `${v.groupId}_${v.period}`;
      await fb.setDoc(fb.doc(db, 'periodLocks', id), { groupId: v.groupId, period: v.period, lockedBy: profile.uid, lockedAt: fb.serverTimestamp(), locked: true });
      await writeAudit({ collection: 'periodLocks', docId: id, action: 'create', newValue: v.period });
      toast('Đã khóa sổ.'); renderAudit(root, ctx);
    }));
    root.querySelectorAll('[data-unlock]').forEach(b => b.onclick = () => formModal('Mở khóa sổ', [
      { key: 'reason', label: 'Lý do mở khóa (bắt buộc)', required: true },
      { key: 'pin', label: 'Nhập PIN của bạn để xác nhận', required: true },
    ], {}, async v => {
      await verifyOwnPin(v.pin);
      const { db, fb } = await getFirebase();
      await fb.deleteDoc(fb.doc(db, 'periodLocks', b.dataset.unlock));
      await writeAudit({ collection: 'periodLocks', docId: b.dataset.unlock, action: 'cancel', reason: v.reason });
      toast('Đã mở khóa.'); renderAudit(root, ctx);
    }));
  };
  draw();
}
