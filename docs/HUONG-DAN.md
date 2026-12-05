# Hướng dẫn sử dụng — Quản Lý Nhà Trọ (bản 1.9.0)

## Cài app lên máy
- **iPhone / iPad:** mở link app bằng **Safari** → nút **Chia sẻ** → **Thêm vào MH chính**.
- **Android:** mở bằng **Chrome** → menu **⋮** → **Cài đặt ứng dụng**.
- **Windows:** mở bằng **Edge/Chrome** → biểu tượng **Cài đặt app** trên thanh địa chỉ.

## Đăng nhập
- Lần đầu trên mỗi máy: nhập **tên đăng nhập** (Admin nhập **email**) và **PIN 6 số**.
- Các lần sau: chạm vào **tên của bạn** rồi nhập PIN.
- Sai PIN 5 lần: máy tạm khóa 5 phút.
- **Quên PIN:** Admin bấm **Quên PIN?** → mở email để đặt PIN mới. User: nhờ Admin tạo tài khoản mới.

## Đổi PIN, cỡ chữ
Vào **Cài đặt** → **Đổi PIN** (nhập PIN cũ, PIN mới 2 lần) hoặc chọn **Cỡ chữ** Bình thường / Lớn / Rất lớn.

## Admin: quản lý người dùng
**Cài đặt → Quản lý người dùng**: thêm người, đổi vai trò, **Khóa** (người đó không xem được dữ liệu nữa) hoặc **Mở khóa**.

## Thiết lập ban đầu (Admin, làm theo thứ tự)
1. **Cài đặt → Ngân hàng & mã QR**: thêm tài khoản nhận tiền.
2. **Cài đặt → Nhóm nhà**: thêm nhóm (vd mã CH, tên Cộng Hòa), chọn cách tính điện và tài khoản ngân hàng.
3. **Cài đặt → Loại phòng & giá thuê**: thêm loại phòng kèm giá thuê và ngày áp dụng. Phòng nào giá riêng thì tạo loại riêng.
4. **Phòng → Thêm nhanh nhiều phòng**: gõ `MT, P1-P8` để tạo 9 phòng một lần, sau đó chạm từng phòng để sửa nguồn nước, diện tích.
5. **Cài đặt → Đơn giá điện, nước, rác, internet**: nhập đơn giá nước máy, nước giếng, rác, internet (và điện nếu tính giá cố định).
6. **Cài đặt → Biểu giá điện bậc thang & VAT**: bấm **Cài sẵn biểu giá EVN** (VAT 8% từ 01/11/2026, 10% từ 01/01/2027).
7. **Cài đặt → Thông tin chung & hóa đơn**: tên nhà, số điện thoại, hạn đóng tiền… rồi bấm **Lưu**.

**Đổi giá sau này:** không sửa giá cũ, mà thêm giá mới với ngày bắt đầu áp dụng. Hóa đơn các tháng trước giữ nguyên.
User được sửa nhóm nhà và phòng; chỉ Admin sửa giá, ngân hàng và thông tin chung.

## Nhận khách mới
1. **Khách thuê → Khách mới vào phòng** (hoặc chạm phòng trống → **Khách mới**).
2. Bước 1 chọn phòng. Bước 2 bấm **Quét CCCD** cho từng người: đưa mã QR góc trên mặt trước CCCD vào khung. Trên máy tính, bấm **Chọn ảnh có mã QR**. App điền sẵn, bạn **kiểm tra lại** rồi bấm Lưu. Trẻ em dùng giấy khai sinh: bấm **Thêm người (nhập tay)**, chọn loại giấy tờ "Giấy khai sinh".
3. Chọn người đại diện (mặc định người lớn tuổi nhất).
4. Bước 3 nhập ngày vào, giá thuê, tiền cọc. Bước 4 nhập chỉ số điện, nước đầu. Bấm **Hoàn tất**.

**Nhập sẵn từ file Excel (khách đang ở):** Khách thuê → **Nhập từ file Excel** → chọn nhóm nhà → để ngày "Bắt đầu tính tiền trong app" là ngày 1 tháng trước → chọn file. Xem trước, đánh dấu ô khách đã đồng ý, bấm **Nhập và xếp vào phòng**. App tạo hồ sơ, tạo hợp đồng cho phòng chưa có, xếp người và chọn đại diện (cột Vai trò, không có thì người lớn tuổi nhất). Giá thuê, cọc, chỉ số đầu lấy từ sheet Phong nếu có; ô trống thì mở phòng → **✏️ Sửa hợp đồng** để bổ sung. Người đã có hồ sơ (trùng số CCCD hoặc trùng tên + ngày sinh) không bị tạo lại.

Thêm/xóa người trên mọi phòng (trống hay đang thuê): mở phòng → **＋ Thêm người** (quét CCCD / nhập mới) hoặc **＋ Chọn người đã có hồ sơ**. Phòng chưa có hợp đồng thì app tự tạo. Người dọn đi: **Xóa khỏi phòng** → "Đã dọn đi" và chọn ngày; thêm sai người: chọn "Thêm nhầm". Đổi đại diện: **Làm đại diện**.

