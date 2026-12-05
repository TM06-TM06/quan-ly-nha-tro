// SCR-02 Trang chủ — FR-SYS-01. Bước 2: khung trang chủ; nội dung 'Việc hôm nay' làm ở bước 7.
import { esc } from '../../core/format.js';
import { can } from '../../core/perm.js';

const TILES = [
  { icon: '📝', label: 'Ghi số', go: 'meters', perm: 'meters.edit' },
  { icon: '🧾', label: 'Hóa đơn', go: 'invoices', perm: 'invoices.view' },
  { icon: '💰', label: 'Thu tiền', step: 6, perm: 'payments.edit' },
  { icon: '👥', label: 'Khách thuê', go: 'tenants', perm: 'tenants.view' },
  { icon: '🚪', label: 'Phòng', go: 'rooms', perm: 'invoices.view' },
  { icon: '🔧', label: 'Chi phí', step: 7, perm: 'expenses.edit' },
  { icon: '📊', label: 'Báo cáo', step: 7, perm: 'reports.basic' },
];

export function renderHome(root, { profile, toast, go: ctxGo }) {
  root.innerHTML = `<section class="screen">
    <h1>Xin chào, ${esc(profile.displayName)}</h1>
    <div class="card today"><h2>Việc hôm nay</h2>
      <p class="muted">Danh sách phòng cần ghi số, phòng còn nợ, hóa đơn chưa gửi sẽ hiện ở đây (bước 7).</p></div>
    <div class="tiles">
      ${TILES.filter(t => can(profile, t.perm)).map(t =>
        `<button class="tile" ${t.go ? `data-go="${t.go}"` : `data-step="${t.step}"`}><span class="ico" aria-hidden="true">${t.icon}</span><span>${t.label}</span></button>`).join('')}
    </div></section>`;
  root.querySelectorAll('.tile[data-go]').forEach(b => b.onclick = () => ctxGo(b.dataset.go));
  root.querySelectorAll('.tile[data-step]').forEach(b => b.onclick = () => toast(`Chức năng này sẽ có ở bước ${b.dataset.step} của lộ trình.`, 'info'));
}
