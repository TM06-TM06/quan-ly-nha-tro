// Loại phòng & giá thuê có hiệu lực — FR-CFG-02, BR-14. Chỉ Admin sửa (D-19).
// Đổi giá = thêm dòng giá mới có ngày hiệu lực; hóa đơn đã lập không đổi.
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { pickEffective } from '../../calc/rent.js';

export async function renderRoomTypes(root, ctx) {
  const { profile, go } = ctx;
  const [types, prices, rooms] = await Promise.all([listAll('roomTypes'), listAll('roomTypePrices'), listAll('rooms')]);
  types.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
  const edit = can(profile, 'prices.edit');
  const today = todayVN();

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Loại phòng & giá thuê</h1>
    <p class="muted">Đổi giá: bấm "Đặt giá mới" và chọn ngày bắt đầu áp dụng. Giá cũ vẫn giữ cho các tháng trước.</p>
    ${types.length ? '' : '<div class="card"><p>Chưa có loại phòng. Nếu mỗi phòng một giá, có thể tạo mỗi phòng một loại (vd "Phòng mặt tiền", "Phòng thường").</p></div>'}
    ${types.map(t => {
      const list = prices.filter(p => p.roomTypeId === t.id && p.active !== false).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
      const cur = pickEffective(list.slice(), today);
      return `<div class="card">
        <div class="row-between"><div><b>${esc(t.name)}</b> ${t.active === false ? '<span class="tag grey">Ngưng dùng</span>' : ''}<br>
          <small>${esc([t.description, t.maxPeople ? `tối đa ${t.maxPeople} người` : '', `${rooms.filter(r => r.roomTypeId === t.id).length} phòng`].filter(Boolean).join(' · '))}</small></div>
          <div class="big-num">${cur ? money(cur.rent) : '<span class="tag red">Chưa có giá</span>'}</div></div>
        ${list.length ? `<table class="tbl"><thead><tr><th>Áp dụng từ</th><th class="num">Giá thuê/tháng</th><th></th></tr></thead><tbody>
          ${list.map(p => `<tr><td>${dateVN(p.effectiveFrom)}</td><td class="num">${money(p.rent)}</td>
            <td>${p === cur ? '<span class="tag green">Đang áp dụng</span>' : p.effectiveFrom > today ? '<span class="tag blue">Sắp áp dụng</span>' : ''}
            ${edit && p.effectiveFrom > today ? `<button class="btn link" data-cancel="${p.id}">Hủy</button>` : ''}</td></tr>`).join('')}
        </tbody></table>` : ''}
        ${edit ? `<div class="row"><button class="btn primary" data-price="${t.id}">Đặt giá mới</button>
          <button class="btn secondary" data-edit="${t.id}">Sửa loại phòng</button></div>` : ''}
      </div>`;
    }).join('')}
    ${edit ? '<button class="btn primary big" data-add>＋ Thêm loại phòng</button>' : ''}
  </section>`;

  const tFields = [
    { key: 'name', label: 'Tên loại phòng', required: true },
    { key: 'description', label: 'Mô tả' },
    { key: 'maxPeople', label: 'Số người tối đa', type: 'number', min: 1, step: 1 },
    { key: 'active', label: 'Đang dùng', type: 'check' },
  ];
  const pFields = [
    { key: 'rent', label: 'Giá thuê mỗi tháng (đồng)', type: 'money', required: true },
    { key: 'effectiveFrom', label: 'Áp dụng từ ngày', type: 'date', required: true, today: true, hint: 'Tiền nhà của một tháng lấy giá có hiệu lực vào ngày 1 của tháng đó.' },
  ];

  root.querySelector('[data-back]').onclick = () => go('settings');
  root.querySelector('[data-add]')?.addEventListener('click', () =>
    formModal('Thêm loại phòng', [...tFields, ...pFields], { active: true }, async v => {
      const { rent, effectiveFrom, ...t } = v;
      if (types.some(x => x.name.toLowerCase() === t.name.toLowerCase())) throw new Error('Tên loại phòng này đã có.');
      const id = await addRecord('roomTypes', t);
      await addRecord('roomTypePrices', { roomTypeId: id, rent, effectiveFrom, active: true });
      toast('Đã thêm loại phòng.'); renderRoomTypes(root, ctx);
    }));
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const t = types.find(x => x.id === b.dataset.edit);
    formModal('Sửa loại phòng', tFields, t, async v => { await updateRecord('roomTypes', t.id, t, v); toast('Đã lưu.'); renderRoomTypes(root, ctx); });
  });
  root.querySelectorAll('[data-price]').forEach(b => b.onclick = () => {
    const t = types.find(x => x.id === b.dataset.price);
    formModal(`Giá mới: ${t.name}`, pFields, {}, async v => {
      if (prices.some(p => p.roomTypeId === t.id && p.active !== false && p.effectiveFrom === v.effectiveFrom)) throw new Error('Đã có giá cho đúng ngày này.');
      await addRecord('roomTypePrices', { roomTypeId: t.id, ...v, active: true });
      toast('Đã đặt giá mới.'); renderRoomTypes(root, ctx);
    });
  });
  root.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
    const p = prices.find(x => x.id === b.dataset.cancel);
    await updateRecord('roomTypePrices', p.id, p, { active: false }, 'Hủy giá chưa áp dụng');
    toast('Đã hủy.'); renderRoomTypes(root, ctx);
  });
}
