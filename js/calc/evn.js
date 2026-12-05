// Đối chiếu tiền điện với hóa đơn EVN — BR-12, FR-EXP-03, Q-18
// Theo tháng tiêu thụ: tiền điện tháng M nằm trên hóa đơn lập đầu tháng M+1.

/**
 * @param {{period:string, billed:number, evn:number}[]} months các tháng của 1 nhóm nhà, cũ → mới
 * @param {number} window số tháng cộng dồn (mặc định 3)
 * @returns {{status:'ok'|'yellow'|'red', over:number, cumulativeOver:number}}
 *   over: số vượt của tháng mới nhất; cumulativeOver: số vượt cộng dồn `window` tháng gần nhất
 */
export function reconcileEvn(months, window = 3) {
  if (!months.length) return { status: 'ok', over: 0, cumulativeOver: 0 };
  const last = months[months.length - 1];
  const over = last.billed - last.evn;
  const cumulativeOver = months.slice(-window).reduce((s, m) => s + m.billed - m.evn, 0);
  const status = cumulativeOver > 0 ? 'red' : over > 0 ? 'yellow' : 'ok';
  return { status, over, cumulativeOver };
}
