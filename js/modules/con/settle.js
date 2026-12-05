// SCR-11 Trả phòng / Tất toán — FR-CON-05, 06; BR-08 (mặc định thu trước); Q-08, Q-20, Q-25.
import { esc, money, dateVN, todayVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { getOne, listAll, listWhere, addRecord, updateRecord } from '../../core/data.js';
import { settlementRefund, needsApproval } from '../../calc/settlement.js';
import { unusedRentRefund, proratedRent, daysInMonth, countPersons } from '../../calc/rent.js';
import { utilityLines, meterTypesOf, METER_LABEL } from '../../core/billing.js';
import { roundVnd } from '../../calc/round.js';
import { byDate } from '../../core/billdata.js';

const UNIT = { electric: 'kWh', tap: 'm³', well: 'm³' };

/** Tính bảng tất toán (thuần) từ dữ liệu đã nạp. */
export function computeSettlement({ contract, room, group, date, finals, readings, invoices, payments, priceRules, tariffs, members, deductions = 0 }) {
  const errors = [];
  if (contract.depositAmount == null) errors.push('Hợp đồng chưa ghi tiền cọc (Sửa hợp đồng trước)');
  // Số cũ = số mới của lần ghi cuối đã lên hóa đơn; các lần ghi chưa lập hóa đơn được tính vào tất toán.
  const billedP = new Set(invoices.filter(i => !i.cancelled).map(i => i.period));
  const prevOf = t => { const l = readings.filter(r => r.type === t && !r.cancelled && billedP.has(r.period)).sort(byDate).at(-1); return l ? l.curr : (contract.initialReadings?.[t] ?? 0); };
  const rd = Object.fromEntries(meterTypesOf(room).map(t => [t, { prev: prevOf(t), curr: finals[t], usage: Math.max(0, (finals[t] ?? 0) - prevOf(t)), readingDate: date }]));
  for (const t of meterTypesOf(room)) if (finals[t] == null) errors.push(`Chưa nhập số cuối ${METER_LABEL[t].toLowerCase()}`); else if (finals[t] < rd[t].prev) errors.push(`${METER_LABEL[t]}: số cuối nhỏ hơn số cũ ${rd[t].prev}`);
  const persons = Math.max(1, countPersons(members, date) || members.length);
  const ul = errors.length ? [] : utilityLines({ room, group, readings: rd, persons, refDate: date, priceRules, tariffs, errors, services: false });
  const utilities = ul.reduce((s, l) => s + l.amount, 0);
  const live = invoices.filter(i => !i.cancelled);
  const oldDebt = live.reduce((s, i) => s + (i.charges ?? i.total), 0) - payments.filter(p => !p.cancelled).reduce((s, p) => s + p.amount, 0);
  const [y, m, d] = date.split('-').map(Number);
  const dim = daysInMonth(y, m), month = date.slice(0, 7);
  const startDay = contract.startDate.slice(0, 7) === month ? Number(contract.startDate.slice(8)) : 1;
  const billedThisMonth = live.some(i => i.period === month && (i.lines || []).some(l => l.code === 'RENT'));
  let rentRefund = 0, unbilledRent = 0;
  if ((contract.rentMode || 'prepaid') === 'prepaid') {
    if (billedThisMonth) rentRefund = unusedRentRefund(contract.rent, d, dim);       // đã thu trước cả tháng → trả lại ngày chưa ở
    else unbilledRent = proratedRent(contract.rent, d - startDay + 1, dim);         // tháng trả phòng chưa lập hóa đơn → thu tiền nhà lẻ ngày
  } else unbilledRent = proratedRent(contract.rent, d - startDay + 1, dim);
  const refund = roundVnd(settlementRefund({ mode: 'prepaid', deposit: contract.depositAmount, oldDebt, utilities: utilities + unbilledRent, deductions, rentRefund }));
  return { rd, lines: ul, utilities, oldDebt, rentRefund, unbilledRent, refund, errors };
}

export async function renderSettle(root, ctx) {
  const { profile, go, arg: roomId } = ctx;
  const room = await getOne('rooms', roomId);
  const contract = room?.currentContractId ? await getOne('contracts', room.currentContractId) : null;
  if (!contract) { root.innerHTML = '<section class="screen"><p>Phòng không có hợp đồng.</p></section>'; return; }
  const [groups, readings, invoices, payments, priceRules, tariffs, members, settings, existing] = await Promise.all([
    listAll('houseGroups'), listWhere('meterReadings', 'contractId', contract.id), listWhere('invoices', 'contractId', contract.id),
    listWhere('payments', 'contractId', contract.id), listAll('priceRules'), listAll('electricTariffs'), listWhere('contractMembers', 'contractId', contract.id),
    getOne('settings', 'app'), listWhere('settlements', 'contractId', contract.id)]);
  const group = groups.find(g => g.id === room.groupId);
  const pending = existing.find(s => s.status === 'pending');
  const types = meterTypesOf(room);
  const st = { date: pending?.date || todayVN(), finals: { ...(pending?.finalReadings || {}) }, deductions: pending?.deductions || 0, note: pending?.deductionNote || '' };

  const draw = () => {
    const r = computeSettlement({ contract, room, group, date: st.date, finals: st.finals, readings, invoices, payments, priceRules, tariffs, members, deductions: st.deductions });
    const approve = needsApproval({ role: profile.role, refund: r.refund, deposit: contract.depositAmount, settlementNeedsApproval: settings?.settlementNeedsApproval ?? true });
    root.innerHTML = `<section class="screen">
      <button class="btn link" data-back>← Phòng ${esc(room.code)}</button>
      <h1>Trả phòng ${esc(room.code)} · tất toán</h1>
      ${pending ? `<p class="tag yellow">Đang chờ Admin duyệt (lập ngày ${dateVN(pending.date)}).</p>` : ''}
      <div class="card">
        <label class="field"><span>Ngày trả phòng</span><input type="date" data-date value="${st.date}"></label>
        ${types.map(t => `<label class="field"><span>Số cuối ${METER_LABEL[t].toLowerCase()} (số cũ ${r.rd[t].prev})</span>
          <input type="number" inputmode="decimal" min="0" data-final="${t}" value="${st.finals[t] ?? ''}"></label>`).join('')}
        <label class="field"><span>Khấu trừ (hư hỏng, phạt trả sớm… nếu có)</span><input inputmode="numeric" data-ded value="${st.deductions ? st.deductions.toLocaleString('vi-VN') : ''}"></label>
        <label class="field"><span>Ghi chú khấu trừ</span><input data-note value="${esc(st.note)}"></label>
      </div>
      <div class="card"><h2>Bảng tính hoàn trả (thu trước)</h2>
        <table class="tbl"><tbody>
          <tr><td>Tiền cọc</td><td class="num">${money(contract.depositAmount)}</td></tr>
          ${r.rentRefund ? `<tr><td>+ Trả lại tiền nhà những ngày chưa ở</td><td class="num">${money(r.rentRefund)}</td></tr>` : ''}
          ${r.lines.map(l => `<tr><td>− ${esc(l.label)} <small>${l.prev} → ${l.curr} = ${l.qty} ${UNIT[l.code === 'ELEC' ? 'electric' : 'tap']}</small></td><td class="num">${money(-l.amount)}</td></tr>`).join('')}
          ${r.unbilledRent ? `<tr><td>− Tiền nhà lẻ ngày tháng này (chưa thu)</td><td class="num">${money(-r.unbilledRent)}</td></tr>` : ''}
          ${r.oldDebt ? `<tr><td>${r.oldDebt > 0 ? '− Nợ cũ' : '+ Tiền trả trước còn dư'}</td><td class="num">${money(-r.oldDebt)}</td></tr>` : ''}
          ${st.deductions ? `<tr><td>− Khấu trừ${st.note ? ': ' + esc(st.note) : ''}</td><td class="num">${money(-st.deductions)}</td></tr>` : ''}
          <tr class="total"><td>${r.refund >= 0 ? 'HOÀN TRẢ KHÁCH' : 'KHÁCH PHẢI ĐÓNG THÊM'}</td><td class="num">${money(Math.abs(r.refund))}</td></tr>
        </tbody></table>
        ${r.errors.length ? `<p class="form-err">${esc(r.errors.join('. '))}</p>` : ''}
        ${approve ? '<p class="tag yellow">Số hoàn trả khác tiền cọc: cần Admin duyệt.</p>' : ''}
      </div>
      ${can(profile, 'contracts.edit') ? `<button class="btn primary big" data-ok ${r.errors.length ? 'disabled' : ''}>${approve ? 'Gửi Admin duyệt' : (pending && profile.role === 'admin' ? 'Duyệt và kết thúc hợp đồng' : 'Xác nhận tất toán')}</button>` : ''}
    </section>`;
    root.querySelector('[data-back]').onclick = () => go('room:' + room.id);
    root.querySelector('[data-date]').onchange = e => { st.date = e.target.value || todayVN(); draw(); };
    root.querySelectorAll('[data-final]').forEach(i => i.onchange = () => { st.finals[i.dataset.final] = i.value === '' ? null : Number(i.value); draw(); });
    root.querySelector('[data-ded]').onchange = e => { st.deductions = Number(e.target.value.replace(/\D/g, '')) || 0; draw(); };
    root.querySelector('[data-note]').onchange = e => { st.note = e.target.value.trim(); };
    root.querySelector('[data-ok]')?.addEventListener('click', async () => {
      if (st.deductions && !st.note) return toast('Ghi chú lý do khấu trừ.', 'err');
      const text = `${r.refund >= 0 ? 'Hoàn trả khách' : 'Khách đóng thêm'} ${money(Math.abs(r.refund))}. ${approve ? 'Sẽ chờ Admin duyệt.' : 'Hợp đồng kết thúc, phòng chuyển sang Trống.'}`;
      if (!await confirmBox('Xác nhận tất toán?', text, approve ? 'Gửi duyệt' : 'Tất toán')) return;
      const data = { contractId: contract.id, roomId: room.id, groupId: room.groupId, date: st.date, finalReadings: st.finals, depositAmount: contract.depositAmount,
        rentAmount: contract.rent, rentRefund: r.rentRefund, unbilledRent: r.unbilledRent, utilitiesAmount: r.utilities, utilityLines: r.lines, oldDebt: r.oldDebt,
        deductions: st.deductions, deductionNote: st.note || null, refund: r.refund, status: approve ? 'pending' : 'approved', approvedBy: approve ? null : profile.uid };
      const id = pending ? (await updateRecord('settlements', pending.id, pending, data), pending.id) : await addRecord('settlements', data);
      if (!approve) await finishContract({ contract, room, members, date: st.date, finals: st.finals, settlementId: id });
      toast(approve ? 'Đã gửi Admin duyệt.' : 'Đã tất toán.'); go('room:' + room.id);
    });
  };
  draw();
}

/** Kết thúc hợp đồng sau tất toán đã duyệt — FR-CON-06. */
export async function finishContract({ contract, room, members, date, finals, settlementId }) {
  await updateRecord('contracts', contract.id, contract, { status: 'settled', settledAt: date, finalReadings: finals, settlementId });
  for (const m of members.filter(x => !x.moveOut || x.moveOut > date)) await updateRecord('contractMembers', m.id, m, { moveOut: date });
  await updateRecord('rooms', room.id, room, { status: 'vacant', currentContractId: null, lastFinalReadings: finals });
}
