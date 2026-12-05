// Công nợ — BR-09, D-07

/** Số dư cuối kỳ = số dư đầu kỳ + phát sinh kỳ − đã thu. Dương = nợ, âm = trả trước. */
export function closingBalance(opening, charges, paid) {
  return opening + charges - paid;
}

/** Dòng chuyển sang hóa đơn kế tiếp: PREV_DEBT (dương) hoặc PREPAID (âm); 0 → không có dòng. */
export function carryForwardLine(balance) {
  if (balance > 0) return { code: 'PREV_DEBT', label: 'Nợ kỳ trước', amount: balance };
  if (balance < 0) return { code: 'PREPAID', label: 'Trừ tiền trả trước', amount: balance };
  return null;
}
