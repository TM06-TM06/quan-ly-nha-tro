// Chỉ số đồng hồ — BR-01, BR-02, BR-10, BR-11
// Áp dụng riêng cho từng loại đồng hồ: electric | tap | well (FR-MTR-08).

/**
 * Lượng dùng — BR-02.
 * Thay đồng hồ: (số cuối đồng hồ cũ − số cũ) + (số mới − số đầu đồng hồ mới).
 */
export function usage(prev, curr, replacement = null) {
  if (replacement) {
    const { oldMeterFinal, newMeterStart } = replacement;
    return (oldMeterFinal - prev) + (curr - newMeterStart);
  }
  return Math.max(0, curr - prev);
}

/**
 * Kiểm tra chỉ số — BR-10, FR-MTR-02.
 * @param {object} p
 * @param {number} p.prev số cũ
 * @param {number} p.curr số mới
 * @param {number[]} p.history lượng dùng các kỳ trước (mới nhất ở cuối)
 * @param {number} p.factor ngưỡng Q-14 (mặc định 2)
 * @param {boolean} p.occupied phòng có người ở
 * @param {boolean} p.replaced đang thay đồng hồ
 * @returns {{status:'block'|'confirm'|'remind'|'ok', message:string, usage:number}}
 */
export function checkReading({ prev, curr, history = [], factor = 2, occupied = true, replaced = false }) {
  if (!replaced && curr < prev) {
    return { status: 'block', message: 'Số mới nhỏ hơn số cũ. Nếu vừa thay đồng hồ, chọn "Thay đồng hồ".', usage: curr - prev };
  }
  const u = curr - prev;
  const last3 = history.slice(-3);
  if (last3.length >= 1) {
    const avg = last3.reduce((a, b) => a + b, 0) / last3.length;
    if (avg > 0 && u > factor * avg) {
      const times = Math.round((u / avg) * 10) / 10;
      return { status: 'confirm', message: `Tăng gấp ${times} lần trung bình. Bạn chắc chắn số này đúng?`, usage: u };
    }
  }
  if (u === 0 && occupied) {
    return { status: 'remind', message: 'Lượng dùng bằng 0 trong khi phòng có người ở.', usage: u };
  }
  return { status: 'ok', message: 'Hợp lệ', usage: u };
}

/**
 * Chênh lệch khi sửa chỉ số sau khi đã thu / khóa sổ — BR-11.
 * Trả về số tiền dòng 'Điều chỉnh kỳ trước' ở hóa đơn kế tiếp (+ thu thêm, − trả lại).
 */
export function adjustmentAmount(oldAmount, newAmount) {
  return newAmount - oldAmount;
}
