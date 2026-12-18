# Quy trình kiểm thử sau tối ưu Arcane Paws

Áp dụng cho bản production, sau mỗi đợt tối ưu; dùng cùng quy trình cho bản trước/sau. [Kết quả đợt 18/12/2026](POST-OPTIMIZATION-RESULTS.md) tách số đo thực tế, lỗi kiểm thử và các mục chưa đo. Không dùng báo cáo QA cũ như kết quả của bản mới.

## 1. Chuẩn bị và thứ tự chạy

1. Ghi commit trước/sau, SHA-256 bundle, Node/browser/OS, CPU/GPU/RAM, viewport/DPR, màn hình/Hz, chất lượng, giới hạn FPS, input, nguồn điện và nhiệt độ/trạng thái tiết kiệm pin. Dùng profile thử nghiệm, không xóa save của người chơi.
2. Build cả hai revision bằng cùng Node và dependencies. Không dùng dev server hay bundle cũ. Các thư mục build phải chứa `index.html` và thư mục assets do Vite sao chép. Có thể build bằng `node node_modules/vite/bin/vite.js build --outDir test-results/after-dist --emptyOutDir` để giữ nguyên artifact được track. Ghi log build và revision vào evidence.
3. Chạy `npm test`. Chạy QA gameplay/responsive trước hoặc sau benchmark, không chạy đồng thời. Đóng DevTools, video recording, ứng dụng nặng; giữ tab test foreground. Đo FPS không chụp screenshot hay ép GC trong cửa sổ đo.
4. Chạy benchmark luân phiên trước/sau trên cùng máy/browser. Mỗi mẫu có 2 giây warmup. Smoke mặc định 10 giây × 3 lần; đánh giá phát hành dùng ít nhất 60 giây × 3 lần/kịch bản, warmup thêm khi cache/JIT chưa ổn định. Không thay budget chỉ để làm xanh kết quả.
5. Chạy retained-memory/soak riêng, kiểm thử thiết bị và phiên UX người thật. Xem screenshot, console, trace và regression trước khi duyệt.

```sh
# Hai thư mục đã build từ revision xác định; đường dẫn không phải tên nhánh đang thay đổi.
npm run perf:post -- --root test-results/after-dist \
  --baseline-root test-results/before-dist \
  --before-revision BASELINE_SHA --after-revision CANDIDATE_SHA \
  --seconds 60 --trials 3 --profiles desktop,tablet,mobile \
  --out test-results/post-release-unique-id

# Chỉ đo hiện trạng khi không có baseline. Cột trước và % cải thiện sẽ chưa có dữ liệu.
npm run perf:post -- --root test-results/after-dist --out test-results/post-current-unique-id

# Quy trình sẵn có: build/export + toàn bộ Node và browser QA.
npm run test:qa -- --out test-results/qa-release-unique-id

# Hoặc kiểm tra bundle build riêng, không ghi lại dist/ đã track:
npm run test:qa:browser -- --root test-results/after-dist \
  --file test-results/after-dist/arcane-paws-standalone.html \
  --out test-results/qa-browser-unique-id

# Input mở rộng: pen giả lập, touch cancellation, multitouch.
node scripts/validate-pointer-input.mjs --root test-results/after-dist \
  --out test-results/input-unique-id.json --screenshots test-results/input-unique-id
```

`--file` phải là standalone đã export từ cùng build; không lấy một standalone cũ ghép với hosted bundle mới. `npm run build`/`test:qa` có cập nhật các HTML đang track. Runner benchmark từ chối ghi đè `results.json` đã có; dùng thư mục mới cho mỗi lần. Lỗi browser, thiếu mẫu, sai nhận diện hoặc lỗi JS trả exit 1 và giữ JSON. Exit 0 chỉ xác nhận thực thi đủ mẫu, không thay thế gate phát hành. Máy không có Chrome đặt `CHROME=/path/to/chrome`. Không cài thêm dependency.

Để tái hiện nhanh bằng browser QA, thêm `--viewports 320x568,768x1024,1440x900`; báo cáo ghi rõ là subset. Thêm `--journeys-only` chỉ chạy UI/gameplay và layout xoay, bỏ performance/memory/standalone; không dùng kết quả đó thay gate đầy đủ. Bài gesture được tách khỏi shortcut/combo/pause để một nét lỗi không che các bài kiểm tra khác. Failure JSON có trạng thái input và trace các lần pointer/cancel để điều tra.

## 2. Định nghĩa phép đo và benchmark trước/sau

