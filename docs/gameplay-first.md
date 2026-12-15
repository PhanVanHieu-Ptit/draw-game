# Arcane Paws — Gameplay First

Giữ bảng màu tím, nét viền, bóng đổ, Momo, u linh và bối cảnh hiện tại. Thay đổi tập trung vào lượng thông tin, thứ tự ưu tiên và thời điểm xuất hiện.

| Thành phần hiện tại | Thay đổi đã triển khai | Mục đích |
| --- | --- | --- |
| Chơi cốt truyện → hoạt cảnh → vào màn | **Chơi ngay** vào thẳng màn đã chọn; hoạt cảnh vẫn có trong Khám phá học viện | Bắt đầu bằng một lần chạm |
| Chọn màn, độ khó và nhiều tính năng cùng hiển thị | Thu gọn trong **Chọn màn & độ khó**, **Khám phá học viện** và **Xem nhanh 8 ấn ký** | Người mới dùng cấu hình sẵn; người có kinh nghiệm mở phần cần dùng |
| HUD có tên màn, tên tiếng Anh, độ khó, thời gian, đồng hành, buff và nhiều nút | Khi chơi chỉ giữ máu, điểm, combo đang có, tiến độ mục tiêu, phép theo tình huống và nút pause | Dành sự chú ý cho vẽ phép và u linh |
| Combo chờ vẫn chiếm chỗ | Chỉ hiện combo khi có chuỗi; giữ thanh thời gian và hệ số điểm | Phản hồi đủ rõ mà không thêm chữ |
| Gợi ý mục tiêu lặp lại liên tục | Chỉ thêm cảnh báo **! SẮP ĐÁNH + hướng + ấn ký** khi nguy cơ va chạm gần | Làm nổi bật hành động cần thực hiện ngay |
| Thông tin phép luôn có thể chiếm HUD | Gợi ý hồi máu, băng và gió chỉ xuất hiện khi có mục tiêu nhìn thấy, đúng ấn ký đầu và phép sẵn sàng; hồi máu chỉ hiện khi thiếu máu | Gợi ý có thể hành động ngay |
| Toàn bộ hồi chiêu | Chỉ hiện các phép đang hồi; tự ẩn khi sẵn sàng | Giảm thông tin thường trực |
| Hướng dẫn đầu trận là bảng nhiều nội dung | Dạy nét ngang rồi nét dọc bằng một câu ở chân màn hình; có nút bỏ qua; nét mẫu nằm dưới lớp u linh | Học bằng thao tác, không che ấn ký |
| Pause có độ khó và tùy chọn cạnh hành động chính | Ưu tiên **Tiếp tục / Chơi lại / Về menu**; hướng dẫn, âm thanh, buff và đồng hành nằm trong phần mở rộng | Dễ nhận ra bước tiếp theo |
| Game over có nhiều hành động và tổng kết dài | Ưu tiên điểm và **Chơi lại / Về menu**; tổng kết chi tiết và chia sẻ mở theo yêu cầu | Thử lại bằng một lần chạm |

## Quy tắc hiển thị

- Gameplay có tương phản cao ở hình dáng và ấn ký; HUD dùng nền tím tối và viền nhẹ.
- Máu thể hiện bằng tim và số; combo bằng hệ số và thanh giảm dần; nguy hiểm bằng dấu `!`, hướng và ký hiệu. Trạng thái không phụ thuộc riêng vào màu.
- Thông báo ngắn nằm cùng dải mục tiêu, ngoài canvas. Cảnh báo khẩn cấp được ưu tiên; thoại và toast trang trí không xuất hiện trong trận đấu.
- Kết quả thi triển và gợi ý sửa nét dùng cùng một vị trí ở chân màn hình. Gợi ý sửa nét thay thông tin kết quả dài; không chồng thành nhiều thông báo.
- Sổ hướng dẫn đầy đủ chỉ mở khi người chơi chọn trong pause. Trận đấu giữ nguyên trạng thái tạm dừng; Escape đóng hướng dẫn và trả focus về nút mở.
- Khởi tạo lượt mới không đánh dấu hướng dẫn đã hoàn thành. Chỉ hoàn thành hai nét hoặc chủ động bỏ qua mới lưu lựa chọn này.
- Các dải HUD được đo để dành khoảng trống ngoài canvas; hỗ trợ vùng an toàn, màn hình ngang, bàn phím và bảng ấn ký thay thế.

## Kiểm chứng

- `npm run build`: xuất lại bản standalone và bản trong `dist/`.
- `npm test`: 47/47 bộ test hiện hành đạt; 3 bộ cũ vẫn được quarantine theo manifest sẵn có.
- `npm run test:feedback:browser -- --out test-results/gameplay-first`: kiểm tra nhiều kích thước màn hình, vùng an toàn, trùm, combo, hồi chiêu, pause và trợ năng.
- `npm run test:gameplay-first:browser`: kiểm tra thao tác thật qua Chrome cho đường vào chơi, hướng dẫn lần đầu, pause, Escape, bỏ qua, phép hỗ trợ, game over và chọn màn.
- Ảnh và báo cáo được tạo trong `test-results/gameplay-first/`. Đây là kiểm tra Chrome mô phỏng viewport; chưa kiểm thử trên thiết bị vật lý.
