// SCR-07 Hóa đơn tháng + lập hóa đơn (người dùng tự bấm, D-18) — FR-INV-01, 05, 06, 07; BR-16, BR-17.
import { esc, money, todayVN, dateVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, getOne, updateRecord } from '../../core/data.js';
import { loadGroupPeriod, computeFor } from '../../core/billdata.js';
import { METER_LABEL } from '../../core/billing.js';

const GKEY = 'qlnt.billGroup';
export const INV_STATUS = { unpaid: ['Chưa thu', 'red'], partial: ['Thu một phần', 'yellow'], paid: ['Đã thu đủ', 'green'] };
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

export async function renderInvoices(root, ctx) {
  const { profile, go } = ctx;
  const groups = (await listAll('houseGroups')).filter(g => g.active !== false).sort((a, b) => a.code.localeCompare(b.code));
  if (!groups.length) { root.innerHTML = '<section class="screen"><h1>Hóa đơn</h1><p>Chưa có nhóm nhà.</p></section>'; return; }
  let gid = localStorage.getItem(GKEY); if (!groups.some(g => g.id === gid)) gid = groups[0].id;
  let period = ctx.arg || todayVN().slice(0, 7);
  const edit = can(profile, 'invoices.edit');

  async function draw() {
    const d = await loadGroupPeriod(gid, period);
    const ready = d.units.filter(u => !u.invoice && !u.missing.length);
    const missing = d.units.filter(u => !u.invoice && u.missing.length);
    const invs = d.invoicesG.filter(i => i.period === period && !i.cancelled).sort((a, b) => a.id.localeCompare(b.id, 'vi', { numeric: true }));
    const sum = invs.reduce((s, i) => s + i.total, 0), paid = invs.reduce((s, i) => s + (i.paid || 0), 0);
    root.innerHTML = `<section class="screen">
      <h1>Hóa đơn</h1>
      <div class="row">
        ${groups.length > 1 ? `<select data-g>${groups.map(g => `<option value="${g.id}" ${g.id === gid ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : `<b>${esc(groups[0].name)}</b>`}
        <label class="row">Tháng <input type="month" data-p value="${period}" style="width:auto"></label>
      </div>
      ${d.lock ? '<p class="tag red">Tháng này đã khóa sổ: không lập thêm hóa đơn.</p>' : ''}
      ${edit && !d.lock && (ready.length || missing.length) ? `<div class="card"><h2>Lập hóa đơn tháng ${period.slice(5)}/${period.slice(0, 4)}</h2>
        ${ready.length ? `<p>Sẵn sàng: <b>${ready.map(u => esc(u.room.code)).join(', ')}</b></p>` : ''}
        ${missing.length ? `<p class="warn-line">Chưa ghi đủ số, sẽ không lập: ${missing.map(u => `${esc(u.room.code)} (thiếu ${u.missing.map(t => METER_LABEL[t].toLowerCase()).join(', ')})`).join('; ')}</p>
          <button class="btn secondary" data-meters>📝 Đi ghi số</button>` : ''}
        ${ready.length ? `<label class="row">Ngày lập <input type="date" data-bd value="${todayVN()}" style="width:auto"></label>
          <button class="btn primary big" data-make>🧾 Lập hóa đơn cho ${ready.length} phòng</button>` : ''}</div>` : ''}
      <p class="muted">${invs.length} hóa đơn · tổng ${money(sum)} · đã thu ${money(paid)} · còn ${money(sum - paid)}</p>
      <div class="list">${invs.map(i => `<button class="person-card" data-inv="${esc(i.id)}">
        <div class="row-between"><b>Phòng ${esc(i.roomCode)}</b><b>${money(i.total)}</b></div>
        <small>${esc(i.id)} · hạn ${dateVN(i.dueDate)}</small>
        <span class="tag ${INV_STATUS[i.status]?.[1] || 'grey'}">${INV_STATUS[i.status]?.[0] || ''}</span>
        ${i.sentAt ? '<span class="tag blue">Đã gửi</span>' : '<span class="tag grey">Chưa gửi</span>'}${i.version > 1 ? ` <span class="tag yellow">Điều chỉnh lần ${i.version - 1}</span>` : ''}
      </button>`).join('') || '<p class="muted">Chưa có hóa đơn tháng này.</p>'}</div>
    </section>`;
    root.querySelector('[data-g]')?.addEventListener('change', e => { gid = e.target.value; localStorage.setItem(GKEY, gid); draw(); });
    root.querySelector('[data-p]').onchange = e => { if (e.target.value) { period = e.target.value; draw(); } };
    root.querySelector('[data-meters]')?.addEventListener('click', () => go('meters:' + period));
    root.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => go('invoice:' + b.dataset.inv));
    root.querySelector('[data-make]')?.addEventListener('click', async () => {
      const billingDate = root.querySelector('[data-bd]').value || todayVN();
      const results = [];
      for (const u of ready) results.push([u, await computeFor(d, u, period)]);
      const bad = results.filter(([, r]) => r.errors.length);
      const good = results.filter(([, r]) => !r.errors.length);
      const msg = `${good.length} hóa đơn, tổng ${money(good.reduce((s, [, r]) => s + r.total, 0))}.` + (bad.length ? ` Không lập được: ${bad.map(([u, r]) => `${u.room.code} (${r.errors.join(', ')})`).join('; ')}.` : '');
      if (!good.length) return toast(msg, 'err', 8000);
      if (!await confirmBox('Lập hóa đơn?', msg, 'Lập')) return;
      const dueDays = d.settings.dueDays ?? 5;
      for (const [u, r] of good) {
        const id = `HD-${d.group.code}-${u.room.code}-${period.replace('-', '')}`.toUpperCase();
        const prevDoc = await getOne('invoices', id).catch(() => null); // hóa đơn đã hủy trước đó → lập lại, giữ nhật ký
        if (prevDoc && !prevDoc.cancelled) continue;
        await updateRecord('invoices', id, prevDoc, {
          contractId: u.contract.id, roomId: u.room.id, roomCode: u.room.code, groupId: u.room.groupId, period, billingDate,
          dueDate: addDays(billingDate, dueDays), lines: r.lines, priceSnapshot: r.priceSnapshot, electricMethod: d.group.electricMethod || 'fixed',
          personsCount: r.persons, total: r.total, charges: r.charges, paid: 0, balance: r.total, status: 'unpaid', version: prevDoc?.sentAt ? (prevDoc.version || 1) + 1 : 1, sentAt: null, cancelled: false, cancelReason: null, cancelledAt: null,
        });
        for (const l of r.lines.filter(x => x.adjustmentId)) await updateRecord('adjustments', l.adjustmentId, { appliedInvoiceId: null }, { appliedInvoiceId: id });
      }
      toast(`Đã lập ${good.length} hóa đơn.`); draw();
    });
  }
  await draw();
}
