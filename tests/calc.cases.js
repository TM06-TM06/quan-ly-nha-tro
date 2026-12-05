// Ca kiểm thử công thức — lấy từ sheet 14 của đặc tả v1.4.
// Mỗi ca: id, tên, quy tắc, và hàm run() trả về {expected, actual}. Đạt khi hai giá trị giống hệt.
import { roundTo } from '../js/calc/round.js';
import { usage, checkReading, adjustmentAmount } from '../js/calc/meter.js';
import { electricFixed, electricTiered, electricEvnAverage } from '../js/calc/electric.js';
import { serviceCharge, waterCharge } from '../js/calc/water.js';
import { proratedRent, firstMonthRent, unusedRentRefund, pickEffective, countPersons } from '../js/calc/rent.js';
import { closingBalance, carryForwardLine } from '../js/calc/debt.js';
import { buildInvoice, billingReadiness } from '../js/calc/invoice.js';
import { settlementRefund, needsApproval } from '../js/calc/settlement.js';
import { reconcileEvn } from '../js/calc/evn.js';
import { computeInvoice } from '../js/core/billing.js';

// Biểu giá mặc định QĐ 2892/QĐ-BCT (sheet 07 mục A) — chỉ dùng làm dữ liệu kiểm thử.
const TIERS = [
  { from: 0, to: 100, price: 1901 },
  { from: 100, to: 200, price: 2289 },
  { from: 200, to: 400, price: 2894 },
  { from: 400, to: 700, price: 3456 },
  { from: 700, to: null, price: 3844 },
];
const tariff = vatPercent => ({ tiers: TIERS, vatPercent });
const tiered = (kwh, persons, vat) => {
  const r = electricTiered(kwh, persons, tariff(vat));
  return { preTax: r.preTax, vat: r.vat, total: r.total };
};

