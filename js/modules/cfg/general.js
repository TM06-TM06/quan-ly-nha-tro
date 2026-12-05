// Thông tin chung & hóa đơn — FR-CFG-08 (Q-01, 04, 06, 07, 08, 12, 14, 15, 18). Chỉ Admin sửa (Q-25).
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { getOne, updateRecord } from '../../core/data.js';
import { formHtml, readForm, bindMoney } from '../../core/form.js';
import { RENT_MODES, opts } from '../../core/labels.js';
import { APP_NAME_DEFAULT } from '../../config.js';

export const SETTINGS_DEFAULTS = {
  appName: APP_NAME_DEFAULT, houseName: '', contactPhone: '', invoiceFooter: 'Cảm ơn anh/chị đã thanh toán đúng hạn.',
  rentMode: 'prepaid', dueDays: 5, roundingUnit: 1000, anomalyFactor: 2, evnReconcileMonths: 3,
  idPhotoRetentionMonths: 12, meterPhotoRetentionMonths: 6, settlementNeedsApproval: true, autoLockMinutes: 10,
};

const FIELDS = [
  { key: 'appName', label: 'Tên app', required: true },
  { key: 'houseName', label: 'Tên nhà trọ (in trên hóa đơn)' },
  { key: 'contactPhone', label: 'Số điện thoại liên hệ', type: 'tel' },
  { key: 'invoiceFooter', label: 'Lời nhắn cuối hóa đơn', type: 'textarea' },
  { key: 'rentMode', label: 'Kiểu thu tiền nhà (mặc định cho hợp đồng mới)', type: 'select', required: true, options: opts(RENT_MODES) },
  { key: 'dueDays', label: 'Hạn đóng tiền = ngày lập hóa đơn + bao nhiêu ngày', type: 'number', min: 0, max: 31, step: 1, required: true },
  { key: 'roundingUnit', label: 'Làm tròn tổng hóa đơn đến', type: 'select', required: true, options: [['1', '1 đ (không làm tròn)'], ['500', '500 đ'], ['1000', '1.000 đ']] },
  { key: 'anomalyFactor', label: 'Cảnh báo số điện/nước bất thường khi gấp bao nhiêu lần trung bình 3 tháng', type: 'number', min: 1.2, max: 10, step: 0.1, required: true },
  { key: 'evnReconcileMonths', label: 'Đối chiếu điện EVN: cộng dồn bao nhiêu tháng để báo đỏ', type: 'number', min: 1, max: 12, step: 1, required: true },
  { key: 'idPhotoRetentionMonths', label: 'Giữ ảnh CCCD sau khi khách trả phòng (tháng)', type: 'number', min: 0, max: 60, step: 1, required: true },
  { key: 'meterPhotoRetentionMonths', label: 'Giữ ảnh đồng hồ (tháng)', type: 'number', min: 0, max: 60, step: 1, required: true },
  { key: 'settlementNeedsApproval', label: 'Tất toán của User cần Admin duyệt khi tiền hoàn trả khác tiền cọc', type: 'check' },
  { key: 'autoLockMinutes', label: 'Tự khóa app sau bao nhiêu phút không dùng', type: 'number', min: 1, max: 120, step: 1, required: true },
];

export async function renderGeneral(root, ctx) {
  const { profile, go } = ctx;
  const cur = await getOne('settings', 'app');
  const values = { ...SETTINGS_DEFAULTS, ...(cur || {}) };
  values.roundingUnit = String(values.roundingUnit);
  const edit = can(profile, 'settings.edit');

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Thông tin chung & hóa đơn</h1>
    ${cur ? '' : '<p class="tag yellow">Chưa lưu lần nào: đang hiện giá trị mặc định theo đặc tả. Bấm Lưu để áp dụng.</p>'}
    <form class="card" id="gf" novalidate><fieldset ${edit ? '' : 'disabled'}>${formHtml(FIELDS, values)}</fieldset>
      <p class="form-err" role="alert"></p>
      ${edit ? '<button class="btn primary big" type="submit">Lưu</button>' : ''}</form>
  </section>`;
  const f = root.querySelector('#gf');
  bindMoney(f);
  root.querySelector('[data-back]').onclick = () => go('settings');
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const err = f.querySelector('.form-err'); err.textContent = '';
    try {
      const v = readForm(f, FIELDS);
      v.roundingUnit = Number(v.roundingUnit);
      for (const k of ['houseName', 'contactPhone', 'invoiceFooter']) v[k] = v[k] ?? '';
      const n = await updateRecord('settings', 'app', cur, cur ? v : { ...SETTINGS_DEFAULTS, ...v });
      toast(n ? 'Đã lưu. Tên app mới hiện sau khi mở lại app.' : 'Không có gì thay đổi.');
      renderGeneral(root, ctx);
    } catch (e) { err.textContent = e.code === 'permission-denied' ? 'Bạn không có quyền.' : e.message; }
  });
}
