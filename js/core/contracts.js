// Hợp đồng & người ở dùng chung: tạo hợp đồng (kể cả hợp đồng chưa đủ thông tin), thêm/xóa người — FR-CON-01, FR-TEN-05, FR-TEN-09.
import { addRecord, updateRecord, getOne, listWhere } from './data.js';
import { endDateOf } from '../modules/con/newtenant.js';

/** Ngày 1 của tháng trước (mặc định cho khách đang ở sẵn: hóa đơn tháng này tính điện nước từ số chốt tháng trước). */
export function defaultStartForExisting(today) {
  const [y, m] = today.split('-').map(Number);
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
}

/** Hợp đồng còn thiếu gì để lập hóa đơn. */
export function contractMissing(c, room) {
  const miss = [];
  if (!(c.rent > 0)) miss.push('giá thuê');
  if (c.depositAmount == null) miss.push('tiền cọc');
  const r = c.initialReadings || {};
  if (r.electric == null) miss.push('chỉ số điện đầu');
  for (const w of room?.waterSources || []) if (r[w] == null) miss.push(w === 'tap' ? 'chỉ số nước máy đầu' : 'chỉ số nước giếng đầu');
  return miss;
}

/** Trả về hợp đồng đang hiệu lực của phòng; chưa có thì tạo (thông tin thiếu bổ sung sau). */
export async function ensureContract(roomId, d = {}) {
  const room = await getOne('rooms', roomId);
  if (room.currentContractId) return { contract: await getOne('contracts', room.currentContractId), room, created: false };
  const data = {
    roomId: room.id, groupId: room.groupId, representativeId: null,
    depositDate: d.depositDate || d.startDate, depositAmount: d.depositAmount ?? null, startDate: d.startDate,
    rent: d.rent ?? null, termMonths: d.termMonths ?? null, endDate: d.termMonths ? endDateOf(d.startDate, d.termMonths) : null,
    status: 'active', rentMode: d.rentMode || 'prepaid', settledAt: null,
    initialReadings: { electric: d.initialReadings?.electric ?? null, tap: d.initialReadings?.tap ?? null, well: d.initialReadings?.well ?? null },
  };
  const id = await addRecord('contracts', data);
  await updateRecord('rooms', room.id, room, { status: 'occupied', currentContractId: id });
  return { contract: { id, ...data }, room: { ...room, status: 'occupied', currentContractId: id }, created: true };
}

/** Thêm 1 người vào hợp đồng (bỏ qua nếu đã đang ở). role 'rep' → người đại diện. */
export async function addMember(contract, tenantId, { role = 'member', moveIn } = {}) {
  const members = await listWhere('contractMembers', 'contractId', contract.id);
  const live = members.filter(m => !m.moveOut || m.moveOut > moveIn);
  if (live.some(m => m.tenantId === tenantId)) return null;
  const hasRep = live.some(m => m.role === 'rep');
  const asRep = role === 'rep' && !hasRep || !hasRep;
  const no = asRep ? 0 : Math.max(0, ...members.map(m => m.memberNo || 0)) + 1;
  const id = await addRecord('contractMembers', { contractId: contract.id, tenantId, role: asRep ? 'rep' : 'member', memberNo: no, moveIn, moveOut: null });
  if (asRep) await updateRecord('contracts', contract.id, contract, { representativeId: tenantId });
  return id;
}

/** Đổi người đại diện — FR-TEN-09. */
export async function setRepresentative(contract, members, tenantId) {
  for (const m of members.filter(x => !x.moveOut)) {
    if (m.role === 'rep' && m.tenantId !== tenantId) await updateRecord('contractMembers', m.id, m, { role: 'member', memberNo: Math.max(1, ...members.map(x => x.memberNo || 0)) + 1 });
    if (m.tenantId === tenantId && m.role !== 'rep') await updateRecord('contractMembers', m.id, m, { role: 'rep', memberNo: 0 });
  }
  await updateRecord('contracts', contract.id, contract, { representativeId: tenantId }, 'Đổi người đại diện');
}

/** Xóa người khỏi phòng: thêm nhầm (không tính ngày nào) hoặc dọn đi từ ngày `date`. Đại diện rời → người ở lâu nhất còn lại làm đại diện. */
export async function removeMember(contract, members, member, { date, mistaken = false, reason = null }) {
  const moveOut = mistaken ? member.moveIn : date;
  await updateRecord('contractMembers', member.id, member, { moveOut, removedByMistake: mistaken || null }, reason);
  if (member.role === 'rep') {
    const next = members.filter(m => m.id !== member.id && (!m.moveOut || m.moveOut > moveOut)).sort((a, b) => (a.memberNo || 0) - (b.memberNo || 0))[0];
    if (next) await setRepresentative(contract, members.map(m => m.id === member.id ? { ...m, moveOut } : m), next.tenantId);
  }
}
