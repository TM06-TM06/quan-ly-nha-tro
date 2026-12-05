// SCR-05/06 Ghi số điện, nước máy, nước giếng — FR-MTR-01, 02, 04, 05, 06, 08; BR-01, 02, 10, 11, 16.
// Một danh sách cho mọi thiết bị: điện thoại hiện từng thẻ phòng, máy tính/iPad thành bảng. Enter = ô tiếp theo.
import { esc, money, todayVN, dateVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, getOne, updateRecord, addRecord } from '../../core/data.js';
import { checkReading } from '../../calc/meter.js';
import { loadGroupPeriod } from '../../core/billdata.js';
import { refreshInvoice } from '../../core/invfix.js';
import { METER_LABEL } from '../../core/billing.js';
import { formModal } from '../../core/form.js';

const UNIT = { electric: 'kWh', tap: 'm³', well: 'm³' };
const GKEY = 'qlnt.billGroup';

export async function renderMeters(root, ctx) {
  const { profile, go } = ctx;
  const groups = (await listAll('houseGroups')).filter(g => g.active !== false).sort((a, b) => a.code.localeCompare(b.code));
  if (!groups.length) { root.innerHTML = '<section class="screen"><h1>Ghi số</h1><p>Chưa có nhóm nhà.</p></section>'; return; }
  let gid = localStorage.getItem(GKEY); if (!groups.some(g => g.id === gid)) gid = groups[0].id;
  let period = ctx.arg || todayVN().slice(0, 7);
  let readDate = todayVN();
  const edit = can(profile, 'meters.edit');

  async function draw() {
    const d = await loadGroupPeriod(gid, period);
    const units = d.units.filter(u => u.types.length);
    const factor = d.settings.anomalyFactor ?? 2;
    const missing = units.filter(u => u.missing.length).length;
    root.innerHTML = `<section class="screen wide">
      <h1>Ghi số điện nước</h1>
      <div class="row">
        ${groups.length > 1 ? `<select data-g>${groups.map(g => `<option value="${g.id}" ${g.id === gid ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : `<b>${esc(groups[0].name)}</b>`}
        <label class="row">Tháng <input type="month" data-p value="${period}" style="width:auto"></label>
        <label class="row">Ngày ghi (mặc định) <input type="date" data-d value="${readDate}" style="width:auto"></label>
      </div>
      <p class="${missing ? 'tag yellow' : 'tag green'}">${missing ? `Còn ${missing}/${units.length} phòng chưa ghi đủ số tháng ${period.slice(5)}/${period.slice(0, 4)}` : `Đã ghi đủ ${units.length} phòng`}</p>
      ${d.lock ? '<p class="tag red">Tháng này đã khóa sổ: sửa số sẽ tạo điều chỉnh sang kỳ sau.</p>' : ''}
      ${units.length ? '' : '<div class="card"><p>Không có phòng cần ghi số trong tháng này. Phòng mới vào trong tháng chỉ thu tiền nhà kỳ đầu.</p></div>'}
      <div class="meter-list">${units.map(u => `<div class="card meter-card ${u.missing.length ? '' : 'done'}" data-unit="${u.contract.id}">
        <div class="row-between"><b class="code">${esc(u.room.code)}</b>${u.missing.length ? '<span class="tag yellow">Chưa ghi</span>' : '<span class="tag green">Đã ghi</span>'}</div>
        <label class="row mdate-row"><small>Ngày ghi</small> <input type="date" class="mdate" value="${Object.values(u.cur)[0]?.readingDate || readDate}" ${edit ? '' : 'disabled'} style="width:auto"></label>
        ${u.types.map(t => { const r = u.cur[t]; const prev = r ? r.prev : u.prevOf(t); return `<div class="meter-row">
          <span class="mlabel">${t === 'electric' ? '⚡ Điện' : t === 'tap' ? '🚰 Nước máy' : '🪣 Nước giếng'}</span>
          ${prev == null ? `<label class="old">Cũ <input class="mold" inputmode="decimal" type="number" min="0" data-t="${t}" ${edit ? '' : 'disabled'} placeholder="số cũ" aria-label="Số cũ ${METER_LABEL[t]} phòng ${esc(u.room.code)}"></label>` : `<span class="old">Cũ <b>${prev}</b></span>`}
          <input class="mnew" inputmode="decimal" type="number" min="0" data-t="${t}" data-prev="${prev ?? ''}" value="${r ? r.curr : ''}" ${edit ? '' : 'disabled'} aria-label="Số mới ${METER_LABEL[t]} phòng ${esc(u.room.code)}">
          <span class="use" data-use="${t}">${r ? `${r.usage} ${UNIT[t]}` : ''}</span></div>`; }).join('')}
        <p class="warn-line" data-warn></p>
        ${edit ? `<button class="btn primary" data-save>${u.missing.length ? 'Lưu' : 'Lưu sửa đổi'}</button>` : ''}
        ${u.invoice ? `<small class="muted"> Đã có hóa đơn ${esc(u.invoice.id)}</small>` : ''}
      </div>`).join('')}</div>
      ${units.length && !missing ? '<button class="btn primary big" data-inv>🧾 Sang lập hóa đơn</button>' : ''}
    </section>`;

    root.querySelector('[data-g]')?.addEventListener('change', e => { gid = e.target.value; localStorage.setItem(GKEY, gid); draw(); });
    root.querySelector('[data-p]').onchange = e => { if (e.target.value) { period = e.target.value; if (readDate.slice(0, 7) !== period) readDate = period === todayVN().slice(0, 7) ? todayVN() : `${period}-01`; draw(); } };
    root.querySelector('[data-d]').onchange = e => { readDate = e.target.value || todayVN(); root.querySelectorAll('.meter-card:not(.done) .mdate').forEach(x => { x.value = readDate; }); };
    root.querySelector('[data-inv]')?.addEventListener('click', () => go('invoices:' + period));
    // Phòng chưa có chỉ số đầu: nhập số cũ ngay tại đây (lưu luôn vào hợp đồng).
    root.querySelectorAll('.mold').forEach(o => o.addEventListener('input', () => {
      const n = o.closest('.meter-row').querySelector('.mnew'); n.dataset.prev = o.value; n.dispatchEvent(new Event('input'));
    }));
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
    root.querySelectorAll('[data-save]').forEach(btn => btn.onclick = () => save(btn.closest('[data-unit]'), d, factor));
  }

  async function save(card, d, factor) {
    const u = d.units.find(x => x.contract.id === card.dataset.unit);
    const warn = card.querySelector('[data-warn]'); warn.textContent = '';
    const vals = {}, olds = {};
    for (const o of card.querySelectorAll('.mold')) {
      if (o.value === '') { warn.textContent = `Chưa nhập số cũ ${METER_LABEL[o.dataset.t].toLowerCase()} (số chốt tháng trước).`; o.focus(); return; }
      olds[o.dataset.t] = Number(o.value);
    }
    const prevOf = t => u.cur[t] ? u.cur[t].prev : (u.prevOf(t) ?? olds[t]);
    // Ngày ghi: bất kỳ ngày nào trong tháng; mỗi ngày chỉ 1 lần ghi — trùng ngày thì sửa lần ghi đó hoặc chọn ngày sau.
    const date = card.querySelector('.mdate')?.value || readDate;
    if (date.slice(0, 7) !== period) { warn.textContent = `Ngày ghi phải nằm trong tháng ${period.slice(5)}/${period.slice(0, 4)}.`; return; }
    if (date > todayVN()) { warn.textContent = 'Ngày ghi chưa tới.'; return; }
    for (const t of u.types) {
      const live = u.rds.filter(x => x.type === t && !x.cancelled && x.period !== period);
      const before = live.filter(x => x.period < period).sort((a, b) => a.period.localeCompare(b.period)).at(-1);
      const after = live.filter(x => x.period > period).sort((a, b) => a.period.localeCompare(b.period))[0];
      if (before && before.readingDate >= date) { warn.textContent = `Ngày ${dateVN(date)} trùng hoặc trước lần ghi trước (${dateVN(before.readingDate)}). Chọn ngày sau đó, hoặc sửa lần ghi cũ ở tháng ${before.period.slice(5)}.`; return; }
      if (after && after.readingDate <= date) { warn.textContent = `Ngày ${dateVN(date)} trùng hoặc sau lần ghi tháng ${after.period.slice(5)} (${dateVN(after.readingDate)}).`; return; }
    }
    for (const inp of card.querySelectorAll('.mnew')) {
      if (inp.value === '') { warn.textContent = `Chưa nhập số mới ${METER_LABEL[inp.dataset.t].toLowerCase()}.`; inp.focus(); return; }
      vals[inp.dataset.t] = Number(inp.value);
    }
    // Kiểm tra riêng từng loại đồng hồ — BR-10.
    const occupied = u.members.some(m => !m.moveOut || m.moveOut > readDate) || !u.members.length;
    for (const t of u.types) {
      const prev = prevOf(t);
      const c = checkReading({ prev, curr: vals[t], history: u.history(t), factor, occupied });
      if (c.status === 'block') { warn.textContent = `${METER_LABEL[t]}: ${c.message}`; return; }
      if (c.status !== 'ok' && !await confirmBox(`Phòng ${u.room.code} · ${METER_LABEL[t]}`, `${c.message} (cũ ${prev} → mới ${vals[t]})`, 'Đúng, lưu')) return;
    }
    const changed = u.types.filter(t => u.cur[t] && (u.cur[t].curr !== vals[t] || u.cur[t].readingDate !== date));
    const valChanged = changed.filter(t => u.cur[t].curr !== vals[t]);
    let reason = null;
    if (changed.length) {
      // Sửa chỉ số đã ghi (tháng nào cũng sửa được) — FR-MTR-06: bắt buộc lý do.
      reason = await askReason(); if (!reason) return;
    }
    if (Object.keys(olds).length) {
      const ir = { ...(u.contract.initialReadings || {}), ...olds };
      await updateRecord('contracts', u.contract.id, u.contract, { initialReadings: ir }, 'Nhập chỉ số đầu khi ghi số');
      u.contract.initialReadings = ir;
    }
    for (const t of u.types) {
      const prev = prevOf(t);
      const rec = { contractId: u.contract.id, roomId: u.room.id, groupId: u.room.groupId, period, readingDate: date,
        type: t, prev, curr: vals[t], usage: Math.max(0, vals[t] - prev), meterReplaced: false, editReason: u.cur[t] ? reason : null };
      if (!u.cur[t] || changed.includes(t)) await updateRecord('meterReadings', `${u.contract.id}_${period}_${t}`, u.cur[t] || null, rec, reason);
      u.cur[t] = { id: `${u.contract.id}_${period}_${t}`, ...rec };
    }
    if (changed.length) {
      const msgs = [];
      // Số mới tháng này là số cũ của lần ghi tháng sau: cập nhật theo.
      const nextP = new Set();
      for (const t of valChanged) {
        const nx = u.rds.filter(x => x.type === t && !x.cancelled && x.period > period).sort((a, b) => a.period.localeCompare(b.period))[0];
        if (!nx) continue;
        await updateRecord('meterReadings', nx.id, nx, { prev: vals[t], usage: Math.max(0, nx.curr - vals[t]), editReason: reason }, `${reason} (số cũ theo tháng ${period.slice(5)})`);
        if (nx.curr < vals[t]) msgs.push(`Chú ý: ${METER_LABEL[t].toLowerCase()} tháng ${nx.period.slice(5)} (${nx.curr}) nhỏ hơn số mới ${vals[t]}, hãy kiểm tra.`);
        nextP.add(nx.period);
      }
      for (const p of [period, ...[...nextP].sort()]) {
        try {
          const r = await refreshInvoice(u.room.groupId, u.contract.id, p, reason);
          if (r?.mode === 'adjust' && r.diff) msgs.push(`Hóa đơn ${r.inv.id} ${r.why}: chênh lệch ${money(r.diff)} sẽ vào hóa đơn tháng sau.`);
          if (r?.mode === 'inplace') msgs.push(`Đã tính lại hóa đơn ${r.inv.id}.` + (r.sent ? ' Nhớ gửi lại bản điều chỉnh cho khách.' : ''));
        } catch (e) { msgs.push(e.message); }
      }
      toast(['Đã lưu sửa đổi.', ...msgs].join(' '), msgs.some(m => /Chú ý|Không/.test(m)) ? 'err' : 'info', 8000);
      return draw();
    } else toast(`Đã lưu phòng ${u.room.code}.`);
    // Lưu & phòng tiếp — FR-MTR-04.
    card.classList.add('done');
    const next = [...root.querySelectorAll('.meter-card:not(.done)')][0];
    if (next) { next.scrollIntoView({ behavior: 'smooth', block: 'center' }); next.querySelector('.mnew')?.focus(); }
    else draw();
  }

  function askReason() {
    return new Promise(res => {
      let done = false;
      const f = formModal('Lý do sửa chỉ số', [{ key: 'reason', label: 'Lý do (bắt buộc, ghi vào nhật ký)', required: true }], {}, async v => { done = true; res(v.reason); });
      const obs = new MutationObserver(() => { if (!document.body.contains(f)) { obs.disconnect(); if (!done) res(null); } });
      obs.observe(document.body, { childList: true });
    });
  }
  await draw();
}
