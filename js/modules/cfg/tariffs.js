// Biểu giá điện bậc thang + % VAT theo ngày hiệu lực — FR-CFG-05, BR-04, Q-03, Q-19. Chỉ Admin sửa.
// Đổi VAT hoặc giá bậc = thêm bản ghi mới có ngày hiệu lực; bản cũ giữ nguyên cho các kỳ trước.
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { pickEffective } from '../../calc/rent.js';

// Mặc định QĐ 2892/QĐ-BCT, chưa gồm VAT (sheet 07 mục A).
export const DEFAULT_TIERS = [
  { from: 0, to: 100, price: 1901 }, { from: 100, to: 200, price: 2289 }, { from: 200, to: 400, price: 2894 },
  { from: 400, to: 700, price: 3456 }, { from: 700, to: null, price: 3844 },
];
const PRESETS = [
  { effectiveFrom: '2026-11-01', vatPercent: 8, source: 'QĐ 2892/QĐ-BCT (cài sẵn)', tiers: DEFAULT_TIERS },
  { effectiveFrom: '2027-01-01', vatPercent: 10, source: 'QĐ 2892/QĐ-BCT, VAT 10% từ 01/01/2027 (cài sẵn, Q-19)', tiers: DEFAULT_TIERS },
];

export async function renderTariffs(root, ctx) {
  const { profile, go } = ctx;
  const all = await listAll('electricTariffs');
  const list = all.filter(t => t.active !== false).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const edit = can(profile, 'prices.edit');
  const today = todayVN();
  const cur = pickEffective(list.slice(), today);

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Biểu giá điện bậc thang</h1>
    <p class="muted">Dùng cho nhóm nhà tính điện "Bậc thang theo số người". Mốc bậc nhân theo số người ở (4 người = mốc chuẩn). Đơn giá chưa gồm VAT.</p>
    ${!list.length ? `<div class="card"><p>Chưa có biểu giá.</p>
      ${edit ? '<button class="btn primary" data-preset>Cài sẵn biểu giá EVN (VAT 8% từ 01/11/2026, 10% từ 01/01/2027)</button>' : ''}</div>` : ''}
    ${list.map(t => `<div class="card">
      <div class="row-between"><div><b>Từ ${dateVN(t.effectiveFrom)}</b> · VAT ${t.vatPercent}%<br><small>${esc(t.source || '')}</small></div>
        ${t === cur ? '<span class="tag green">Đang áp dụng</span>' : t.effectiveFrom > today ? '<span class="tag blue">Sắp áp dụng</span>' : '<span class="tag grey">Cũ</span>'}</div>
      <table class="tbl"><thead><tr><th>Bậc</th><th>Từ kWh</th><th>Đến kWh</th><th class="num">Đơn giá</th></tr></thead><tbody>
        ${t.tiers.map((x, i) => `<tr><td>${i + 1}</td><td>${x.from}</td><td>${x.to ?? 'trở lên'}</td><td class="num">${money(x.price)}</td></tr>`).join('')}
      </tbody></table>
      ${edit && t.effectiveFrom > today ? `<button class="btn link" data-cancel="${t.id}">Hủy bản này</button>` : ''}
    </div>`).join('')}
    ${edit && list.length ? '<button class="btn primary big" data-add>＋ Biểu giá / VAT mới</button>' : ''}
  </section>`;

  root.querySelector('[data-back]').onclick = () => go('settings');
  root.querySelector('[data-preset]')?.addEventListener('click', async () => {
    for (const p of PRESETS) await addRecord('electricTariffs', { ...p, active: true });
    toast('Đã cài sẵn 2 biểu giá.'); renderTariffs(root, ctx);
  });
  root.querySelector('[data-add]')?.addEventListener('click', () => openForm(list[0]));
  root.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
    const t = all.find(x => x.id === b.dataset.cancel);
    if (!await confirmBox('Hủy biểu giá này?', 'Biểu giá chưa đến ngày áp dụng nên chưa ảnh hưởng hóa đơn nào.', 'Hủy')) return;
    await updateRecord('electricTariffs', t.id, t, { active: false }, 'Hủy biểu giá chưa áp dụng');
    toast('Đã hủy.'); renderTariffs(root, ctx);
  });

  function openForm(base) {
    const tiers = (base?.tiers || DEFAULT_TIERS).map(x => ({ ...x }));
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<form class="modal wide" novalidate><h2>Biểu giá / VAT mới</h2>
      <p class="muted">Đã điền sẵn theo biểu giá gần nhất. Chỉ đổi VAT thì giữ nguyên các bậc.</p>
      <label class="field"><span>Áp dụng từ ngày *</span><input id="ef" type="date" value="${today}" required></label>
      <label class="field"><span>% VAT *</span><input id="vat" type="number" min="0" max="20" step="0.5" value="${base?.vatPercent ?? 8}"></label>
      <label class="field"><span>Nguồn (số quyết định)</span><input id="src" value=""></label>
      <table class="tbl"><thead><tr><th>Bậc</th><th>Từ kWh</th><th>Đến kWh</th><th>Đơn giá (đ)</th></tr></thead><tbody>
        ${tiers.map((x, i) => `<tr><td>${i + 1}</td><td>${x.from}</td>
          <td>${x.to == null ? 'trở lên' : `<input class="sm" data-to="${i}" type="number" min="1" value="${x.to}">`}</td>
          <td><input class="sm" data-price="${i}" type="number" min="0" value="${x.price}"></td></tr>`).join('')}
      </tbody></table>
      <p class="form-err" role="alert"></p>
      <div class="row"><button type="button" class="btn secondary" data-x>Hủy</button><button class="btn primary">Lưu</button></div></form>`;
    const f = wrap.firstElementChild;
    wrap.querySelector('[data-x]').onclick = () => wrap.remove();
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const err = f.querySelector('.form-err');
      try {
        const ef = f.querySelector('#ef').value;
        const vat = Number(f.querySelector('#vat').value);
        if (!ef) throw new Error('Chưa chọn ngày áp dụng.');
        if (!(vat >= 0 && vat <= 20)) throw new Error('% VAT phải từ 0 đến 20.');
        if (list.some(t => t.effectiveFrom === ef)) throw new Error('Đã có biểu giá cho đúng ngày này.');
        const out = []; let from = 0;
        tiers.forEach((x, i) => {
          const to = x.to == null ? null : Number(f.querySelector(`[data-to="${i}"]`).value);
          const price = Number(f.querySelector(`[data-price="${i}"]`).value);
          if (to != null && !(to > from)) throw new Error(`Bậc ${i + 1}: "đến kWh" phải lớn hơn ${from}.`);
          if (!(price > 0)) throw new Error(`Bậc ${i + 1}: chưa có đơn giá.`);
          out.push({ from, to, price }); from = to;
        });
        await addRecord('electricTariffs', { effectiveFrom: ef, vatPercent: vat, source: f.querySelector('#src').value.trim() || null, tiers: out, active: true });
        wrap.remove(); toast('Đã lưu biểu giá.'); renderTariffs(root, ctx);
      } catch (e) { err.textContent = e.code === 'permission-denied' ? 'Bạn không có quyền.' : e.message; }
    });
    document.body.appendChild(wrap);
  }
}
