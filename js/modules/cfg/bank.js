// Tài khoản ngân hàng & QR — FR-CFG-07. Chỉ Admin sửa (Q-25, TC-19); mọi vai trò xem để hiện trên hóa đơn.
import { esc } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { imageToDataUrl } from '../../core/image.js';

// Mã BIN VietQR thông dụng (Napas). Admin kiểm tra lại trên app ngân hàng nếu không chắc.
const BANKS = [
  ['Vietcombank', '970436'], ['VietinBank', '970415'], ['BIDV', '970418'], ['Agribank', '970405'],
  ['Techcombank', '970407'], ['MB Bank', '970422'], ['ACB', '970416'], ['VPBank', '970432'],
  ['Sacombank', '970403'], ['TPBank', '970423'], ['VIB', '970441'], ['SHB', '970443'],
  ['HDBank', '970437'], ['MSB', '970426'], ['OCB', '970448'], ['SeABank', '970440'],
  ['Eximbank', '970431'], ['LPBank', '970449'],
];

export async function renderBank(root, ctx) {
  const { profile, go } = ctx;
  const [banks, groups] = await Promise.all([listAll('bankAccounts'), listAll('houseGroups')]);
  const edit = can(profile, 'bank.edit');

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Ngân hàng & mã QR</h1>
    <p class="muted">Tài khoản nhận tiền in trên hóa đơn. Gán cho từng nhóm nhà ở mục Nhóm nhà.</p>
    ${banks.length ? '' : '<div class="card"><p>Chưa có tài khoản ngân hàng.</p></div>'}
    ${banks.map(b => `<div class="card bank">
      ${b.qrImage ? `<img class="qr" src="${b.qrImage}" alt="Mã QR ${esc(b.bankName)}">` : ''}
      <div><b>${esc(b.bankName)}</b> ${b.active === false ? '<span class="tag grey">Ngưng dùng</span>' : ''}<br>
        Số TK: <b>${esc(b.accountNo)}</b><br>Chủ TK: ${esc(b.accountName)}<br>
        <small>Mã BIN ${esc(b.bankBin || '—')} · QR động trên hóa đơn: ${b.useDynamicQr ? 'Bật' : 'Tắt'}
        · Nhóm nhà dùng: ${esc(groups.filter(g => g.bankAccountId === b.id).map(g => g.name).join(', ') || 'chưa gán')}</small>
        ${edit ? `<div class="row"><button class="btn secondary" data-edit="${b.id}">Sửa</button></div>` : ''}</div>
    </div>`).join('')}
    ${edit ? '<button class="btn primary big" data-add>＋ Thêm tài khoản</button>' : ''}
  </section>`;

  const fields = [
    { key: 'bankName', label: 'Ngân hàng', type: 'select', required: true, options: BANKS.map(([n]) => [n, n]) },
    { key: 'accountNo', label: 'Số tài khoản', required: true },
    { key: 'accountName', label: 'Chủ tài khoản (không dấu, như trên thẻ)', required: true },
    { key: 'useDynamicQr', label: 'Tạo mã QR động có sẵn số tiền trên hóa đơn (VietQR)', type: 'check' },
    { key: 'active', label: 'Đang dùng', type: 'check' },
  ];
  const qrHtml = cur => `<div class="field"><span><b>Ảnh mã QR (tùy chọn)</b></span>
    <input type="file" accept="image/*" id="qrfile"><img class="qr" id="qrprev" ${cur ? `src="${cur}"` : 'hidden'} alt="">
    <small class="hint">Chụp/tải ảnh mã QR từ app ngân hàng. Dùng khi tắt QR động.</small></div>`;

  const open = b => {
    let qr = b?.qrImage || null;
    const form = formModal(b ? 'Sửa tài khoản' : 'Thêm tài khoản', fields, b || { bankName: 'Vietcombank', useDynamicQr: true, active: true }, async v => {
      v.accountName = v.accountName.toUpperCase();
      v.accountNo = v.accountNo.replace(/\s/g, '');
      if (!/^\d{4,20}$/.test(v.accountNo)) throw new Error('Số tài khoản chỉ gồm chữ số.');
      v.bankBin = BANKS.find(([n]) => n === v.bankName)?.[1] || null;
      v.qrImage = qr;
      if (b) await updateRecord('bankAccounts', b.id, b, v);
      else await addRecord('bankAccounts', v);
      toast('Đã lưu tài khoản.'); renderBank(root, ctx);
    }, { extraHtml: qrHtml(qr) });
    form.querySelector('#qrfile').onchange = async ev => {
      const file = ev.target.files[0]; if (!file) return;
      try { qr = await imageToDataUrl(file, { maxDim: 700, type: 'image/png' }).catch(() => imageToDataUrl(file, { maxDim: 700 }));
        const p = form.querySelector('#qrprev'); p.src = qr; p.hidden = false; }
      catch (e) { toast(e.message, 'err'); }
    };
  };
  root.querySelector('[data-back]').onclick = () => go('settings');
  root.querySelector('[data-add]')?.addEventListener('click', () => open(null));
  root.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => open(banks.find(b => b.id === x.dataset.edit)));
}
