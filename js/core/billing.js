// Tính hóa đơn 1 phòng / 1 tháng từ dữ liệu đã đọc — FR-INV-01, 02; BR-03…09, 13, 14, 15, 17; sheet 11.
// Hàm thuần (không gọi Firestore) để kiểm thử được. Dùng lại js/calc đã kiểm thử ở bước 2.
import { buildInvoice } from '../calc/invoice.js';
import { electricFixed, electricTiered, electricEvnAverage } from '../calc/electric.js';
import { serviceCharge } from '../calc/water.js';
import { pickEffective, countPersons, firstMonthRent, proratedRent, daysInMonth, parseDate } from '../calc/rent.js';
import { carryForwardLine } from '../calc/debt.js';

export const METER_LABEL = { electric: 'Tiền điện', tap: 'Nước máy', well: 'Nước giếng' };
export const meterTypesOf = room => ['electric', ...(room.waterSources || []).filter(w => w === 'tap' || w === 'well')];
export const prevPeriod = p => { const [y, m] = p.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
export const nextPeriod = p => { const [y, m] = p.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
const lastDay = p => { const [y, m] = p.split('-').map(Number); return `${p}-${String(daysInMonth(y, m)).padStart(2, '0')}`; };
const ddmm = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

/** Hóa đơn đầu tiên của hợp đồng = tháng của ngày vào (Q-21). */
export const isFirstPeriod = (contract, period) => contract.startDate.slice(0, 7) === period;

/** Tiền nhà của hóa đơn tháng `period` — BR-07 (thu trước: tháng period; thu sau: tháng trước). */
export function rentLine(contract, period) {
  const rentMonth = contract.rentMode === 'postpaid' ? prevPeriod(period) : period;
  if (rentMonth < contract.startDate.slice(0, 7)) return null;
  const from = rentMonth === contract.startDate.slice(0, 7) ? contract.startDate : `${rentMonth}-01`;
  const to = lastDay(rentMonth);
  let amount;
  if (from === `${rentMonth}-01`) amount = contract.rent;
  else if (contract.rentMode === 'postpaid') {
    const { y, m, d } = parseDate(from); const dim = daysInMonth(y, m); amount = proratedRent(contract.rent, dim - d + 1, dim);
  } else amount = firstMonthRent(contract.rent, from).amount;
  return { code: 'RENT', label: `Tiền nhà ${ddmm(from)} – ${ddmm(to)}`, amount };
}


/** Dòng điện, nước (+ rác, internet nếu services) — dùng cho hóa đơn tháng và tất toán. */
export function utilityLines({ room, group, readings = {}, persons, refDate, priceRules = [], tariffs = [], evnBill = null, errors = [], snap = {}, services = true }) {
  const lines = [];
    const e = readings.electric;
    if (!e) errors.push('Chưa ghi số điện');
    else {
      const base = { code: 'ELEC', label: 'Tiền điện', prev: e.prev, curr: e.curr, qty: e.usage, unit: 'kWh' };
      const method = group?.electricMethod || 'fixed';
      if (method === 'tiered') {
        const t = pickEffective(tariffs.slice(), e.readingDate);
        if (!t) errors.push('Chưa có biểu giá điện bậc thang');
        else { const r = electricTiered(e.usage, persons, t); lines.push({ ...base, amount: r.total, note: `Số người: ${persons} · VAT ${t.vatPercent}%` }); snap.tariffId = t.id; snap.vatPercent = t.vatPercent; }
      } else if (method === 'evnAverage') {
        const r = electricEvnAverage(e.usage, evnBill);
        if (!r) errors.push('Chưa có hóa đơn EVN để tính giá bình quân (nhập ở Chi phí)');
        else { lines.push({ ...base, unitPrice: Math.round(r.unitPrice), amount: r.amount }); snap.evnUnitPrice = r.unitPrice; }
      } else {
        const p = rule(priceRules, 'electric_fixed', e.readingDate, room.groupId);
        if (!p) errors.push('Chưa có đơn giá điện');
        else { lines.push({ ...base, unitPrice: p.unitPrice, amount: electricFixed(e.usage, p.unitPrice) }); snap.electric = p.unitPrice; }
      }
    }
    for (const w of ['tap', 'well']) {
      const has = (room.waterSources || []).includes(w);
      if (!has) continue;
      const r = readings[w];
      const p = rule(priceRules, w, r?.readingDate || refDate, room.groupId);
      if (!p) { errors.push(`Chưa có đơn giá ${METER_LABEL[w].toLowerCase()}`); continue; }
      snap[w] = { method: p.method, unitPrice: p.unitPrice };
      if (p.method === 'per_person') lines.push({ code: w.toUpperCase(), label: `${METER_LABEL[w]} (khoán ${persons} người)`, qty: persons, unitPrice: p.unitPrice, amount: serviceCharge('per_person', { persons, unitPrice: p.unitPrice }) });
      else if (!r) errors.push(`Chưa ghi số ${METER_LABEL[w].toLowerCase()}`);
      else lines.push({ code: w.toUpperCase(), label: METER_LABEL[w], prev: r.prev, curr: r.curr, qty: r.usage, unit: 'm³', unitPrice: p.unitPrice, amount: serviceCharge(p.method, { usage: r.usage, persons, unitPrice: p.unitPrice }) });
    }
    if (services) for (const [item, code, label] of [['trash', 'TRASH', 'Phí rác'], ['internet', 'NET', 'Internet']]) {
      if (item === 'internet' && !room.hasInternet) continue;
      const p = rule(priceRules, item, refDate, room.groupId);
      if (!p) continue;
      snap[item] = { method: p.method, unitPrice: p.unitPrice };
      lines.push({ code, label, unitPrice: p.unitPrice, amount: serviceCharge(p.method, { usage: 0, persons, unitPrice: p.unitPrice }) });
    }
  return lines;
}

/** Đơn giá dịch vụ có hiệu lực cho nhóm nhà tại ngày — BR-14. */
const rule = (rules, item, date, groupId) => pickEffective(rules.filter(r => r.item === item), date, groupId);

/**
 * @param {object} d
 *  contract, room, group, period, readings {electric?, tap?, well?} (bản ghi kỳ này), members (contractMembers),
 *  priceRules, tariffs, evnBill ({amount,kwh}|null), settings, priorInvoices (cùng hợp đồng, kỳ trước), payments (cùng hợp đồng),
 *  adjustments (cùng hợp đồng, chưa áp dụng)
 * @returns {{lines, total, persons, refDate, priceSnapshot, charges, errors:string[]}}
 */
export function computeInvoice(d) {
  const { contract, room, group, period, readings = {}, members = [], priceRules = [], tariffs = [], evnBill = null,
    settings = {}, priorInvoices = [], payments = [], adjustments = [] } = d;
  const errors = [];
  const lines = [];
  const first = isFirstPeriod(contract, period);
  const refDate = readings.electric?.readingDate || `${period}-01`;
  const persons = countPersons(members, refDate);
  const snap = { rent: contract.rent };
  if (!(contract.rent > 0)) errors.push('Hợp đồng chưa có giá thuê (mở phòng → Sửa hợp đồng)');

  const rl = rentLine(contract, period);
  if (rl) lines.push(rl);

  // Hóa đơn đầu tiên chỉ có tiền nhà (TC-27). Các tháng sau: điện, nước, rác, internet.
  if (!first) lines.push(...utilityLines({ room, group, readings, persons, refDate, priceRules, tariffs, evnBill, errors, snap }));
  for (const a of adjustments) lines.push({ code: 'ADJ', label: `Điều chỉnh kỳ trước${a.reason ? ': ' + a.reason : ''}`, amount: a.amount, adjustmentId: a.id });

  // Công nợ — BR-09: số dư = Σ phát sinh các hóa đơn trước − Σ đã thu.
  const balance = priorInvoices.filter(i => !i.cancelled).reduce((s, i) => s + (i.charges ?? i.total), 0) - payments.filter(p => !p.cancelled).reduce((s, p) => s + p.amount, 0);
  const carry = carryForwardLine(balance);
  if (carry) lines.push(carry);

  const inv = buildInvoice(lines, settings.roundingUnit ?? 1000);
  const debtPart = carry ? carry.amount : 0;
  return { lines: inv.lines, total: inv.total, charges: inv.total - debtPart, persons, refDate, priceSnapshot: snap, errors, first };
}
