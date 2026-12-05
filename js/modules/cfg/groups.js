// Nhóm nhà (địa chỉ) — FR-CFG-01, SCR-14. Admin + User sửa (D-19). Không xóa: tắt "Đang dùng".
import { esc } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { listAll, addRecord, updateRecord } from '../../core/data.js';
import { formModal } from '../../core/form.js';
import { ELECTRIC_METHODS, opts } from '../../core/labels.js';

export async function renderGroups(root, ctx) {
  const { profile, go } = ctx;
  const [groups, banks, rooms] = await Promise.all([listAll('houseGroups'), listAll('bankAccounts'), listAll('rooms')]);
  groups.sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  const bankName = id => { const b = banks.find(x => x.id === id); return b ? `${b.bankName} · ${b.accountNo}` : 'Chưa chọn'; };
  const edit = can(profile, 'groups.edit');

  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Cài đặt</button>
    <h1>Nhóm nhà</h1>
    ${groups.length ? '' : '<div class="card"><p>Chưa có nhóm nhà. Bấm "Thêm nhóm nhà" để tạo, ví dụ nhóm Cộng Hòa.</p></div>'}
    ${groups.map(g => `<div class="card">
      <div class="row-between"><div><b>${esc(g.code)} · ${esc(g.name)}</b> ${g.active === false ? '<span class="tag grey">Ngưng dùng</span>' : ''}<br>
        <small>${esc(g.address || '')}</small></div>
        ${edit ? `<button class="btn secondary" data-edit="${g.id}">Sửa</button>` : ''}</div>
      <p class="kv"><span>Số phòng</span><b>${rooms.filter(r => r.groupId === g.id).length}</b>
        <span>Cách tính điện</span><b>${esc(ELECTRIC_METHODS[g.electricMethod] || '')}</b>
        <span>Mã khách hàng EVN</span><b>${esc(g.evnCustomerCode || '—')}</b>
        <span>Tài khoản nhận tiền</span><b>${esc(bankName(g.bankAccountId))}</b></p>
    </div>`).join('')}
    ${edit ? '<button class="btn primary big" data-add>＋ Thêm nhóm nhà</button>' : ''}
  </section>`;

  const fields = [
    { key: 'code', label: 'Mã nhóm (ngắn, vd CH)', required: true },
    { key: 'name', label: 'Tên nhóm', required: true },
    { key: 'address', label: 'Địa chỉ' },
    { key: 'evnCustomerCode', label: 'Mã khách hàng EVN', hint: 'In trên hóa đơn điện EVN, dùng để đối chiếu điện tổng.' },
    { key: 'electricMethod', label: 'Cách tính điện', type: 'select', required: true, options: opts(ELECTRIC_METHODS) },
    { key: 'bankAccountId', label: 'Tài khoản ngân hàng mặc định', type: 'select', options: banks.map(b => [b.id, `${b.bankName} · ${b.accountNo}`]),
      hint: banks.length ? '' : 'Chưa có tài khoản. Admin thêm ở Cài đặt → Ngân hàng & QR.' },
    { key: 'active', label: 'Đang dùng', type: 'check' },
  ];
  const checkCode = (v, id) => {
    if (groups.some(g => g.id !== id && g.code.toLowerCase() === v.code.toLowerCase())) throw new Error('Mã nhóm này đã có.');
  };

  root.querySelector('[data-back]').onclick = () => go('settings');
  root.querySelector('[data-add]')?.addEventListener('click', () =>
    formModal('Thêm nhóm nhà', fields, { electricMethod: 'tiered', active: true }, async v => {
      checkCode(v, null);
      await addRecord('houseGroups', v);
      toast('Đã thêm nhóm nhà.'); renderGroups(root, ctx);
    }));
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const g = groups.find(x => x.id === b.dataset.edit);
    formModal('Sửa nhóm nhà', fields, g, async v => {
      checkCode(v, g.id);
      await updateRecord('houseGroups', g.id, g, v);
      toast('Đã lưu.'); renderGroups(root, ctx);
    });
  });
}
