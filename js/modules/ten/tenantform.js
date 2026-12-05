// Hồ sơ người ở + quét QR CCCD + ảnh 2 mặt — FR-TEN-01, 02, 04, 06; CR-016; NFR-07.
// Sau khi quét QR luôn hiện form để người dùng kiểm tra lại trước khi lưu (FR-TEN-02).
import { esc, todayVN, dateVN } from '../../core/format.js';
import { toast, confirmBox } from '../../core/ui.js';
import { listAll, getOne, addRecord, updateRecord } from '../../core/data.js';
import { formHtml, readForm } from '../../core/form.js';
import { parseCccdQr, idNumberProblem } from '../../core/cccd.js';
import { scanQr } from '../../core/qrscan.js';
import { imageToDataUrl } from '../../core/image.js';
import { getFirebase } from '../../core/firebase.js';

export const DOC_TYPES = { cccd: 'CCCD / Căn cước', birth_cert: 'Giấy khai sinh (trẻ dưới 14 tuổi)' };
export const GENDERS = { male: 'Nam', female: 'Nữ' };

const FIELDS = [
  { key: 'docType', label: 'Loại giấy tờ', type: 'select', required: true, options: Object.entries(DOC_TYPES) },
  { key: 'fullName', label: 'Họ và tên', required: true },
  { key: 'idNumber', label: 'Số CCCD / số định danh (12 số)', hint: 'Trẻ dưới 14 tuổi chưa có số thì để trống.' },
  { key: 'dob', label: 'Ngày sinh', type: 'date', required: true },
  { key: 'gender', label: 'Giới tính', type: 'select', options: Object.entries(GENDERS) },
  { key: 'address', label: 'Nơi thường trú', type: 'textarea' },
  { key: 'idIssueDate', label: 'Ngày cấp', type: 'date' },
  { key: 'phone', label: 'Số điện thoại', type: 'tel' },
  { key: 'plate', label: 'Biển số xe' },
  { key: 'tempRegistered', label: 'Đã đăng ký tạm trú', type: 'check' },
  { key: 'consent', label: 'Khách đã đồng ý cho lưu và xử lý dữ liệu cá nhân', type: 'check' },
  { key: 'note', label: 'Ghi chú', type: 'textarea' },
];

/**
 * Mở form người ở. tenant = null để thêm mới. Trả Promise<{id, ...tenant}|null>.
 * opts.scanFirst: mở camera quét QR ngay.
 */
