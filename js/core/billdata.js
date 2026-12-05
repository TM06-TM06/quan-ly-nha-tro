// Nạp dữ liệu cần để ghi số / lập hóa đơn cho 1 nhóm nhà, 1 tháng — FR-MTR, FR-INV.
import { listAll, listWhere, getOne } from './data.js';
import { meterTypesOf, computeInvoice, isFirstPeriod } from './billing.js';

export async function loadGroupPeriod(groupId, period) {
  const [groups, rooms, contracts, members, priceRules, tariffs, settings, readingsG, invoicesG, expenses, lock] = await Promise.all([
    listAll('houseGroups'), listWhere('rooms', 'groupId', groupId), listWhere('contracts', 'groupId', groupId), listAll('contractMembers').catch(() => []),
    listAll('priceRules'), listAll('electricTariffs'), getOne('settings', 'app'), listWhere('meterReadings', 'groupId', groupId),
    listWhere('invoices', 'groupId', groupId), listWhere('expenses', 'groupId', groupId).catch(() => []), getOne('periodLocks', `${groupId}_${period}`).catch(() => null)]);
  const group = groups.find(g => g.id === groupId);
  const live = contracts.filter(c => c.status !== 'settled' && !c.cancelled);
  const units = rooms.filter(r => r.currentContractId).map(room => {
    const contract = live.find(c => c.id === room.currentContractId);
    if (!contract || contract.startDate.slice(0, 7) > period) return null;
    const rds = readingsG.filter(x => x.contractId === contract.id && !x.cancelled);
    const cur = Object.fromEntries(rds.filter(x => x.period === period).map(x => [x.type, x]));
    const types = isFirstPeriod(contract, period) ? [] : meterTypesOf(room);
    const prevOf = type => {
      const before = rds.filter(x => x.type === type && x.period < period).sort((a, b) => a.period.localeCompare(b.period));
      return before.length ? before.at(-1).curr : (contract.initialReadings?.[type] ?? null);
    };
    const history = type => rds.filter(x => x.type === type && x.period < period).sort((a, b) => a.period.localeCompare(b.period)).map(x => x.usage);
    const invoice = invoicesG.find(i => i.contractId === contract.id && i.period === period && !i.cancelled) || null;
    return { room, contract, cur, types, prevOf, history, invoice, rds, missing: types.filter(t => !cur[t]),
      members: members.filter(m => m.contractId === contract.id) };
  }).filter(Boolean).sort((a, b) => a.room.code.localeCompare(b.room.code, 'vi', { numeric: true }));
  // Hóa đơn EVN gần nhất của nhóm (cách tính điện 3).
  const evn = expenses.filter(e => e.evnKwh && !e.cancelled).sort((a, b) => (b.evnPeriod || '').localeCompare(a.evnPeriod || ''))[0];
  return { group, rooms, units, priceRules, tariffs, settings: settings || {}, invoicesG, lock,
    evnBill: evn ? { amount: evn.amount, kwh: evn.evnKwh } : null };
}

/** Tính hóa đơn 1 phòng (đọc thêm thu tiền + điều chỉnh của hợp đồng). */
export async function computeFor(ctx, unit, period) {
  const [payments, adjustments] = await Promise.all([listWhere('payments', 'contractId', unit.contract.id), listWhere('adjustments', 'contractId', unit.contract.id)]);
  const prior = ctx.invoicesG.filter(i => i.contractId === unit.contract.id && i.period < period && !i.cancelled);
  return computeInvoice({ contract: unit.contract, room: unit.room, group: ctx.group, period, readings: unit.cur, members: unit.members,
    priceRules: ctx.priceRules, tariffs: ctx.tariffs, evnBill: ctx.evnBill, settings: ctx.settings, priorInvoices: prior,
    payments: payments.filter(p => !unit.invoice || p.invoiceId !== unit.invoice.id),
    adjustments: adjustments.filter(a => !a.cancelled && a.targetPeriod <= period && (!a.appliedInvoiceId || a.appliedInvoiceId === unit.invoice?.id)) });
}
