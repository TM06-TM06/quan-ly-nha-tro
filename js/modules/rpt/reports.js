// SCR-13 Báo cáo — FR-RPT-01, 02; RPT-01…06; FR-EXP-03 (BR-12). Xuất Excel / PDF (in). Không chứa dữ liệu cá nhân khách.
import { esc, money, todayVN } from '../../core/format.js';
import { can } from '../../core/perm.js';
import { listAll, getOne } from '../../core/data.js';
import { reconcileEvn } from '../../calc/evn.js';
import { nextPeriod, prevPeriod } from '../../core/billing.js';
import { latestInvoice } from '../../core/payments.js';
import { writeXlsx, download } from '../../core/xlsxwrite.js';

const sumLines = (invs, codes) => invs.reduce((s, i) => s + (i.lines || []).filter(l => codes.includes(l.code)).reduce((a, l) => a + l.amount, 0), 0);
const OTHER = ['TRASH', 'NET', 'ADJ'];

export async function renderReports(root, ctx) {
  const { profile } = ctx;
  const [groups, invoicesAll, payments, expensesAll, cats, contracts, rooms, settings] = await Promise.all([
    listAll('houseGroups'), listAll('invoices'), listAll('payments'), listAll('expenses'), listAll('expenseCategories'), listAll('contracts'), listAll('rooms'), getOne('settings', 'app')]);
  const invoices = invoicesAll.filter(i => !i.cancelled), pays = payments.filter(p => !p.cancelled), expenses = expensesAll.filter(e => !e.cancelled);
  let month = todayVN().slice(0, 7), gid = '';
  const G = () => groups.filter(g => !gid || g.id === gid);
  const evnCat = cats.find(c => c.systemCode === 'evn_electric')?.id;
  const months = y => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);

  // RPT-01 theo tháng, từng nhóm.
  const monthRow = (g, m) => {
    const inv = invoices.filter(i => i.groupId === g.id && i.period === m);
    const revenue = inv.reduce((s, i) => s + (i.charges ?? i.total), 0);
    const collected = pays.filter(p => p.groupId === g.id && p.date.slice(0, 7) === m).reduce((s, p) => s + p.amount, 0);
    const exp = expenses.filter(e => e.groupId === g.id && e.date.slice(0, 7) === m).reduce((s, e) => s + e.amount, 0);
    return { rent: sumLines(inv, ['RENT']), elec: sumLines(inv, ['ELEC']), water: sumLines(inv, ['TAP', 'WELL']), other: sumLines(inv, OTHER), revenue, collected, exp, profit: revenue - exp, count: inv.length };
  };
  const debtOf = g => contracts.filter(c => c.groupId === g.id).reduce((s, c) => { const l = latestInvoice(invoices.filter(i => i.contractId === c.id)); return s + (l && l.balance > 0 ? l.balance : 0); }, 0);
  // RPT-05 / BR-12: tiền điện tháng tiêu thụ M nằm trên hóa đơn lập tháng M+1.
  const evnRows = (g, upTo) => {
    const out = []; let m = upTo;
    for (let k = 0; k < 6; k++) {
      const billed = sumLines(invoices.filter(i => i.groupId === g.id && i.period === nextPeriod(m)), ['ELEC']);
      const evn = expenses.filter(e => e.groupId === g.id && e.categoryId === evnCat && e.evnPeriod === m).reduce((s, e) => s + e.amount, 0);
      out.unshift({ period: m, billed, evn, hasEvn: expenses.some(e => e.groupId === g.id && e.categoryId === evnCat && e.evnPeriod === m) });
      m = prevPeriod(m);
    }
    return out;
  };

  const draw = () => {
    const y = month.slice(0, 4);
    const rows = G().map(g => ({ g, r: monthRow(g, month), debt: debtOf(g) }));
    const tot = k => rows.reduce((s, x) => s + x.r[k], 0);
    const consM = prevPeriod(month);
    const deposits = contracts.filter(c => c.status !== 'settled' && !c.cancelled && (!gid || c.groupId === gid));
    const expByCat = cats.map(c => [c.name, expenses.filter(e => e.categoryId === c.id && e.date.slice(0, 4) === y && (!gid || e.groupId === gid)).reduce((s, e) => s + e.amount, 0)]).filter(([, v]) => v);
    const expByRoom = rooms.map(r => [r.code, expenses.filter(e => e.roomId === r.id && e.date.slice(0, 4) === y).reduce((s, e) => s + e.amount, 0)]).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
    root.innerHTML = `<section class="screen wide">
      <h1>Báo cáo</h1>
      <div class="row no-print"><label class="row">Tháng <input type="month" data-m value="${month}" style="width:auto"></label>
        <select data-g><option value="">Tất cả nhóm nhà</option>${groups.map(g => `<option value="${g.id}" ${g.id === gid ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
        <button class="btn secondary" data-xlsx>📊 Xuất Excel</button><button class="btn secondary" data-pdf>📄 PDF / In</button></div>
      <div class="kpis">
        <div class="kpi"><small>Doanh thu tháng ${month.slice(5)}/${y}</small><b>${money(tot('revenue'))}</b></div>
        <div class="kpi"><small>Thực thu trong tháng</small><b>${money(tot('collected'))}</b></div>
        <div class="kpi"><small>Chi phí</small><b>${money(tot('exp'))}</b></div>
        <div class="kpi"><small>Còn nợ hiện tại</small><b>${money(rows.reduce((s, x) => s + x.debt, 0))}</b></div>
      </div>
      <div class="card"><h2>RPT-01 · Doanh thu tháng theo nhóm nhà</h2><table class="tbl"><thead><tr><th>Nhóm</th><th class="num">Tiền nhà</th><th class="num">Điện</th><th class="num">Nước</th><th class="num">Phí khác</th><th class="num">Doanh thu</th><th class="num">Thực thu</th><th class="num">Còn nợ</th></tr></thead><tbody>
        ${rows.map(({ g, r, debt }) => `<tr><td>${esc(g.name)}</td><td class="num">${money(r.rent)}</td><td class="num">${money(r.elec)}</td><td class="num">${money(r.water)}</td><td class="num">${money(r.other)}</td><td class="num"><b>${money(r.revenue)}</b></td><td class="num">${money(r.collected)}</td><td class="num">${money(debt)}</td></tr>`).join('')}
      </tbody></table><small class="muted">Doanh thu = tổng hóa đơn lập trong tháng, không gồm nợ kỳ trước và tiền cọc. Thực thu = tiền thu được trong tháng.</small></div>
      <div class="card"><h2>RPT-02 · Doanh thu – chi phí – lợi nhuận năm ${y}</h2><div class="scroll-x"><table class="tbl"><thead><tr><th>Tháng</th>${months(y).map(m => `<th class="num">${m.slice(5)}</th>`).join('')}<th class="num">Cả năm</th></tr></thead><tbody>
        ${[['Doanh thu', 'revenue'], ['Chi phí', 'exp'], ['Lợi nhuận', 'profit']].map(([lab, k]) => { const vals = months(y).map(m => G().reduce((s, g) => s + monthRow(g, m)[k], 0)); return `<tr><td>${lab}</td>${vals.map(v => `<td class="num">${v ? (v / 1000).toLocaleString('vi-VN') : '–'}</td>`).join('')}<td class="num"><b>${money(vals.reduce((a, b) => a + b, 0))}</b></td></tr>`; }).join('')}
      </tbody></table></div><small class="muted">Các tháng tính bằng nghìn đồng.</small></div>
      ${can(profile, 'reports.basic') ? `<div class="card"><h2>RPT-05 · Đối chiếu điện EVN (tháng tiêu thụ đến ${consM.slice(5)}/${consM.slice(0, 4)})</h2>
        ${G().map(g => { const ev = evnRows(g, consM); const withEvn = ev.filter(e => e.hasEvn); const rc = reconcileEvn(withEvn, settings?.evnReconcileMonths ?? 3);
          return `<h3>${esc(g.name)} ${withEvn.length ? `<span class="tag ${rc.status === 'red' ? 'red' : rc.status === 'yellow' ? 'yellow' : 'green'}">${rc.status === 'red' ? `Vượt cộng dồn ${money(rc.cumulativeOver)}` : rc.status === 'yellow' ? `Tháng gần nhất vượt ${money(rc.over)}` : 'Không vượt'}</span>` : '<span class="tag grey">Chưa nhập hóa đơn EVN</span>'}</h3>
          <table class="tbl"><thead><tr><th>Tháng tiêu thụ</th><th class="num">Đã thu khách</th><th class="num">Hóa đơn EVN</th><th class="num">Chênh</th></tr></thead><tbody>
          ${ev.map(e => `<tr><td>${e.period.slice(5)}/${e.period.slice(0, 4)}</td><td class="num">${money(e.billed)}</td><td class="num">${e.hasEvn ? money(e.evn) : '—'}</td><td class="num ${e.hasEvn && e.billed > e.evn ? 'err' : ''}">${e.hasEvn ? money(e.billed - e.evn) : ''}</td></tr>`).join('')}</tbody></table>`; }).join('')}
        <small class="muted">Tiền điện tháng M nằm trên hóa đơn lập đầu tháng M+1. Không thu vượt hóa đơn EVN (Thông tư 60/2025/TT-BCT).</small></div>` : ''}
      <div class="card"><h2>RPT-04 · Chi phí năm ${y}</h2>
        <table class="tbl"><tbody>${expByCat.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="num">${money(v)}</td></tr>`).join('') || '<tr><td class="muted">Chưa có chi phí.</td></tr>'}</tbody></table>
        ${expByRoom.length ? `<h3>Theo phòng (nhiều nhất trước)</h3><table class="tbl"><tbody>${expByRoom.map(([n, v]) => `<tr><td>Phòng ${esc(n)}</td><td class="num">${money(v)}</td></tr>`).join('')}</tbody></table>` : ''}</div>
      <div class="card"><h2>RPT-06 · Tiền cọc đang giữ</h2><table class="tbl"><tbody>
        ${deposits.map(c => `<tr><td>Phòng ${esc(rooms.find(r => r.id === c.roomId)?.code || '')}</td><td class="num">${money(c.depositAmount)}</td></tr>`).join('')}
        <tr class="total"><td>Tổng (không tính vào doanh thu)</td><td class="num">${money(deposits.reduce((s, c) => s + (c.depositAmount || 0), 0))}</td></tr></tbody></table></div>
      <p class="muted no-print">RPT-03 Danh sách nợ: xem mục Thu tiền.</p>
    </section>`;
    root.querySelector('[data-m]').onchange = e => { if (e.target.value) { month = e.target.value; draw(); } };
    root.querySelector('[data-g]').onchange = e => { gid = e.target.value; draw(); };
    root.querySelector('[data-pdf]').onclick = () => window.print();
    root.querySelector('[data-xlsx]').onclick = () => {
      const r1 = [['Nhóm nhà', 'Tiền nhà', 'Điện', 'Nước', 'Phí khác', 'Doanh thu', 'Thực thu', 'Chi phí', 'Lợi nhuận', 'Còn nợ'], ...rows.map(({ g, r, debt }) => [g.name, r.rent, r.elec, r.water, r.other, r.revenue, r.collected, r.exp, r.profit, debt])];
      const r2 = [['Nhóm nhà', 'Tháng', 'Doanh thu', 'Thực thu', 'Chi phí', 'Lợi nhuận'], ...G().flatMap(g => months(y).map(m => { const r = monthRow(g, m); return [g.name, m, r.revenue, r.collected, r.exp, r.profit]; }))];
      const r4 = [['Ngày', 'Nhóm nhà', 'Phòng', 'Loại', 'Nội dung', 'Số tiền'], ...expenses.filter(e => e.date.slice(0, 4) === y && (!gid || e.groupId === gid)).map(e => [e.date, groups.find(g => g.id === e.groupId)?.name, rooms.find(r => r.id === e.roomId)?.code || 'chung', cats.find(c => c.id === e.categoryId)?.name, e.description, e.amount])];
      download(writeXlsx([{ name: `Thang ${month}`, rows: r1 }, { name: `Nam ${y}`, rows: r2 }, { name: `Chi phi ${y}`, rows: r4 }]), `Bao cao ${month}.xlsx`);
    };
  };
  draw();
}