| Chỉ số | Cách đo / giới hạn |
| --- | --- |
| Average FPS | `1000 × số interval / tổng interval ms`, giữa các lần `Game.render` thực sự chạy. Không lấy số vòng rAF màn hình làm FPS game. |
| FPS 1% low | `1000 / mean(slowest ceil(N × 0.01) intervals)`. Lưu số mẫu và toàn bộ frame intervals; không thay bằng `1000 / p99`. |
| Frame time p95/p99 | Nearest-rank trên actual render intervals; không phải thời gian JS trong hàm render. Báo median và min/max của từng trial, không gộp trial tùy ý. |
| Input-to-visual | Tự động: timestamp pointer primary sớm nhất đang chờ → lần `InputHandler.render` có nét vẽ. Đây là **input-to-ink draw submission**, chưa gồm compositor, scanout, độ trễ digitizer. Trên thiết bị thật: quay ≥240fps cả đầu bút/ngón tay và màn hình, đếm khung từ tiếp xúc đến nét xuất hiện; ít nhất 30 lần, báo p50/p95 và sai số một khung camera (≈4.17ms ở 240fps). Chưa có thiết bị/camera thì để chưa đo. |
| Gesture recognition | Từ gọi recognizer đến Promise resolve; gồm worker scheduling/transfer/fallback. Worker đã ready trước pha input; đo cold worker startup riêng khi phát hành. Tách khỏi thời gian người chơi vẽ và input-to-ink; đủ 8 nét/mẫu. |
| Memory | Endpoint JS heap không ép GC trong timing. QA riêng lấy post-GC heap, DOM, listeners sau warmup và qua các vòng restart/menu/practice/pause. Soak thật 15–30 phút, bật audio/recorder, lấy heap snapshots tìm retainers. Native/GPU/process RSS ghi riêng nếu công cụ hỗ trợ. |
| Initial loading | Navigation start → game object ready; first rAF sau ready là marker riêng, **không phải lần đầu có thể tương tác/first paint**. Cache trình duyệt tắt, tab mới; vẫn có OS/disk cache. Đo production CDN, cold/warm/slow network riêng. |
| CPU | Delta process CPU time / wall time, 100% tương đương một core; có thể >100%. Main-thread busy lấy CDP TaskDuration. |
| GPU | CDP trả CPU của GPU process, không phải GPU hardware utilization. Utilization/VRAM phải lấy từ profiler hệ điều hành hoặc thiết bị; không hỗ trợ ghi null/chưa đo. |

Ma trận benchmark mặc định: desktop, tablet, mobile trên host; high, 60 FPS, CPU throttle 1×, seed cố định. Kịch bản thường: 10 enemy đứng yên. Kịch bản nặng: 30 enemy + 14 particle bursts/giây × 28 particles. Tắt spawn tự động, damage và recorder để tải lặp lại được; test spawn/game over riêng. Input latency đo ở pha sau, giữ cùng tải particle, tránh làm nhiễu FPS. Fonts được stub trong harness; không suy rộng thời gian tải font production.

| Profile benchmark | CSS viewport | DPR thiết bị giả lập | Input |
| --- | --- | --- | --- |
| Desktop | 1440×900 | 2 | Mouse |
| Tablet | 820×1180 | 2 | Touch |
| Mobile | 390×844 | 3 | Touch |

DPR canvas thực tế còn chịu cap chất lượng của game, được ghi trong từng mẫu. Ma trận này độc lập với các kích thước UI regression bên dưới; tất cả vẫn dùng CPU/GPU của host. Mỗi trial chỉ có 8 mẫu recognition nên p95 gần giá trị lớn nhất; cần thêm nhiều nét người thật khi đánh giá latency/accuracy phát hành.

`results.json` lưu môi trường, phương pháp, bundle hash, từng trial, raw intervals/input samples, failures và comparisons. `BENCHMARK.md` sinh bảng trước/sau theo từng profile/kịch bản/chỉ số. `% thay đổi = (sau − trước) / trước × 100`; FPS cao hơn tốt, các latency/heap/CPU thấp hơn tốt. Dữ liệu không đủ, baseline 0 hoặc unsupported không tạo % cải thiện. Median tăng/giảm >10% chỉ là **candidate**, cần xét min/max, trace và chạy lại để xác nhận. Máy/browser khác hoặc đổi scenario/settings thì không so sánh trực tiếp.

## 3. Gameplay regression

