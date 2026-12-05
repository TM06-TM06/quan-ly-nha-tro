// SCR-02 Trang chủ — FR-SYS-01. Bước 2: khung trang chủ; nội dung 'Việc hôm nay' làm ở bước 7.
import { esc } from '../../core/format.js';
import { can } from '../../core/perm.js';
import { listAll } from '../../core/data.js';
import { roomStates } from '../../core/roomstate.js';
import { todayVN, money } from '../../core/format.js';

const TILES = [
  { icon: '📝', label: 'Ghi số', go: 'meters', perm: 'meters.edit' },
  { icon: '🧾', label: 'Hóa đơn', go: 'invoices', perm: 'invoices.view' },
  { icon: '💰', label: 'Thu tiền', go: 'debts', perm: 'payments.edit' },
  { icon: '👥', label: 'Khách thuê', go: 'tenants', perm: 'tenants.view' },
  { icon: '🚪', label: 'Phòng', go: 'rooms', perm: 'invoices.view' },
  { icon: '🔧', label: 'Chi phí', step: 7, perm: 'expenses.edit' },
  { icon: '📊', label: 'Báo cáo', step: 7, perm: 'reports.basic' },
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
  loadToday(root.querySelector('[data-today]'), ctxGo).catch(() => { root.querySelector('[data-today]').innerHTML = '<p class="muted">Chưa tải được (đang mất mạng?).</p>'; });
  root.querySelectorAll('.tile[data-step]').forEach(b => b.onclick = () => toast(`Chức năng này sẽ có ở bước ${b.dataset.step} của lộ trình.`, 'info'));
}

// 'Việc hôm nay' — FR-SYS-01, BR-16: phòng chưa ghi số tháng này, phòng còn nợ, hóa đơn chưa gửi.
async function loadToday(el, go) {
  const [rooms, contracts, readings, invoices] = await Promise.all([listAll('rooms'), listAll('contracts'), listAll('meterReadings'), listAll('invoices')]);
  const period = todayVN().slice(0, 7);
  const st = [...roomStates({ rooms, contracts, readings, invoices, period }).entries()].map(([id, s]) => ({ ...s, room: rooms.find(r => r.id === id) }));
  const code = x => x.room.code;
  const need = st.filter(s => s.needReading), debt = st.filter(s => s.debt), unsent = st.filter(s => s.unsent);
  const items = [
    need.length && [`📝 ${need.length} phòng chưa ghi số tháng ${period.slice(5)}: ${need.map(code).join(', ')}`, 'meters'],
    debt.length && [`💰 ${debt.length} phòng còn nợ, tổng ${money(debt.reduce((s, x) => s + x.debt, 0))}: ${debt.map(code).join(', ')}`, 'debts'],
    unsent.length && [`📤 ${unsent.length} hóa đơn tháng này chưa gửi: ${unsent.map(code).join(', ')}`, 'invoices'],
  ].filter(Boolean);
  el.innerHTML = items.length ? items.map(([t, g]) => `<button class="menu-item" data-g="${g}"><span></span><span>${esc(t)}</span><span>›</span></button>`).join('') : '<p>Không có việc cần làm. ✅</p>';
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => go(b.dataset.g));
}
