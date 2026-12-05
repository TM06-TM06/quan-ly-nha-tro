// Quyền theo vai trò — sheet 05 (v1.4), D-19. Chỉ dùng để ẩn/hiện nút;
// máy chủ luôn kiểm tra lại bằng firestore.rules (FR-AUTH-02).

const ALL = ['admin', 'user', 'viewer'];
const STAFF = ['admin', 'user'];
const ADMIN = ['admin'];

export const PERMS = {
  'groups.edit': STAFF,          // FR-CFG-01/03 nhóm nhà, phòng
  'prices.edit': ADMIN,          // FR-CFG-02, 04, 05, 06 đơn giá, biểu giá
  'bank.edit': ADMIN,            // FR-CFG-07
  'settings.edit': ADMIN,        // FR-CFG-08
  'users.manage': ADMIN,         // FR-AUTH-03
  'tenants.view': STAFF,         // FR-TEN (Chủ nhà không xem dữ liệu cá nhân)
  'tenants.edit': STAFF,
  'tenants.export': ADMIN,       // RPT-11, RPT-12 xuất file dữ liệu khách
  'contracts.edit': STAFF,       // FR-CON-01
  'settlement.approve': ADMIN,   // Q-08, Q-25
  'meters.edit': STAFF,          // FR-MTR
  'invoices.view': ALL,
  'invoices.edit': STAFF,
  'payments.edit': STAFF,
  'expenses.edit': STAFF,
  'reports.basic': ALL,          // RPT-01…06
  'reports.advanced': ALL,       // RPT-07…10
  'reports.export': ALL,         // xuất báo cáo không có dữ liệu khách (FR-RPT-01)
  'audit.view': ALL,             // FR-SYS-02
  'period.lock': STAFF,          // FR-SYS-03
  'backup.manage': ADMIN,        // FR-SYS-04
  'pin.changeOwn': ALL,          // FR-AUTH-06
};

export const can = (profile, perm) => !!profile && (PERMS[perm] || []).includes(profile.role);
