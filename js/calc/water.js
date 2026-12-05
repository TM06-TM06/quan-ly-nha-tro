// Nước máy, nước giếng và phí dịch vụ — BR-06
// Nước máy (tap) và nước giếng (well) luôn tính riêng, mỗi loại 1 dòng hóa đơn (FR-MTR-08).
import { roundVnd } from './round.js';

/**
 * Tiền một khoản dịch vụ theo cách tính Admin cài (FR-CFG-04).
 * @param {'per_unit'|'per_person'|'per_room'} method
 * @param {{usage?:number, persons?:number, unitPrice:number}} p
 */
export function serviceCharge(method, { usage = 0, persons = 0, unitPrice }) {
  switch (method) {
    case 'per_unit': return roundVnd(usage * unitPrice);
    case 'per_person': return roundVnd(persons * unitPrice);
    case 'per_room': return roundVnd(unitPrice);
    default: throw new Error('Cách tính không hợp lệ: ' + method);
  }
}

/** Tiền nước của 1 nguồn (tap | well): có đồng hồ → theo m³; không có → khoán theo người (Q-11). */
export function waterCharge({ hasMeter, usage, persons, unitPrice }) {
  return hasMeter
    ? serviceCharge('per_unit', { usage, unitPrice })
    : serviceCharge('per_person', { persons, unitPrice });
}