| ID | Bước / oracle | Evidence tự động |
| --- | --- | --- |
| GP-01 | Vẽ ngang, dọc, caret ∧, V, sét, tim, tròn, xoắn; mỗi contact nhận diện đúng một lần. Thử thêm nhanh/chậm/nhiễu, vẽ sai rồi thử lại. | Browser QA mỗi viewport + `gesture-recognition`, `pointer-input`; nét người thật cần kiểm thử bổ sung. |
| GP-02 | Một nét ngang trúng 3 enemy cùng rune; đúng 1 cast, 3 kills, không nhân hit do callback trùng. | Browser fixture chạy projectile/combat production. |
| GP-03 | Combo 4→5 đổi multiplier 1→2, điểm cast tương đương gấp đôi; hết timer, trượt hoặc bị đánh phải reset theo luật. | Browser đối chiếu score; `combat.test.js`, `combat-performance.test.js`. |
| GP-04 | Start bằng UI, chờ enemy tự spawn; không vượt cap, queue/boss không deadlock. | Browser natural first spawn; các suite boss/spawn; cần chơi wave dài thật. |
| GP-05 | Enemy chạm player trừ đúng HP, invulnerability chống damage lặp; projectile đúng target/generation, không hit enemy đã tái dùng pool. | Browser collision + `combat-performance`, `runtime-lifecycle`. |
| GP-06 | Tim hồi đúng 1 HP, không vượt max; tròn đóng băng đúng trạng thái/thời gian; xoắn tạo knockback ra ngoài. | Browser kiểm tra HP/isFrozen/velocity; suite powerups kiểm tra expiry/boss/miễn nhiễm. |
| GP-07 | Pause ngừng HP/score/combo/timer, resume có countdown và input; giữ phím không toggle lặp. | Browser từng viewport; `game-loop`, `runtime-lifecycle`. |
| GP-08 | Pause→restart và game over→play again: reset HP/score/combo, không nhân listener/loop hoặc giữ projectile cũ. | Browser qua UI + lifecycle Node/memory cycles. |
| GP-09 | Boss-complete qua production wave progression chuyển màn 1→2, dữ liệu/HUD phù hợp; cuối màn cuối thắng. | Browser boss-complete fixture; Node story/boss; manual đi trọn các màn/cutscene. |
| GP-10 | HP=1 + enemy collision → GAMEOVER visible, khóa vẽ, summary đúng; restart/menu hoạt động. | Browser damage thật + UI; manual kiểm tra score/summary hình ảnh. |

Fixture dựng trạng thái để kiểm tra nhánh logic, không mô phỏng cân bằng hoặc chứng minh người chơi hoàn thành cả game. Mỗi lỗi ghi steps, expected/actual, revision, device, screenshot/trace và mức độ: blocker (không chơi/không input), major (combat/save sai), minor (nhãn/hiển thị). Giữ lần lỗi đầu, không ghi đè bằng lần chạy lại xanh. Không gọi một lỗi mới phát hiện là regression do tối ưu nếu chưa tái hiện trên baseline.

## 4. Responsive và thiết bị

Browser QA dùng 10 viewport trong [config.mjs](../../scripts/qa/config.mjs), cộng các layout xoay: phone 320–430px, tablet 768×1024/1024×768, desktop 1280×720/1440×900/1920×1080. Mỗi layout kiểm tra menu/dialog, HUD, khu vực vẽ, pause, nút hỗ trợ, clipping, hit target và keyboard. Resize khi đang vẽ phải hủy nét, không cast thừa; score/HP giữ nguyên. Xoay touch phải pause theo thiết kế, resume tiếp tục được.

| Thiết bị/input | Phần mềm kiểm tra | Hoàn tất thủ công |
| --- | --- | --- |
| Desktop + mouse | 8 gestures, cursor mapping, resize, pause/restart | Chrome/Firefox/Safari thực, zoom 150/200%, màn hình 60/120Hz |
| Tablet + touchscreen | Touch stream, landscape/portrait, rune pad | iPad Safari/Android tablet; split-screen, mép màn hình, scroll ngoài canvas |
| Mobile + touchscreen | Small widths, DPR, cancellation, multitouch, CSS safe-area | iPhone/Android thật; thanh địa chỉ co/giãn, notch, OS gesture, thermal/pin |
| Stylus | CDP pen tại desktop/tablet, nhanh/chậm, không nhân cast | Chỉ đánh dấu pass khi có bút thật; pressure, palm rejection, hover, nút bút. Không có thiết bị → chưa kiểm tra |

Viewport emulation không thay thế đo FPS mobile, cảm giác touch/stylus hoặc kiểm thử Safari. Ghi từng browser/OS/input thành dòng độc lập, không copy kết quả giữa thiết bị.

## 5. Phiên UX người thật

