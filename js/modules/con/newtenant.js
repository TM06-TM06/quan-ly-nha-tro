// SCR-10 Khách mới — trình hướng dẫn 4 bước: FR-CON-01, 02, 03, 07; FR-TEN-05; D-18 (không chọn ngày chốt).
// B1 phòng · B2 người ở · B3 hợp đồng & cọc · B4 chỉ số đầu (điện, nước máy, nước giếng riêng).
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { listAll, getOne, addRecord, updateRecord } from '../../core/data.js';
import { formHtml, readForm, bindMoney } from '../../core/form.js';
import { RENT_MODES, WATER_SOURCES, opts } from '../../core/labels.js';
import { pickEffective, firstMonthRent } from '../../calc/rent.js';
import { openTenantForm, tenantLine } from '../ten/tenantform.js';
import { ageOn } from '../../core/cccd.js';

/** Ngày kết thúc = ngày vào + n tháng − 1 ngày. */
export function endDateOf(start, months) {
  if (!months) return null;
  const [y, m, d] = start.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, d));
  if (t.getUTCDate() !== d) t.setUTCDate(0); // 31/01 + 1 tháng → hết ngày 28/02
  else t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

export async function renderNewTenant(root, ctx) {
  const { go, arg } = ctx;
  const [rooms, groups, types, typePrices, tenants, members, contracts, settings] = await Promise.all([
    listAll('rooms'), listAll('houseGroups'), listAll('roomTypes'), listAll('roomTypePrices'),
    listAll('tenants'), listAll('contractMembers'), listAll('contracts'), getOne('settings', 'app')]);
  const today = todayVN();
  const activeIds = new Set(contracts.filter(c => c.status !== 'settled' && !c.cancelled).map(c => c.id));
  const busyTenant = new Set(members.filter(m => activeIds.has(m.contractId) && (!m.moveOut || m.moveOut > today)).map(m => m.tenantId));
  const free = rooms.filter(r => !r.currentContractId); // mọi phòng chưa có hợp đồng, kể cả phòng đang có khách ở sẵn
  const gName = id => groups.find(g => g.id === id)?.name || '';

  const st = { step: 1, roomId: free.some(r => r.id === arg) ? arg : null, people: [], repId: null, contract: null, readings: {} };
  const room = () => rooms.find(r => r.id === st.roomId);
  const suggestRent = start => pickEffective(typePrices.filter(p => p.roomTypeId === room()?.roomTypeId), start.slice(0, 8) + '01')?.rent ?? null;
  if (st.roomId) st.step = 2;
  // Người đã nhập từ Excel cho phòng này → điền sẵn bước 2.
  try {
    const pend = JSON.parse(localStorage.getItem('qlnt.importPending') || '{}')[st.roomId] || [];
    for (const x of pend) { const t = tenants.find(y => y.id === x.id); if (t && !busyTenant.has(t.id)) st.people.push(t); }
    st.repId = pend.find(x => x.rep && st.people.some(p => p.id === x.id))?.id || null;
    const mi = pend.find(x => x.moveIn)?.moveIn;
    if (mi) st.contract = { startDate: mi, depositDate: mi, rent: null, termMonths: 12, rentMode: settings?.rentMode || 'prepaid', _prefill: true };
  } catch { /* bỏ qua */ }

  const STEPS = ['Chọn phòng', 'Người ở', 'Hợp đồng & cọc', 'Chỉ số đầu'];
  const draw = () => {
    root.innerHTML = `<section class="screen">
      <button class="btn link" data-cancel>← Hủy, quay lại</button>
      <h1>Khách mới${room() ? ` · Phòng ${esc(room().code)}` : ''}</h1>
      <ol class="steps">${STEPS.map((s, i) => `<li class="${i + 1 === st.step ? 'cur' : i + 1 < st.step ? 'done' : ''}">${i + 1}. ${s}</li>`).join('')}</ol>
      <div data-body></div><p class="form-err" role="alert"></p>
      <div class="row-between">${st.step > 1 ? '<button class="btn secondary" data-prev>← Quay lại</button>' : '<span></span>'}
        ${st.step > 1 ? `<button class="btn primary" data-next>${st.step === 4 ? '✔ Hoàn tất' : 'Tiếp →'}</button>` : ''}</div>
    </section>`;
    const body = root.querySelector('[data-body]');
    [step1, step2, step3, step4][st.step - 1](body);
    root.querySelector('[data-cancel]').onclick = () => go(arg ? 'room:' + arg : 'rooms');
    root.querySelector('[data-prev]')?.addEventListener('click', () => { st.step--; draw(); });
    root.querySelector('[data-next]')?.addEventListener('click', async () => {
      const err = root.querySelector('.form-err'); err.textContent = '';
      try { await [null, leave2, leave3, finish][st.step - 1](body); if (st.step < 4) { st.step++; draw(); } }
      catch (e) { err.textContent = e.code === 'permission-denied' ? 'Bạn không có quyền.' : e.message; }
    });
  };

  // B1 — chọn phòng trống / đã cọc (FR-CON-02: phòng còn hợp đồng không hiện ở đây).
  function step1(body) {
    body.innerHTML = free.length ? `<div class="room-grid">${free.sort((a, b) => (gName(a.groupId) + a.code).localeCompare(gName(b.groupId) + b.code, 'vi', { numeric: true })).map(r =>
      `<button class="room-card ${r.status === 'reserved' ? 'blue' : 'grey'}" data-pick="${r.id}"><b class="code">${esc(r.code)}</b><small>${esc(gName(r.groupId))}</small>
        <span class="status">${{ reserved: 'Đã cọc', occupied: 'Có khách, chưa có hợp đồng', leaving: 'Sắp trống', repair: 'Đang sửa' }[r.status] || 'Trống'}</span></button>`).join('')}</div>`
      : '<div class="card"><p>Phòng nào cũng đã có hợp đồng. Phòng đang có hợp đồng phải tất toán trước khi nhận khách mới. Chưa có phòng thì tạo ở Cài đặt → Phòng.</p></div>';
    body.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { st.roomId = b.dataset.pick; st.step = 2; draw(); });
  }

  // B2 — người ở: quét CCCD / thêm mới / chọn hồ sơ có sẵn; chọn người đại diện.
  function step2(body) {
    if (!st.repId && st.people.length) st.repId = oldestAdult()?.id || st.people[0].id;
    body.innerHTML = `<div class="card">
      ${st.people.length ? st.people.map(t => `<div class="person"><label class="check"><input type="radio" name="rep" value="${t.id}" ${st.repId === t.id ? 'checked' : ''}><span>${tenantLine(t)}</span></label>
        <button class="btn link" data-rm="${t.id}">Bỏ</button></div>`).join('') + '<p class="muted">Chấm tròn = người đại diện (mặc định người lớn tuổi nhất).</p>'
        : '<p class="muted">Chưa có ai. Quét CCCD từng người, trẻ em dùng giấy khai sinh thì bấm "Thêm người" và nhập tay.</p>'}
      <div class="row"><button class="btn primary" data-scan>📷 Quét CCCD</button><button class="btn secondary" data-addnew>＋ Thêm người (nhập tay)</button>
        <button class="btn secondary" data-pickold>Chọn người đã có hồ sơ</button></div></div>`;
    body.querySelectorAll('[name=rep]').forEach(r => r.onchange = () => { st.repId = r.value; });
    body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { st.people = st.people.filter(p => p.id !== b.dataset.rm); if (st.repId === b.dataset.rm) st.repId = null; draw(); });
    const add = async scanFirst => {
      const t = await openTenantForm(null, { scanFirst }); if (!t) return;
      if (busyTenant.has(t.id)) toast('Lưu ý: người này đang ở phòng khác.', 'warn');
      tenants.push(t); st.people.push(t); st.repId = null; draw();
    };
    body.querySelector('[data-scan]').onclick = () => add(true);
    body.querySelector('[data-addnew]').onclick = () => add(false);
    body.querySelector('[data-pickold]').onclick = () => pickExisting();
  }
  function oldestAdult() { return st.people.filter(p => p.dob).sort((a, b) => a.dob.localeCompare(b.dob))[0]; }
  function pickExisting() {
    const cand = tenants.filter(t => !busyTenant.has(t.id) && !st.people.some(p => p.id === t.id)).sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
    const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal wide"><h2>Chọn người đã có hồ sơ</h2><input placeholder="Tìm tên hoặc số CCCD" data-q>
      <div class="pick-list" data-list></div><div class="row"><button class="btn secondary" data-x>Đóng</button></div></div>`;
    const list = wrap.querySelector('[data-list]');
    const fill = q => { q = q.trim().toUpperCase(); list.innerHTML = cand.filter(t => !q || t.fullName.includes(q) || (t.idNumber || '').includes(q)).slice(0, 50)
      .map(t => `<button class="menu-item" data-id="${t.id}"><span></span><span>${tenantLine(t)}</span><span>＋</span></button>`).join('') || '<p class="muted">Không có ai phù hợp (người đang ở phòng khác không hiện ở đây).</p>'; };
    fill('');
    wrap.querySelector('[data-q]').oninput = e => fill(e.target.value);
    list.onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; st.people.push(cand.find(t => t.id === b.dataset.id)); st.repId = null; wrap.remove(); draw(); };
    wrap.querySelector('[data-x]').onclick = () => wrap.remove();
    document.body.appendChild(wrap);
  }
  function leave2() {
    if (!st.people.length) throw new Error('Cần ít nhất 1 người ở.');
    const rep = st.people.find(p => p.id === st.repId);
    if (!rep) throw new Error('Chọn người đại diện.');
    if (rep.dob && ageOn(rep.dob, today) < 18) throw new Error('Người đại diện phải từ 18 tuổi.');
  }

  // B3 — hợp đồng & cọc; giá thuê gợi ý theo loại phòng, sửa được. Không có ngày chốt (D-18).
  const C_FIELDS = [
    { key: 'startDate', label: 'Ngày vào ở', type: 'date', required: true, today: true },
    { key: 'rent', label: 'Giá thuê mỗi tháng (đồng)', type: 'money', required: true, hint: 'Gợi ý theo loại phòng, sửa được.' },
    { key: 'depositDate', label: 'Ngày đặt cọc', type: 'date', required: true, today: true },
    { key: 'depositAmount', label: 'Tiền cọc (đồng)', type: 'money', required: true, hint: 'Tiền cọc ghi riêng, không tính vào doanh thu và không có trên hóa đơn.' },
    { key: 'termMonths', label: 'Thời hạn (tháng, để trống = không thời hạn)', type: 'number', min: 1, max: 120, step: 1 },
    { key: 'rentMode', label: 'Thu tiền nhà', type: 'select', required: true, options: opts(RENT_MODES) },
  ];
  function step3(body) {
    const init = st.contract || { startDate: today, depositDate: today, rent: suggestRent(today), termMonths: 12, rentMode: settings?.rentMode || 'prepaid' };
    if (init._prefill && init.rent == null) init.rent = suggestRent(init.startDate);
    body.innerHTML = `<form class="card" novalidate>${formHtml(C_FIELDS, init)}<p class="muted" data-first></p></form>`;
    const f = body.querySelector('form'); bindMoney(f);
    const showFirst = () => {
      const s = f.querySelector('#f_startDate').value, rent = Number(f.querySelector('#f_rent').value.replace(/\D/g, ''));
      if (!s || !rent) return;
      const fm = firstMonthRent(rent, s);
      f.querySelector('[data-first]').textContent = `Hóa đơn đầu tiên: tiền nhà ${fm.days}/${fm.daysInMonth} ngày = ${money(fm.amount)} (từ ${dateVN(s)} đến hết tháng).`;
    };
    f.querySelector('#f_startDate').addEventListener('change', () => {
      const s = f.querySelector('#f_startDate').value, sug = s && suggestRent(s);
      if (sug && !st.contract) f.querySelector('#f_rent').value = sug.toLocaleString('vi-VN');
      showFirst();
    });
    f.querySelector('#f_rent').addEventListener('input', showFirst);
    showFirst();
  }
  function leave3(body) {
    const v = readForm(body.querySelector('form'), C_FIELDS);
    if (v.depositDate > v.startDate) throw new Error('Ngày đặt cọc không được sau ngày vào ở.');
    if (v.rent <= 0) throw new Error('Giá thuê phải lớn hơn 0.');
    st.contract = v;
  }

  // B4 — chỉ số đầu, mỗi loại một ô riêng theo nguồn nước của phòng.
  function rFields() {
    const ws = room()?.waterSources || [];
    return [{ key: 'electric', label: 'Chỉ số điện đầu (kWh)', type: 'number', min: 0, required: true },
      ...['tap', 'well'].filter(w => ws.includes(w)).map(w => ({ key: w, label: `Chỉ số ${WATER_SOURCES[w].toLowerCase()} đầu (m³)`, type: 'number', min: 0, required: true }))];
  }
  function step4(body) {
    if (!Object.keys(st.readings).length && room()?.lastFinalReadings) st.readings = { ...room().lastFinalReadings }; // FR-CON-06: số cuối khách trước
    const c = st.contract, fm = firstMonthRent(c.rent, c.startDate);
    const ws = room()?.waterSources || [];
    body.innerHTML = `<form class="card" novalidate>${formHtml(rFields(), st.readings)}
      ${ws.length ? '' : '<p class="muted">Phòng chưa chọn nguồn nước nên không cần chỉ số nước (nước tính theo người nếu có đơn giá).</p>'}</form>
      <div class="card"><h2>Kiểm tra lại</h2><p class="kv">
        <span>Phòng</span><b>${esc(room().code)} · ${esc(gName(room().groupId))}</b>
        <span>Đại diện</span><b>${esc(st.people.find(p => p.id === st.repId)?.fullName || '')}</b>
        <span>Số người</span><b>${st.people.length}</b>
        <span>Ngày vào</span><b>${dateVN(c.startDate)}</b>
        <span>Giá thuê</span><b>${money(c.rent)}</b>
        <span>Tiền cọc</span><b>${money(c.depositAmount)}</b>
        <span>Tiền nhà kỳ đầu</span><b>${money(fm.amount)} (${fm.days}/${fm.daysInMonth} ngày)</b></p>
        <p class="muted">Hóa đơn đầu tiên lập ở mục Hóa đơn (bước 5 của lộ trình).</p></div>`;
  }
  async function finish(body) {
    st.readings = readForm(body.querySelector('form'), rFields());
    const r = room();
    if (!await confirmBox('Hoàn tất nhận khách?', `Phòng ${r.code} chuyển sang "Đang thuê" với ${st.people.length} người ở.`, 'Hoàn tất')) return;
    const fresh = await getOne('rooms', r.id); // FR-CON-02
    if (fresh?.currentContractId) throw new Error('Phòng này vừa có hợp đồng khác. Mở lại danh sách phòng.');
    const c = st.contract;
    const contractId = await addRecord('contracts', {
      roomId: r.id, groupId: r.groupId, representativeId: st.repId,
      depositDate: c.depositDate, depositAmount: c.depositAmount, startDate: c.startDate, rent: c.rent,
      termMonths: c.termMonths || null, endDate: endDateOf(c.startDate, c.termMonths),
      status: 'active', rentMode: c.rentMode, settledAt: null,
      initialReadings: { electric: st.readings.electric, tap: st.readings.tap ?? null, well: st.readings.well ?? null },
    });
    const ordered = [st.people.find(p => p.id === st.repId), ...st.people.filter(p => p.id !== st.repId)];
    for (const [i, p] of ordered.entries()) {
      await addRecord('contractMembers', { contractId, tenantId: p.id, role: i === 0 ? 'rep' : 'member', memberNo: i, moveIn: c.startDate, moveOut: null });
    }
    await updateRecord('rooms', r.id, fresh, { status: 'occupied', currentContractId: contractId });
    try { const pend = JSON.parse(localStorage.getItem('qlnt.importPending') || '{}'); delete pend[r.id]; localStorage.setItem('qlnt.importPending', JSON.stringify(pend)); } catch { /* bỏ qua */ }
    toast('Đã nhận khách mới.');
    go('room:' + r.id);
  }

  draw();
}
