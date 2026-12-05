// SCR-08 Công nợ: danh sách phòng còn nợ, sắp theo số tiền / số ngày trễ — FR-PAY-04.
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll } from '../../core/data.js';
import { openPayment, latestInvoice } from '../../core/payments.js';

const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

export async function renderDebts(root, ctx) {
  const { profile, go } = ctx;
  const staff = can(profile, 'tenants.view');
  const [invoices, contracts, rooms, groups] = await Promise.all([listAll('invoices'), listAll('contracts'), listAll('rooms'), listAll('houseGroups')]);
  const [members, tenants] = staff ? await Promise.all([listAll('contractMembers'), listAll('tenants')]) : [[], []];
  const today = todayVN();
  const rows = contracts.filter(c => !c.cancelled).map(c => {
    const inv = latestInvoice(invoices.filter(i => i.contractId === c.id));
    if (!inv || inv.balance <= 0) return null;
    const rep = members.find(m => m.contractId === c.id && m.role === 'rep');
    const t = rep && tenants.find(x => x.id === rep.tenantId);
    return { c, inv, room: rooms.find(r => r.id === c.roomId), group: groups.find(g => g.id === c.groupId), name: t?.fullName || '', phone: t?.phone || '', late: Math.max(0, days(inv.dueDate, today)) };
  }).filter(Boolean);
  let sortBy = 'amount';
  const draw = () => {
    rows.sort((a, b) => sortBy === 'amount' ? b.inv.balance - a.inv.balance : b.late - a.late);
    root.innerHTML = `<section class="screen">
      <h1>Thu tiền & công nợ</h1>
      <p class="muted">${rows.length} phòng còn nợ · tổng ${money(rows.reduce((s, r) => s + r.inv.balance, 0))}</p>
      <div class="seg filter"><button class="btn ${sortBy === 'amount' ? 'primary' : 'secondary'}" data-s="amount">Nhiều tiền trước</button>
        <button class="btn ${sortBy === 'late' ? 'primary' : 'secondary'}" data-s="late">Trễ lâu trước</button></div>
      ${rows.map(r => `<div class="card"><div class="row-between"><div><b>Phòng ${esc(r.room?.code || '')}</b> <small>${esc(r.group?.name || '')}</small><br>
          ${esc(r.name)}<br><small>${esc(r.inv.id)} · hạn ${dateVN(r.inv.dueDate)}${r.late ? ` · <b class="err">trễ ${r.late} ngày</b>` : ''}</small></div>
          <b class="big-num">${money(r.inv.balance)}</b></div>
        <div class="row">${can(profile, 'payments.edit') ? `<button class="btn primary" data-pay="${esc(r.inv.id)}">💰 Thu tiền</button>` : ''}
          <button class="btn secondary" data-inv="${esc(r.inv.id)}">🧾 Hóa đơn / gửi lại</button>
          ${r.phone ? `<a class="btn secondary" href="tel:${esc(r.phone)}">📞 Gọi</a>` : ''}</div></div>`).join('') || '<div class="card"><p>Không phòng nào còn nợ. 🎉</p></div>'}
    </section>`;
    root.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sortBy = b.dataset.s; draw(); });
    root.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => go('invoice:' + b.dataset.inv));
    root.querySelectorAll('[data-pay]').forEach(b => b.onclick = async () => {
      const r = rows.find(x => x.inv.id === b.dataset.pay);
      if (await openPayment(r.inv, profile)) { toast('Đã ghi nhận thu tiền.'); renderDebts(root, ctx); }
    });
  };
  draw();
}
