// Hoàn tác / điều chỉnh hóa đơn đã lập — FR-INV-05, BR-11. Mọi thay đổi ghi nhật ký qua updateRecord.
import { loadGroupPeriod, computeFor } from './billdata.js';
import { buildInvoice } from '../calc/invoice.js';
import { getOne, listWhere, updateRecord, addRecord } from './data.js';
import { statusOf } from './payments.js';
import { nextPeriod } from './billing.js';
import { todayVN } from './format.js';

const DEBT = new Set(['PREV_DEBT', 'PREPAID', 'TOTAL']);
const sumNoDebt = lines => lines.filter(l => !DEBT.has(l.code)).reduce((s, l) => s + (l.amount || 0), 0);
export const MANUAL = 'FEE_MANUAL';

/** Tình trạng sửa của hóa đơn: sửa thẳng được hay phải đưa chênh lệch sang kỳ sau. */
export async function editState(inv) {
  const [lock, sibs, pays] = await Promise.all([getOne('periodLocks', `${inv.groupId}_${inv.period}`).catch(() => null),
    listWhere('invoices', 'contractId', inv.contractId), listWhere('payments', 'invoiceId', inv.id)]);
  const newer = sibs.some(i => !i.cancelled && i.period > inv.period);
  const paid = pays.some(p => !p.cancelled) || (inv.paid || 0) > 0;
  const why = lock ? 'tháng đã khóa sổ' : newer ? 'đã có hóa đơn tháng sau' : paid ? 'đã thu tiền' : null;
  return { inPlace: !why, why, canCancel: !why };
}

function rebuild(inv, lines, roundingUnit, extra = {}) {
  const b = buildInvoice(lines.filter(l => l.code !== 'TOTAL'), roundingUnit);
  const debt = b.lines.filter(l => l.code === 'PREV_DEBT' || l.code === 'PREPAID').reduce((s, l) => s + l.amount, 0);
  return { lines: b.lines, total: b.total, charges: b.total - debt, balance: b.total - (inv.paid || 0), status: statusOf(b.total, inv.paid || 0),
    version: (inv.version || 1) + (inv.sentAt ? 1 : 0), ...extra };
}

/** Tính lại hóa đơn tháng `period` của hợp đồng theo số liệu hiện tại (giữ khoản thêm tay, nợ đã sửa tay). */
export async function refreshInvoice(groupId, contractId, period, reason) {
  const d = await loadGroupPeriod(groupId, period);
  const u = d.units.find(x => x.contract.id === contractId);
  const inv = u?.invoice; if (!inv) return null;
  const fresh = await computeFor(d, u, period);
  if (fresh.errors.length) throw new Error(`Không tính lại được hóa đơn ${inv.id}: ${fresh.errors.join(', ')}`);
  const manual = inv.lines.filter(l => l.code === MANUAL);
  const st = await editState(inv);
  if (!st.inPlace) {
    // Bỏ dòng ADJ khi so: điều chỉnh chưa áp dụng vẫn chờ vào hóa đơn sau, không tính 2 lần.
    const noAdj = l => l.code !== 'ADJ';
    const diff = sumNoDebt([...fresh.lines, ...manual].filter(noAdj)) - sumNoDebt(inv.lines.filter(noAdj));
    if (diff) await addRecord('adjustments', { contractId, targetPeriod: nextPeriod(period), sourceInvoiceId: inv.id, amount: diff, reason, appliedInvoiceId: null });
    return { mode: 'adjust', diff, inv, why: st.why };
  }
  const debtLines = inv.lines.some(l => l.edited && (l.code === 'PREV_DEBT' || l.code === 'PREPAID'))
    ? inv.lines.filter(l => l.code === 'PREV_DEBT' || l.code === 'PREPAID') : fresh.lines.filter(l => l.code === 'PREV_DEBT' || l.code === 'PREPAID');
  const lines = [...fresh.lines.filter(l => !DEBT.has(l.code)), ...manual, ...debtLines];
  const patch = rebuild(inv, lines, d.settings.roundingUnit ?? 1000, { priceSnapshot: fresh.priceSnapshot, personsCount: fresh.persons });
  await updateRecord('invoices', inv.id, inv, patch, reason);
  const adjs = await listWhere('adjustments', 'contractId', contractId);
  for (const l of patch.lines.filter(x => x.adjustmentId)) {
    const a = adjs.find(x => x.id === l.adjustmentId);
    if (a && a.appliedInvoiceId !== inv.id) await updateRecord('adjustments', a.id, a, { appliedInvoiceId: inv.id });
  }
  return { mode: 'inplace', diff: patch.total - inv.total, inv, sent: !!inv.sentAt };
}

/** Thêm / bớt 1 khoản tay (amount âm = giảm). */
export async function addManualLine(inv, { label, amount, reason }, roundingUnit = 1000) {
  const st = await editState(inv);
  if (!st.inPlace) {
    await addRecord('adjustments', { contractId: inv.contractId, targetPeriod: nextPeriod(inv.period), sourceInvoiceId: inv.id, amount, reason: `${label} (${reason})`, appliedInvoiceId: null });
    return { mode: 'adjust', why: st.why };
  }
  const patch = rebuild(inv, [...inv.lines, { code: MANUAL, label, amount, note: reason }], roundingUnit);
  await updateRecord('invoices', inv.id, inv, patch, reason);
  return { mode: 'inplace' };
}

/** Bỏ 1 khoản tay đã thêm. */
export async function removeManualLine(inv, index, reason, roundingUnit = 1000) {
  let k = -1;
  const lines = inv.lines.filter(l => !(l.code === MANUAL && ++k === index));
  await updateRecord('invoices', inv.id, inv, rebuild(inv, lines, roundingUnit), reason);
}

/** Hủy (hoàn tác) hóa đơn: chỉ khi chưa thu tiền, chưa khóa sổ, chưa có hóa đơn tháng sau. Lập lại được ở màn Hóa đơn. */
export async function cancelInvoice(inv, reason) {
  const st = await editState(inv);
  if (!st.canCancel) throw new Error(`Không hủy được: ${st.why}. Hãy dùng "Điều chỉnh".`);
  await updateRecord('invoices', inv.id, inv, { cancelled: true, cancelReason: reason, cancelledAt: todayVN() }, reason);
  for (const a of (await listWhere('adjustments', 'contractId', inv.contractId)).filter(a => a.appliedInvoiceId === inv.id))
    await updateRecord('adjustments', a.id, a, { appliedInvoiceId: null }, 'Hủy hóa đơn ' + inv.id);
}
