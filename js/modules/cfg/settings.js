// SCR-14 Cài đặt — bước 2: cỡ chữ (FR-SYS-06), đổi PIN (FR-AUTH-06), phiên bản (FR-SYS-08), đăng xuất.
import { APP_VERSION } from '../../config.js';
import { $, toast, FONT_SIZES, applyFontSize, currentFontSize, pinInputHtml, confirmBox } from '../../core/ui.js';
import { esc } from '../../core/format.js';
import { changeOwnPin, signOut, ROLES } from '../../core/auth.js';
import { can } from '../../core/perm.js';

export function renderSettings(root, { profile, go }) {
  root.innerHTML = `<section class="screen">
    <h1>Cài đặt</h1>
    <div class="card">
      <h2>Tài khoản</h2>
      <p><b>${esc(profile.displayName)}</b> · ${esc(ROLES[profile.role])}</p>
      ${can(profile, 'users.manage') ? '<button class="btn secondary" id="users">👤 Quản lý người dùng</button>' : ''}
    </div>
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
    <div class="card">
      <h2>Phiên bản app</h2><p>${APP_VERSION}</p>
      <p class="muted">Đơn giá, nhóm nhà, phòng, ngân hàng… sẽ có ở bước 3.</p>
    </div>
    <button class="btn danger big" id="logout">Đăng xuất</button>
  </section>`;

  root.querySelectorAll('[data-font]').forEach(b => b.onclick = () => { applyFontSize(b.dataset.font); renderSettings(root, { profile, go }); });
  $('#users', root)?.addEventListener('click', () => go('users'));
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
