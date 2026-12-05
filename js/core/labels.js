// Nhãn tiếng Việt cho các giá trị mã hóa — sheet 08, sheet 18.
export const ELECTRIC_METHODS = { fixed: 'Giá cố định/kWh', tiered: 'Bậc thang theo số người', evnAverage: 'Bình quân hóa đơn EVN' };
export const ROOM_STATUS = { vacant: 'Trống', reserved: 'Đã cọc', occupied: 'Đang thuê', leaving: 'Sắp trống', repair: 'Đang sửa' };
export const ROOM_STATUS_CLASS = { vacant: 'grey', reserved: 'blue', occupied: 'green', leaving: 'yellow', repair: 'red' };
export const WATER_SOURCES = { tap: 'Nước máy', well: 'Nước giếng' };
export const PRICE_ITEMS = { electric_fixed: 'Điện (giá cố định)', tap: 'Nước máy', well: 'Nước giếng', trash: 'Rác', internet: 'Internet' };
export const PRICE_METHODS = { per_unit: 'Theo đơn vị (kWh/m³)', per_room: 'Theo phòng', per_person: 'Theo người' };
export const RENT_MODES = { prepaid: 'Thu trước (đầu tháng)', postpaid: 'Thu sau' };
export const opts = obj => Object.entries(obj);
