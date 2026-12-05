// Thu tiền, cập nhật trạng thái hóa đơn, sửa nợ kỳ trước — FR-PAY-01, 02, 03; BR-09.
import { addRecord, updateRecord, listWhere } from './data.js';
import { formModal } from './form.js';
import { money, todayVN } from './format.js';
import { buildInvoice } from '../calc/invoice.js';

export const PAY_METHODS = { cash: 'Tiền mặt', transfer: 'Chuyển khoản' };
export const statusOf = (total, paid) => (paid >= total && total >= 0) || (total < 0 && paid >= 0) ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

/** Hóa đơn mới nhất của hợp đồng (nợ cũ đã dồn vào đây). */
export const latestInvoice = invs => invs.filter(i => !i.cancelled).sort((a, b) => b.period.localeCompare(a.period))[0] || null;

/** Hộp thu tiền cho 1 hóa đơn. Trả Promise<boolean>. */
export function openPayment(inv, profile) {
  return new Promise(resolve => {
    let saved = false;
    const due = Math.max(0, inv.total - (inv.paid || 0));
    const f = formModal(`Thu tiền phòng ${inv.roomCode} · ${inv.period.slice(5)}/${inv.period.slice(0, 4)}`, [
      { key: 'amount', label: `Số tiền khách đưa (còn phải thu ${money(due)})`, type: 'money', required: true },
      { key: 'method', label: 'Hình thức', type: 'select', required: true, options: Object.entries(PAY_METHODS) },
      { key: 'date', label: 'Ngày thu', type: 'date', required: true, today: true },
      { key: 'note', label: 'Ghi chú' },
    ], { amount: due, method: 'cash' }, async v => {
      if (!(v.amount > 0)) throw new Error('Số tiền phải lớn hơn 0.');
      await addRecord('payments', { invoiceId: inv.id, contractId: inv.contractId, groupId: inv.groupId, date: v.date, amount: v.amount, method: v.method, collectedBy: profile.uid, note: v.note, cancelled: false });
      const paid = (inv.paid || 0) + v.amount;
      await updateRecord('invoices', inv.id, inv, { paid, balance: inv.total - paid, status: statusOf(inv.total, paid) });
      saved = true; resolve(true);
    }, { okLabel: 'Ghi nhận' });
    const obs = new MutationObserver(() => { if (!document.body.contains(f)) { obs.disconnect(); if (!saved) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
}

/** Sửa dòng 'Nợ kỳ trước' / 'Trừ tiền trả trước' — FR-PAY-03 (bắt buộc lý do, nhật ký lưu cũ/mới).
 *  Phần chênh lệch cộng vào 'charges' để các kỳ sau tính nợ đúng theo số đã sửa. */
export function openDebtEdit(inv, roundingUnit = 1000) {
  return new Promise(resolve => {
    const cur = inv.lines.find(l => l.code === 'PREV_DEBT' || l.code === 'PREPAID');
    const old = cur ? cur.amount : 0;
    formModal('Sửa nợ kỳ trước', [
      { key: 'amount', label: 'Nợ kỳ trước đúng là (đồng). Trả trước thì để 0 và ghi chú.', type: 'money', required: true },
      { key: 'reason', label: 'Lý do (bắt buộc)', required: true },
    ], { amount: Math.max(0, old) }, async v => {
      const lines = inv.lines.filter(l => l.code !== 'PREV_DEBT' && l.code !== 'PREPAID');
      if (v.amount > 0) lines.push({ code: 'PREV_DEBT', label: 'Nợ kỳ trước', amount: v.amount, edited: true });
      const b = buildInvoice(lines, roundingUnit);
      const charges = (inv.charges ?? inv.total) + (v.amount - old);
      await updateRecord('invoices', inv.id, inv, { lines: b.lines, total: b.total, charges, balance: b.total - (inv.paid || 0),
        status: statusOf(b.total, inv.paid || 0), version: (inv.version || 1) + (inv.sentAt ? 1 : 0) }, v.reason);
      resolve(true);
    });
  });
}

/** Lịch sử thu của 1 hóa đơn. */
export const paymentsOf = invId => listWhere('payments', 'invoiceId', invId).then(l => l.filter(p => !p.cancelled).sort((a, b) => a.date.localeCompare(b.date)));
export { todayVN };
