// Tất toán — BR-08, FR-CON-05 (mặc định thu trước, Q-01)

/**
 * Số tiền hoàn trả khách (âm = khách phải đóng thêm).
 * Thu trước: cọc − nợ cũ − điện nước kỳ cuối − khấu trừ + tiền nhà đã thu cho ngày chưa ở.
 * Thu sau:   cọc − nợ cũ − điện nước kỳ cuối − khấu trừ − tiền nhà lẻ ngày đã ở.
 * Không tự trừ cọc khi trả phòng sớm; muốn phạt thì nhập vào khấu trừ (Q-20).
 */
export function settlementRefund({ mode = 'prepaid', deposit, oldDebt = 0, utilities = 0, deductions = 0, rentRefund = 0, proratedRent = 0 }) {
  const base = deposit - oldDebt - utilities - deductions;
  return mode === 'prepaid' ? base + rentRefund : base - proratedRent;
}

/** Cần Admin duyệt khi người làm là User và số hoàn trả khác tiền cọc — Q-08, Q-25. */
export function needsApproval({ role, refund, deposit, settlementNeedsApproval = true }) {
  return settlementNeedsApproval && role !== 'admin' && refund !== deposit;
}
