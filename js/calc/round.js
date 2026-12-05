// Làm tròn dùng chung cho mọi công thức — BR-13
// Hàm thuần: không gọi Firestore, không đọc giờ hệ thống.

/** Làm tròn đến đồng (nửa trở lên làm tròn ra xa số 0). */
export function roundVnd(x) {
  return Math.sign(x) * Math.round(Math.abs(x) + 1e-9);
}

/** Làm tròn đến bội của `unit` (mặc định 1.000đ), từ nửa đơn vị làm tròn lên — BR-13, Q-04. */
export function roundTo(x, unit = 1000) {
  return Math.sign(x) * Math.round(Math.abs(x) / unit + 1e-9) * unit;
}
