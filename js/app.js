// Khởi động app, kiểm tra đăng nhập, điều hướng giữa các màn hình (SCR-xx) — sheet 04, sheet 09.
import { APP_VERSION, APP_NAME_DEFAULT } from './config.js';
import { isConfigured, getFirebase } from './core/firebase.js';
import { loadProfile, signOut } from './core/auth.js';
import { $, toast, applyFontSize } from './core/ui.js';
import { esc } from './core/format.js';
import { renderLogin } from './modules/auth/login.js';
import { renderHome } from './modules/sys/home.js';
import { renderSettings } from './modules/cfg/settings.js';
import { renderUsers } from './modules/auth/users.js';
import { renderRooms } from './modules/cfg/rooms.js';
import { renderGroups } from './modules/cfg/groups.js';
import { renderRoomTypes } from './modules/cfg/roomtypes.js';
import { renderPrices } from './modules/cfg/prices.js';
import { renderTariffs } from './modules/cfg/tariffs.js';
import { renderBank } from './modules/cfg/bank.js';
import { renderGeneral } from './modules/cfg/general.js';
import { renderRoom } from './modules/con/room.js';
import { renderNewTenant } from './modules/con/newtenant.js';
import { renderTenants } from './modules/ten/tenants.js';
import { renderImport } from './modules/ten/import.js';
import { renderMeters } from './modules/inv/meters.js';
import { renderInvoices } from './modules/inv/invoices.js';
import { renderInvoice } from './modules/inv/invoice.js';
import { renderDebts } from './modules/pay/debts.js';
import { renderSettle } from './modules/con/settle.js';
import { renderExpenses } from './modules/exp/expenses.js';
import { renderReports } from './modules/rpt/reports.js';
import { renderAudit } from './modules/sys/audit.js';
import { renderBackup } from './modules/sys/backup.js';
import { can } from './core/perm.js';

const root = $('#app');
let profile = null;
let appName = APP_NAME_DEFAULT;

// Menu theo thiết bị (sheet 09 'Điều hướng'): điện thoại 5 mục, iPad 7, máy tính 9. Chỉ hiện các mục đã làm.
const NAV = [
  { id: 'home', icon: '🏠', label: 'Trang chủ' },
  { id: 'rooms', icon: '🚪', label: 'Phòng' },
  { id: 'meters', icon: '📝', label: 'Ghi số', perm: 'meters.edit' },
  { id: 'invoices', icon: '🧾', label: 'Hóa đơn' },
  { id: 'debts', icon: '💰', label: 'Thu tiền', perm: 'payments.edit', more: true },
  { id: 'tenants', icon: '👥', label: 'Khách thuê', perm: 'tenants.view', more: true },
  { id: 'expenses', icon: '🔧', label: 'Chi phí', perm: 'expenses.edit', more: true },
  { id: 'reports', icon: '📊', label: 'Báo cáo', perm: 'reports.basic', more: true },
  { id: 'settings', icon: '⚙️', label: 'Cài đặt' },
];
const SCREENS = {
  home: renderHome, rooms: renderRooms, settings: renderSettings, users: renderUsers,
  room: renderRoom, newtenant: renderNewTenant, tenants: renderTenants, import: renderImport,
  meters: renderMeters, invoices: renderInvoices, invoice: renderInvoice, debts: renderDebts, settle: renderSettle,
  expenses: renderExpenses, reports: renderReports, audit: renderAudit, backup: renderBackup,
  groups: renderGroups, roomtypes: renderRoomTypes, prices: renderPrices, tariffs: renderTariffs, bank: renderBank, general: renderGeneral,
};

