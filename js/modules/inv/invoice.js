// SCR-07 Xem 1 hóa đơn, xuất ảnh PNG 1080 px, PDF (in), gửi qua Chia sẻ của máy (Zalo) — FR-INV-02, 03, 04, 05, 07; sheet 11.
import { esc, money, dateVN } from '../../core/format.js';
import { toast } from '../../core/ui.js';
import { can } from '../../core/perm.js';
import { getOne, listAll, listWhere, updateRecord } from '../../core/data.js';
import { INV_STATUS } from './invoices.js';
import { openPayment, openDebtEdit, paymentsOf, PAY_METHODS } from '../../core/payments.js';
import { editState, refreshInvoice, addManualLine, removeManualLine, cancelInvoice, MANUAL } from '../../core/invfix.js';
import { formModal } from '../../core/form.js';
import { confirmBox } from '../../core/ui.js';

const n = v => Number(v || 0).toLocaleString('vi-VN');
/** Dòng phụ: cũ → mới = dùng × đơn giá · ghi chú. */
const sub = l => [l.prev != null ? `${l.prev} → ${l.curr} = ${l.qty} ${l.unit || ''}` : '', l.unitPrice && l.qty != null ? `× ${n(l.unitPrice)}` : '', l.note || ''].filter(Boolean).join('  ·  ');

/** Dữ liệu hiển thị chung cho bản xem và ảnh xuất. */
export async function loadView(id) {
  const inv = await getOne('invoices', id);
  if (!inv) return null;
  const [contract, settings, groups, banks, members] = await Promise.all([
    getOne('contracts', inv.contractId), getOne('settings', 'app'), listAll('houseGroups'), listAll('bankAccounts'),
    listWhere('contractMembers', 'contractId', inv.contractId).catch(() => [])]);
  const group = groups.find(g => g.id === inv.groupId);
  const bank = banks.find(b => b.id === group?.bankAccountId) || banks.find(b => b.active !== false) || null;
  let repName = '';
  const rep = members.find(m => m.role === 'rep');
  if (rep) repName = (await getOne('tenants', rep.tenantId).catch(() => null))?.fullName || '';
  const [y, m] = inv.period.split('-');
  return { inv, contract, settings: settings || {}, group, bank, repName, title: `HÓA ĐƠN TIỀN NHÀ THÁNG ${m}/${y}`,
    transferNote: `${inv.roomCode} T${m}-${y}`, lines: inv.lines.filter(l => !l.hidden && l.code !== 'TOTAL') };
}