export function openTenantForm(tenant = null, { scanFirst = false, title } = {}) {
  return new Promise(async resolve => {
    const all = await listAll('tenants').catch(() => []);
    const photos = tenant ? (await getOne('tenantPhotos', tenant.id).catch(() => null)) || {} : {};
    let front = photos.front || null, back = photos.back || null;
    const init = tenant ? { ...tenant, consent: !!tenant.consentAt } : { docType: 'cccd', consent: false, tempRegistered: false };

    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<form class="modal wide" novalidate><h2>${esc(title || (tenant ? 'Sửa thông tin người ở' : 'Thêm người ở'))}</h2>
      <button type="button" class="btn primary big" data-scan>📷 Quét QR trên CCCD</button>
      <p class="muted" data-scanmsg>Quét xong app điền sẵn, bạn kiểm tra lại rồi bấm Lưu.</p>
      <div data-fields>${formHtml(FIELDS, init)}</div>
      <div class="photo-row">
        ${['front', 'back'].map(side => `<div class="field"><span><b>Ảnh ${side === 'front' ? 'mặt trước' : 'mặt sau'}</b></span>
          <img class="idphoto" data-prev="${side}" alt="" hidden>
          <label class="btn secondary file-btn">📷 Chụp / chọn ảnh<input type="file" accept="image/*" capture="environment" data-photo="${side}" hidden></label></div>`).join('')}
      </div>
      <p class="form-err" role="alert"></p>
      <div class="row"><button type="button" class="btn secondary" data-x>Hủy</button><button class="btn primary" type="submit">Lưu</button></div></form>`;
    const f = wrap.firstElementChild;
    const err = f.querySelector('.form-err');
    const showPhoto = (side, d) => { const i = f.querySelector(`[data-prev="${side}"]`); if (d) { i.src = d; i.hidden = false; } };
    showPhoto('front', front); showPhoto('back', back);
    const setVal = (k, v) => { const el = f.querySelector(`#f_${k}`); if (el && v != null) el.value = v; };

    const doScan = async () => {
      const text = await scanQr();
      if (!text) return;
      const p = parseCccdQr(text);
      const msg = f.querySelector('[data-scanmsg]');
      if (!p) { msg.textContent = 'Mã QR này không phải QR của CCCD. Hãy nhập tay.'; msg.className = 'form-err'; return; }
      setVal('docType', 'cccd'); setVal('fullName', p.fullName); setVal('idNumber', p.idNumber); setVal('dob', p.dob);
      setVal('gender', p.gender); setVal('address', p.address); setVal('idIssueDate', p.idIssueDate);
      msg.textContent = '✅ Đã đọc QR. Kiểm tra lại từng ô trước khi lưu.'; msg.className = 'ok-msg';
    };
    f.querySelector('[data-scan]').onclick = doScan;
    f.querySelectorAll('[data-photo]').forEach(inp => inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      try {
        const d = await imageToDataUrl(file, { maxDim: 1100 });
        if (inp.dataset.photo === 'front') front = d; else back = d;
        showPhoto(inp.dataset.photo, d);
      } catch (e) { toast(e.message, 'err'); }
    });
    f.querySelector('[data-x]').onclick = () => { wrap.remove(); resolve(null); };
    f.addEventListener('submit', async ev => {
      ev.preventDefault(); err.textContent = '';
      const btn = f.querySelector('[type=submit]');
      try {
        const v = readForm(f, FIELDS);
        v.fullName = v.fullName.replace(/\s+/g, ' ').toUpperCase();
        v.idNumber = v.idNumber ? v.idNumber.replace(/\s/g, '') : null;
        const today = todayVN();
        if (v.dob > today) throw new Error('Ngày sinh không hợp lệ.');
        const prob = idNumberProblem(v, today); if (prob) throw new Error(prob);
        if (!v.consent) throw new Error('Cần khách đồng ý cho lưu dữ liệu cá nhân (đánh dấu ô đồng ý).');
        // FR-TEN-06: cảnh báo trùng số (vẫn cho lưu nếu xác nhận).
        const dup = v.idNumber && all.find(t => t.id !== tenant?.id && t.idNumber === v.idNumber);
        if (dup && !await confirmBox('Số giấy tờ bị trùng', `Số ${v.idNumber} đã có trong hồ sơ "${dup.fullName}". Vẫn lưu thêm hồ sơ này?`, 'Vẫn lưu')) return;
        btn.disabled = true;
        const { consent, ...data } = v;
        const { fb } = await getFirebase();
        data.consentAt = tenant?.consentAt || fb.serverTimestamp();
        let id = tenant?.id;
        if (tenant) await updateRecord('tenants', id, tenant, data);
        else id = await addRecord('tenants', data);
        if (front !== (photos.front || null) || back !== (photos.back || null)) {
          await updateRecord('tenantPhotos', id, photos.front || photos.back ? photos : null, { front, back, deleteAfter: null });
        }
        wrap.remove();
        resolve({ ...(tenant || {}), ...data, id });
      } catch (e) { err.textContent = e.code === 'permission-denied' ? 'Bạn không có quyền.' : e.message; btn.disabled = false; }
    });
    document.body.appendChild(wrap);
    if (scanFirst) doScan();
  });
}

/** Dòng tóm tắt 1 người. */
export const tenantLine = t => `${esc(t.fullName)} · ${t.dob ? dateVN(t.dob) : ''}${t.idNumber ? ' · ' + esc(t.idNumber) : t.docType === 'birth_cert' ? ' · Giấy khai sinh' : ''}`;