function shell(current) {
  root.innerHTML = `
    <div class="layout">
      <nav class="nav" aria-label="Menu chính">
        <div class="brand">🏘️ ${esc(appName)}</div>
        ${NAV.filter(n => !n.perm || can(profile, n.perm)).map(n => `<button class="nav-item ${n.id === current ? 'active' : ''} ${n.more ? 'nav-more' : ''}" data-go="${n.id}">
          <span class="ico" aria-hidden="true">${n.icon}</span><span>${n.label}</span></button>`).join('')}
      </nav>
      <div class="content"><div id="sync" class="sync" aria-live="polite"></div><div id="screen"></div></div>
    </div>`;
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  updateSync();
}

// Màn hình có tham số: 'room:<id>', 'newtenant:<roomId>'.
const PARENT = { room: 'rooms', newtenant: 'rooms', import: 'tenants', invoice: 'invoices', settle: 'rooms' };
export function go(target) {
  const [id, arg] = String(target).split(':');
  location.hash = target;
  const navId = NAV.some(n => n.id === id) ? id : PARENT[id] || (SCREENS[id] ? 'settings' : 'home');
  shell(navId);
  const render = SCREENS[id] || renderHome;
  Promise.resolve(render($('#screen'), { profile, go, toast, arg })).catch(err => {
    console.error(err);
    toast('Không mở được màn hình: ' + (err.code === 'permission-denied' ? 'không có quyền' : err.message), 'err', 6000);
  });
}

// Biểu tượng trạng thái mạng / đồng bộ — FR-SYS-05.
function updateSync() {
  const el = $('#sync');
  if (el) el.textContent = navigator.onLine ? '' : '⚠️ Đang mất mạng — dữ liệu ghi sẽ tự đồng bộ khi có mạng';
}
addEventListener('online', updateSync);
addEventListener('offline', updateSync);

// Thanh 'Có bản cập nhật' — FR-SYS-08, NFR-13.
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = w => {
      const bar = document.createElement('button');
      bar.className = 'update-bar';
      bar.textContent = 'Có bản cập nhật — chạm để tải lại';
      bar.onclick = () => w.postMessage('SKIP_WAITING');
      document.body.appendChild(bar);
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

async function start() {
  applyFontSize();
  registerSW();
  document.title = appName;
  if (!isConfigured()) {
    root.innerHTML = `<main class="login"><h1>${esc(appName)}</h1>
      <div class="card"><h2>Chưa kết nối máy chủ</h2>
      <p>App chưa có cấu hình Firebase. Dán đoạn <code>firebaseConfig</code> vào file <code>js/config.js</code> (xem docs/SETUP-FIREBASE.md).</p>
      <p class="muted">Phiên bản ${APP_VERSION}</p></div></main>`;
    return;
  }
  let fbx;
  try { fbx = await getFirebase(); }
  catch (e) {
    root.innerHTML = `<main class="login"><h1>${esc(appName)}</h1><div class="card"><p>Không tải được thư viện. Kiểm tra mạng rồi mở lại app.</p></div></main>`;
    return;
  }
  const { auth, db, fb } = fbx;
  fb.onAuthStateChanged(auth, async user => {
    if (!user) {
      profile = null;
      renderLogin(root, { appName, onSignedIn: p => { profile = p; go('home'); } });
      return;
    }
    try {
      profile = await loadProfile(user.uid);
    } catch { profile = null; }
    if (!profile || profile.active !== true) {
      await signOut();
      toast('Tài khoản đã bị khóa, liên hệ Admin.', 'err', 6000);
      return;
    }
    // Tên app từ Cài đặt chung (FR-CFG-08) nếu có.
    try {
      const s = await fb.getDoc(fb.doc(db, 'settings', 'app'));
      if (s.exists() && s.data().appName) { appName = s.data().appName; document.title = appName; }
    } catch { /* offline lần đầu: dùng tên mặc định */ }
    // Theo dõi hồ sơ: bị khóa thì đăng xuất ngay (TC-26).
    fb.onSnapshot(fb.doc(db, 'users', user.uid), snap => {
      if (!snap.exists() || snap.data().active !== true) { signOut().then(() => location.reload()); }
    }, () => {});
    go((location.hash || '#home').slice(1));
  });
}

start();