export const CASES = [
  { id: 'TC-01', name: 'Điện cách 1', rule: 'BR-02, BR-03',
    run: () => ({ expected: { kwh: 135, amount: 513000 },
                  actual: { kwh: usage(1520, 1655), amount: electricFixed(usage(1520, 1655), 3800) } }) },
  { id: 'TC-02', name: 'Điện cách 2 — 3 người, VAT 8%', rule: 'BR-04',
    run: () => ({ expected: { preTax: 719410, vat: 57553, total: 776963 }, actual: tiered(290, 3, 8) }) },
  { id: 'TC-03', name: 'Điện cách 2 — 1 người, VAT 0%', rule: 'BR-04',
    run: () => ({ expected: 133690, actual: tiered(60, 1, 0).total }) },
  { id: 'TC-04', name: 'Điện cách 2 — 5 người, VAT 0%', rule: 'BR-04',
    run: () => ({ expected: 1247250, actual: tiered(500, 5, 0).total }) },
  { id: 'TC-04b', name: 'Điện cách 2 — 4 người, VAT 0%', rule: 'BR-04',
    run: () => ({ expected: 304550, actual: tiered(150, 4, 0).total }) },
  { id: 'TC-05', name: 'Điện cách 3 — bình quân EVN', rule: 'BR-05',
    run: () => ({ expected: { unitPrice: 2500, amount: 337500 },
                  actual: electricEvnAverage(135, { amount: 9850000, kwh: 3940 }) }) },
  { id: 'TC-06', name: 'Tiền nhà lẻ ngày 12/30', rule: 'BR-07',
    run: () => ({ expected: 1000000, actual: proratedRent(2500000, 12, 30) }) },
  { id: 'TC-07', name: 'Nợ chuyển kỳ', rule: 'BR-09',
    run: () => {
      const b11 = closingBalance(0, 3250000, 2800000);
      const b12 = closingBalance(b11, 3180000, 3630000);
      return { expected: { b11: 450000, line12: 'PREV_DEBT', b12: 0 },
               actual: { b11, line12: carryForwardLine(b11)?.code, b12 } };
    } },
  { id: 'TC-08', name: 'Trả thừa', rule: 'BR-09',
    run: () => {
      const b = closingBalance(0, 3000000, 3500000);
      return { expected: { code: 'PREPAID', amount: -500000 }, actual: (({ code, amount }) => ({ code, amount }))(carryForwardLine(b)) };
    } },
  { id: 'TC-09', name: 'Số mới < số cũ', rule: 'BR-10',
    run: () => ({ expected: 'block', actual: checkReading({ prev: 880, curr: 870, history: [100, 110, 120] }).status }) },
  { id: 'TC-10', name: 'Tăng bất thường', rule: 'BR-10',
    run: () => ({ expected: 'confirm', actual: checkReading({ prev: 1000, curr: 1410, history: [150, 150, 150], factor: 2 }).status }) },
  { id: 'TC-11', name: 'Hóa đơn đầy đủ (sheet 11 mục B)', rule: 'FR-INV-02, BR-13',
    run: () => {
      const inv = buildInvoice([
        { code: 'RENT', amount: 2500000 },
        { code: 'ELEC', amount: electricFixed(usage(1520, 1655), 3800) },
        { code: 'TAP', amount: waterCharge({ hasMeter: true, usage: usage(210, 215), unitPrice: 18000 }) },
        { code: 'WELL', amount: waterCharge({ hasMeter: true, usage: usage(0, 0), unitPrice: 8000 }) },
        { code: 'TRASH', amount: serviceCharge('per_room', { unitPrice: 30000 }) },
        { code: 'NET', amount: 0 },
        { code: 'PREV_DEBT', amount: 450000 },
        { code: 'PREPAID', amount: 0 },
      ]);
      return { expected: { total: 3583000, hidden: ['WELL', 'NET', 'PREPAID'] },
               actual: { total: inv.total, hidden: inv.lines.filter(l => l.hidden).map(l => l.code) } };
    } },
  { id: 'TC-12', name: 'Tất toán — thu sau (chỉ dùng nếu đổi Q-01)', rule: 'BR-08',
    run: () => ({ expected: 1040000, actual: settlementRefund({ mode: 'postpaid', deposit: 3000000, oldDebt: 500000, proratedRent: 1000000, utilities: 260000, deductions: 200000 }) }) },
  { id: 'TC-13', name: 'Tất toán — thu trước (mặc định)', rule: 'BR-08',
    run: () => {
      const rentRefund = unusedRentRefund(2500000, 12, 30);
      return { expected: { rentRefund: 1500000, refund: 4040000 },
               actual: { rentRefund, refund: settlementRefund({ mode: 'prepaid', deposit: 3000000, oldDebt: 0, utilities: 260000, deductions: 200000, rentRefund }) } };
    } },
  { id: 'TC-14', name: 'Làm tròn tổng', rule: 'BR-13',
    run: () => ({ expected: [3583000, 3584000], actual: [roundTo(3583400), roundTo(3583500)] }) },
  { id: 'TC-15', name: 'Đếm người', rule: 'BR-15',
    run: () => {
      const m = [{ moveIn: '2026-11-01' }, { moveIn: '2026-11-20' }, { moveIn: '2026-10-01', moveOut: '2026-12-10' }];
      return { expected: [3, 2], actual: [countPersons(m, '2026-12-05'), countPersons(m, '2027-01-05')] };
    } },
  { id: 'TC-16', name: 'Đối chiếu EVN', rule: 'BR-12',
    run: () => {
      const r = reconcileEvn([
        { period: '2026-10', billed: 9700000, evn: 10000000 },
        { period: '2026-11', billed: 9700000, evn: 10000000 },
        { period: '2026-12', billed: 10400000, evn: 9850000 },
      ]);
      return { expected: { status: 'yellow', over: 550000, cumulativeOver: -50000 }, actual: r };
    } },
  { id: 'TC-17', name: 'Đơn giá theo hiệu lực', rule: 'BR-14',
    run: () => {
      const recs = [{ effectiveFrom: '2026-06-01', unitPrice: 18000, groupId: null }, { effectiveFrom: '2027-01-01', unitPrice: 20000, groupId: null }];
      return { expected: [18000, 20000], actual: [pickEffective(recs, '2026-12-05').unitPrice, pickEffective(recs, '2027-01-05').unitPrice] };
    } },
  { id: 'TC-18', name: 'Lập hóa đơn khi còn phòng chưa ghi số', rule: 'BR-16, BR-17',
    run: () => {
      const rooms = ['A101', 'A102', 'A103', 'A104'].map(roomCode => ({ roomCode, meterTypes: ['electric', 'tap'] }));
      const readings = ['A101', 'A103', 'A104'].flatMap(roomCode => ['electric', 'tap'].map(type => ({ roomCode, period: '2027-01', type })));
      const r = billingReadiness(rooms, readings, [{ roomCode: 'A104', period: '2027-01' }], '2027-01');
      return { expected: { ready: ['A101', 'A103'], missing: ['A102'], alreadyBilled: ['A104'] },
               actual: { ready: r.ready, missing: r.missing.map(x => x.roomCode), alreadyBilled: r.alreadyBilled } };
    } },
  { id: 'TC-23', name: 'Điều chỉnh sau khi đã thu', rule: 'BR-11',
    run: () => ({ expected: 38000, actual: adjustmentAmount(electricFixed(usage(1520, 1655), 3800), electricFixed(usage(1520, 1665), 3800)) }) },
  { id: 'TC-24', name: 'Nước máy + nước giếng riêng', rule: 'BR-06',
    run: () => ({ expected: { tap: 90000, well: 48000 },
                  actual: { tap: waterCharge({ hasMeter: true, usage: usage(210, 215), unitPrice: 18000 }),
                            well: waterCharge({ hasMeter: true, usage: usage(40, 46), unitPrice: 8000 }) } }) },
  { id: 'TC-25', name: 'VAT theo ngày hiệu lực', rule: 'BR-04, BR-14',
    run: () => {
      const recs = [{ effectiveFrom: '2026-11-01', ...tariff(8) }, { effectiveFrom: '2027-01-01', ...tariff(10) }];
      const t = d => { const r = electricTiered(290, 3, pickEffective(recs, d)); return { preTax: r.preTax, vat: r.vat, total: r.total }; };
      return { expected: [{ preTax: 719410, vat: 57553, total: 776963 }, { preTax: 719410, vat: 71941, total: 791351 }],
               actual: [t('2026-12-05'), t('2027-01-05')] };
    } },
  { id: 'TC-27', name: 'Hóa đơn đầu tiên — thu trước', rule: 'BR-07, Q-21',
    run: () => ({ expected: { days: 12, daysInMonth: 31, amount: 968000 }, actual: firstMonthRent(2500000, '2026-12-20') }) },
  { id: 'BS-01', name: 'Bổ sung: thay đồng hồ', rule: 'BR-02, FR-MTR-07',
    run: () => ({ expected: 45, actual: usage(880, 15, { oldMeterFinal: 910, newMeterStart: 0 }) }) },
  { id: 'BS-02', name: 'Bổ sung: User tất toán hoàn trả ≠ cọc cần Admin duyệt', rule: 'Q-08, Q-25',
    run: () => ({ expected: [true, false, false],
                  actual: [needsApproval({ role: 'user', refund: 4040000, deposit: 3000000 }),
                           needsApproval({ role: 'admin', refund: 4040000, deposit: 3000000 }),
                           needsApproval({ role: 'user', refund: 3000000, deposit: 3000000 })] }) },
  { id: 'BS-03', name: 'Bổ sung: lập hóa đơn đầy đủ từ chỉ số + đơn giá (sheet 11 mục B)', rule: 'FR-INV-01, 02, BR-09, BR-13',
    run: () => {
      const rd = (p, c) => ({ prev: p, curr: c, usage: c - p, readingDate: '2026-12-05' });
      const pr = (item, unitPrice, method = 'per_unit') => ({ item, unitPrice, method, effectiveFrom: '2026-01-01', groupId: null });
      const r = computeInvoice({ contract: { startDate: '2026-11-10', rent: 2500000, rentMode: 'prepaid' },
        room: { groupId: 'g', waterSources: ['tap', 'well'] }, group: { electricMethod: 'fixed' }, period: '2026-12',
        readings: { electric: rd(1520, 1655), tap: rd(210, 215), well: rd(40, 46) }, members: [{ moveIn: '2026-11-10' }],
        priceRules: [pr('electric_fixed', 3800), pr('tap', 18000), pr('well', 8000), pr('trash', 30000, 'per_room')],
        priorInvoices: [{ charges: 3250000 }], payments: [{ amount: 2800000 }], settings: { roundingUnit: 1000 } });
      return { expected: { total: 3631000, lines: 'RENT:2500000 ELEC:513000 TAP:90000 WELL:48000 TRASH:30000 PREV_DEBT:450000' },
               actual: { total: r.total, lines: r.lines.filter(l => !l.hidden).map(l => l.code + ':' + l.amount).join(' ') } };
    } },
  { id: 'BS-04', name: 'Bổ sung: hóa đơn đầu tiên chỉ có tiền nhà lẻ ngày', rule: 'Q-21, TC-27',
    run: () => {
      const r = computeInvoice({ contract: { startDate: '2026-12-20', rent: 2500000, rentMode: 'prepaid' }, room: { waterSources: ['tap'] }, group: {}, period: '2026-12' });
      return { expected: { total: 968000, codes: 'RENT' }, actual: { total: r.total, codes: r.lines.map(l => l.code).join(',') } };
    } },
];

// Các TC không phải công thức — kiểm tra tay trên điện thoại/máy tính khi nghiệm thu.
export const MANUAL = [
  ['TC-19', 'Phân quyền: User không sửa được đơn giá, máy chủ từ chối ghi'],
  ['TC-20', 'Offline: tắt mạng ghi số 3 phòng, bật mạng thấy trên máy khác < 1 phút'],
  ['TC-21', 'Gửi hóa đơn qua Zalo trên iPhone, Android, Windows'],
  ['TC-22', 'Sao lưu: xuất Excel đủ các collection'],
  ['TC-26', 'Tài khoản bị khóa không đọc/ghi được dữ liệu'],
  ['TC-28', 'Quyền User: không sửa đơn giá, không xuất dữ liệu khách; thêm phòng và khóa sổ được'],
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Chạy toàn bộ ca, trả về danh sách kết quả. */
export function runAll() {
  return CASES.map(c => {
    try {
      const { expected, actual } = c.run();
      return { ...c, expected, actual, pass: same(expected, actual) };
    } catch (e) {
      return { ...c, expected: null, actual: 'Lỗi: ' + e.message, pass: false };
    }
  });
}
