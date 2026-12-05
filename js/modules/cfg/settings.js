// SCR-14 Cài đặt — FR-CFG-01…05, 07, 08 (bước 3), cỡ chữ (FR-SYS-06), đổi PIN (FR-AUTH-06), phiên bản (FR-SYS-08).
// User: nhóm nhà, phòng, cỡ chữ, đổi PIN. Chủ nhà – chỉ xem: cỡ chữ, đổi PIN (SCR-14, D-19).
import { APP_VERSION } from '../../config.js';
import { $, toast, FONT_SIZES, applyFontSize, currentFontSize, pinInputHtml, confirmBox } from '../../core/ui.js';
import { esc } from '../../core/format.js';
import { changeOwnPin, signOut, ROLES } from '../../core/auth.js';
import { can } from '../../core/perm.js';

const MENU = [
  { go: 'groups', icon: '🏘️', label: 'Nhóm nhà', perm: 'groups.edit' },
  { go: 'rooms', icon: '🚪', label: 'Phòng', perm: 'groups.edit' },
  { go: 'roomtypes', icon: '🏷️', label: 'Loại phòng & giá thuê', perm: 'prices.edit' },
  { go: 'prices', icon: '💧', label: 'Đơn giá điện, nước, rác, internet', perm: 'prices.edit' },
  { go: 'tariffs', icon: '⚡', label: 'Biểu giá điện bậc thang & VAT', perm: 'prices.edit' },
  { go: 'bank', icon: '🏦', label: 'Ngân hàng & mã QR', perm: 'bank.edit' },
  { go: 'general', icon: '📄', label: 'Thông tin chung & hóa đơn', perm: 'settings.edit' },
  { go: 'users', icon: '👤', label: 'Quản lý người dùng', perm: 'users.manage' },
  { go: 'audit', icon: '📜', label: 'Nhật ký sửa đổi & khóa sổ', perm: 'audit.view' },
  { go: 'backup', icon: '💾', label: 'Sao lưu & khôi phục', perm: 'backup.manage' },
];

export function renderSettings(root, { profile, go }) {
  const menu = MENU.filter(m => can(profile, m.perm));
  root.innerHTML = `<section class="screen">
    <h1>Cài đặt</h1>
    <div class="card">
      <h2>Tài khoản</h2>
      <p><b>${esc(profile.displayName)}</b> · ${esc(ROLES[profile.role])}</p>
    </div>
    ${menu.length ? `<div class="menu-list">${menu.map(m =>
      `<button class="menu-item" data-go="${m.go}"><span class="ico" aria-hidden="true">${m.icon}</span><span>${m.label}</span><span aria-hidden="true">›</span></button>`).join('')}</div>` : ''}
    <div class="card">
      <h2>Cỡ chữ trên máy này</h2>
      <div class="seg">${Object.entries(FONT_SIZES).map(([k, v]) =>
        `<button class="btn ${currentFontSize() === k ? 'primary' : 'secondary'}" data-font="${k}">${v}</button>`).join('')}</div>
    </div>
    <div class="card">
      <h2>Đổi PIN</h2>
      <form id="pinf">
        ${pinInputHtml('old', 'PIN hiện tại')}
        ${pinInputHtml('new1', 'PIN mới (6 số)')}
        ${pinInputHtml('new2', 'Nhập lại PIN mới')}
        <button class="btn primary" type="submit">Lưu PIN mới</button>
      </form>
    </div>
    <div class="card"><h2>Phiên bản app</h2><p>${APP_VERSION}</p></div>
    <button class="btn danger big" id="logout">Đăng xuất</button>
  </section>`;

  root.querySelectorAll('[data-font]').forEach(b => b.onclick = () => { applyFontSize(b.dataset.font); renderSettings(root, { profile, go }); });
  root.querySelectorAll('.menu-item').forEach(b => b.onclick = () => go(b.dataset.go));
  $('#pinf', root).addEventListener('submit', async ev => {
    ev.preventDefault();
    const [o, n1, n2] = ['#old', '#new1', '#new2'].map(s => $(s, root).value);
    if (n1 !== n2) return toast('Hai lần nhập PIN mới không giống nhau.', 'err');
    try { await changeOwnPin(o, n1); toast('Đã đổi PIN.', 'ok'); ev.target.reset(); }
    catch (e) { toast(e.message, 'err', 5000); }
  });
  $('#logout', root).addEventListener('click', async () => {
    if (await confirmBox('Đăng xuất?', 'Lần sau chạm vào tên và nhập PIN để vào lại.', 'Đăng xuất')) { await signOut(); location.reload(); }
  });
}
