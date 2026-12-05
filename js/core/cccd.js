// Đọc nội dung QR trên CCCD/Căn cước — FR-TEN-02, D-08.
// Định dạng: số CCCD|số CMND cũ|họ tên|ngày sinh ddmmyyyy|giới tính|nơi thường trú|ngày cấp ddmmyyyy
// (có thể thêm trường phía sau; thiếu trường thì để trống).

const ddmmyyyy = s => {
  const m = /^(\d{2})(\d{2})(\d{4})$/.exec(String(s || '').trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

/** Trả về các trường đã tách, hoặc null nếu không phải QR CCCD. */
export function parseCccdQr(text) {
  const parts = String(text || '').trim().split('|');
  if (parts.length < 6 || !/^\d{12}$/.test(parts[0].trim())) return null;
  const g = (parts[4] || '').trim().normalize('NFC').toLowerCase();
  return {
    idNumber: parts[0].trim(),
    oldId: (parts[1] || '').trim() || null,
    fullName: (parts[2] || '').trim().replace(/\s+/g, ' '),
    dob: ddmmyyyy(parts[3]),
    gender: g.startsWith('nữ') ? 'female' : g.startsWith('nam') ? 'male' : null,
    address: (parts[5] || '').trim() || null,
    idIssueDate: ddmmyyyy(parts[6]),
  };
}

/** Kiểm tra số giấy tờ theo FR-TEN-01, CR-016. Trả câu lỗi hoặc null. */
export function idNumberProblem({ docType, idNumber, dob }, today) {
  if (idNumber && !/^\d{12}$/.test(idNumber)) return 'Số CCCD/định danh phải đúng 12 chữ số.';
  if (!idNumber) {
    if (docType === 'cccd') return 'Chưa nhập số CCCD.';
    if (dob && ageOn(dob, today) >= 14) return 'Người từ 14 tuổi phải có số CCCD/định danh.';
  }
  return null;
}

/** Tuổi tròn tại ngày 'YYYY-MM-DD'. */
export function ageOn(dob, day) {
  const [y, m, d] = dob.split('-').map(Number);
  const [Y, M, D] = day.split('-').map(Number);
  return Y - y - ((M < m || (M === m && D < d)) ? 1 : 0);
}
