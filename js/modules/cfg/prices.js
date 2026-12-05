// Đơn giá dịch vụ có hiệu lực — FR-CFG-04, BR-06, BR-14. Chỉ Admin sửa (D-19).
// Mỗi khoản: cách tính + đơn giá + ngày hiệu lực; có thể đặt riêng cho 1 nhóm nhà (trống = mọi nhóm).
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { PRICE_ITEMS, PRICE_METHODS, opts } from '../../core/labels.js';
import { pickEffective } from '../../calc/rent.js';

export async function renderPrices(root, ctx) {
  const { profile, go } = ctx;
  const [rules, groups] = await Promise.all([listAll('priceRules'), listAll('houseGroups')]);
  const edit = can(profile, 'prices.edit');
  const today = todayVN();
  const live = rules.filter(r => r.active !== false);
  const gName = id => id ? (groups.find(g => g.id === id)?.name || '?') : 'Mọi nhóm nhà';
  const unit = (item, method) => method === 'per_unit' ? (item === 'electric_fixed' ? '/kWh' : '/m³') : method === 'per_person' ? '/người/tháng' : '/phòng/tháng';

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Đơn giá dịch vụ</h1>
    <p class="muted">Khoản có đơn giá 0 đ sẽ không hiện trên hóa đơn. Điện tính bậc thang thì xem "Biểu giá điện". Đổi giá: thêm đơn giá mới có ngày áp dụng.</p>
    ${Object.entries(PRICE_ITEMS).map(([item, label]) => {
      const list = live.filter(r => r.item === item).sort((a, b) => (a.groupId || '').localeCompare(b.groupId || '') || b.effectiveFrom.localeCompare(a.effectiveFrom));
      const scopes = [null, ...groups.map(g => g.id)];
      const current = new Set(scopes.map(g => pickEffective(list.filter(r => (r.groupId ?? null) === g), today, g)?.id).filter(Boolean));
      return `<div class="card"><h2>${esc(label)}</h2>
        ${list.length ? `<table class="tbl"><thead><tr><th>Áp dụng cho</th><th>Từ ngày</th><th class="num">Đơn giá</th><th></th></tr></thead><tbody>
          ${list.map(r => `<tr><td>${esc(gName(r.groupId))}</td><td>${dateVN(r.effectiveFrom)}</td>
            <td class="num">${money(r.unitPrice)}<small>${unit(item, r.method)}</small></td>
            <td>${current.has(r.id) ? '<span class="tag green">Đang áp dụng</span>' : r.effectiveFrom > today ? '<span class="tag blue">Sắp áp dụng</span>' : '<span class="tag grey">Cũ</span>'}
              ${edit && r.effectiveFrom > today ? `<button class="btn link" data-cancel="${r.id}">Hủy</button>` : ''}</td></tr>`).join('')}
        </tbody></table>` : '<p class="muted">Chưa có đơn giá.</p>'}
        ${edit ? `<button class="btn secondary" data-add="${item}">＋ Đơn giá ${esc(label.toLowerCase())}</button>` : ''}</div>`;
    }).join('')}
  </section>`;

  root.querySelector('[data-back]').onclick = () => go('settings');
  root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
    const item = b.dataset.add;
    const methods = item === 'electric_fixed' ? ['per_unit'] : item === 'trash' || item === 'internet' ? ['per_room', 'per_person'] : ['per_unit', 'per_person'];
    const prev = live.filter(r => r.item === item).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
    formModal(`Đơn giá: ${PRICE_ITEMS[item]}`, [
      { key: 'groupId', label: 'Áp dụng cho', type: 'select', options: groups.filter(g => g.active !== false).map(g => [g.id, g.name]), hint: 'Để trống (—) = mọi nhóm nhà.' },
      { key: 'method', label: 'Cách tính', type: 'select', required: true, options: methods.map(m => [m, PRICE_METHODS[m]]),
        hint: item === 'tap' || item === 'well' ? 'Phòng không có đồng hồ nước thì tính theo người.' : '' },
      { key: 'unitPrice', label: 'Đơn giá (đồng)', type: 'money', required: true },
      { key: 'effectiveFrom', label: 'Áp dụng từ ngày', type: 'date', required: true, today: true, hint: 'Điện, nước lấy giá có hiệu lực vào ngày ghi số mới.' },
    ], { method: prev?.method || methods[0], groupId: prev?.groupId || '' }, async v => {
      const groupId = v.groupId || null;
      if (live.some(r => r.item === item && (r.groupId ?? null) === groupId && r.effectiveFrom === v.effectiveFrom)) throw new Error('Đã có đơn giá cho đúng ngày và nhóm này.');
      await addRecord('priceRules', { item, name: PRICE_ITEMS[item], groupId, method: v.method, unitPrice: v.unitPrice, effectiveFrom: v.effectiveFrom, active: true });
      toast('Đã lưu đơn giá.'); renderPrices(root, ctx);
    });
  });
  root.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
    const r = rules.find(x => x.id === b.dataset.cancel);
    if (!await confirmBox('Hủy đơn giá này?', 'Đơn giá chưa đến ngày áp dụng nên chưa ảnh hưởng hóa đơn nào.', 'Hủy đơn giá')) return;
    await updateRecord('priceRules', r.id, r, { active: false }, 'Hủy đơn giá chưa áp dụng');
    toast('Đã hủy.'); renderPrices(root, ctx);
  });
}
