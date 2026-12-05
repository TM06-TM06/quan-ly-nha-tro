// Tiện ích giao diện dùng chung: thông báo, cỡ chữ, hỏi xác nhận — NFR-11, FR-SYS-06.
import { esc } from './format.js';

export const $ = (sel, root = document) => root.querySelector(sel);

/** Thông báo ngắn ở cuối màn hình. */
export function toast(msg, kind = 'ok', ms = 3500) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ---- Cỡ chữ 3 mức, lưu theo từng máy — FR-SYS-06 ----
const FONT_KEY = 'qlnt.fontSize';
export const FONT_SIZES = { normal: 'Bình thường', large: 'Lớn', xlarge: 'Rất lớn' };
export function applyFontSize(size = localStorage.getItem(FONT_KEY) || 'normal') {
  document.documentElement.dataset.font = size;
  localStorage.setItem(FONT_KEY, size);
}
export const currentFontSize = () => localStorage.getItem(FONT_KEY) || 'normal';

/** Hộp hỏi lại trước thao tác quan trọng — NFR-11. Trả về Promise<boolean>. */
export function confirmBox(title, message, okLabel = 'Đồng ý') {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <h2>${esc(title)}</h2><p>${esc(message)}</p>
      <div class="row"><button class="btn secondary" data-v="0">Hủy</button><button class="btn primary" data-v="1">${esc(okLabel)}</button></div></div>`;
    wrap.addEventListener('click', ev => {
      const v = ev.target.dataset?.v;
      if (v != null) { wrap.remove(); resolve(v === '1'); }
    });
    document.body.appendChild(wrap);
  });
}

/** Ô nhập PIN 6 số (hiện chấm tròn, bàn phím số). */
export function pinInputHtml(id, label) {
  return `<label class="field"><span>${esc(label)}</span>
    <input id="${id}" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" required></label>`;
}
