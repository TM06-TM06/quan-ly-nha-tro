// Tiền nhà — BR-07, BR-14, BR-15 (D-18: kỳ tiền nhà = tháng dương lịch, thu trước, không có ngày chốt cố định)
import { roundTo } from './round.js';

/** Ngày dạng 'YYYY-MM-DD' → {y, m, d}. */
export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

/** Số ngày của tháng (m: 1–12). */
export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Tiền nhà lẻ ngày = làm tròn 1.000(giá × số ngày ở ÷ số ngày của kỳ) — BR-07, Q-05. */
export function proratedRent(rent, daysStayed, daysInPeriod) {
  if (daysStayed >= daysInPeriod) return rent;
  return roundTo(rent * daysStayed / daysInPeriod, 1000);
}

/** Hóa đơn đầu tiên: tiền nhà từ ngày vào đến hết ngày cuối tháng — Q-21. */
export function firstMonthRent(rent, moveInDate) {
  const { y, m, d } = parseDate(moveInDate);
  const dim = daysInMonth(y, m);
  const days = dim - d + 1;
  return { days, daysInMonth: dim, amount: proratedRent(rent, days, dim) };
}

/** Tiền nhà đã thu trước cho số ngày chưa ở (tất toán, thu trước) — BR-08. */
export function unusedRentRefund(rent, daysStayed, daysInPeriod) {
  const unused = Math.max(0, daysInPeriod - daysStayed);
  return roundTo(rent * unused / daysInPeriod, 1000);
}

/**
 * Chọn đơn giá theo hiệu lực — BR-14.
 * Bản ghi có effectiveFrom ≤ ngày tham chiếu, gần nhất; giá của nhóm nhà ưu tiên hơn giá chung (groupId null).
 */
export function pickEffective(records, refDate, groupId = null) {
  const valid = records.filter(r => r.effectiveFrom <= refDate && (r.active ?? true));
  const pick = list => list.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0] ?? null;
  return pick(valid.filter(r => groupId != null && r.groupId === groupId))
      ?? pick(valid.filter(r => r.groupId == null));
}

/** Số người đang ở tại ngày ghi số mới — BR-15. */
export function countPersons(members, refDate) {
  return members.filter(mb => mb.moveIn <= refDate && (!mb.moveOut || mb.moveOut > refDate)).length;
}
