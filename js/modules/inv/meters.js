// SCR-05/06 Ghi số điện, nước máy, nước giếng — FR-MTR-01, 02, 04, 05, 06, 08; BR-01, 02, 10, 11, 16.
// Mỗi lần ghi là 1 khoảng ngày: từ ngày (tự động, sau lần ghi trước) đến ngày (người ghi chọn). Ghi lúc nào cũng được,
// nhiều lần trong tháng, không trùng ngày. Lần ghi kết thúc trong tháng M vào hóa đơn tháng M+1 (thu trước).
import { esc, money, todayVN, dateVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, listWhere, getOne, updateRecord, addRecord } from '../../core/data.js';
import { checkReading } from '../../calc/meter.js';
import { meterTypesOf } from '../../core/billing.js';
import { toDateOf, byDate, billPeriodOf } from '../../core/billdata.js';
import { refreshInvoice } from '../../core/invfix.js';
import { formModal } from '../../core/form.js';

const UNIT = { electric: 'kWh', tap: 'm³', well: 'm³' };
const NAME = { electric: 'Điện', tap: 'Nước máy', well: 'Nước giếng' };
const ICON = { electric: '⚡ Điện', tap: '🚰 Nước máy', well: '🪣 Nước giếng' };
const GKEY = 'qlnt.billGroup';
const addDay = (d, n = 1) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const daysOf = (a, b) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1);
const mm = p => `${p.slice(5)}/${p.slice(0, 4)}`;
const dm = d => d ? `${d.slice(8)}/${d.slice(5, 7)}` : '';

