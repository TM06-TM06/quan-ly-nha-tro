// SCR-03 Danh sách phòng + FR-CFG-03 thêm/sửa phòng. Admin + User sửa (D-19); Chủ nhà chỉ xem.
// Trạng thái thu tiền (đã thu / chưa ghi số / còn nợ) sẽ hiện thêm ở bước 5–6.
import { esc, money, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { ROOM_STATUS, ROOM_STATUS_CLASS, WATER_SOURCES, opts } from '../../core/labels.js';
import { pickEffective } from '../../calc/rent.js';
import { roomStates } from '../../core/roomstate.js';
import { money as fmtMoney } from '../../core/format.js';

const FILTER_KEY = 'qlnt.roomsGroup';

export async function renderRooms(root, ctx) {
  const { profile, go } = ctx;
  const [groups, rooms, types, typePrices, contracts, readings, invoices] = await Promise.all([
    listAll('houseGroups'), listAll('rooms'), listAll('roomTypes'), listAll('roomTypePrices'), listAll('contracts'), listAll('meterReadings'), listAll('invoices')]);
  const states = roomStates({ rooms, contracts, readings, invoices, period: todayVN().slice(0, 7) });
  const activeGroups = groups.filter(g => g.active !== false).sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  const edit = can(profile, 'groups.edit');
  let gid = localStorage.getItem(FILTER_KEY) || '';
  if (gid && !groups.some(g => g.id === gid)) gid = '';

  const today = todayVN();
  const rentOf = typeId => pickEffective(typePrices.filter(p => p.roomTypeId === typeId), today)?.rent;
  const typeName = id => types.find(t => t.id === id)?.name || '—';
  const groupCode = id => groups.find(g => g.id === id)?.code || '';
  const sortRooms = list => list.sort((a, b) => (groupCode(a.groupId) + a.code).localeCompare(groupCode(b.groupId) + b.code, 'vi', { numeric: true }));

  const draw = () => {
    const shown = sortRooms(rooms.filter(r => !gid || r.groupId === gid));
    const counts = Object.keys(ROOM_STATUS).map(s => [s, shown.filter(r => r.status === s).length]).filter(([, n]) => n);
    root.innerHTML = `<section class="screen">
      <h1>Phòng</h1>
      ${activeGroups.length ? `<div class="seg filter">
        <button class="btn ${gid ? 'secondary' : 'primary'}" data-g="">Tất cả</button>
        ${activeGroups.map(g => `<button class="btn ${gid === g.id ? 'primary' : 'secondary'}" data-g="${g.id}">${esc(g.name)}</button>`).join('')}
      </div>` : `<div class="card"><p>Chưa có nhóm nhà. ${edit ? 'Vào Cài đặt → Nhóm nhà để tạo trước.' : ''}</p></div>`}
      <p class="muted">${shown.length} phòng${counts.length ? ' · ' + counts.map(([s, n]) => `${ROOM_STATUS[s]} ${n}`).join(' · ') : ''}</p>
      <div class="room-grid">${shown.map(r => `
        <button class="room-card ${states.get(r.id).cls}" data-room="${r.id}">
          <b class="code">${esc(r.code)}</b>
          <span class="status">${esc(states.get(r.id).label)}${states.get(r.id).debt ? ' ' + fmtMoney(states.get(r.id).debt) : ''}</span>
          <small>${esc(gid ? '' : groupCode(r.groupId) + ' · ')}${esc(typeName(r.roomTypeId))}</small>
          <small>${rentOf(r.roomTypeId) != null ? money(rentOf(r.roomTypeId)) : 'Chưa có giá'}</small>
        </button>`).join('')}</div>
      ${edit && activeGroups.length ? `<div class="row"><button class="btn primary" data-add>＋ Thêm phòng</button>
        <button class="btn secondary" data-bulk>＋ Thêm nhanh nhiều phòng</button></div>` : ''}
    </section>`;
    root.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { gid = b.dataset.g; localStorage.setItem(FILTER_KEY, gid); draw(); });
    root.querySelectorAll('[data-room]').forEach(b => b.onclick = () => go('room:' + b.dataset.room));
    root.querySelector('[data-add]')?.addEventListener('click', () => openRoom(null));
    root.querySelector('[data-bulk]')?.addEventListener('click', bulkAdd);
  };

  const typeOpts = types.filter(t => t.active !== false).map(t => [t.id, t.name]);
  function openRoom(r) {
    openRoomForm(r, { groups: activeGroups, types, rooms, defaultGroupId: gid, onSaved: () => renderRooms(root, ctx) });
  }

  function bulkAdd() {
    const bf = [
      { key: 'groupId', label: 'Nhóm nhà', type: 'select', required: true, options: activeGroups.map(g => [g.id, g.name]) },
      { key: 'codes', label: 'Các mã phòng, cách nhau bằng dấu phẩy', required: true, hint: 'Ví dụ: MT, P1-P8 (P1-P8 nghĩa là P1, P2 … P8).' },
      { key: 'roomTypeId', label: 'Loại phòng (chung cho các phòng này)', type: 'select', required: true, options: typeOpts },
      { key: 'waterSources', label: 'Nguồn nước', type: 'multi', options: opts(WATER_SOURCES) },
      { key: 'hasInternet', label: 'Có internet', type: 'check' },
    ];
    formModal('Thêm nhanh nhiều phòng', bf, { groupId: gid || activeGroups[0]?.id, waterSources: ['tap'] }, async v => {
      const codes = expandCodes(v.codes);
      if (!codes.length) throw new Error('Chưa nhập mã phòng.');
      const dup = codes.filter(c => rooms.some(r => r.groupId === v.groupId && r.code.toUpperCase() === c));
      if (dup.length) throw new Error(`Đã có: ${dup.join(', ')}.`);
      for (const code of codes) {
        await addRecord('rooms', { groupId: v.groupId, code, roomTypeId: v.roomTypeId, area: null, waterSources: v.waterSources,
          hasInternet: v.hasInternet, status: 'vacant', note: null, currentContractId: null });
      }
      toast(`Đã thêm ${codes.length} phòng.`); renderRooms(root, ctx);
    }, { okLabel: 'Thêm' });
  }

  draw();
}

