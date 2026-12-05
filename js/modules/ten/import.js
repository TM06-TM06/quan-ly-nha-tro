// Nhập danh sách người ở từ file Excel (vd "Du lieu nhap san - Cong Hoa.xlsx") — hỗ trợ FR-TEN-01, FR-CON-01.
// File chỉ đọc trên máy đang mở app; dữ liệu ghi thẳng vào Firestore. Luôn xem trước, kiểm tra rồi mới ghi.
import { esc, dateVN, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { listAll, addRecord } from '../../core/data.js';
import { readXlsx, excelDate, plain } from '../../core/xlsxread.js';
import { idNumberProblem } from '../../core/cccd.js';
import { getFirebase } from '../../core/firebase.js';

// Tiêu đề cột (đã bỏ dấu) → trường. Thứ tự quan trọng: mẫu cụ thể đứng trước.
const COLS = [
  ['idIssueDate', /ngay cap/], ['dob', /ngay sinh/], ['moveIn', /ngay (vao|den)/],
  ['docType', /loai giay/], ['idNumber', /(so )?(cccd|dinh danh|can cuoc)|so giay/],
  ['fullName', /ho (va )?ten/], ['room', /^phong|ma phong/], ['role', /vai tro|dai dien/],
  ['gender', /gioi/], ['address', /thuong tru|dia chi|noi o/], ['phone', /dien thoai|sdt/], ['plate', /bien so/],
  ['note', /ghi chu/],
];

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
            moveIn: excelDate(get('moveIn')), note: get('note') ? String(get('note')).trim() : null });
        }
        return { sheet: name, map, people: out };
      }
    }
  }
  throw new Error('Không tìm thấy sheet có cột "Họ và tên" và "Phòng".');
}

