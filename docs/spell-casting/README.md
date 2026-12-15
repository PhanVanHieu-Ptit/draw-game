# Spell Casting Feel — 15/12/2026

Nét vẽ mới được gửi lên canvas ở lần `requestAnimationFrame` kế tiếp, kể cả khi người chơi chọn 30 FPS. Game giữ một vòng lặp và simulation 60 Hz; trong lúc input thay đổi, số lần render có thể vượt mức 30 FPS để giảm thời gian chờ nét. Smoothing, điểm cuối, góc nhọn và dữ liệu nhận diện gốc được giữ nguyên.

Nét đang vẽ dùng màu vệt phép đã trang bị. Sau nhận diện, nét hợp lệ chuyển xanh kèm ✓; nét không hợp lệ chuyển đỏ, đứt đoạn, kèm ×. ✓ xác nhận nhận diện hình; HUD vẫn phân biệt phép trúng mục tiêu, không có mục tiêu và hồi chiêu. Phản hồi kéo dài 220 ms, hoặc 120 ms ở chế độ giảm hiệu ứng/tối thiểu. Bắt đầu nét mới dọn nét và hướng dẫn cũ ngay; kết quả worker đến muộn không được phủ lên nét mới.

Enemy hiện trạng thái trúng phép, chậm, đóng băng, choáng hoặc đẩy lùi từ trạng thái chiến đấu thực. Hoàn thành hàng ký hiệu hoặc một pha boss tạo tia ngắn tại mục tiêu và thông báo HUD. Combo tăng màu, âm sắc và số tia ở các mốc 1/3/6/10, tối đa 4 cấp. Mốc combo không kích hoạt slow motion. Hồi máu có hình tim, đóng băng có khung lục giác, đẩy lùi có ba cung gió. Các cue được giới hạn 20, sống tối đa 340 ms, mờ hơn khi đang vẽ; chế độ giảm hiệu ứng dùng hình tĩnh 120 ms.

Rune và nhãn trạng thái được vẽ ở lượt cuối, trên cả projectile, particle, ánh sáng, nét và hướng dẫn. Chớp sét giảm opacity; viền băng chỉ còn 280 ms, độc lập thời gian đóng băng thực. Âm hit/death đồng thời được gộp trong cửa sổ 45/80 ms. Bỏ một lần phát sét trùng. Các tùy chọn hiện có được áp dụng và kiểm tra: giảm hiệu ứng (cả Practice), tắt rung, âm lượng SFX, tắt screen shake. Tắt rung hủy luôn mẫu rung đang chạy.

## Kiểm chứng tự động

Chạy `npm run build`, `npm test`, `npm run test:casting:browser`. Bộ casting dùng Chrome cục bộ qua CDP; có thể đổi nơi lưu bằng `-- --out <directory>`. Bộ input đầy đủ: `npm run test:input:browser`. Bộ bố cục: `npm run test:feedback:browser`.

- 47/47 Node suites đạt; 3 suites đã bị quarantine từ trước không chạy.
- 360 nét mouse/touch/pen qua ma trận unit test; 104 nét trong mỗi lượt Chrome trước/sau qua 5 profile, cùng các kiểm tra hủy input, xoay màn hình và multi-touch của harness hiện có.
- 91/91 kiểm tra bố cục HUD/arena đạt.
- 30/30 kiểm tra casting đạt: vẽ chuỗi ngang/dọc lên enemy thật, chờ projectile tác động, vẽ sai rồi thử lại, vẽ tim/tròn/xoắn để kích hoạt phép hỗ trợ, combo và các tùy chọn.
- Đã xem ảnh desktop/mobile đông enemy, đầy đủ và giảm hiệu ứng. Ký hiệu nằm trên các hiệu ứng và nhãn đóng băng vẫn đọc được.

Kết quả máy và ảnh: [report.json](report.json), [desktop đầy đủ](desktop-full.png), [desktop giảm hiệu ứng](desktop-reduced.png), [mobile đầy đủ](mobile-full.png), [mobile giảm hiệu ứng](mobile-reduced.png).