/** 'MT, P1-P8' → ['MT','P1',…,'P8']. */
export function expandCodes(s) {
  const out = [];
  for (const part of String(s).split(/[,;\n]+/).map(x => x.trim().toUpperCase()).filter(Boolean)) {
    const m = /^([A-Z]*)(\d+)\s*-\s*\1?(\d+)$/.exec(part);
    if (m && Number(m[3]) >= Number(m[2]) && Number(m[3]) - Number(m[2]) < 200) {
      for (let i = Number(m[2]); i <= Number(m[3]); i++) out.push(m[1] + i);
    } else out.push(part);
  }
  return [...new Set(out)];
}

/** Hộp thêm/sửa phòng — FR-CFG-03. Dùng ở màn hình Phòng và Chi tiết phòng. */
export function openRoomForm(r, { groups, types, rooms, defaultGroupId = '', onSaved }) {
  const activeGroups = groups.filter(g => g.active !== false);
  const typeOpts = types.filter(t => t.active !== false).map(t => [t.id, t.name]);
  const isNew = !r;
  const fields = [
    { key: 'groupId', label: 'Nhóm nhà', type: 'select', required: true, options: activeGroups.map(g => [g.id, g.name]) },
    { key: 'code', label: 'Mã phòng (vd P1, MT)', required: true },
    { key: 'roomTypeId', label: 'Loại phòng', type: 'select', required: true, options: typeOpts,
      hint: typeOpts.length ? 'Giá thuê lấy theo loại phòng.' : 'Chưa có loại phòng: Admin tạo ở Cài đặt → Loại phòng & giá thuê.' },
    { key: 'area', label: 'Diện tích (m²)', type: 'number', min: 0 },
    { key: 'waterSources', label: 'Nguồn nước', type: 'multi', options: opts(WATER_SOURCES) },
    { key: 'hasInternet', label: 'Có internet', type: 'check' },
    { key: 'status', label: 'Trạng thái', type: 'select', required: true, options: opts(ROOM_STATUS),
      hint: isNew ? '' : 'Trạng thái tự đổi khi nhận khách mới và khi tất toán.' },
    { key: 'note', label: 'Ghi chú', type: 'textarea' },
  ];
  const init = r || { groupId: defaultGroupId || activeGroups[0]?.id, status: 'vacant', waterSources: ['tap'], hasInternet: false };
  formModal(isNew ? 'Thêm phòng' : `Sửa phòng ${r.code}`, fields, init, async v => {
    v.code = v.code.toUpperCase();
    if (rooms.some(x => x.id !== r?.id && x.groupId === v.groupId && x.code.toUpperCase() === v.code)) throw new Error(`Phòng ${v.code} đã có trong nhóm này.`);
    if (r?.currentContractId && ['vacant', 'reserved'].includes(v.status)) throw new Error('Phòng đang có hợp đồng, chưa đổi sang Trống/Đã cọc được. Tất toán hợp đồng trước.');
    if (isNew) await addRecord('rooms', { ...v, currentContractId: null });
    else await updateRecord('rooms', r.id, r, v);
    toast('Đã lưu phòng.'); onSaved?.();
  });
}