export async function renderImport(root, ctx) {
  const { go } = ctx;
  const [groups, rooms, tenants] = await Promise.all([listAll('houseGroups'), listAll('rooms'), listAll('tenants')]);
  const activeGroups = groups.filter(g => g.active !== false);
  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Khách thuê</button>
    <h1>Nhập người ở từ file Excel</h1>
    <div class="card"><p>File được đọc ngay trên máy này, không gửi đi đâu khác. Cần có cột <b>Phòng</b> và <b>Họ và tên</b>; các cột khác (Số CCCD, Ngày sinh, Giới tính, Nơi thường trú, Ngày cấp, Vai trò…) có thì nhập.</p>
      <label class="field"><span>Nhóm nhà của các phòng trong file</span><select data-g>${activeGroups.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label>
      <label class="btn primary file-btn">📁 Chọn file Excel (.xlsx)<input type="file" accept=".xlsx" hidden data-file></label></div>
    <div data-preview></div>
  </section>`;
  root.querySelector('[data-back]').onclick = () => go('tenants');
  if (!activeGroups.length) { root.querySelector('.card').insertAdjacentHTML('beforeend', '<p class="form-err">Chưa có nhóm nhà. Tạo nhóm nhà và phòng trước (Cài đặt).</p>'); return; }
  root.querySelector('[data-file]').onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    try { preview(extractPeople(await readXlsx(file)), root.querySelector('[data-g]').value); }
    catch (e) { toast(e.message, 'err', 6000); }
    ev.target.value = '';
  };

  function preview({ sheet, people }, gid) {
    const today = todayVN();
    const groomCodes = new Map(rooms.filter(r => r.groupId === gid).map(r => [r.code.toUpperCase(), r]));
    const known = new Set(tenants.map(t => t.idNumber).filter(Boolean));
    for (const p of people) {
      p.docType = /khai sinh/.test(p.docRaw) || (!p.idNumber && p.dob && Number(today.slice(0, 4)) - Number(p.dob.slice(0, 4)) < 15) ? 'birth_cert' : 'cccd';
      p.problems = [];
      if (!groomCodes.has(p.room)) p.problems.push(`Không có phòng "${p.room}" trong nhóm này`);
      if (!p.dob) p.problems.push('Thiếu ngày sinh');
      const prob = idNumberProblem(p, today); if (prob) p.problems.push(prob);
      p.exists = p.idNumber && known.has(p.idNumber);
    }
    const ok = people.filter(p => !p.problems.length && !p.exists);
    const byRoom = [...new Set(people.map(p => p.room))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    const box = root.querySelector('[data-preview]');
    box.innerHTML = `<div class="card"><h2>Xem trước: sheet "${esc(sheet)}"</h2>
      <p>${people.length} người · <b>${ok.length} sẽ nhập</b> · ${people.filter(p => p.exists).length} đã có hồ sơ (bỏ qua) · ${people.filter(p => p.problems.length).length} cần sửa trong file</p>
      ${byRoom.map(room => `<h3>Phòng ${esc(room)}</h3><table class="tbl"><tbody>${people.filter(p => p.room === room).map(p => `<tr>
        <td>${/dai dien/.test(p.role) ? '⭐ ' : ''}${esc(p.fullName)}<br><small>${p.dob ? dateVN(p.dob) : '—'} · ${p.idNumber ? esc(p.idNumber) : p.docType === 'birth_cert' ? 'Giấy khai sinh' : '—'}</small></td>
        <td>${p.problems.length ? `<span class="tag red">${esc(p.problems.join('; '))}</span>` : p.exists ? '<span class="tag grey">Đã có</span>' : '<span class="tag green">Nhập</span>'}</td></tr>`).join('')}</tbody></table>`).join('')}
      <label class="check"><input type="checkbox" data-consent><span>Các khách trong file đã đồng ý cho lưu và xử lý dữ liệu cá nhân</span></label>
      <button class="btn primary big" data-go ${ok.length ? '' : 'disabled'}>Nhập ${ok.length} người</button></div>`;
    box.querySelector('[data-go]').onclick = async () => {
      if (!box.querySelector('[data-consent]').checked) return toast('Cần xác nhận khách đã đồng ý lưu dữ liệu.', 'err');
      if (!await confirmBox(`Nhập ${ok.length} người?`, 'Hồ sơ được tạo trong mục Khách thuê. Sau đó bạn mở từng phòng để tạo hợp đồng.', 'Nhập')) return;
      const { fb } = await getFirebase();
      const btn = box.querySelector('[data-go]'); btn.disabled = true;
      const created = {};
      for (const [i, p] of ok.entries()) {
        btn.textContent = `Đang nhập ${i + 1}/${ok.length}…`;
        const id = await addRecord('tenants', { fullName: p.fullName, docType: p.docType, idNumber: p.idNumber, dob: p.dob, gender: p.gender, address: p.address,
          idIssueDate: p.idIssueDate, phone: p.phone, plate: p.plate, tempRegistered: false, consentAt: fb.serverTimestamp(), note: p.note });
        (created[p.room] ||= []).push({ id, rep: /dai dien/.test(p.role), moveIn: p.moveIn });
      }
      // Ghi nhớ danh sách theo phòng để trình "Khách mới" điền sẵn người ở.
      const pending = Object.fromEntries(Object.entries(created).map(([code, list]) => [groomCodes.get(code).id, list]));
      localStorage.setItem('qlnt.importPending', JSON.stringify(pending));
      toast(`Đã nhập ${ok.length} người.`);
      box.innerHTML = `<div class="card"><h2>Đã nhập ${ok.length} người</h2><p>Bước tiếp theo: tạo hợp đồng cho từng phòng. Người ở của phòng sẽ được điền sẵn.</p>
        ${Object.keys(pending).map(rid => { const r = rooms.find(x => x.id === rid); return `<button class="btn secondary" data-room="${rid}" ${r.currentContractId ? 'disabled' : ''}>Phòng ${esc(r.code)}: ${pending[rid].length} người${r.currentContractId ? ' (đã có hợp đồng)' : ''}</button>`; }).join(' ')}</div>`;
      box.querySelectorAll('[data-room]').forEach(b => b.onclick = () => go('newtenant:' + b.dataset.room));
    };
  }
}
