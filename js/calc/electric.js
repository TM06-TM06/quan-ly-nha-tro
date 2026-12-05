// Tiền điện — BR-03, BR-04, BR-05, D-05
import { roundVnd } from './round.js';

/** Cách 1 — giá cố định/kWh, đã gồm thuế phí — BR-03. */
export function electricFixed(kwh, unitPrice) {
  return roundVnd(kwh * unitPrice);
}

/**
 * Cách 2 — bậc thang theo số người — BR-04.
 * Hệ số = max(1, số người) / 4; mốc bậc = mốc chuẩn × hệ số.
 * @param {number} kwh
 * @param {number} persons số người đang ở (BR-15)
 * @param {{tiers:{from:number,to:number|null,price:number}[], vatPercent:number}} tariff
 *        biểu giá có hiệu lực (BR-14); vatPercent dạng phần trăm, ví dụ 8 — Admin sửa được (Q-03, Q-19)
 */
export function electricTiered(kwh, persons, tariff) {
  const factor = Math.max(1, persons) / 4;
  let rest = kwh;
  let preTaxRaw = 0;
  const breakdown = [];
  for (const t of tariff.tiers) {
    const from = t.from * factor;
    const to = t.to == null ? Infinity : t.to * factor;
    const inTier = Math.max(0, Math.min(rest, to - from));
    rest -= inTier;
    const amount = inTier * t.price;
    preTaxRaw += amount;
    breakdown.push({ from, to, kwh: inTier, price: t.price, amount });
  }
  const preTax = roundVnd(preTaxRaw);
  const vat = roundVnd(preTax * tariff.vatPercent / 100);
  return { factor, preTax, vat, total: preTax + vat, breakdown };
}

/**
 * Cách 3 — đơn giá bình quân hóa đơn EVN gần nhất của nhóm nhà — BR-05.
 * Chưa có hóa đơn EVN → trả về null để màn hình báo Admin nhập trước.
 */
export function electricEvnAverage(roomKwh, evnBill) {
  if (!evnBill || !evnBill.kwh) return null;
  const unitPrice = evnBill.amount / evnBill.kwh;
  return { unitPrice, amount: roundVnd(roomKwh * unitPrice) };
}
