// Nhập danh sách người ở từ file Excel (vd "Du lieu nhap san - Cong Hoa.xlsx") và xếp thẳng vào phòng — FR-TEN-01, FR-CON-01.
// File chỉ đọc trên máy đang mở app; dữ liệu ghi thẳng vào Firestore. Luôn xem trước, kiểm tra rồi mới ghi.
import { esc, dateVN, todayVN, money } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { listAll, addRecord } from '../../core/data.js';
import { ensureContract, addMember, defaultStartForExisting } from '../../core/contracts.js';
import { pickEffective } from '../../calc/rent.js';
import { readXlsx, excelDate, plain } from '../../core/xlsxread.js';
import { idNumberProblem } from '../../core/cccd.js';
import { getFirebase } from '../../core/firebase.js';

// Tiêu đề cột (đã bỏ dấu) → trường. Thứ tự quan trọng: mẫu cụ thể đứng trước.
const COLS = [
  ['idIssueDate', /ngay cap/], ['dob', /ngay sinh/], ['moveIn', /ngay (vao|den)/],
  ['docType', /loai giay/], ['idNumber', /(so )?(cccd|dinh danh|can cuoc)|so giay/],
  ['fullName', /ho (va )?ten/], ['room', /^phong|ma phong/], ['role', /vai tro|dai dien/],
  ['gender', /gioi/], ['address', /thuong tru|dia chi|noi o/], ['phone', /dien thoai|sdt/], ['plate', /bien so/],
  ['tempReg', /tam tru/], ['note', /ghi chu/],
];

const yes = v => /^(co|x|roi|da|yes|y|1|true)\b/.test(plain(v));
const num = v => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : Number(String(v).replace(/[.,\s]/g, '').replace(/[^\d-]/g, '')); return Number.isFinite(n) ? n : null; };

// Sheet "Phong" (không bắt buộc): giá thuê, cọc, chỉ số đầu từng phòng.
const RCOLS = [['code', /ma phong/], ['typeName', /loai phong/], ['rent', /gia thue/], ['depositDate', /ngay coc/], ['depositAmount', /tien coc/],
  ['startDate', /ngay (vao|bat dau)/], ['electric', /dien dau|chi so dien/], ['tap', /nuoc may/], ['well', /nuoc gieng/], ['water', /nguon nuoc/], ['internet', /internet/]];

export function extractRooms(book) {
  for (const rows of Object.values(book)) {
    for (let h = 0; h < Math.min(rows.length, 15); h++) {
      const map = {};
      (rows[h] || []).forEach((c, i) => { const p = plain(c); const hit = p && RCOLS.find(([k, re]) => !(k in map) && re.test(p)); if (hit) map[hit[0]] = i; });
      if (!('code' in map) || !('rent' in map || 'depositAmount' in map || 'electric' in map)) continue;
      const out = {};
      for (const r of rows.slice(h + 1)) {
        const get = k => (k in map ? r?.[map[k]] : null);
        const code = String(get('code') ?? '').trim().toUpperCase(); if (!code) continue;
        const w = plain(get('water'));
        out[code] = { code, typeName: get('typeName') ? String(get('typeName')).trim() : null, rent: num(get('rent')), depositAmount: num(get('depositAmount')),
          depositDate: excelDate(get('depositDate')), startDate: excelDate(get('startDate')),
          readings: { electric: num(get('electric')), tap: num(get('tap')), well: num(get('well')) },
          waterSources: w ? [...(/may/.test(w) ? ['tap'] : []), ...(/gieng/.test(w) ? ['well'] : [])] : null, hasInternet: 'internet' in map ? yes(get('internet')) : null };
      }
      return out;
    }
  }
  return {};
}

export function mapHeader(row) {
  const map = {};
  row.forEach((h, i) => {
    const p = plain(h); if (!p) return;
    const hit = COLS.find(([k, re]) => !(k in map) && re.test(p));
    if (hit) map[hit[0]] = i;
  });
  return map;
}

