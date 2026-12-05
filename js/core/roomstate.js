// Trạng thái thu tiền của phòng cho thẻ phòng (SCR-03) và 'Việc hôm nay' (SCR-02) — FR-INV-07, BR-16.
import { meterTypesOf, isFirstPeriod } from './billing.js';
import { latestInvoice } from './payments.js';
import { ROOM_STATUS, ROOM_STATUS_CLASS } from './labels.js';

/** → Map(roomId → {cls, label, needReading, debt, unsent}) */
export function roomStates({ rooms, contracts, readings, invoices, period }) {
  const out = new Map();
  for (const r of rooms) {
    const c = r.currentContractId && contracts.find(x => x.id === r.currentContractId);
    if (!c) { out.set(r.id, { cls: ROOM_STATUS_CLASS[r.status] || 'grey', label: ROOM_STATUS[r.status] || '' }); continue; }
    const invs = invoices.filter(i => i.contractId === c.id && !i.cancelled);
    const last = latestInvoice(invs);
    const needReading = !isFirstPeriod(c, period) && c.startDate.slice(0, 7) <= period &&
      meterTypesOf(r).some(t => !readings.some(x => x.contractId === c.id && x.period === period && x.type === t && !x.cancelled));
    const debt = last && last.balance > 0 ? last.balance : 0;
    const unsent = invs.filter(i => i.period === period && !i.sentAt).length > 0;
    const thisMonth = invs.find(i => i.period === period);
    let cls = 'green', label = 'Đang thuê';
    if (debt) { cls = 'red'; label = 'Còn nợ'; }
    else if (needReading) { cls = 'yellow'; label = 'Chưa ghi số'; }
    else if (thisMonth && thisMonth.status === 'paid') { cls = 'green'; label = 'Đã thu'; }
    else if (!thisMonth) { cls = 'yellow'; label = 'Chưa lập hóa đơn'; }
    if (r.status === 'leaving') label += ' · sắp trống';
    out.set(r.id, { cls, label, needReading, debt, unsent });
  }
  return out;
}
