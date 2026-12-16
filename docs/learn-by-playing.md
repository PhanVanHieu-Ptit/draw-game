# Onboarding: học qua chơi

Người chơi mới vào màn 1 sẽ gặp ngay một u linh mang nét ngang. Không có hộp thoại phải đọc hoặc nút “đã hiểu” để mở khóa thao tác. Một câu nhắc, tiến trình và hai nút **Gợi ý / Bỏ qua** nằm dưới vùng vẽ.

| Bài | Hành động | Kết quả cần tự thực hiện |
| --- | --- | --- |
| 1 | Vẽ — | Đánh u linh đầu tiên |
| 2 | Vẽ nét dọc | Đánh u linh mang ký hiệu mới |
| 3 | Vẽ — → nét dọc → — | Gỡ ba ấn ký liên tiếp, nối combo |
| 4–5 | Vẽ ∧ rồi ∨ trong hai thử thách riêng | Phân biệt hướng bẻ góc |
| 6 | Vẽ sét | Đánh hai u linh cùng ký hiệu bằng một nét |
| 7 | Momo thiếu một tim; vẽ trái tim | Nhìn thấy máu được hồi |
| 8 | Có u linh đang tiến lại; vẽ vòng tròn | Đóng băng đám đông |
| 9 | Bị vây; vẽ xoắn ốc | Đẩy lùi u linh, tạo khoảng trống |

Nét vẽ đi qua bộ nhận diện đang dùng trong game; đích đánh dùng hàng đợi ấn ký thật của `Enemy`. Sân tập xử lý kết quả riêng để không cộng điểm, thành tích, thống kê chiến đấu, hoặc áp dụng hồi chiêu từ lượt chơi thật. Kết thúc hoặc bỏ qua sẽ bắt đầu màn 1 mới với đầy máu và combo bằng 0. Endless, Boss Rush và các màn được chọn từ màn 2 trở đi không tự mở tutorial.

## Gợi ý thích ứng

Theo dõi riêng từng ký hiệu: số lần thử, số lần thành công, chuỗi thất bại, thời gian phản hồi trung bình. Không yêu cầu độ chính xác cao hơn bộ nhận diện của game và không tự hoàn thành bài khi người chơi chờ lâu.

| Mức | Khi nào tăng hỗ trợ | Cách hỗ trợ |
| --- | --- | --- |
| 0 | Chưa gặp khó hoặc vừa vẽ đúng | Một mục tiêu hành động ngắn |
| 1 | Sai một lần, hoặc ngừng thao tác đủ lâu | Nhắc sửa nét quá ngắn, góc/vòng chưa rõ, hoặc chỉ ra ký hiệu vừa nhầm |
| 2 | Sai hai lần liên tiếp, hoặc chờ gấp đôi | Thêm nét mẫu và điểm di chuyển chỉ hướng |
| 3 | Sai bốn lần liên tiếp, hoặc chờ gấp ba | Giữ nét mẫu, giảm tốc u linh còn 25% |

Ngưỡng chờ là hai lần thời gian phản hồi trung bình của ký hiệu đó, giới hạn 8–18 giây. Một nét đúng xóa chuỗi thất bại và gợi ý chủ động của nét đó. Người chơi có thể bấm **Gợi ý** để tăng hỗ trợ ngay. Hiệu ứng chuyển động của nét mẫu tôn trọng cài đặt giảm hiệu ứng.

Combo cho phép 8 giây giữa hai nét; tăng lên 14 giây nếu ký hiệu hiện tại từng có ít nhất hai lần thử chưa đúng. Vẽ sai không xóa combo. Hết nhịp chỉ làm lại bài combo, không mất tim, điểm hay các bài đã qua. Vùng bảo vệ giữ u linh ngoài Momo; phép hỗ trợ không hết hạn trong khi học. Pause và đếm ngược tiếp tục không chạy đồng hồ bài học.

## Lưu và chơi lại

`ProgressStore.data.tutorial` được lưu sau từng lần thử và mỗi bài hoàn thành trong khóa progress hiện có. Trạng thái phân biệt `new`, `in_progress`, `skipped`, `completed`; `step` là số bài đã hoàn thành. Thoát hoặc tải lại trang sẽ giữ checkpoint của bài, không giữ nửa chuỗi combo. Hồ sơ từng ký hiệu cũng được khôi phục để tiếp tục hỗ trợ phù hợp.

Menu có **Tiếp tục học** và **Học lại từ đầu**. Học lại vẫn giữ checkpoint xa nhất và trạng thái hoàn thành cũ; bỏ qua một lần học lại không xóa kết quả đã học. Khóa tutorial cũ chỉ được xem là đã qua hai nét cơ bản, không phải hoàn thành cả chín bài; người chơi cũ có thể chủ động tiếp tục ở bài combo. Khi localStorage bị chặn hoặc đầy, tiến trình vẫn hoạt động trong phiên hiện tại.

## Xác minh

- `npm run test:tutorial`: nhận diện nét, checkpoint/reload, nhầm ký hiệu, gợi ý theo thời gian và thất bại, thử lại combo, hiệu ứng hỗ trợ, dữ liệu hỏng, migration và storage bị chặn.
- `npm test`: toàn bộ các suite Node đang hoạt động trong manifest.
- `npm run test:tutorial:browser`: vẽ bằng chuột/cảm ứng qua bộ nhận diện trên Chrome headless; thử 320×568, 390×844, 568×320, 1440×900; ảnh và kết quả tại `test-results/tutorial/`.
- `npm run test:gameplay-first:browser`: bắt đầu, pause, cẩm nang tùy chọn, bỏ qua và tiếp tục trận.
- `npm run build`: cập nhật các bản HTML đóng gói, gồm bản standalone.

Kiểm thử trình duyệt dùng mô phỏng thiết bị; chưa thay thế thử nghiệm người dùng trên điện thoại thật hoặc đo tỷ lệ hoàn thành onboarding.
