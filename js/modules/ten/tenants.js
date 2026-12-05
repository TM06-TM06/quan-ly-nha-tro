// SCR-09 Khách thuê: tìm, xem, sửa hồ sơ người ở — FR-TEN-01, 02, 04. Chỉ Admin, User (NFR-07).
import { esc, dateVN, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { listAll } from '../../core/data.js';
import { openTenantForm } from './tenantform.js';

export async function renderTenants(root, ctx) {
  const { go } = ctx;
  const [tenants, members, contracts, rooms, groups] = await Promise.all([
    listAll('tenants'), listAll('contractMembers'), listAll('contracts'), listAll('rooms'), listAll('houseGroups')]);
  const today = todayVN();
  const live = new Map(contracts.filter(c => c.status !== 'settled' && !c.cancelled).map(c => [c.id, c]));
  const where = t => {
    const m = members.find(x => x.tenantId === t.id && live.has(x.contractId) && (!x.moveOut || x.moveOut > today));
    if (!m) return null;
    const r = rooms.find(x => x.id === live.get(m.contractId).roomId);
    return { room: r, rep: m.role === 'rep', group: groups.find(g => g.id === r?.groupId) };
  };
  const rows = tenants.map(t => ({ t, w: where(t) }))
    .sort((a, b) => ((a.w ? '0' + a.w.group?.code + a.w.room?.code : '1') + a.t.fullName).localeCompare((b.w ? '0' + b.w.group?.code + b.w.room?.code : '1') + b.t.fullName, 'vi', { numeric: true }));

  root.innerHTML = `<section class="screen">
    <h1>Khách thuê</h1>
    <div class="row"><input data-q placeholder="Tìm tên, số CCCD, số điện thoại" style="flex:1">
      <button class="btn primary" data-new>＋ Khách mới vào phòng</button></div>
    <p class="muted" data-count></p>
    <div class="list" data-list></div>
    <div class="row"><button class="btn secondary" data-add>＋ Thêm hồ sơ người (chưa xếp phòng)</button>
      <button class="btn secondary" data-import>📥 Nhập từ file Excel</button></div>
  </section>`;
  const list = root.querySelector('[data-list]');
  const fill = q => {
    q = q.trim().toUpperCase();
    const shown = rows.filter(({ t }) => !q || t.fullName.includes(q) || (t.idNumber || '').includes(q) || (t.phone || '').includes(q));
    root.querySelector('[data-count]').textContent = `${shown.length} người · ${rows.filter(r => r.w).length} đang ở`;
    list.innerHTML = shown.map(({ t, w }) => `<button class="person-card" data-id="${t.id}">
      <b>${esc(t.fullName)}</b>${w ? ` <span class="tag green">${esc(w.room?.code || '')}${w.rep ? ' · đại diện' : ''}</span>` : ' <span class="tag grey">Không ở phòng nào</span>'}
      ${t.tempRegistered ? '' : ' <span class="tag yellow">Chưa tạm trú</span>'}
      <br><small>${t.dob ? dateVN(t.dob) : ''}${t.idNumber ? ' · ' + esc(t.idNumber) : t.docType === 'birth_cert' ? ' · Giấy khai sinh' : ''}${t.phone ? ' · ' + esc(t.phone) : ''}</small></button>`).join('')
      || '<p class="muted">Chưa có hồ sơ nào.</p>';
  };
  fill('');
  root.querySelector('[data-q]').oninput = e => fill(e.target.value);
  list.onclick = async e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    if (await openTenantForm(tenants.find(t => t.id === b.dataset.id))) { toast('Đã lưu.'); renderTenants(root, ctx); }
  };
  root.querySelector('[data-new]').onclick = () => go('newtenant');
  root.querySelector('[data-import]').onclick = () => go('import');
  root.querySelector('[data-add]').onclick = async () => { if (await openTenantForm(null)) { toast('Đã lưu hồ sơ.'); renderTenants(root, ctx); } };
}