export async function renderInvoice(root, ctx) {
  const { profile, go, arg } = ctx;
  const v = await loadView(arg);
  if (!v) { root.innerHTML = '<section class="screen"><p>Không tìm thấy hóa đơn.</p></section>'; return; }
  const { inv, settings, group, bank } = v;
  const st = INV_STATUS[inv.status] || ['', 'grey'];
  const [pays, siblings] = await Promise.all([paymentsOf(inv.id), listWhere('invoices', 'contractId', inv.contractId)]);
  const newer = siblings.filter(i => !i.cancelled && i.period > inv.period).sort((a, b) => a.period.localeCompare(b.period))[0];
  const staffPay = can(profile, 'payments.edit') && !inv.cancelled;
  const staffInv = can(profile, 'invoices.edit') && !inv.cancelled;
  const es = staffInv ? await editState(inv) : null;
  const manual = inv.lines.filter(l => l.code === MANUAL);
  root.innerHTML = `<section class="screen">
    <button class="btn link" data-back>← Hóa đơn</button>
    ${inv.cancelled ? `<p class="tag red">Hóa đơn đã hủy ngày ${dateVN(inv.cancelledAt)}${inv.cancelReason ? ': ' + esc(inv.cancelReason) : ''}. Lập lại ở màn Hóa đơn tháng ${inv.period.slice(5)}/${inv.period.slice(0, 4)}.</p>` : ''}
    <div class="row"><span class="tag ${st[1]}">${st[0]}</span>${inv.sentAt ? '<span class="tag blue">Đã gửi</span>' : '<span class="tag grey">Chưa gửi</span>'}
      ${inv.version > 1 ? `<span class="tag yellow">Bản điều chỉnh lần ${inv.version - 1}</span>` : ''}</div>
    <div class="invoice" id="invoice-print">
      <div class="inv-head"><b>${esc(settings.houseName || group?.name || '')}</b><br>${esc(v.title)} · ${esc(inv.id)}${inv.version > 1 ? ` · Bản điều chỉnh lần ${inv.version - 1}` : ''}</div>
      <p>Phòng <b>${esc(inv.roomCode)}</b>${v.repName ? ` · ${esc(v.repName)}` : ''} · Ngày lập ${dateVN(inv.billingDate)} · <b>Hạn đóng ${dateVN(inv.dueDate)}</b></p>
      <table class="tbl"><tbody>
        ${v.lines.map(l => `<tr class="${l.code === 'PREV_DEBT' ? 'debt' : ''}"><td>${esc(l.label)}${sub(l) ? `<br><small>${esc(sub(l))}</small>` : ''}</td><td class="num">${n(l.amount)}</td></tr>`).join('')}
        <tr class="total"><td>TỔNG CẦN THANH TOÁN</td><td class="num">${money(inv.total)}</td></tr>
        ${inv.paid ? `<tr><td>Đã thu</td><td class="num">${money(inv.paid)}</td></tr><tr><td><b>Còn lại</b></td><td class="num"><b>${money(inv.balance)}</b></td></tr>` : ''}
      </tbody></table>
      <div class="inv-foot">${bank?.qrImage ? `<img class="qr" src="${bank.qrImage}" alt="QR">` : ''}
        <div>${bank ? `${esc(bank.bankName)} · <b>${esc(bank.accountNo)}</b><br>${esc(bank.accountName)}<br>` : ''}Nội dung chuyển khoản: <b>${esc(v.transferNote)}</b>
        ${settings.contactPhone ? `<br>Liên hệ: ${esc(settings.contactPhone)}` : ''}${settings.invoiceFooter ? `<br><i>${esc(settings.invoiceFooter)}</i>` : ''}</div></div>
    </div>
    ${pays.length ? `<div class="card no-print"><h2>Đã thu</h2>${pays.map(p => `<p>${dateVN(p.date)} · <b>${money(p.amount)}</b> · ${esc(PAY_METHODS[p.method] || '')}${p.note ? ' · ' + esc(p.note) : ''}</p>`).join('')}</div>` : ''}
    ${newer && inv.balance > 0 ? `<p class="tag yellow no-print">Số còn nợ đã chuyển sang hóa đơn ${esc(newer.id)}. Thu tiền ở hóa đơn mới nhất.</p>` : ''}
    <div class="row no-print">
      ${staffPay && !newer && inv.balance > 0 ? '<button class="btn primary" data-pay>💰 Thu tiền</button>' : ''}
      ${staffPay && !newer && !pays.length ? '<button class="btn secondary" data-debt>✏️ Sửa nợ kỳ trước</button>' : ''}
      <button class="btn primary" data-share>📤 Gửi (Zalo…)</button>
      <button class="btn secondary" data-png>🖼️ Lưu ảnh</button>
      <button class="btn secondary" data-pdf>📄 PDF / In</button>
    </div>
    ${staffInv ? `<div class="card no-print"><h2>Điều chỉnh / hoàn tác</h2>
      <p class="muted">${es.inPlace ? 'Hóa đơn chưa thu tiền: sửa thẳng vào hóa đơn này' + (inv.sentAt ? ', nhớ gửi lại bản điều chỉnh cho khách.' : '.') : `Hóa đơn ${es.why}: hóa đơn này giữ nguyên, phần chênh lệch tự cộng/trừ vào hóa đơn tháng sau.`}</p>
      ${manual.length && es.inPlace ? manual.map((l, i) => `<p>${esc(l.label)}: <b>${money(l.amount)}</b> <button class="btn link" data-rmman="${i}">Bỏ khoản này</button></p>`).join('') : ''}
      <div class="row">
        <button class="btn secondary" data-recalc>🔄 Tính lại theo số liệu mới</button>
        <button class="btn secondary" data-manual>➕ Thêm / bớt khoản</button>
        ${es.canCancel ? '<button class="btn danger" data-cancel>↩️ Hủy hóa đơn</button>' : ''}
      </div></div>` : ''}
  </section>`;
  root.querySelector('[data-back]').onclick = () => go('invoices:' + inv.period);
  const markSent = async () => { if (!inv.sentAt && can(profile, 'invoices.edit')) { await updateRecord('invoices', inv.id, inv, { sentAt: new Date().toISOString() }); inv.sentAt = true; } };
  const fileName = `${inv.id}${inv.version > 1 ? '-dc' + (inv.version - 1) : ''}.png`;
  root.querySelector('[data-png]').onclick = async () => {
    const blob = await renderPng(v);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  root.querySelector('[data-share]').onclick = async () => {
    const blob = await renderPng(v);
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: v.title }); await markSent(); toast('Đã gửi.'); renderInvoice(root, ctx); }
      catch (e) { if (e.name !== 'AbortError') toast('Không chia sẻ được: ' + e.message, 'err'); }
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName; a.click();
      toast('Máy này không có nút Chia sẻ: đã tải ảnh về, hãy gửi ảnh qua Zalo.', 'info', 6000);
      await markSent();
    }
  };
  root.querySelector('[data-pdf]').onclick = () => window.print();
  root.querySelector('[data-pay]')?.addEventListener('click', async () => { if (await openPayment(inv, profile)) { toast('Đã ghi nhận thu tiền.'); renderInvoice(root, ctx); } });
  const reload = () => renderInvoice(root, ctx);
  const askReason = (title, fields = [], init = {}) => new Promise(res => {
    let done = false;
    const f = formModal(title, [...fields, { key: 'reason', label: 'Lý do (bắt buộc, ghi vào nhật ký)', required: true }], init, async v => { done = true; res(v); });
    const obs = new MutationObserver(() => { if (!document.body.contains(f)) { obs.disconnect(); if (!done) res(null); } });
    obs.observe(document.body, { childList: true });
  });
  const rounding = settings.roundingUnit ?? 1000;
  root.querySelector('[data-recalc]')?.addEventListener('click', async () => {
    const v = await askReason('Tính lại hóa đơn', [], { reason: 'Tính lại theo chỉ số/đơn giá mới' }); if (!v) return;
    try {
      const r = await refreshInvoice(inv.groupId, inv.contractId, inv.period, v.reason);
      if (!r) toast('Không tìm thấy dữ liệu hợp đồng của hóa đơn này.', 'err');
      else if (r.mode === 'adjust') toast(r.diff ? `Chênh lệch ${money(r.diff)} sẽ vào hóa đơn tháng sau.` : 'Không có chênh lệch.');
      else toast(r.diff ? `Đã tính lại, tổng thay đổi ${money(r.diff)}.` : 'Đã tính lại, tổng không đổi.');
      reload();
    } catch (e) { toast(e.message, 'err', 8000); }
  });
  root.querySelector('[data-manual]')?.addEventListener('click', async () => {
    const v = await askReason('Thêm / bớt khoản', [
      { key: 'label', label: 'Tên khoản (in trên hóa đơn)', required: true },
      { key: 'dir', label: 'Loại', type: 'select', required: true, options: [['add', 'Cộng thêm'], ['sub', 'Giảm bớt']] },
      { key: 'amount', label: 'Số tiền (đồng)', type: 'money', required: true }], { dir: 'add' });
    if (!v) return;
    if (!(v.amount > 0)) return toast('Số tiền phải lớn hơn 0.', 'err');
    const r = await addManualLine(inv, { label: v.label, amount: v.dir === 'sub' ? -v.amount : v.amount, reason: v.reason }, rounding);
    toast(r.mode === 'adjust' ? 'Đã ghi, khoản này sẽ vào hóa đơn tháng sau.' : 'Đã cập nhật hóa đơn.'); reload();
  });
  root.querySelectorAll('[data-rmman]').forEach(b => b.onclick = async () => {
    const v = await askReason('Bỏ khoản đã thêm'); if (!v) return;
    await removeManualLine(inv, Number(b.dataset.rmman), v.reason, rounding); toast('Đã bỏ khoản.'); reload();
  });
  root.querySelector('[data-cancel]')?.addEventListener('click', async () => {
    if (!await confirmBox(`Hủy hóa đơn ${inv.id}?`, 'Hóa đơn bị hủy không tính vào công nợ, doanh thu. Sau khi sửa số liệu, bấm Lập hóa đơn lại ở màn Hóa đơn.', 'Hủy hóa đơn')) return;
    const v = await askReason('Lý do hủy hóa đơn'); if (!v) return;
    try { await cancelInvoice(inv, v.reason); toast('Đã hủy hóa đơn.'); go('invoices:' + inv.period); } catch (e) { toast(e.message, 'err', 8000); }
  });
  root.querySelector('[data-debt]')?.addEventListener('click', async () => { if (await openDebtEdit(inv, settings.roundingUnit ?? 1000)) { toast('Đã sửa nợ kỳ trước.'); renderInvoice(root, ctx); } });
}

