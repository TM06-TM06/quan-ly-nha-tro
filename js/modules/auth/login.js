// SCR-01 Đăng nhập — FR-AUTH-01, FR-AUTH-07.
import { $, toast, pinInputHtml } from '../../core/ui.js';
import { esc } from '../../core/format.js';
import { deviceUsers, forgetDeviceUser, signIn, sendPinReset, lockRemainingMs, toLoginEmail, isHiddenEmail, ROLES } from '../../core/auth.js';

const ERR = {
  WRONG_PIN: 'Sai tên đăng nhập hoặc PIN.',
  LOCKED_DEVICE: 'Nhập sai quá nhiều lần. Vui lòng chờ 5 phút.',
  TOO_MANY: 'Thử sai quá nhiều lần, máy chủ tạm chặn. Vui lòng thử lại sau.',
  NO_PROFILE: 'Tài khoản chưa được cấp quyền dùng app. Liên hệ Admin.',
  DISABLED: 'Tài khoản đã bị khóa, liên hệ Admin.',
  NETWORK: 'Không có mạng. Lần đăng nhập đầu tiên cần có mạng.',
};

export function renderLogin(root, { appName, onSignedIn }) {
  const users = deviceUsers();
  let chosen = null; // loginEmail của thẻ đã chọn

  const draw = () => {
    const showCards = users.length && !chosen;
    root.innerHTML = `<main class="login">
      <h1>${esc(appName)}</h1>
      ${showCards ? `
        <p class="hint">Chạm vào tên của bạn</p>
        <div class="user-cards">
          ${users.map(u => `<button class="user-card" data-email="${esc(u.loginEmail)}">
            <span class="avatar">${esc((u.displayName || '?').trim().split(' ').pop()[0] || '?')}</span>
            <span><b>${esc(u.displayName)}</b><small>${esc(ROLES[u.role] || '')}</small></span></button>`).join('')}
        </div>
        <button class="btn link" id="other">Người khác đăng nhập</button>` : `
        <form id="f" autocomplete="off">
          ${chosen ? `<p class="who">${esc(users.find(u => u.loginEmail === chosen)?.displayName || chosen)}</p>`
                   : `<label class="field"><span>Tên đăng nhập (Admin: email)</span>
                      <input id="name" autocapitalize="none" autocomplete="username" required></label>`}
          ${pinInputHtml('pin', 'PIN 6 số')}
          <button class="btn primary big" type="submit">Đăng nhập</button>
          <div class="row">
            ${users.length ? '<button type="button" class="btn link" id="back">← Chọn người khác</button>' : ''}
            <button type="button" class="btn link" id="forgot">Quên PIN?</button>
          </div>
        </form>`}
    </main>`;

    root.querySelectorAll('.user-card').forEach(b => b.onclick = () => { chosen = b.dataset.email; draw(); $('#pin', root).focus(); });
    $('#other', root)?.addEventListener('click', () => { users.length = 0; draw(); });
    $('#back', root)?.addEventListener('click', () => { chosen = null; users.splice(0, users.length, ...deviceUsers()); draw(); });
    $('#forgot', root)?.addEventListener('click', async () => {
      const email = chosen || toLoginEmail($('#name', root)?.value);
      if (!email || email.startsWith('@')) return toast('Nhập email Admin trước.', 'warn');
      if (isHiddenEmail(email)) return toast('Tài khoản này không có email. Nhờ Admin tạo tài khoản mới.', 'warn', 6000);
      try { await sendPinReset(email); toast('Đã gửi email đặt lại PIN. Mở hộp thư để đặt PIN mới (6 số).', 'ok', 7000); }
      catch (e) { toast(e.message, 'err', 6000); }
    });
    $('#f', root)?.addEventListener('submit', async ev => {
      ev.preventDefault();
      const email = chosen || toLoginEmail($('#name', root).value);
      const pin = $('#pin', root).value;
      if (lockRemainingMs(email) > 0) return toast(ERR.LOCKED_DEVICE, 'err');
      const btn = ev.submitter; btn.disabled = true; btn.textContent = 'Đang đăng nhập…';
      try {
        const profile = await signIn(email, pin);
        onSignedIn(profile);
      } catch (e) {
        if (e.code === 'DISABLED') forgetDeviceUser(email);
        toast(ERR[e.code] || 'Không đăng nhập được: ' + e.message, 'err', 5000);
        btn.disabled = false; btn.textContent = 'Đăng nhập';
        $('#pin', root).value = '';
      }
    });
  };
  draw();
}
