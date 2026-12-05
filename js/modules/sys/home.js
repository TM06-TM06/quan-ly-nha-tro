// SCR-02 Trang chủ — FR-SYS-01: 'Việc hôm nay' + nút to.
import { esc } from '../../core/format.js';
import { can } from '../../core/perm.js';
import { listAll, getOne } from '../../core/data.js';
import { roomStates } from '../../core/roomstate.js';
import { todayVN, money } from '../../core/format.js';

const TILES = [
  { icon: '📝', label: 'Ghi số', go: 'meters', perm: 'meters.edit' },
  { icon: '🧾', label: 'Hóa đơn', go: 'invoices', perm: 'invoices.view' },
  { icon: '💰', label: 'Thu tiền', go: 'debts', perm: 'payments.edit' },
  { icon: '👥', label: 'Khách thuê', go: 'tenants', perm: 'tenants.view' },
  { icon: '🚪', label: 'Phòng', go: 'rooms', perm: 'invoices.view' },
  { icon: '🔧', label: 'Chi phí', go: 'expenses', perm: 'expenses.edit' },
  { icon: '📊', label: 'Báo cáo', go: 'reports', perm: 'reports.basic' },
];

export function renderHome(root, { profile, toast, go: ctxGo }) {
  root.innerHTML = `<section class="screen">
    <h1>Xin chào, ${esc(profile.displayName)}</h1>
    <div class="card today"><h2>Việc hôm nay</h2><div data-today><p class="muted">Đang tải…</p></div></div>
    <div class="tiles">
      ${TILES.filter(t => can(profile, t.perm)).map(t =>
        `<button class="tile" ${t.go ? `data-go="${t.go}"` : `data-step="${t.step}"`}><span class="ico" aria-hidden="true">${t.icon}</span><span>${t.label}</span></button>`).join('')}
    </div></section>`;
  root.querySelectorAll('.tile[data-go]').forEach(b => b.onclick = () => ctxGo(b.dataset.go));
  loadToday(root.querySelector('[data-today]'), ctxGo, profile).catch(() => { root.querySelector('[data-today]').innerHTML = '<p class="muted">Chưa tải được (đang mất mạng?).</p>'; });
  root.querySelectorAll('.tile[data-step]').forEach(b => b.onclick = () => toast(`Chức năng này sẽ có ở bước ${b.dataset.step} của lộ trình.`, 'info'));
}

// 'Việc hôm nay' — FR-SYS-01, BR-16: phòng chưa ghi số tháng này, phòng còn nợ, hóa đơn chưa gửi.
async function loadToday(el, go, profile) {
  const staff = can(profile, 'tenants.view');
  const [rooms, contracts, readings, invoices, expenses, cats, settings, members, tenants] = await Promise.all([listAll('rooms'), listAll('contracts'), listAll('meterReadings'), listAll('invoices'),
    listAll('expenses'), listAll('expenseCategories'), getOne('settings', 'app'), staff ? listAll('contractMembers') : [], staff ? listAll('tenants') : []]);
  const today = todayVN();
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const period = todayVN().slice(0, 7);
  const st = [...roomStates({ rooms, contracts, readings, invoices, period }).entries()].map(([id, s]) => ({ ...s, room: rooms.find(r => r.id === id) }));
  const code = x => x.room.code;
  const need = st.filter(s => s.needReading), debt = st.filter(s => s.debt), unsent = st.filter(s => s.unsent);
  const items = [
    need.length && [`📝 ${need.length} phòng chưa ghi số tháng ${period.slice(5)}: ${need.map(code).join(', ')}`, 'meters'],
    debt.length && [`💰 ${debt.length} phòng còn nợ, tổng ${money(debt.reduce((s, x) => s + x.debt, 0))}: ${debt.map(code).join(', ')}`, 'debts'],
    unsent.length && [`📤 ${unsent.length} hóa đơn tháng này chưa gửi: ${unsent.map(code).join(', ')}`, 'invoices'],
  ];
  // Hợp đồng hết hạn trong 30 ngày.
  const exp = contracts.filter(c => c.status !== 'settled' && c.endDate && c.endDate >= today && c.endDate <= addDays(today, 30));
  if (exp.length) items.push([`📅 ${exp.length} hợp đồng sắp hết hạn: ${exp.map(c => rooms.find(r => r.id === c.roomId)?.code).join(', ')}`, 'rooms']);
  // Người ở quá 7 ngày chưa đăng ký tạm trú.
  if (staff) {
    const live = new Set(contracts.filter(c => c.status !== 'settled').map(c => c.id));
    const noReg = members.filter(m => live.has(m.contractId) && !m.moveOut && m.moveIn <= addDays(today, -7)).map(m => tenants.find(t => t.id === m.tenantId)).filter(t => t && !t.tempRegistered);
    if (noReg.length) items.push([`🪪 ${noReg.length} người ở quá 7 ngày chưa đăng ký tạm trú`, 'tenants']);
  }
  // Nhắc nhập hóa đơn EVN tháng trước.
  const evnCat = cats.find(c => c.systemCode === 'evn_electric')?.id;
  const [yy, mm] = period.split('-').map(Number); const prevM = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}`;
  if (rooms.some(r => r.currentContractId) && !expenses.some(e => e.categoryId === evnCat && e.evnPeriod === prevM && !e.cancelled))
    items.push([`⚡ Nhập hóa đơn điện EVN tháng ${prevM.slice(5)}/${prevM.slice(0, 4)} để đối chiếu`, 'expenses']);
  // Nhắc Admin sao lưu mỗi 7 ngày.
  if (profile.role === 'admin' && (!settings?.lastBackupAt || settings.lastBackupAt <= addDays(today, -7)))
    items.push([`💾 Đã hơn 7 ngày chưa sao lưu dữ liệu`, 'backup']);
  items.splice(0, items.length, ...items.filter(Boolean));
  el.innerHTML = items.length ? items.map(([t, g]) => `<button class="menu-item" data-g="${g}"><span></span><span>${esc(t)}</span><span>›</span></button>`).join('') : '<p>Không có việc cần làm. ✅</p>';
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => go(b.dataset.g));
}
