# Arcane Paws: responsive gameplay, 14/12/2026

## Bố cục đã triển khai

| Không gian sử dụng | Bố cục | Vùng điều khiển |
| --- | --- | --- |
| Mobile dọc, 320–430px | HUD gọn: HP, bảo vệ, điểm/combo, chương, hướng dẫn và tạm dừng. Thanh nguy hiểm/trùm nằm riêng trên canvas. | Phản hồi phép dưới canvas; bật nhập thay thế sẽ có bảng ấn ký 4 × 2. |
| Mobile ngang, chiều cao thấp | Cùng HUD gọn; dành tối đa chiều cao cho vùng vẽ. | Bảng ấn ký chuyển sang cạnh phải thành 2 × 4 khi vùng an toàn đủ 460px ngang và 260px cao; vùng thấp hơn dùng hàng nút phía dưới. |
| Tablet, 768–1024px | Thêm đồng hồ, độ khó và điều khiển âm thanh khi có đủ chỗ. Tablet ngang rộng có thể dùng HUD đầy đủ. | Bảng ấn ký 8 nút trên một hàng; các vùng chạm tối thiểu 44 × 44 CSS px. |
| Desktop, 1280–1920px | HP, điểm, đồng hành/nâng cấp và điều khiển cùng một hàng. Thông báo chia sẻ hàng với thanh nguy hiểm. | Canvas mở rộng trong khung tối đa 1600px; bảng ấn ký nằm dưới canvas. Cửa sổ desktop thấp tự chuyển sang HUD gọn. |

Các nhóm trên mô tả cách bố trí thường gặp. `GameplayLayout` quyết định theo chiều rộng, chiều cao sau safe area, nhu cầu nội dung và lựa chọn HUD gọn của người chơi. `ResizeObserver` đo HUD, thanh chiến đấu và footer để cấp không gian còn lại cho arena. Bật hồi chiêu hoặc nhập thay thế cũng làm bố cục cập nhật. Thông tin đồng hành dùng chung hàng trên desktop; thông báo có đủ chiều cao cho nút đóng 44px.

## Canvas, thao tác và xoay màn hình

- Dùng `100dvh`, `viewport-fit=cover` và bốn safe-area inset hiện có để tránh notch, home indicator và thanh trình duyệt. Observer theo dõi cả arena nên thay đổi safe area cũng cập nhật ngân sách bố cục.
- Canvas khớp vùng chơi thực tế. Camera dùng cùng một hệ số cho X và Y, từ 0.72 đến 1 theo kích thước arena. Tỷ lệ thế giới khớp tỷ lệ vùng vẽ; không ép mọi thiết bị về 16:9. Sprite, hitbox và ký hiệu giữ nguyên tỷ lệ.
- DPR chỉ đổi mật độ backing buffer, tiếp tục tuân theo giới hạn chất lượng để tránh tăng chi phí GPU trên điện thoại. Tọa độ client được chuyển sang tọa độ logic qua bounding rect và camera; DPR không làm lệch nhận diện.
- Vùng vẽ tiếp tục sở hữu `touch-action: none` và pointer capture. Menu/dialog giữ cuộn cảm ứng và browser zoom; không thêm listener chặn touch toàn trang.
- Đổi kích thước hoặc vị trí arena hủy nét đang vẽ mà không thi triển phép; nét tiếp theo lấy mapping mới. Đổi mật độ đơn thuần giữ hệ tọa độ logic. Enemy/projectile được chuyển vị trí tương đối, sprite không bị kéo giãn.
- Xoay điện thoại đang chơi tạm dừng trận đấu, giữ điểm và HP; tiếp tục bằng countdown hiện có. Các observer và animation frame của layout được giải phóng khi game bị hủy.
- Footer luôn giữ một ô phản hồi phép để việc hiện/ẩn kết quả vẽ không làm canvas nhảy kích thước.

## Kiểm thử

```sh
npm run build
npm test
npm run test:responsive:game -- --out test-results/responsive-layout/results.json --screenshots test-results/responsive-layout/screenshots
npm run test:feedback:browser -- --out test-results/responsive-feedback
node scripts/validate-browser.mjs --root dist --file arcane-paws-standalone.html --profiles desktop,laptop,tablet,mobile-small,mobile,mobile-landscape --out test-results/responsive-interactions.json --assert 1
```

- 47/47 suite Node đang hoạt động đạt; 3 suite đã quarantine từ trước không chạy.
- Ma trận 18 kích thước gồm 320, 360, 375, 390, 430, 768, 1024, 1280, 1440 và 1920px cùng các hướng xoay tương ứng. Kiểm tra HUD/canvas không chồng lấn, nút 44px, menu/dialog, practice, bảng ấn ký và tọa độ pointer.
- 24 tổ hợp bổ sung: 6 viewport đại diện × DPR 1 / 1.5 / 2 / 3. Kiểm tra thế giới không đổi theo DPR, scale X/Y bằng nhau, backing buffer đúng và nét vẽ thực tế ánh xạ chính xác.
- Safe area giả lập ở cả bốn cạnh; xoay trong lúc đang vẽ, xoay trở lại và kiểm tra điểm/HP cùng tọa độ sau resize.
- Kiểm tra HUD có trùm, hồi chiêu, HP thấp, combo, nhập thay thế và safe area lớn trên điện thoại ngang: 91/91 kiểm tra đạt.
- Sáu profile tương tác kiểm tra đủ tám cử chỉ, bàn phím, cuộn touch trong settings, browser zoom được phép, pause/resume và bản standalone offline.

Đây là kiểm thử Chrome headless với viewport/touch/DPR và safe area giả lập, kèm xem ảnh chụp. Chưa xác nhận trên Safari hoặc thiết bị thật, notch thực và gesture cạnh màn hình của hệ điều hành.

Kết quả và ảnh minh họa nằm trong [bằng chứng kiểm thử](mobile-first-evidence/README.md).
