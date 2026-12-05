// SCR-18 Người dùng (chỉ Admin) — FR-AUTH-03, D-16.
// Không có nút đặt lại PIN người khác (gói Spark không cho); quên PIN: User → tạo tài khoản mới, Admin → email (Q-16, Q-26).
import { $, toast, confirmBox, pinInputHtml } from '../../core/ui.js';
import { esc } from '../../core/format.js';
import { getFirebase } from '../../core/firebase.js';
import { createUserAccount, ROLES } from '../../core/auth.js';
import { writeAudit } from '../../core/audit.js';

export async function renderUsers(root, { profile, go }) {
  const { db, fb } = await getFirebase();
  const snap = await fb.getDocs(fb.collection(db, 'users'));
  const users = snap.docs.map(d => ({ uid: d.id, ...d.data() })).sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi'));

  root.innerHTML = `<section class="screen">
    <button class="btn link" id="back">← Cài đặt</button>
    <h1>Người dùng</h1>
    <div class="list">${users.map(u => `
      <div class="card row-between">
        <div><b>${esc(u.displayName)}</b><br><small>${esc(u.loginName || u.loginEmail)} · ${esc(ROLES[u.role])}</small>
          ${u.active ? '' : '<br><span class="tag red">Đã khóa</span>'}</div>
        <div class="row">
          <select data-role="${u.uid}" ${u.uid === profile.uid ? 'disabled' : ''} aria-label="Vai trò">
            ${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          ${u.uid === profile.uid ? '' : `<button class="btn ${u.active ? 'danger' : 'secondary'}" data-toggle="${u.uid}">${u.active ? 'Khóa' : 'Mở khóa'}</button>`}
        </div>
      </div>`).join('')}</div>
    <div class="card">
      <h2>Thêm người dùng</h2>
      <form id="add" autocomplete="off">
        <label class="field"><span>Tên hiển thị</span><input id="dn" required></label>
        <label class="field"><span>Vai trò</span><select id="role">
          ${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === 'user' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="field"><span>Tên đăng nhập (chữ thường, không dấu, vd nguyenngoccuong)</span>
          <input id="ln" autocapitalize="none" pattern="[a-z0-9._]{3,40}"></label>
        <label class="field" id="emailf" hidden><span>Email thật của Admin (để tự lấy lại PIN)</span><input id="em" type="email"></label>
        ${pinInputHtml('pin', 'PIN ban đầu (6 số) — người dùng tự đổi sau')}
        <button class="btn primary" type="submit">Tạo tài khoản</button>
      </form>
    </div></section>`;

  $('#back', root).onclick = () => go('settings');
  const roleSel = $('#role', root);
  const syncEmail = () => { $('#emailf', root).hidden = roleSel.value !== 'admin'; };
  roleSel.onchange = syncEmail; syncEmail();

  root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
    const u = users.find(x => x.uid === b.dataset.toggle);
    const lock = u.active;
    if (!await confirmBox(lock ? `Khóa ${u.displayName}?` : `Mở khóa ${u.displayName}?`,
      lock ? 'Người này sẽ không xem và ghi được dữ liệu nữa, kể cả trên máy đang mở app.' : 'Người này dùng lại app được.', lock ? 'Khóa' : 'Mở khóa')) return;
    await fb.updateDoc(fb.doc(db, 'users', u.uid), { active: !lock, updatedAt: fb.serverTimestamp(), updatedBy: profile.uid });
    await writeAudit({ collection: 'users', docId: u.uid, action: 'update', field: 'active', oldValue: lock, newValue: !lock });
    toast(lock ? 'Đã khóa.' : 'Đã mở khóa.'); renderUsers(root, { profile, go });
  });
  root.querySelectorAll('[data-role]').forEach(s => s.onchange = async () => {
    const u = users.find(x => x.uid === s.dataset.role);
    await fb.updateDoc(fb.doc(db, 'users', u.uid), { role: s.value, updatedAt: fb.serverTimestamp(), updatedBy: profile.uid });
    await writeAudit({ collection: 'users', docId: u.uid, action: 'update', field: 'role', oldValue: u.role, newValue: s.value });
    toast('Đã đổi vai trò.');
  });
  $('#add', root).addEventListener('submit', async ev => {
    ev.preventDefault();
    const role = roleSel.value;
    const loginName = $('#ln', root).value.trim().toLowerCase();
    const email = role === 'admin' ? $('#em', root).value.trim() : '';
    if (role === 'admin' && !email) return toast('Admin cần email thật.', 'err');
    if (role !== 'admin' && !loginName) return toast('Nhập tên đăng nhập.', 'err');
    try {
      const uid = await createUserAccount({ displayName: $('#dn', root).value.trim(), loginName: loginName || null, email, role, pin: $('#pin', root).value });
      await writeAudit({ collection: 'users', docId: uid, action: 'create', newValue: role });
      toast('Đã tạo tài khoản.'); renderUsers(root, { profile, go });
    } catch (e) { toast(e.message, 'err', 6000); }
  });
}