Ghi số tháng đầu cho phòng chưa có chỉ số đầu: ô **Cũ** hiện thành ô nhập, gõ số chốt tháng trước rồi số mới; app lưu luôn số cũ vào hợp đồng.

## Ghi số và lập hóa đơn mỗi tháng
1. Vào **Ghi số**, chọn ngày **ghi đến**. Mỗi phòng nhập số mới điện, nước máy, nước giếng (số cũ tự điền). Bấm **Lưu lần ghi** (hoặc Enter). Lần ghi kết thúc trong tháng nào thì vào hóa đơn tháng sau: muốn lập hóa đơn tháng 12 thì cần lần ghi đến 1 ngày trong tháng 11 (vd 30/11).
2. Ghi đủ thì bấm **Sang lập hóa đơn** → **Lập hóa đơn**. Phòng chưa ghi đủ số sẽ không được lập và được liệt kê ra.
3. Mở từng hóa đơn → **Gửi (Zalo…)** để gửi ảnh hóa đơn, hoặc **Lưu ảnh**, **PDF / In**.
4. Ghi sai số: Ghi số → **📜 Lịch sử ghi số** của phòng → **Sửa**, nhập lý do. Hóa đơn chưa thu tiền được tính lại; đã thu thì phần chênh lệch sang hóa đơn tháng sau.

Tháng khách mới vào: hóa đơn chỉ có tiền nhà từ ngày vào đến hết tháng; điện nước tính từ tháng sau.

## Thu tiền
Mở hóa đơn → **Thu tiền**, nhập số tiền khách đưa (thu nhiều lần được). Còn thiếu thì tự thành **Nợ kỳ trước** ở hóa đơn tháng sau; đưa dư thì thành **Trừ tiền trả trước**. Mục **Thu tiền** (trang chủ) liệt kê các phòng còn nợ.

## Trả phòng
Mở phòng → **Trả phòng / tất toán**: chọn ngày trả, nhập số cuối điện, nước, khấu trừ (nếu có, ghi lý do). App tính số tiền hoàn trả: cọc + tiền nhà những ngày chưa ở − điện nước cuối − nợ cũ − khấu trừ. User tất toán mà hoàn trả khác tiền cọc thì Admin phải duyệt.

## Chi phí, báo cáo
- **Chi phí → Thêm chi phí**. Hóa đơn điện tổng EVN: chọn loại "Điện tổng EVN", nhập tháng tiêu thụ (vd 2026-11) và số kWh để app đối chiếu.
- **Báo cáo**: chọn tháng và nhóm nhà; xem doanh thu, thực thu, chi phí, lợi nhuận năm, đối chiếu điện EVN, tiền cọc đang giữ. Bấm **Xuất Excel** hoặc **PDF / In**.

## Admin: sao lưu, khóa sổ
- **Cài đặt → Sao lưu & khôi phục**: xuất Excel hoặc JSON mỗi tuần, cất ở nơi riêng (file có dữ liệu cá nhân khách).
- **Cài đặt → Nhật ký sửa đổi & khóa sổ**: xem ai sửa gì; khóa sổ tháng đã chốt xong. Mở khóa cần nhập PIN và lý do.

## Bản mới
Khi thấy thanh vàng **"Có bản cập nhật — chạm để tải lại"**, chạm vào để dùng bản mới.

## Ghi số theo khoảng ngày (bản 1.9.0)

- Ghi lúc nào cũng được, nhiều lần trong tháng. Mỗi lần ghi tính **từ ngày sau lần ghi trước đến ngày bạn chọn**. Ví dụ đã ghi 01/12 – 05/12 thì lần sau chỉ ghi được đến ngày 06/12 trở đi.
- Không ghi trùng ngày. Muốn gộp thành 01/12 – 31/12 thì mở **📜 Lịch sử ghi số** → **Sửa** lần ghi đó: đổi "Đến ngày" và số mới (lần ghi sau, nếu có, tự bắt đầu từ ngày kế tiếp và lấy số cũ mới).
- **Xóa** được lần ghi gần nhất của mỗi đồng hồ (ghi lý do, vẫn còn trong nhật ký).
- Hóa đơn tháng M cộng tất cả lần ghi kết thúc trong tháng M−1 (thu trước: tiền nhà tháng này, điện nước tháng trước). Mỗi thẻ phòng ghi rõ lần ghi sẽ vào hóa đơn tháng nào.
- Sửa số hoặc ngày: hóa đơn liên quan tự tính lại; hóa đơn đã thu tiền, đã khóa sổ hoặc đã có hóa đơn tháng sau thì giữ nguyên, chênh lệch vào hóa đơn tháng sau.

## Hoàn tác / điều chỉnh hóa đơn

Mở hóa đơn → khung **Điều chỉnh / hoàn tác**:
- **🔄 Tính lại theo số liệu mới**: sau khi sửa giá, số người, chỉ số.
- **➕ Thêm / bớt khoản**: cộng thêm hoặc giảm bớt một khoản có tên và lý do.
- **↩️ Hủy hóa đơn**: chỉ khi chưa thu tiền, chưa khóa sổ, chưa có hóa đơn tháng sau. Sau đó vào màn Hóa đơn bấm Lập lại.
Mọi thao tác ghi vào Nhật ký sửa đổi.

