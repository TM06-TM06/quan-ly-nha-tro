// SCR-04 Chi tiết phòng: hợp đồng đang hiệu lực, người đang ở, thêm/rời người — FR-TEN-05, FR-CON-02.
// Nút Ghi số, Hóa đơn, Thu tiền, Trả phòng sẽ thêm ở bước 5–6.
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, getOne, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { ROOM_STATUS, ROOM_STATUS_CLASS, WATER_SOURCES, RENT_MODES } from '../../core/labels.js';
import { openRoomForm } from '../cfg/rooms.js';
import { openTenantForm, tenantLine } from '../ten/tenantform.js';
import { countPersons } from '../../calc/rent.js';
import { listWhere } from '../../core/data.js';
import { finishContract } from './settle.js';

export async function renderRoom(root, ctx) {
  const { profile, go, arg: roomId } = ctx;
  const staff = can(profile, 'tenants.view');
  const [room, groups, types, rooms] = await Promise.all([getOne('rooms', roomId), listAll('houseGroups'), listAll('roomTypes'), listAll('rooms')]);
  if (!room) { root.innerHTML = '<section class="screen"><p>Không tìm thấy phòng.</p></section>'; return; }
  const group = groups.find(g => g.id === room.groupId);
  const contract = room.currentContractId ? await getOne('contracts', room.currentContractId) : null;
  let members = [], tenants = [];
  if (contract && staff) {
    const [mm, tt] = await Promise.all([listAll('contractMembers'), listAll('tenants')]);
    members = mm.filter(m => m.contractId === contract.id).sort((a, b) => a.memberNo - b.memberNo);
    tenants = tt;
  }
  const pendingSet = contract ? (await listWhere('settlements', 'contractId', contract.id)).find(x => x.status === 'pending') : null;
  const today = todayVN();
  const tenantOf = id => tenants.find(t => t.id === id);
  const current = members.filter(m => !m.moveOut || m.moveOut > today);
  const left = members.filter(m => m.moveOut && m.moveOut <= today);
  const r = contract?.initialReadings || {};

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Phòng</button>
    <div class="row-between"><h1>Phòng ${esc(room.code)} <small>${esc(group?.name || '')}</small></h1>
      <span class="tag ${{ grey: 'grey', blue: 'blue', green: 'green', yellow: 'yellow', red: 'red' }[ROOM_STATUS_CLASS[room.status]] || 'grey'}">${esc(ROOM_STATUS[room.status] || '')}</span></div>
    <p class="muted">${esc(types.find(t => t.id === room.roomTypeId)?.name || '')} · ${esc((room.waterSources || []).map(w => WATER_SOURCES[w]).join(', ') || 'chưa chọn nguồn nước')}${room.hasInternet ? ' · có internet' : ''}${room.area ? ` · ${room.area} m²` : ''}</p>
    ${contract ? `<div class="card"><h2>Hợp đồng đang ở</h2>
      <p class="kv"><span>Ngày vào</span><b>${dateVN(contract.startDate)}</b>
        <span>Giá thuê</span><b>${money(contract.rent)}/tháng</b>
        <span>Tiền cọc</span><b>${money(contract.depositAmount)} (cọc ngày ${dateVN(contract.depositDate)})</b>
        <span>Thời hạn</span><b>${contract.termMonths ? `${contract.termMonths} tháng, đến ${dateVN(contract.endDate)}` : 'Không thời hạn'}</b>
        <span>Thu tiền nhà</span><b>${esc(RENT_MODES[contract.rentMode] || '')}</b>
        <span>Chỉ số đầu</span><b>Điện ${r.electric ?? '—'}${r.tap != null ? ` · nước máy ${r.tap}` : ''}${r.well != null ? ` · nước giếng ${r.well}` : ''}</b>
        ${staff ? `<span>Số người đang ở</span><b>${countPersons(members, today)}</b>` : ''}</p></div>
      ${staff ? `<div class="card"><h2>Người ở</h2>
        ${current.map(m => { const t = tenantOf(m.tenantId); return `<div class="person">
          <div><b>${m.role === 'rep' ? '⭐ Đại diện' : `Ở cùng ${m.memberNo}`}</b><br>${t ? tenantLine(t) : '?'}<br><small>Vào ${dateVN(m.moveIn)}${m.moveOut ? ` · rời ${dateVN(m.moveOut)}` : ''}</small></div>
          <div class="row"><button class="btn secondary" data-edit="${m.tenantId}">Xem / sửa</button>
          ${m.role !== 'rep' ? `<button class="btn secondary" data-leave="${m.id}">Rời phòng</button>` : ''}</div></div>`; }).join('')}
        ${left.length ? `<details><summary>Đã rời (${left.length})</summary>${left.map(m => `<p>${tenantOf(m.tenantId) ? tenantLine(tenantOf(m.tenantId)) : '?'} · rời ${dateVN(m.moveOut)}</p>`).join('')}</details>` : ''}
        <button class="btn primary" data-addp>＋ Thêm người ở</button></div>` : ''}`
    : `<div class="card"><p>Phòng chưa có hợp đồng trong app. Khách đang ở sẵn thì bấm nút dưới để xếp người vào phòng (nhập ngày vào ở thật và chỉ số chốt gần nhất).</p>
      ${can(profile, 'contracts.edit') ? '<button class="btn primary big" data-new>＋ Xếp người vào phòng / khách mới</button>' : ''}</div>`}
    ${pendingSet ? `<div class="card"><h2>Tất toán chờ duyệt</h2><p>Ngày trả ${dateVN(pendingSet.date)} · ${pendingSet.refund >= 0 ? 'hoàn trả' : 'khách đóng thêm'} <b>${money(Math.abs(pendingSet.refund))}</b> (cọc ${money(pendingSet.depositAmount)})${pendingSet.deductionNote ? ' · khấu trừ: ' + esc(pendingSet.deductionNote) : ''}</p>
      ${can(profile, 'settlement.approve') ? '<button class="btn primary" data-approve>✔ Duyệt tất toán</button>' : '<p class="muted">Chờ Admin duyệt.</p>'}</div>` : ''}
    <div class="row">${contract && can(profile, 'contracts.edit') ? '<button class="btn danger" data-settle>🚪 Trả phòng / tất toán</button>' : ''}
      ${contract && can(profile, 'meters.edit') ? '<button class="btn secondary" data-gom>📝 Ghi số</button>' : ''}
      ${contract ? '<button class="btn secondary" data-goi>🧾 Hóa đơn</button>' : ''}
      ${can(profile, 'groups.edit') ? '<button class="btn secondary" data-editroom>Sửa thông tin phòng</button>' : ''}</div>
  </section>`;

  const reload = () => renderRoom(root, ctx);
  root.querySelector('[data-back]').onclick = () => go('rooms');
  root.querySelector('[data-new]')?.addEventListener('click', () => go('newtenant:' + room.id));
  root.querySelector('[data-settle]')?.addEventListener('click', () => go('settle:' + room.id));
  root.querySelector('[data-approve]')?.addEventListener('click', async () => {
    if (!await confirm2()) return;
    await updateRecord('settlements', pendingSet.id, pendingSet, { status: 'approved', approvedBy: profile.uid });
    await finishContract({ contract, room, members, date: pendingSet.date, finals: pendingSet.finalReadings, settlementId: pendingSet.id });
    toast('Đã duyệt tất toán.'); reload();
  });
  async function confirm2() { const { confirmBox } = await import('../../core/ui.js'); return confirmBox('Duyệt tất toán?', 'Hợp đồng kết thúc, phòng chuyển sang Trống.', 'Duyệt'); }
  root.querySelector('[data-gom]')?.addEventListener('click', () => { localStorage.setItem('qlnt.billGroup', room.groupId); go('meters'); });
  root.querySelector('[data-goi]')?.addEventListener('click', () => { localStorage.setItem('qlnt.billGroup', room.groupId); go('invoices'); });
  root.querySelector('[data-editroom]')?.addEventListener('click', () => openRoomForm(room, { groups, types, rooms, onSaved: reload }));
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = async () => {
    const t = tenantOf(b.dataset.edit);
    if (await openTenantForm(t)) { toast('Đã lưu.'); reload(); }
  });
  root.querySelectorAll('[data-leave]').forEach(b => b.onclick = () => {
    const m = members.find(x => x.id === b.dataset.leave);
    formModal(`${tenantOf(m.tenantId)?.fullName || ''} rời phòng`, [{ key: 'moveOut', label: 'Ngày rời', type: 'date', required: true, today: true, hint: 'Từ ngày này người này không còn tính vào số người ở.' }], {}, async v => {
      if (v.moveOut < m.moveIn) throw new Error('Ngày rời phải sau ngày vào.');
      await updateRecord('contractMembers', m.id, m, { moveOut: v.moveOut });
      toast('Đã ghi ngày rời.'); reload();
    });
  });
  root.querySelector('[data-addp]')?.addEventListener('click', async () => {
    const t = await openTenantForm(null, { title: 'Thêm người ở vào phòng ' + room.code });
    if (!t) return;
    formModal('Ngày vào ở', [{ key: 'moveIn', label: 'Ngày vào', type: 'date', required: true, today: true }], {}, async v => {
      const no = Math.max(0, ...members.map(m => m.memberNo || 0)) + 1;
      await addRecord('contractMembers', { contractId: contract.id, tenantId: t.id, role: 'member', memberNo: no, moveIn: v.moveIn, moveOut: null });
      toast('Đã thêm người ở.'); reload();
    });
  });
}
