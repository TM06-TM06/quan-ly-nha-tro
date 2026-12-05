// Định dạng tiền, ngày theo NFR-10: 1.234.567 đ · dd/mm/yyyy · Asia/Ho_Chi_Minh.

export const money = n => (n == null || isNaN(n)) ? '' : `${Math.round(n).toLocaleString('vi-VN')} đ`;

/** 'YYYY-MM-DD' → 'dd/mm/yyyy'. */
export function dateVN(s) {
  if (!s) return '';
  const [y, m, d] = String(s).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** 'dd/mm/yyyy' → 'YYYY-MM-DD' (null nếu sai). */
export function parseDateVN(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s).trim());
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** Ngày hôm nay theo giờ Việt Nam, dạng 'YYYY-MM-DD'. */
export function todayVN() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
}

/** Thoát ký tự HTML để chèn dữ liệu người dùng an toàn. */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
