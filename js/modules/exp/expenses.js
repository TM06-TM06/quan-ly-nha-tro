// SCR-12 Chi phí — FR-EXP-01, 02. Không xóa: hủy có lý do (FR-SYS-09). Loại 'Điện tổng EVN' cần kỳ + kWh (BR-12).
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { imageToDataUrl } from '../../core/image.js';

const DEFAULT_CATS = [['Điện tổng EVN', 'evn_electric'], ['Nước tổng', null], ['Sửa chữa', null], ['Internet', null], ['Rác', null], ['Khác', null]];

export async function ensureCategories() {
  let cats = await listAll('expenseCategories');
  if (!cats.length) { for (const [name, systemCode] of DEFAULT_CATS) await addRecord('expenseCategories', { name, systemCode }); cats = await listAll('expenseCategories'); }
  return cats;
}

export async function renderExpenses(root, ctx) {
  const { profile, go } = ctx;
  const edit = can(profile, 'expenses.edit');
  const [groups, rooms, cats, expenses] = await Promise.all([listAll('houseGroups'), listAll('rooms'), edit ? ensureCategories() : listAll('expenseCategories'), listAll('expenses')]);
  let month = ctx.arg || todayVN().slice(0, 7);
  const catName = id => cats.find(c => c.id === id)?.name || '';
  const isEvn = id => cats.find(c => c.id === id)?.systemCode === 'evn_electric';
  const draw = () => {
    const list = expenses.filter(e => e.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
    const live = list.filter(e => !e.cancelled);
    root.innerHTML = `<section class="screen">
      <h1>Chi phí</h1>
      <label class="row">Tháng <input type="month" data-m value="${month}" style="width:auto"></label>
      <p class="muted">${live.length} khoản · tổng ${money(live.reduce((s, e) => s + e.amount, 0))}</p>
      ${edit ? '<button class="btn primary big" data-add>＋ Thêm chi phí</button>' : ''}
      <div class="list">${list.map(e => `<div class="card ${e.cancelled ? 'cancelled' : ''}"><div class="row-between">
        <div><b>${esc(catName(e.categoryId))}</b> · ${esc(groups.find(g => g.id === e.groupId)?.name || '')}${e.roomId ? ' · phòng ' + esc(rooms.find(r => r.id === e.roomId)?.code || '') : ' · chung'}<br>
          <small>${dateVN(e.date)} · ${esc(e.description || '')}${e.evnPeriod ? ` · EVN tháng ${esc(e.evnPeriod)}, ${e.evnKwh} kWh` : ''}${e.cancelled ? ' · ĐÃ HỦY: ' + esc(e.cancelReason || '') : ''}</small></div>
        <b>${money(e.amount)}</b></div>
        ${e.photo ? `<details><summary>Ảnh chứng từ</summary><img class="idphoto" src="${e.photo}" alt=""></details>` : ''}
        ${edit && !e.cancelled ? `<button class="btn link" data-cancel="${e.id}">Hủy khoản này</button>` : ''}</div>`).join('') || '<p class="muted">Chưa có chi phí tháng này.</p>'}</div>
    </section>`;
    root.querySelector('[data-m]').onchange = ev => { if (ev.target.value) { month = ev.target.value; draw(); } };
    root.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => {
      const e = expenses.find(x => x.id === b.dataset.cancel);
      formModal('Hủy chi phí', [{ key: 'reason', label: 'Lý do hủy (bắt buộc)', required: true }], {}, async v => {
        await updateRecord('expenses', e.id, e, { cancelled: true, cancelReason: v.reason }, v.reason);
        Object.assign(e, { cancelled: true, cancelReason: v.reason }); toast('Đã hủy.'); draw();
      });
    });
    root.querySelector('[data-add]')?.addEventListener('click', add);
  };
  function add() {
    let photo = null;
    const active = groups.filter(g => g.active !== false);
    const f = formModal('Thêm chi phí', [
      { key: 'groupId', label: 'Nhóm nhà', type: 'select', required: true, options: active.map(g => [g.id, g.name]) },
      { key: 'categoryId', label: 'Loại chi phí', type: 'select', required: true, options: cats.map(c => [c.id, c.name]) },
      { key: 'roomId', label: 'Phòng (để trống = chi phí chung)', type: 'select', options: rooms.map(r => [r.id, `${groups.find(g => g.id === r.groupId)?.code || ''} ${r.code}`]) },
      { key: 'amount', label: 'Số tiền (đồng)', type: 'money', required: true },
      { key: 'date', label: 'Ngày chi', type: 'date', required: true, today: true },
      { key: 'description', label: 'Nội dung' },
      { key: 'evnPeriod', label: 'Hóa đơn EVN của tháng tiêu thụ (vd 2026-11)', hint: 'Chỉ cho loại Điện tổng EVN.' },
      { key: 'evnKwh', label: 'Số kWh trên hóa đơn EVN', type: 'number', min: 0 },
    ], { groupId: active[0]?.id }, async v => {
      if (!(v.amount > 0)) throw new Error('Số tiền phải lớn hơn 0.');
      if (isEvn(v.categoryId)) {
        if (!/^\d{4}-\d{2}$/.test(v.evnPeriod || '')) throw new Error('Nhập tháng tiêu thụ EVN dạng YYYY-MM, vd 2026-11.');
        if (!(v.evnKwh > 0)) throw new Error('Nhập số kWh trên hóa đơn EVN.');
        if (v.roomId) throw new Error('Điện tổng EVN là chi phí chung, không chọn phòng.');
      } else { v.evnPeriod = null; v.evnKwh = null; }
      if (v.roomId && rooms.find(r => r.id === v.roomId)?.groupId !== v.groupId) throw new Error('Phòng không thuộc nhóm nhà đã chọn.');
      const id = await addRecord('expenses', { ...v, roomId: v.roomId || null, photo, approved: true, cancelled: false });
      expenses.push({ id, ...v, photo }); month = v.date.slice(0, 7); toast('Đã lưu chi phí.'); draw();
    }, { extraHtml: '<div class="field"><span><b>Ảnh chứng từ (tùy chọn)</b></span><label class="btn secondary file-btn">📷 Chụp / chọn ảnh<input type="file" accept="image/*" hidden data-photo></label><img class="idphoto" data-prev hidden alt=""></div>' });
    f.querySelector('[data-photo]').onchange = async ev => {
      const file = ev.target.files[0]; if (!file) return;
      try { photo = await imageToDataUrl(file, { maxDim: 1100 }); const p = f.querySelector('[data-prev]'); p.src = photo; p.hidden = false; } catch (e) { toast(e.message, 'err'); }
    };
  }
  draw();
}