## Input-to-visual latency

Đo trên Apple M4, Chrome 158 headless, GPU Metal. Hai mốc riêng: timestamp PointerEvent → lệnh canvas vẽ nét; và lúc handler nhận sự kiện → lệnh canvas vẽ nét. Không bao gồm scanout, độ trễ màn hình hoặc độ trễ ngón tay/bút vật lý. Lấy mẫu tại `InputHandler.render` khi có nét active, không chỉ tại một callback rAF chung.

| Profile | FPS cài đặt | Số khung có input | Event → ink P95 | Handler → ink P95 |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 60 | 210 | 17.5 ms | 1.9 ms |
| Desktop | 30 | 210 | 17.7 ms | 1.6 ms |
| Mobile touch giả lập | 60 | 215 | 67.1 ms | 1.4 ms |
| Mobile touch giả lập | 30 | 215 | 34.1 ms | 2.2 ms |

Một mẫu desktop 60 FPS có event → ink tối đa 176.8 ms; handler → ink tối đa của profile đó là 15.6 ms. Giữ nguyên outlier trong báo cáo. Chênh lệch hai mốc và khác biệt giữa các chế độ touch chịu ảnh hưởng của đường gửi input trong Chrome/CDP; không suy ra độ trễ của điện thoại thật từ các số này.

[So sánh trước/sau cùng harness input](pointer-comparison.json) ở 60 FPS: desktop P95 17.2 → 17.7 ms, laptop 17.6 → 17.1 ms, tablet 66.7 → 66.6 ms, mobile 67.2 → 67.6 ms, mobile ngang 50.2 → 50.4 ms. Không có cải thiện độ trễ rõ ở 60 FPS; phần mới chủ yếu là phản hồi và bỏ thời gian đợi giới hạn render khi có input. Test vòng lặp chứng minh input mới ở 30 FPS được render ở refresh tiếp theo mà không tạo thêm simulation step hay vòng rAF.

## Playtest trực tiếp còn cần thực hiện

Chưa có người tham gia, thử nghe hay thiết bị touch/rung vật lý trong môi trường này. Các kịch bản CDP và ảnh chỉ là kiểm tra tự động; chưa xác nhận cảm giác bằng playtesting thực tế.

Thử ít nhất một iPhone/Safari, một Android/Chrome và desktop với chuột/bút. Mỗi người chơi 5 phút ở 30 và 60 FPS, gồm 20 nét xen kẽ nhanh, 10 lần vẽ sai rồi sửa ngay, chuỗi 3–5 ký hiệu, combo 3/6/10 và cả ba phép hỗ trợ giữa 8–12 enemy. Lặp lại với giảm hiệu ứng, SFX 0/25/100%, rung tắt và shake tắt.

Ghi thiết bị, refresh rate, trình duyệt, mức pin/nhiệt, thời gian bắt đầu/kết thúc và các lần bỏ lỡ nét. Quay ngón tay/bút và màn hình bằng camera ngoài 120/240 FPS; đo từ lần tiếp xúc/chuyển động đến pixel nét đầu tiên, báo P50/P95 và số mẫu. Mục tiêu kiểm tra: handler → ink P95 ≤ 16.7 ms ở màn hình 60 Hz; input vật lý → hình ảnh P95 ≤ 50 ms. Đây là mục tiêu playtest, chưa phải kết quả thiết bị thật.

Chấm 1–5 cho độ bám tay, phân biệt hợp lệ/không hợp lệ, nhận biết enemy bị tác động, cảm giác hoàn thành chuỗi và mức dễ chịu của âm/rung/ánh sáng. Đạt khi trung vị từng mục ≥ 4/5, không mất nét do hiệu ứng, không có hiệu ứng che rune và có thể bắt đầu nét tiếp theo ngay. Ghi riêng trường hợp không hỗ trợ Vibration API; không coi việc API tồn tại là bằng chứng thiết bị đã rung đúng.