Dùng [UX-SESSION.csv](UX-SESSION.csv), một dòng/người/build/device. File hiện chỉ có header; không có participant hay kết quả giả. Mã người tham gia ẩn danh, không ghi tên/liên hệ. Tuyển ít nhất 5–8 người mới cho mỗi nhóm input chính để khám phá vấn đề; mẫu nhỏ không đủ suy luận thống kê cho toàn bộ người chơi. Trước/sau cùng người thì đảo thứ tự AB/BA để giảm hiệu ứng học; phân tích người mới và người quay lại riêng.

1. Đưa người chơi từ URL ban đầu đến lượt cast thành công đầu tiên, không hướng dẫn thêm. Ghi navigation, arena interactive và first successful cast bằng cùng clock của phiên. Thời gian bắt đầu chơi = first successful cast − visit start; báo thêm arena interactive − visit start để tách tải và hiểu cách chơi.
2. Cho tự làm tutorial. Ghi started/completed/skipped/abandoned riêng. Completion rate = completed / started; skip/abandon vẫn nằm trong mẫu số; phiên không bắt đầu tutorial loại riêng, không gộp làm thất bại. Báo số đếm và thời gian p50/p95, không chỉ phần trăm.
3. Chơi 5 phút, ít nhất 5 lần mỗi loại nét khi có thể. Đếm tất cả attempts; tách recognition reject, nhận nhầm rune, đúng rune nhưng sai mục tiêu, contact vô ý/hủy. Tỷ lệ vẽ sai = (reject + recognized wrong rune) / (strokes_attempted − accidental_or_cancelled); các loại lỗi phải loại trừ nhau. Không tính vẽ đúng rune sai mục tiêu thành lỗi recognizer. Ghi confusion matrix intended→recognized nếu có video consent.
4. Giao nhiệm vụ “chọn một enemy có thể đánh và hạ nó”, không chỉ rune. Ghi thời gian, đúng/sai, số hint. Sau đó dựng trạng thái bị thương/đông enemy và yêu cầu hồi máu, đóng băng, đẩy lùi. Ghi success/time từng phép, có tìm được rune, có hiểu hiệu ứng và cần trợ giúp không.
5. Pause để hỏi người chơi đọc HP, score, combo/multiplier và màn hiện tại. Ghi câu trả lời đúng, thời gian và đánh giá HUD 1–5. Cho một lần cast đúng và một lần sai, hỏi “vừa xảy ra gì, tiếp theo cần làm gì”; ghi độ hiểu phản hồi, đánh giá 1–5 và lời nhận xét nguyên văn ngắn.

Ô bỏ trống là chưa có dữ liệu, không phải 0. Boolean dùng true/false; thời gian ms; task chưa làm không điền false. Báo n cho từng phép đo, không dùng cùng mẫu số khi có missing. So sánh median thời gian, error rate, completion/success rate và clarity trước/sau; báo chênh lệch tỷ lệ bằng điểm phần trăm, tránh nhầm với % tương đối.

## 6. Gate và báo cáo

Gate tự động sẵn có: không có gameplay/responsive/runtime assertion lỗi; load ready ≤5000ms local host; frame p95 ≤50ms, ≤10% interval >50ms; retained heap tăng ≤5MiB, DOM ≤30, listener ≤5 trong bài QA. Đây là smoke budget hiện hữu, không phải cam kết 60 FPS trên thiết bị. Sử dụng `perf:post` để xem actual-render FPS/p95/p99 song song rAF metrics lịch sử.

Mục tiêu đề xuất để chủ dự án duyệt sau đo thiết bị: 60 FPS ổn định tại cấu hình hỗ trợ, 1% low ≥45 FPS, actual frame p95 ≤20ms/p99 ≤33.4ms, phần mềm input-to-ink p95 ≤50ms và recognition p95 ≤20ms. UX đề xuất: tutorial completion ≥85%, nhận biết mục tiêu và dùng phép đúng ≥90%, clarity median ≥4/5. **Đây là mục tiêu, không phải kết quả hoặc gate đã được chứng minh.** Với thiết bị 30 FPS phải có budget riêng được duyệt.

Mỗi đợt báo cáo: bảng trước/sau đủ 8 nhóm metric, môi trường/hash/số trial/range; regression xác nhận và candidate tách riêng; mức cải thiện chỉ từ cặp đủ dữ liệu; vấn đề còn tồn tại và ưu tiên; liên kết raw JSON/log/trace/screenshot và dữ liệu UX. Chỉ tối ưu tiếp theo sau xác định bottleneck: CPU cao→profile update/collision, GPU cao→fillrate/DPR/effects, latency cao→worker queue/event path, load cao→asset/decode/network; memory tăng→retainer/teardown. Không dùng giả thuyết nút thắt làm kết luận thực đo.
