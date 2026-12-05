// Hóa đơn — FR-INV-01, FR-INV-02, BR-13, BR-17, sheet 11
import { roundVnd, roundTo } from './round.js';

/** Thứ tự dòng theo sheet 11. FEE_<mã> nằm sau NET. */
const ORDER = ['RENT', 'ELEC', 'TAP', 'WELL', 'TRASH', 'NET', 'FEE_', 'PREV_DEBT', 'ADJ', 'PREPAID'];
const rank = code => {
  const i = ORDER.findIndex(c => (c.endsWith('_') ? code.startsWith(c) : code === c));
  return i < 0 ? ORDER.length : i;
};

/**
 * Ghép hóa đơn từ các dòng {code, label, amount, ...}.
 * Từng dòng làm tròn đến đồng; dòng = 0 bị ẩn (trừ RENT); tổng làm tròn theo Q-04 — BR-13.
 */
export function buildInvoice(lines, roundingUnit = 1000) {
  const out = lines
    .map(l => ({ ...l, amount: roundVnd(l.amount) }))
    .map(l => ({ ...l, hidden: l.code !== 'RENT' && l.amount === 0 }))
    .sort((a, b) => rank(a.code) - rank(b.code));
  const sum = out.reduce((s, l) => s + l.amount, 0);
  return { lines: out, subtotal: sum, total: roundTo(sum, roundingUnit) };
}

/**
 * Lập hóa đơn hàng loạt tháng `period` (người dùng tự bấm, D-18) — BR-17.
 * @param {{roomCode:string, meterTypes:string[]}[]} rooms phòng đang thuê và các loại đồng hồ của phòng
 * @param {{roomCode:string, period:string, type:string}[]} readings chỉ số đã ghi
 * @param {{roomCode:string, period:string}[]} invoices hóa đơn đã có
 * @returns {{ready:string[], missing:{roomCode:string, types:string[]}[], alreadyBilled:string[]}}
 */
export function billingReadiness(rooms, readings, invoices, period) {
  const ready = [], missing = [], alreadyBilled = [];
  for (const r of rooms) {
    if (invoices.some(i => i.roomCode === r.roomCode && i.period === period)) { alreadyBilled.push(r.roomCode); continue; }
    const lack = r.meterTypes.filter(t => !readings.some(x => x.roomCode === r.roomCode && x.period === period && x.type === t));
    if (lack.length) missing.push({ roomCode: r.roomCode, types: lack }); else ready.push(r.roomCode);
  }
  return { ready, missing, alreadyBilled };
}
