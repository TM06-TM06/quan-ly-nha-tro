// SCR-04 Chi tiết phòng: hợp đồng, người ở (thêm/xóa/đổi đại diện ở mọi phòng), sửa hợp đồng, trả phòng — FR-TEN-05, 09; FR-CON-01, 02, 05.
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, getOne, updateRecord, listWhere } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { ROOM_STATUS, ROOM_STATUS_CLASS, WATER_SOURCES, RENT_MODES, opts } from '../../core/labels.js';
import { openRoomForm } from '../cfg/rooms.js';
import { openTenantForm, tenantLine } from '../ten/tenantform.js';
import { countPersons, pickEffective } from '../../calc/rent.js';
import { finishContract } from './settle.js';
import { ensureContract, addMember, removeMember, setRepresentative, contractMissing, defaultStartForExisting } from '../../core/contracts.js';
import { endDateOf } from './newtenant.js';

export async function renderRoom(root, ctx) {
  const { profile, go, arg: roomId } = ctx;
  const staff = can(profile, 'tenants.view');
  const edit = can(profile, 'contracts.edit');
  const [room, groups, types, rooms] = await Promise.all([getOne('rooms', roomId), listAll('houseGroups'), listAll('roomTypes'), listAll('rooms')]);
  if (!room) { root.innerHTML = '<section class="screen"><p>Không tìm thấy phòng.</p></section>'; return; }
  const group = groups.find(g => g.id === room.groupId);
  const contract = room.currentContractId ? await getOne('contracts', room.currentContractId) : null;
  let members = [], tenants = [], allMembers = [], contracts = [];
  if (staff) {
    [allMembers, tenants, contracts] = await Promise.all([listAll('contractMembers'), listAll('tenants'), listAll('contracts')]);
    if (contract) members = allMembers.filter(m => m.contractId === contract.id).sort((a, b) => (a.memberNo || 0) - (b.memberNo || 0));
  }
  const pendingSet = contract ? (await listWhere('settlements', 'contractId', contract.id)).find(x => x.status === 'pending') : null;
  const today = todayVN();
  const tenantOf = id => tenants.find(t => t.id === id);
  const current = members.filter(m => !m.moveOut || m.moveOut > today);
  const left = members.filter(m => m.moveOut && m.moveOut <= today && !m.removedByMistake);
  const r = contract?.initialReadings || {};
  const missing = contract ? contractMissing(contract, room) : [];

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Phòng</button>
    <div class="row-between"><h1>Phòng ${esc(room.code)} <small>${esc(group?.name || '')}</small></h1>
      <span class="tag ${ROOM_STATUS_CLASS[room.status] || 'grey'}">${esc(ROOM_STATUS[room.status] || '')}</span></div>
    <p class="muted">${esc(types.find(t => t.id === room.roomTypeId)?.name || 'Chưa chọn loại phòng')} · ${esc((room.waterSources || []).map(w => WATER_SOURCES[w]).join(', ') || 'chưa chọn nguồn nước')}${room.hasInternet ? ' · có internet' : ''}${room.area ? ` · ${room.area} m²` : ''}</p>
    ${staff ? `<div class="card"><h2>Người ở (${current.length})</h2>
      ${current.map(m => { const t = tenantOf(m.tenantId); return `<div class="person">
        <div><b>${m.role === 'rep' ? '⭐ Đại diện' : `Ở cùng ${m.memberNo}`}</b><br>${t ? tenantLine(t) : '?'}<br><small>Vào ${dateVN(m.moveIn)}</small></div>
        <div class="row"><button class="btn secondary" data-edit="${m.tenantId}">Xem / sửa</button>
          ${edit && m.role !== 'rep' ? `<button class="btn secondary" data-rep="${m.tenantId}">Làm đại diện</button>` : ''}
          ${edit ? `<button class="btn danger" data-remove="${m.id}">Xóa khỏi phòng</button>` : ''}</div></div>`; }).join('') || '<p class="muted">Chưa có ai trong phòng này.</p>'}
      ${left.length ? `<details><summary>Đã dọn đi (${left.length})</summary>${left.map(m => `<p>${tenantOf(m.tenantId) ? tenantLine(tenantOf(m.tenantId)) : '?'} · rời ${dateVN(m.moveOut)}</p>`).join('')}</details>` : ''}
      ${edit ? '<div class="row"><button class="btn primary" data-addp>＋ Thêm người (quét CCCD / nhập mới)</button><button class="btn secondary" data-pick>＋ Chọn người đã có hồ sơ</button></div>' : ''}
    </div>` : ''}
    ${contract ? `<div class="card"><div class="row-between"><h2>Hợp đồng</h2>${edit ? '<button class="btn secondary" data-editc>✏️ Sửa hợp đồng</button>' : ''}</div>
      ${missing.length ? `<p class="tag yellow">Còn thiếu: ${esc(missing.join(', '))}. Bấm "Sửa hợp đồng" để bổ sung trước khi lập hóa đơn.</p>` : ''}
      <p class="kv"><span>Bắt đầu tính</span><b>${dateVN(contract.startDate)}</b>
        <span>Giá thuê</span><b>${contract.rent ? money(contract.rent) + '/tháng' : '—'}</b>
        <span>Tiền cọc</span><b>${contract.depositAmount != null ? `${money(contract.depositAmount)} (ngày ${dateVN(contract.depositDate)})` : '—'}</b>
        <span>Thời hạn</span><b>${contract.termMonths ? `${contract.termMonths} tháng, đến ${dateVN(contract.endDate)}` : 'Không thời hạn'}</b>
        <span>Thu tiền nhà</span><b>${esc(RENT_MODES[contract.rentMode] || '')}</b>
        <span>Chỉ số đầu</span><b>Điện ${r.electric ?? '—'}${(room.waterSources || []).includes('tap') ? ` · nước máy ${r.tap ?? '—'}` : ''}${(room.waterSources || []).includes('well') ? ` · nước giếng ${r.well ?? '—'}` : ''}</b>
        ${staff ? `<span>Số người tính tiền</span><b>${countPersons(members, today)}</b>` : ''}</p></div>`
    : `<div class="card"><p>Phòng chưa có hợp đồng. Thêm người ở là app tự tạo hợp đồng, giá thuê, cọc, chỉ số đầu bổ sung sau. Hoặc dùng trình nhận khách 4 bước:</p>
      ${edit ? '<button class="btn secondary" data-new>Nhận khách mới (4 bước)</button>' : ''}</div>`}
    ${pendingSet ? `<div class="card"><h2>Tất toán chờ duyệt</h2><p>Ngày trả ${dateVN(pendingSet.date)} · ${pendingSet.refund >= 0 ? 'hoàn trả' : 'khách đóng thêm'} <b>${money(Math.abs(pendingSet.refund))}</b> (cọc ${money(pendingSet.depositAmount)})${pendingSet.deductionNote ? ' · khấu trừ: ' + esc(pendingSet.deductionNote) : ''}</p>
      ${can(profile, 'settlement.approve') ? '<button class="btn primary" data-approve>✔ Duyệt tất toán</button>' : '<p class="muted">Chờ Admin duyệt.</p>'}</div>` : ''}
    <div class="row">${contract && edit ? '<button class="btn danger" data-settle>🚪 Trả phòng / tất toán</button>' : ''}
      ${contract && can(profile, 'meters.edit') ? '<button class="btn secondary" data-gom>📝 Ghi số</button>' : ''}
      ${contract ? '<button class="btn secondary" data-goi>🧾 Hóa đơn</button>' : ''}
      ${can(profile, 'groups.edit') ? '<button class="btn secondary" data-editroom>Sửa thông tin phòng</button>' : ''}</div>
  </section>`;

  const reload = () => renderRoom(root, ctx);
  const $ = s => root.querySelector(s);
  $('[data-back]').onclick = () => go('rooms');
  $('[data-new]')?.addEventListener('click', () => go('newtenant:' + room.id));
  $('[data-settle]')?.addEventListener('click', () => go('settle:' + room.id));
  $('[data-approve]')?.addEventListener('click', async () => {
    if (!await confirmBox('Duyệt tất toán?', 'Hợp đồng kết thúc, phòng chuyển sang Trống.', 'Duyệt')) return;
    await updateRecord('settlements', pendingSet.id, pendingSet, { status: 'approved', approvedBy: profile.uid });
    await finishContract({ contract, room, members, date: pendingSet.date, finals: pendingSet.finalReadings, settlementId: pendingSet.id });
    toast('Đã duyệt tất toán.'); reload();
  });
  $('[data-gom]')?.addEventListener('click', () => { localStorage.setItem('qlnt.billGroup', room.groupId); go('meters'); });
  $('[data-goi]')?.addEventListener('click', () => { localStorage.setItem('qlnt.billGroup', room.groupId); go('invoices'); });
  $('[data-editroom]')?.addEventListener('click', () => openRoomForm(room, { groups, types, rooms, onSaved: reload }));
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = async () => { if (await openTenantForm(tenantOf(b.dataset.edit))) { toast('Đã lưu.'); reload(); } });
  root.querySelectorAll('[data-rep]').forEach(b => b.onclick = async () => {
    await setRepresentative(contract, members, b.dataset.rep); toast('Đã đổi người đại diện.'); reload();
  });
  root.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => {
    const m = members.find(x => x.id === b.dataset.remove);
    formModal(`Xóa ${tenantOf(m.tenantId)?.fullName || ''} khỏi phòng`, [
      { key: 'why', label: 'Lý do', type: 'select', required: true, options: [['moved', 'Đã dọn đi'], ['mistake', 'Thêm nhầm (không tính ngày nào)']] },
      { key: 'date', label: 'Ngày dọn đi (nếu đã dọn đi)', type: 'date', today: true },
    ], { why: 'moved' }, async v => {
      if (v.why === 'moved' && !v.date) throw new Error('Chọn ngày dọn đi.');
      if (v.why === 'moved' && v.date < m.moveIn) throw new Error('Ngày dọn đi phải sau ngày vào.');
      await removeMember(contract, members, m, { date: v.date, mistaken: v.why === 'mistake', reason: v.why === 'mistake' ? 'Thêm nhầm' : 'Dọn đi' });
      toast('Đã xóa khỏi phòng. Hồ sơ người này vẫn còn trong mục Khách thuê.'); reload();
    });
  });

  // Thêm người: tự tạo hợp đồng nếu phòng chưa có.
  async function place(tenant) {
    const ask = !contract;
    formModal(`Thêm ${tenant.fullName} vào phòng ${room.code}`, [
      { key: 'moveIn', label: 'Ngày vào ở', type: 'date', required: true, today: true },
      ...(ask ? [{ key: 'startDate', label: 'Bắt đầu tính tiền trong app từ ngày', type: 'date', required: true,
        hint: 'Khách ở sẵn: để ngày 1 tháng trước, hóa đơn tháng này sẽ tính điện nước từ số chốt tháng trước.' }] : []),
    ], { moveIn: ask ? defaultStartForExisting(today) : today, startDate: defaultStartForExisting(today) }, async v => {
      const start = v.startDate || contract?.startDate;
      const rent = pickEffective((await listAll('roomTypePrices')).filter(p => p.roomTypeId === room.roomTypeId), start.slice(0, 8) + '01')?.rent ?? null;
      const { contract: c } = await ensureContract(room.id, { startDate: start, rent });
      await addMember(c, tenant.id, { moveIn: v.moveIn < start ? start : v.moveIn });
      toast('Đã thêm vào phòng.'); reload();
    }, { okLabel: 'Thêm' });
  }
  $('[data-addp]')?.addEventListener('click', async () => { const t = await openTenantForm(null, { title: 'Người ở phòng ' + room.code }); if (t) place(t); });
  $('[data-pick]')?.addEventListener('click', () => {
    const live = new Set(contracts.filter(c => c.status !== 'settled').map(c => c.id));
    const busy = new Set(allMembers.filter(m => live.has(m.contractId) && (!m.moveOut || m.moveOut > today)).map(m => m.tenantId));
    const cand = tenants.filter(t => !busy.has(t.id)).sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
    const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal wide"><h2>Chọn người đã có hồ sơ</h2><input placeholder="Tìm tên hoặc số CCCD" data-q>
      <div class="pick-list" data-list></div><div class="row"><button class="btn secondary" data-x>Đóng</button></div></div>`;
    const list = wrap.querySelector('[data-list]');
    const fill = q => { q = q.trim().toUpperCase(); list.innerHTML = cand.filter(t => !q || t.fullName.includes(q) || (t.idNumber || '').includes(q)).slice(0, 60)
      .map(t => `<button class="menu-item" data-id="${t.id}"><span></span><span>${tenantLine(t)}</span><span>＋</span></button>`).join('') || '<p class="muted">Không có ai (người đang ở phòng khác không hiện ở đây).</p>'; };
    fill(''); wrap.querySelector('[data-q]').oninput = e => fill(e.target.value);
    list.onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; wrap.remove(); place(cand.find(t => t.id === b.dataset.id)); };
    wrap.querySelector('[data-x]').onclick = () => wrap.remove();
    document.body.appendChild(wrap);
  });

  // Sửa / bổ sung hợp đồng.
  $('[data-editc]')?.addEventListener('click', () => {
    const ws = room.waterSources || [];
    formModal('Sửa hợp đồng phòng ' + room.code, [
      { key: 'rent', label: 'Giá thuê mỗi tháng (đồng)', type: 'money', required: true },
      { key: 'depositAmount', label: 'Tiền cọc (đồng)', type: 'money', required: true },
      { key: 'depositDate', label: 'Ngày đặt cọc', type: 'date' },
      { key: 'startDate', label: 'Bắt đầu tính tiền trong app từ ngày', type: 'date', required: true },
      { key: 'termMonths', label: 'Thời hạn (tháng, để trống = không thời hạn)', type: 'number', min: 1, max: 120, step: 1 },
      { key: 'rentMode', label: 'Thu tiền nhà', type: 'select', required: true, options: opts(RENT_MODES) },
      { key: 'electric', label: 'Chỉ số điện đầu (số chốt gần nhất)', type: 'number', min: 0 },
      ...(ws.includes('tap') ? [{ key: 'tap', label: 'Chỉ số nước máy đầu', type: 'number', min: 0 }] : []),
      ...(ws.includes('well') ? [{ key: 'well', label: 'Chỉ số nước giếng đầu', type: 'number', min: 0 }] : []),
      { key: 'reason', label: 'Ghi chú thay đổi (ghi vào nhật ký)' },
    ], { ...contract, rent: contract.rent ?? pickEffective([], today)?.rent, ...r }, async v => {
      const { electric, tap, well, reason, ...c } = v;
      c.depositDate = c.depositDate || c.startDate;
      c.endDate = c.termMonths ? endDateOf(c.startDate, c.termMonths) : null;
      c.initialReadings = { electric: electric ?? null, tap: tap ?? null, well: well ?? null };
      await updateRecord('contracts', contract.id, contract, c, reason);
      toast('Đã lưu hợp đồng.'); reload();
    });
  });
}