export async function renderMeters(root, ctx) {
  const { profile, go } = ctx;
  const groups = (await listAll('houseGroups')).filter(g => g.active !== false).sort((a, b) => a.code.localeCompare(b.code));
  if (!groups.length) { root.innerHTML = '<section class="screen"><h1>Ghi số</h1><p>Chưa có nhóm nhà.</p></section>'; return; }
  let gid = localStorage.getItem(GKEY); if (!groups.some(g => g.id === gid)) gid = groups[0].id;
  const today = todayVN(), billNow = today.slice(0, 7);
  let toDefault = today;
  const edit = can(profile, 'meters.edit');
  const openHist = new Set();

  async function load() {
    const [rooms, contracts, readings, settings] = await Promise.all([listWhere('rooms', 'groupId', gid), listWhere('contracts', 'groupId', gid),
      listWhere('meterReadings', 'groupId', gid), getOne('settings', 'app').catch(() => null)]);
    const live = contracts.filter(c => c.status !== 'settled' && !c.cancelled);
    const units = rooms.filter(r => r.currentContractId).map(room => {
      const contract = live.find(c => c.id === room.currentContractId);
      const types = meterTypesOf(room);
      if (!contract || !types.length) return null;
      const rds = readings.filter(x => x.contractId === contract.id && !x.cancelled).sort(byDate);
      const ofType = t => rds.filter(x => x.type === t);
      return { room, contract, types, rds, ofType, lastOf: t => ofType(t).at(-1) || null };
    }).filter(Boolean).sort((a, b) => a.room.code.localeCompare(b.room.code, 'vi', { numeric: true }));
    return { units, factor: settings?.anomalyFactor ?? 2 };
  }
  const fromOf = (u, t) => { const l = u.lastOf(t); return l ? addDay(toDateOf(l)) : u.contract.startDate; };
  const fromOfReading = (u, r) => { if (r.fromDate) return r.fromDate; const list = u.ofType(r.type); const i = list.findIndex(x => x.id === r.id); return i > 0 ? addDay(toDateOf(list[i - 1])) : u.contract.startDate; };
  const prevValOf = (u, t) => { const l = u.lastOf(t); return l ? l.curr : (u.contract.initialReadings?.[t] ?? null); };
  // Đã có số cho hóa đơn tháng này chưa (lần ghi kết thúc trong tháng trước).
  const readyNow = u => u.contract.startDate.slice(0, 7) >= billNow || u.types.every(t => u.ofType(t).some(x => x.period === billNow));

  async function draw() {
    const d = await load();
    const need = d.units.filter(u => !readyNow(u)).length;
    root.innerHTML = `<section class="screen wide">
      <h1>Ghi số điện nước</h1>
      <div class="row">
        ${groups.length > 1 ? `<select data-g>${groups.map(g => `<option value="${g.id}" ${g.id === gid ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : `<b>${esc(groups[0].name)}</b>`}
        <label class="row">Ghi đến ngày (mặc định) <input type="date" data-d value="${toDefault}" max="${today}" style="width:auto"></label>
      </div>
      <p class="muted">Ghi lúc nào cũng được, nhiều lần trong tháng. Mỗi lần ghi tính từ ngày sau lần ghi trước đến ngày bạn chọn, không trùng ngày.
        Lần ghi kết thúc trong tháng nào thì vào hóa đơn tháng sau (vd ghi đến 30/11 → hóa đơn tháng 12).</p>
      <p class="${need ? 'tag yellow' : 'tag green'}">${need ? `Còn ${need}/${d.units.length} phòng chưa có số cho hóa đơn tháng ${mm(billNow)} (cần ghi đến 1 ngày trong tháng trước)` : `Đủ số cho hóa đơn tháng ${mm(billNow)}`}</p>
      ${d.units.length ? '' : '<div class="card"><p>Không có phòng đang thuê cần ghi số.</p></div>'}
      <div class="meter-list">${d.units.map(u => {
        const last = u.types.map(t => u.lastOf(t)).filter(Boolean);
        return `<div class="card meter-card ${readyNow(u) ? 'done' : ''}" data-unit="${u.contract.id}">
        <div class="row-between"><b class="code">${esc(u.room.code)}</b>${readyNow(u) ? `<span class="tag green">Đủ số HĐ tháng ${mm(billNow).slice(0, 2)}</span>` : '<span class="tag yellow">Chưa đủ số</span>'}</div>
        <small class="muted">${last.length ? 'Đã ghi tới ngày ' + dateVN(last.map(toDateOf).sort()[0]) : 'Chưa ghi lần nào (số cũ = chỉ số đầu hợp đồng)'}</small>
        ${edit ? `<label class="row"><small>Lần ghi mới đến ngày</small> <input type="date" class="mto" value="${toDefault}" max="${today}" style="width:auto"></label>
        ${u.types.map(t => { const prev = prevValOf(u, t); return `<div class="meter-row">
          <span class="mlabel">${ICON[t]} <small>từ ${dm(fromOf(u, t))}</small></span>
          ${prev == null ? `<label class="old">Cũ <input class="mold" inputmode="decimal" type="number" min="0" data-t="${t}" placeholder="số cũ" aria-label="Số cũ ${NAME[t]} phòng ${esc(u.room.code)}"></label>` : `<span class="old">Cũ <b>${prev}</b></span>`}
          <input class="mnew" inputmode="decimal" type="number" min="0" data-t="${t}" data-prev="${prev ?? ''}" aria-label="Số mới ${NAME[t]} phòng ${esc(u.room.code)}">
          <span class="use" data-use="${t}"></span></div>`; }).join('')}
        <p class="muted" data-bill></p>
        <p class="warn-line" data-warn></p>
        <button class="btn primary" data-save>Lưu lần ghi</button>` : ''}
        ${u.rds.length ? `<button class="btn link" data-hist>📜 Lịch sử ghi số (${u.rds.length})</button>` : ''}
        ${openHist.has(u.contract.id) ? `<table class="tbl"><tbody>${[...u.rds].reverse().map(r => {
          const isLast = u.lastOf(r.type)?.id === r.id;
          return `<tr><td>${ICON[r.type]} · ${dm(fromOfReading(u, r))} – ${dm(toDateOf(r))}<br><small>${r.prev} → ${r.curr} = ${r.usage} ${UNIT[r.type]} · HĐ tháng ${mm(r.period)}${r.editReason ? ' · đã sửa: ' + esc(r.editReason) : ''}</small></td>
            <td>${edit ? `<button class="btn link" data-edit="${r.id}">Sửa</button>${isLast ? ` <button class="btn link" data-del="${r.id}">Xóa</button>` : ''}` : ''}</td></tr>`; }).join('')}</tbody></table>` : ''}
      </div>`; }).join('')}</div>
      <button class="btn primary big" data-inv>🧾 Sang lập hóa đơn tháng ${mm(billNow)}</button>
    </section>`;

    root.querySelector('[data-g]')?.addEventListener('change', e => { gid = e.target.value; localStorage.setItem(GKEY, gid); draw(); });
    root.querySelector('[data-d]').onchange = e => { toDefault = e.target.value || today; root.querySelectorAll('.meter-card .mto').forEach(x => { x.value = toDefault; x.dispatchEvent(new Event('change')); }); };
    root.querySelector('[data-inv]').onclick = () => go('invoices:' + billNow);
    root.querySelectorAll('.meter-card').forEach(card => {
      const u = d.units.find(x => x.contract.id === card.dataset.unit);
      const bill = card.querySelector('[data-bill]'), mto = card.querySelector('.mto');
      const showBill = () => { if (bill && mto?.value) bill.textContent = `Lần ghi này vào hóa đơn tháng ${mm(billPeriodOf(mto.value))}.`; };
      mto?.addEventListener('change', showBill); showBill();
      card.querySelectorAll('.mold').forEach(o => o.addEventListener('input', () => {
        const n = o.closest('.meter-row').querySelector('.mnew'); n.dataset.prev = o.value; n.dispatchEvent(new Event('input'));
      }));
      card.querySelector('[data-hist]')?.addEventListener('click', () => { openHist.has(u.contract.id) ? openHist.delete(u.contract.id) : openHist.add(u.contract.id); draw(); });
      card.querySelector('[data-save]')?.addEventListener('click', () => saveNew(card, u, d.factor));
      card.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editReading(u, u.rds.find(r => r.id === b.dataset.edit)));
      card.querySelectorAll('[data-del]').forEach(b => b.onclick = () => delReading(u, u.rds.find(r => r.id === b.dataset.del)));
    });
    const inputs = [...root.querySelectorAll('.mnew')];
    inputs.forEach((inp, i) => {
      inp.addEventListener('input', () => {
        const use = inp.value === '' || inp.dataset.prev === '' ? '' : Number(inp.value) - Number(inp.dataset.prev);
        inp.closest('.meter-row').querySelector('[data-use]').textContent = use === '' ? '' : `${use} ${UNIT[inp.dataset.t]}`;
        inp.classList.toggle('bad', use !== '' && use < 0);
      });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const card = inp.closest('[data-unit]'); const nextIn = inputs[i + 1];
        if (!nextIn || nextIn.closest('[data-unit]') !== card) card.querySelector('[data-save]')?.click(); else nextIn.focus(); } });
    });
  }

  /** Tính lại hóa đơn các tháng bị ảnh hưởng (nếu đã lập). */
  async function refresh(u, periods, reason) {
    const msgs = [];
    for (const p of [...new Set(periods)].filter(Boolean).sort()) {
      try {
        const r = await refreshInvoice(u.room.groupId, u.contract.id, p, reason);
        if (r?.mode === 'adjust' && r.diff) msgs.push(`Hóa đơn ${r.inv.id} ${r.why}: chênh lệch ${money(r.diff)} sẽ vào hóa đơn tháng sau.`);
        if (r?.mode === 'inplace' && r.diff) msgs.push(`Đã tính lại hóa đơn ${r.inv.id}.` + (r.sent ? ' Nhớ gửi lại bản điều chỉnh cho khách.' : ''));
      } catch (e) { msgs.push(e.message); }
    }
    return msgs;
  }

  async function saveNew(card, u, factor) {
    const warn = card.querySelector('[data-warn]'); warn.textContent = '';
    const to = card.querySelector('.mto').value;
    if (!to) { warn.textContent = 'Chọn ngày ghi.'; return; }
    if (to > today) { warn.textContent = 'Ngày ghi chưa tới.'; return; }
    for (const t of u.types) {
      const from = fromOf(u, t);
      if (to < from) {
        const l = u.lastOf(t);
        warn.textContent = l ? `${NAME[t]} đã ghi tới ngày ${dateVN(toDateOf(l))}. Chỉ ghi được từ ngày ${dateVN(from)} trở đi, hoặc mở Lịch sử để sửa lần ghi đó.`
          : `Hợp đồng bắt đầu ${dateVN(from)}: ngày ghi phải từ ngày đó trở đi.`;
        return;
      }
    }
    const olds = {}, vals = {};
    for (const o of card.querySelectorAll('.mold')) {
      if (o.value === '') { warn.textContent = `Chưa nhập số cũ ${NAME[o.dataset.t].toLowerCase()} (chỉ số đầu).`; o.focus(); return; }
      olds[o.dataset.t] = Number(o.value);
    }
    for (const inp of card.querySelectorAll('.mnew')) {
      if (inp.value === '') { warn.textContent = `Chưa nhập số mới ${NAME[inp.dataset.t].toLowerCase()}.`; inp.focus(); return; }
      vals[inp.dataset.t] = Number(inp.value);
    }
    const prevOf = t => prevValOf(u, t) ?? olds[t];
    // Kiểm tra riêng từng loại đồng hồ — BR-10; so với các lần trước quy về cùng số ngày.
    for (const t of u.types) {
      const days = daysOf(fromOf(u, t), to);
      const history = u.ofType(t).slice(-3).map(r => r.usage * days / daysOf(fromOfReading(u, r), toDateOf(r)));
      const c = checkReading({ prev: prevOf(t), curr: vals[t], history, factor, occupied: true });
      if (c.status === 'block') { warn.textContent = `${NAME[t]}: ${c.message}`; return; }
      if (c.status !== 'ok' && !await confirmBox(`Phòng ${u.room.code} · ${NAME[t]}`, `${c.message} (cũ ${prevOf(t)} → mới ${vals[t]})`, 'Đúng, lưu')) return;
    }
    if (Object.keys(olds).length) {
      const ir = { ...(u.contract.initialReadings || {}), ...olds };
      await updateRecord('contracts', u.contract.id, u.contract, { initialReadings: ir }, 'Nhập chỉ số đầu khi ghi số');
    }
    const period = billPeriodOf(to);
    for (const t of u.types) {
      const prev = prevOf(t);
      await addRecord('meterReadings', { contractId: u.contract.id, roomId: u.room.id, groupId: u.room.groupId, type: t, fromDate: fromOf(u, t), toDate: to,
        readingDate: to, period, prev, curr: vals[t], usage: Math.max(0, vals[t] - prev), meterReplaced: false, cancelled: false, editReason: null });
    }
    const msgs = await refresh(u, [period], `Thêm lần ghi đến ${dateVN(to)}`);
    toast([`Đã lưu phòng ${u.room.code} (đến ${dateVN(to)}).`, ...msgs].join(' '), 'ok', msgs.length ? 8000 : 3500);
    draw();
  }

  function editReading(u, r) {
    const list = u.ofType(r.type), i = list.findIndex(x => x.id === r.id);
    const before = list[i - 1] || null, after = list[i + 1] || null;
    const minTo = before ? addDay(toDateOf(before)) : u.contract.startDate;
    formModal(`Sửa lần ghi ${NAME[r.type].toLowerCase()} phòng ${u.room.code}`, [
      { key: 'toDate', label: `Đến ngày (từ ${dateVN(fromOfReading(u, r))})`, type: 'date', required: true,
        hint: after ? `Phải trước ${dateVN(toDateOf(after))} (lần ghi sau). Lần ghi sau tự bắt đầu từ ngày kế tiếp.` : 'Kéo dài hoặc rút ngắn khoảng ngày của lần ghi này.' },
      { key: 'curr', label: `Số mới (số cũ ${r.prev})`, type: 'number', required: true, min: 0 },
      { key: 'reason', label: 'Lý do sửa (bắt buộc, ghi vào nhật ký)', required: true },
    ], { toDate: toDateOf(r), curr: r.curr }, async v => {
      if (v.toDate < minTo) throw new Error(before ? `Ngày phải sau lần ghi trước (đến ${dateVN(toDateOf(before))}).` : `Ngày phải từ ngày bắt đầu hợp đồng ${dateVN(minTo)}.`);
      if (after && v.toDate >= toDateOf(after)) throw new Error(`Ngày phải trước ${dateVN(toDateOf(after))} (lần ghi sau). Muốn gộp thì sửa hoặc xóa lần ghi sau trước.`);
      if (v.toDate > today) throw new Error('Ngày ghi chưa tới.');
      if (v.curr < r.prev) throw new Error(`Số mới nhỏ hơn số cũ ${r.prev}.`);
      if (after && v.curr > after.curr) throw new Error(`Số mới lớn hơn số của lần ghi sau (${after.curr}). Sửa lần ghi sau trước.`);
      const period = billPeriodOf(v.toDate);
      await updateRecord('meterReadings', r.id, r, { fromDate: fromOfReading(u, r), toDate: v.toDate, readingDate: v.toDate, period, curr: v.curr,
        usage: v.curr - r.prev, editReason: v.reason }, v.reason);
      if (after) await updateRecord('meterReadings', after.id, after, { fromDate: addDay(v.toDate), prev: v.curr, usage: Math.max(0, after.curr - v.curr), editReason: v.reason },
        `${v.reason} (theo lần ghi trước)`);
      const msgs = await refresh(u, [r.period, period, after?.period], v.reason);
      toast(['Đã sửa lần ghi.', ...msgs].join(' '), 'ok', msgs.length ? 8000 : 3500);
      draw();
    }, { okLabel: 'Lưu sửa đổi' });
  }

  async function delReading(u, r) {
    if (!await confirmBox('Xóa lần ghi này?', `${NAME[r.type]} ${dateVN(fromOfReading(u, r))} – ${dateVN(toDateOf(r))}: ${r.prev} → ${r.curr}. Lần ghi vẫn còn trong nhật ký.`, 'Xóa')) return;
    formModal('Lý do xóa lần ghi', [{ key: 'reason', label: 'Lý do (bắt buộc)', required: true }], {}, async v => {
      await updateRecord('meterReadings', r.id, r, { cancelled: true, cancelReason: v.reason }, v.reason);
      const msgs = await refresh(u, [r.period], v.reason);
      toast(['Đã xóa lần ghi.', ...msgs].join(' '), 'ok', msgs.length ? 8000 : 3500);
      draw();
    });
  }

  await draw();
}