// ---- Vẽ ảnh PNG rộng 1080 px (FR-INV-03) ----
function wrapText(g, text, maxW) {
  const words = String(text).split(' '); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export async function renderPng(v) {
  const { inv, settings, group, bank } = v;
  const W = 1080, P = 56, F = 'Roboto, "Segoe UI", Arial, sans-serif';
  const qr = bank?.qrImage ? await loadImg(bank.qrImage) : null;
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const draw = (H, paint) => { c.width = W; c.height = H; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); return paint(); };
  const paint = () => {
    let y = 0;
    g.fillStyle = '#1B7380'; g.fillRect(0, 0, W, 150);
    g.fillStyle = '#fff'; g.font = `700 40px ${F}`; g.fillText(settings.houseName || group?.name || '', P, 64);
    g.font = `500 30px ${F}`; g.fillText(`${v.title} · ${inv.id}`, P, 112);
    y = 150 + 60; g.fillStyle = '#1d2b2f';
    g.font = `700 34px ${F}`; g.fillText(`Phòng ${inv.roomCode}${v.repName ? ' · ' + v.repName : ''}`, P, y);
    y += 46; g.font = `400 28px ${F}`; g.fillText(`Ngày lập ${dateVN(inv.billingDate)}`, P, y);
    g.font = `700 28px ${F}`; g.fillStyle = '#c0392b'; const due = `Hạn đóng ${dateVN(inv.dueDate)}`; g.fillText(due, W - P - g.measureText(due).width, y);
    if (inv.version > 1) { y += 40; g.fillStyle = '#8a5a00'; g.font = `700 26px ${F}`; g.fillText(`Bản điều chỉnh lần ${inv.version - 1}`, P, y); }
    y += 30; g.strokeStyle = '#e1e7e9'; g.lineWidth = 2;
    for (const l of v.lines) {
      y += 20; g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke(); y += 46;
      g.fillStyle = l.code === 'PREV_DEBT' ? '#c0392b' : '#1d2b2f'; g.font = `600 30px ${F}`;
      g.fillText(l.label, P, y);
      const amt = n(l.amount); g.fillText(amt, W - P - g.measureText(amt).width, y);
      if (sub(l)) { y += 36; g.fillStyle = '#5b6b70'; g.font = `400 25px ${F}`; g.fillText(sub(l), P, y); }
    }
    y += 24; g.fillStyle = '#eef6f7'; g.fillRect(P - 16, y, W - 2 * P + 32, 96); y += 62;
    g.fillStyle = '#155d68'; g.font = `800 36px ${F}`; g.fillText('TỔNG CẦN THANH TOÁN', P, y);
    const tot = money(inv.total); g.font = `800 44px ${F}`; g.fillText(tot, W - P - g.measureText(tot).width, y + 4);
    y += 80;
    const qx = P, qs = qr ? 300 : 0;
    if (qr) { g.drawImage(qr, qx, y, qs, qs); }
    let ty = y + 36; const tx = qr ? qx + qs + 36 : P, tw = W - P - tx;
    g.fillStyle = '#1d2b2f';
    const info = [bank ? [`${bank.bankName}`, '600 28px'] : null, bank ? [`STK: ${bank.accountNo}`, '800 34px'] : null, bank ? [bank.accountName, '600 28px'] : null,
      ['Nội dung CK:', '400 26px'], [v.transferNote, '800 32px'], settings.contactPhone ? [`Liên hệ: ${settings.contactPhone}`, '400 26px'] : null].filter(Boolean);
    for (const [t, f] of info) { g.font = `${f} ${F}`; for (const ln of wrapText(g, t, tw)) { g.fillText(ln, tx, ty); ty += 42; } }
    y = Math.max(y + qs, ty) + 20;
    if (settings.invoiceFooter) { g.fillStyle = '#5b6b70'; g.font = `italic 400 25px ${F}`; for (const ln of wrapText(g, settings.invoiceFooter, W - 2 * P)) { y += 36; g.fillText(ln, P, y); } }
    return y + 50;
  };
  const H = draw(3000, paint);
  draw(Math.ceil(H), paint);
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}