/** Tìm sheet người ở + dòng tiêu đề; trả về danh sách bản ghi thô. */
export function extractPeople(book) {
  const names = Object.keys(book);
  const order = [...names.filter(n => /nguoi|khach/.test(plain(n))), ...names];
  for (const name of order) {
    const rows = book[name];
    for (let h = 0; h < Math.min(rows.length, 15); h++) {
      const map = mapHeader(rows[h] || []);
      if ('fullName' in map && 'room' in map) {
        const out = [];
        for (let i = h + 1; i < rows.length; i++) {
          const r = rows[i] || [], get = k => (k in map ? r[map[k]] : null);
          if (!get('fullName')) continue;
          out.push({ line: i + 1, room: String(get('room') ?? '').trim().toUpperCase(), fullName: String(get('fullName')).trim().replace(/\s+/g, ' ').toUpperCase(),
            role: plain(get('role')), docRaw: plain(get('docType')),
            idNumber: get('idNumber') == null ? null : String(get('idNumber')).replace(/\D/g, '').padStart(String(get('idNumber')).replace(/\D/g, '').length === 11 ? 12 : 0, '0') || null,
            dob: excelDate(get('dob')), gender: /^nu/.test(plain(get('gender'))) ? 'female' : /^nam/.test(plain(get('gender'))) ? 'male' : null,
            address: get('address') ? String(get('address')).trim() : null, idIssueDate: excelDate(get('idIssueDate')),
            phone: get('phone') ? String(get('phone')).trim() : null, plate: get('plate') ? String(get('plate')).trim() : null,
            moveIn: excelDate(get('moveIn')), tempReg: yes(get('tempReg')), note: get('note') ? String(get('note')).trim() : null });
        }
        return { sheet: name, map, people: out };
      }
    }
  }
  throw new Error('Không tìm thấy sheet có cột "Họ và tên" và "Phòng".');
}

