// Dựng form nhập liệu từ mô tả trường, đọc và kiểm tra giá trị — NFR-11 (ô to, nhãn rõ).
import { esc, todayVN } from './format.js';

/**
 * Trường: { key, label, type, options?, required?, hint?, min?, max?, step?, today? (ngày mặc định = hôm nay) }
 * type: text | number | money | date | select | check | multi | textarea | tel
 * options (select/multi): [[value, label], ...]
 */
export function formHtml(fields, values = {}) {
  return fields.map(f => fieldHtml(f, values[f.key])).join('');
}

function fieldHtml(f, v) {
  const id = `f_${f.key}`;
  const req = f.required ? 'required' : '';
  const hint = f.hint ? `<small class="hint">${esc(f.hint)}</small>` : '';
  const label = `<span>${esc(f.label)}${f.required ? ' *' : ''}</span>`;
  switch (f.type) {
    case 'select':
      return `<label class="field">${label}<select id="${id}" ${req}>
        ${f.required ? '' : '<option value="">—</option>'}
        ${f.options.map(([k, t]) => `<option value="${esc(k)}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>${hint}</label>`;
    case 'check':
      return `<label class="check"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><span>${esc(f.label)}</span></label>${hint}`;
    case 'multi':
      return `<fieldset class="field"><legend>${esc(f.label)}</legend><div class="row">
        ${f.options.map(([k, t]) => `<label class="check"><input type="checkbox" name="${id}" value="${esc(k)}" ${(v || []).includes(k) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}
        </div>${hint}</fieldset>`;
    case 'textarea':
      return `<label class="field">${label}<textarea id="${id}" rows="3" ${req}>${esc(v ?? '')}</textarea>${hint}</label>`;
    case 'money':
      return `<label class="field">${label}<input id="${id}" inputmode="numeric" data-money value="${v == null || v === '' ? '' : Number(v).toLocaleString('vi-VN')}" ${req}>${hint}</label>`;
    case 'number':
      return `<label class="field">${label}<input id="${id}" type="number" inputmode="decimal" step="${f.step ?? 'any'}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} value="${esc(v ?? '')}" ${req}>${hint}</label>`;
    case 'date':
      return `<label class="field">${label}<input id="${id}" type="date" value="${esc(v ?? (f.today ? todayVN() : ''))}" ${req}>${hint}</label>`;
    default:
      return `<label class="field">${label}<input id="${id}" type="${f.type === 'tel' ? 'tel' : 'text'}" value="${esc(v ?? '')}" ${req}>${hint}</label>`;
  }
}

/** Gắn định dạng tiền 1.234.567 khi gõ. */
export function bindMoney(root) {
  root.querySelectorAll('input[data-money]').forEach(i => i.addEventListener('input', () => {
    const n = i.value.replace(/\D/g, '');
    i.value = n ? Number(n).toLocaleString('vi-VN') : '';
  }));
}

/** Đọc giá trị form. Thiếu trường bắt buộc → ném lỗi có tên trường. */
export function readForm(root, fields) {
  const out = {};
  for (const f of fields) {
    const el = root.querySelector(`#f_${f.key}`);
    let v;
    switch (f.type) {
      case 'check': v = !!el.checked; break;
      case 'multi': v = [...root.querySelectorAll(`input[name="f_${f.key}"]:checked`)].map(x => x.value); break;
      case 'money': v = el.value.replace(/\D/g, ''); v = v === '' ? null : Number(v); break;
      case 'number': v = el.value === '' ? null : Number(el.value); break;
      default: v = el.value.trim(); if (v === '') v = null;
    }
    const empty = v == null || (Array.isArray(v) && !v.length);
    if (f.required && empty) throw new Error(`Chưa nhập "${f.label}".`);
    if (f.type === 'number' && v != null && ((f.min != null && v < f.min) || (f.max != null && v > f.max)))
      throw new Error(`"${f.label}" phải từ ${f.min ?? '…'} đến ${f.max ?? '…'}.`);
    out[f.key] = v;
  }
  return out;
}

/** Mở form trong hộp thoại. onSave(values) trả Promise; lỗi → hiện ngay trong hộp. */
export function formModal(title, fields, values, onSave, { extraHtml = '', okLabel = 'Lưu' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<form class="modal wide" role="dialog" aria-modal="true" novalidate>
    <h2>${esc(title)}</h2>${formHtml(fields, values)}${extraHtml}
    <p class="form-err" role="alert"></p>
    <div class="row"><button type="button" class="btn secondary" data-cancel>Hủy</button><button class="btn primary" type="submit">${esc(okLabel)}</button></div></form>`;
  const form = wrap.firstElementChild;
  bindMoney(form);
  wrap.querySelector('[data-cancel]').onclick = () => wrap.remove();
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const errEl = form.querySelector('.form-err');
    errEl.textContent = '';
    const btn = form.querySelector('[type=submit]');
    try {
      const v = readForm(form, fields);
      btn.disabled = true;
      await onSave(v, form);
      wrap.remove();
    } catch (e) { errEl.textContent = e?.code === 'permission-denied' ? 'Bạn không có quyền thực hiện thao tác này.' : e.message; btn.disabled = false; }
  });
  document.body.appendChild(wrap);
  return form;
}
