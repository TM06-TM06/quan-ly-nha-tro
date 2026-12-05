// Quét mã QR bằng camera, hoặc đọc từ ảnh (máy tính Windows) — FR-TEN-02.
// Dùng BarcodeDetector nếu trình duyệt có, nếu không dùng jsQR (js/vendor, Apache-2.0).
import { esc } from './format.js';

let jsqrLoading = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return jsqrLoading ||= new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/jsQR.js', import.meta.url).href;
    s.onload = () => ok(window.jsQR); s.onerror = () => bad(new Error('Không tải được bộ đọc QR.'));
    document.head.appendChild(s);
  });
}

async function detector() {
  if ('BarcodeDetector' in window) {
    try {
      const f = await window.BarcodeDetector.getSupportedFormats();
      if (f.includes('qr_code')) { const d = new window.BarcodeDetector({ formats: ['qr_code'] }); return async src => (await d.detect(src))[0]?.rawValue || null; }
    } catch { /* dùng jsQR */ }
  }
  const jsQR = await loadJsQR();
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true });
  return async (src, w, h) => {
    c.width = w; c.height = h; g.drawImage(src, 0, 0, w, h);
    return jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' })?.data || null;
  };
}

/** Đọc QR từ 1 file ảnh; thử vài cỡ ảnh. */
export async function decodeImageFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Không đọc được ảnh.')); i.src = url; });
    const detect = await detector();
    for (const max of [1600, 1100, 2400, 800]) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const r = await detect(img, Math.round(img.width * k), Math.round(img.height * k));
      if (r) return r;
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

/** Mở hộp quét. Trả Promise<string|null> (null = người dùng hủy). */
export function scanQr(title = 'Quét mã QR trên CCCD') {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal wide scan" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>
      <div class="scan-box"><video playsinline muted></video><div class="scan-frame"></div></div>
      <p class="muted" data-msg>Đưa mã QR (góc trên bên phải mặt trước CCCD) vào khung, giữ yên và đủ sáng.</p>
      <label class="btn secondary file-btn">📁 Chọn ảnh có mã QR<input type="file" accept="image/*" hidden></label>
      <div class="row"><button class="btn secondary" data-x>Hủy</button></div></div>`;
    document.body.appendChild(wrap);
    const video = wrap.querySelector('video');
    const msg = wrap.querySelector('[data-msg]');
    let stream = null, done = false;
    const finish = v => { if (done) return; done = true; stream?.getTracks().forEach(t => t.stop()); wrap.remove(); resolve(v); };
    wrap.querySelector('[data-x]').onclick = () => finish(null);
    wrap.querySelector('input[type=file]').onchange = async ev => {
      const f = ev.target.files[0]; if (!f) return;
      msg.textContent = 'Đang đọc ảnh…';
      try { const r = await decodeImageFile(f); if (r) finish(r); else msg.textContent = 'Không đọc được QR trong ảnh. Chụp gần hơn, rõ nét, không lóa.'; }
      catch (e) { msg.textContent = e.message; }
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { wrap.querySelector('.scan-box').hidden = true; msg.textContent = 'Máy này không mở được camera. Hãy chọn ảnh có mã QR.'; return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      } catch {
        wrap.querySelector('.scan-box').hidden = true;
        msg.textContent = 'Chưa được phép dùng camera (hoặc máy không có camera). Hãy chọn ảnh có mã QR.'; return;
      }
      if (done) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream; await video.play().catch(() => {});
      const detect = await detector();
      const tick = async () => {
        if (done) return;
        if (video.videoWidth) {
          // Cắt vùng giữa khung để tăng độ nét cho QR dày của CCCD.
          const r = await detect(video, video.videoWidth, video.videoHeight).catch(() => null);
          if (r) return finish(r);
        }
        setTimeout(tick, 250);
      };
      tick();
    })();
  });
}