export async function renderImport(root, ctx) {
  const { go } = ctx;
  const [groups, rooms, tenants, types, typePrices, contracts, members] = await Promise.all([listAll('houseGroups'), listAll('rooms'), listAll('tenants'),
    listAll('roomTypes'), listAll('roomTypePrices'), listAll('contracts'), listAll('contractMembers').catch(() => [])]);
  const activeGroups = groups.filter(g => g.active !== false);
  const today = todayVN();
  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Khách thuê</button>
    <h1>Nhập người ở từ Excel và xếp vào phòng</h1>
    <div class="card"><p>File được đọc ngay trên máy này, không gửi đi đâu khác. Cần sheet có cột <b>Phòng</b> và <b>Họ và tên</b>. Nếu file có thêm sheet phòng (Mã phòng, Giá thuê, Tiền cọc, Chỉ số điện/nước đầu) thì app lấy luôn; ô trống thì bổ sung sau trong từng phòng.</p>
      <label class="field"><span>Nhóm nhà của các phòng trong file</span><select data-g>${activeGroups.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Bắt đầu tính tiền trong app từ ngày</span><input type="date" data-start value="${defaultStartForExisting(today)}">
        <small class="hint">Khách đang ở sẵn: để ngày 1 tháng trước. Hóa đơn tháng này sẽ tính điện nước từ số chốt tháng trước (chỉ số đầu).</small></label>
      <label class="btn primary file-btn">📁 Chọn file Excel (.xlsx)<input type="file" accept=".xlsx" hidden data-file></label></div>
    <div data-preview></div>
  </section>`;
  root.querySelector('[data-back]').onclick = () => go('tenants');
  if (!activeGroups.length) { root.querySelector('.card').insertAdjacentHTML('beforeend', '<p class="form-err">Chưa có nhóm nhà. Tạo nhóm nhà trước (Cài đặt → Nhóm nhà).</p>'); return; }
  let last = null;
  const redraw = () => last && preview(last, root.querySelector('[data-g]').value, root.querySelector('[data-start]').value || defaultStartForExisting(today));
  root.querySelector('[data-g]').onchange = redraw;
  root.querySelector('[data-start]').onchange = redraw;
  root.querySelector('[data-file]').onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    try { const book = await readXlsx(file); last = { ...extractPeople(book), roomInfo: extractRooms(book) }; redraw(); }
    catch (e) { toast(e.message, 'err', 6000); }
    ev.target.value = '';
  };

  const liveContracts = contracts.filter(c => c.status !== 'settled' && !c.cancelled);
  const liveIds = new Set(liveContracts.map(c => c.id));
  const roomOfTenant = new Map(members.filter(m => liveIds.has(m.contractId) && (!m.moveOut || m.moveOut > today))
    .map(m => [m.tenantId, liveContracts.find(c => c.id === m.contractId)?.roomId]));
  const findTenant = p => tenants.find(t => p.idNumber && t.idNumber === p.idNumber)
    || tenants.find(t => t.fullName === p.fullName && p.dob && t.dob === p.dob);
  const rentOf = (typeId, date) => pickEffective(typePrices.filter(x => x.roomTypeId === typeId), date.slice(0, 8) + '01')?.rent ?? null;

  function preview({ sheet, people, roomInfo }, gid, start) {
    const groomCodes = new Map(rooms.filter(r => r.groupId === gid).map(r => [r.code.toUpperCase(), r]));
    for (const p of people) {
      p.docType = /khai sinh/.test(p.docRaw) || (!p.idNumber && p.dob && Number(today.slice(0, 4)) - Number(p.dob.slice(0, 4)) < 15) ? 'birth_cert' : 'cccd';
      p.problems = []; p.note2 = null;
      if (!p.room) p.problems.push('Thiếu mã phòng');
      p.tenant = findTenant(p) || null;
      if (!p.tenant) {
        if (!p.dob) p.problems.push('Thiếu ngày sinh');
        const prob = idNumberProblem(p, today); if (prob) p.problems.push(prob);
      }
      const inRoom = p.tenant && roomOfTenant.get(p.tenant.id);
      const target = groomCodes.get(p.room);
      if (inRoom && inRoom === target?.id) p.note2 = 'Đã ở phòng này';
      else if (inRoom) p.problems.push(`Đang ở phòng ${rooms.find(r => r.id === inRoom)?.code || 'khác'} (xóa khỏi phòng đó trước)`);
    }
    const ok = people.filter(p => !p.problems.length && !p.note2);
    const codes = [...new Set(people.map(p => p.room).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    const plan = codes.map(code => {
      const room = groomCodes.get(code), info = roomInfo[code] || {};
      const contract = room?.currentContractId ? liveContracts.find(c => c.id === room.currentContractId) : null;
      const typeId = room?.roomTypeId || types.find(t => info.typeName && plain(t.name) === plain(info.typeName))?.id || null;
      const rent = info.rent ?? (typeId ? rentOf(typeId, start) : null);
      const miss = contract ? [] : [rent == null && 'giá thuê', info.depositAmount == null && 'tiền cọc', info.readings?.electric == null && 'chỉ số đầu'].filter(Boolean);
      return { code, room, info, contract, typeId, rent, miss, people: people.filter(p => p.room === code) };
    });
    const nNew = ok.filter(p => !p.tenant).length;
    const box = root.querySelector('[data-preview]');
    box.innerHTML = `<div class="card"><h2>Xem trước: sheet "${esc(sheet)}"</h2>
      <p>${people.length} người trong ${codes.length} phòng · <b>${ok.length} sẽ xếp vào phòng</b> (${nNew} hồ sơ mới, ${ok.length - nNew} đã có hồ sơ) · ${people.filter(p => p.note2).length} đã ở đúng phòng · ${people.filter(p => p.problems.length).length} cần sửa trong file</p>
      ${plan.map(r => `<h3>Phòng ${esc(r.code)} ${r.room ? '' : '<span class="tag blue">sẽ tạo phòng mới</span>'}</h3>
        <p class="muted">${r.contract ? `Đã có hợp đồng từ ${dateVN(r.contract.startDate)}: chỉ thêm người.` : `Hợp đồng mới từ ${dateVN(start)} · giá thuê ${r.rent != null ? money(r.rent) : '—'} · cọc ${r.info.depositAmount != null ? money(r.info.depositAmount) : '—'}`}
        ${r.miss.length ? `<br><span class="tag yellow">Còn thiếu: ${r.miss.join(', ')} (bổ sung sau trong phòng)</span>` : ''}</p>
        <table class="tbl"><tbody>${r.people.map(p => `<tr>
        <td>${/dai dien/.test(p.role) ? '⭐ ' : ''}${esc(p.fullName)}<br><small>${p.dob ? dateVN(p.dob) : '—'} · ${p.idNumber ? esc(p.idNumber) : p.docType === 'birth_cert' ? 'Giấy khai sinh' : '—'}</small></td>
        <td>${p.problems.length ? `<span class="tag red">${esc(p.problems.join('; '))}</span>` : p.note2 ? `<span class="tag grey">${p.note2}</span>` : p.tenant ? '<span class="tag green">Xếp vào (hồ sơ có sẵn)</span>' : '<span class="tag green">Tạo hồ sơ + xếp vào</span>'}</td></tr>`).join('')}</tbody></table>`).join('')}
      <label class="check"><input type="checkbox" data-consent><span>Các khách trong file đã đồng ý cho lưu và xử lý dữ liệu cá nhân</span></label>
      <button class="btn primary big" data-go ${ok.length ? '' : 'disabled'}>Nhập và xếp ${ok.length} người vào phòng</button></div>`;
    box.querySelector('[data-go]').onclick = async () => {
      if (!box.querySelector('[data-consent]').checked) return toast('Cần xác nhận khách đã đồng ý lưu dữ liệu.', 'err');
      if (!await confirmBox(`Xếp ${ok.length} người vào phòng?`, 'Phòng chưa có hợp đồng sẽ được tạo hợp đồng; thông tin còn thiếu bổ sung sau trong từng phòng (nút Sửa hợp đồng).', 'Nhập')) return;
      const { fb } = await getFirebase();
      const btn = box.querySelector('[data-go]'); btn.disabled = true;
      let n = 0; const done = [], fails = [];
      for (const r of plan) {
        const list = r.people.filter(p => ok.includes(p));
        if (!list.length) continue;
        try {
          let room = r.room;
          if (!room) {
            const data = { groupId: gid, code: r.code, roomTypeId: r.typeId, area: null, waterSources: r.info.waterSources?.length ? r.info.waterSources : ['tap'],
              hasInternet: !!r.info.hasInternet, status: 'vacant', note: null, currentContractId: null };
            room = { id: await addRecord('rooms', data), ...data }; rooms.push(room);
          }
          const { contract } = await ensureContract(room.id, { startDate: start, rent: r.rent, depositAmount: r.info.depositAmount ?? null,
            depositDate: r.info.depositDate || r.info.startDate || start, initialReadings: r.info.readings });
          // Đại diện trước: theo cột Vai trò, không có thì người lớn tuổi nhất.
          const order = [...list].sort((a, b) => (/dai dien/.test(b.role) - /dai dien/.test(a.role)) || (a.dob || '9').localeCompare(b.dob || '9'));
          for (const p of order) {
            btn.textContent = `Đang xếp ${++n}/${ok.length}…`;
            let tid = p.tenant?.id;
            if (!tid) {
              const rec = { fullName: p.fullName, docType: p.docType, idNumber: p.idNumber, dob: p.dob, gender: p.gender, address: p.address,
                idIssueDate: p.idIssueDate, phone: p.phone, plate: p.plate, tempRegistered: !!p.tempReg, consentAt: fb.serverTimestamp(), note: p.note };
              tid = await addRecord('tenants', rec); tenants.push({ id: tid, ...rec });
            }
            await addMember(contract, tid, { role: p === order[0] ? 'rep' : 'member', moveIn: p.moveIn && p.moveIn > start ? p.moveIn : start });
            roomOfTenant.set(tid, room.id);
          }
          done.push(room);
        } catch (e) { fails.push(`Phòng ${r.code}: ${e.message}`); }
      }
      localStorage.removeItem('qlnt.importPending');
      toast(`Đã xếp ${n} người vào ${done.length} phòng.`);
      box.innerHTML = `<div class="card"><h2>Đã xếp ${n} người vào ${done.length} phòng</h2>
        ${fails.length ? `<p class="form-err">${fails.map(esc).join('<br>')}</p>` : ''}
        <p>Mở từng phòng để kiểm tra và bổ sung giá thuê, tiền cọc, chỉ số điện nước đầu (nút <b>✏️ Sửa hợp đồng</b>).</p>
        ${done.map(r => `<button class="btn secondary" data-room="${r.id}">Phòng ${esc(r.code)}</button>`).join(' ')}</div>`;
      box.querySelectorAll('[data-room]').forEach(b => b.onclick = () => go('room:' + b.dataset.room));
    };
  }
}
