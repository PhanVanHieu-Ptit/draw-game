# Arcane Paws — game loop và rendering

Đã triển khai fixed timestep 60 Hz, render có giới hạn 60/30 FPS, dừng loop khi pause/ẩn trang, gom cập nhật HUD theo frame và giảm lệnh Canvas. Các cấu hình đo giữ khoảng 60 FPS ở chế độ mặc định; mức CPU cải thiện tùy cảnh, không có bằng chứng cho một tỷ lệ giảm CPU chung. Worker và cache toàn bộ nền ở mức Cao đã được đo thử rồi loại khỏi bản chạy chính.

## Kiến trúc và thay đổi

Game dùng JavaScript + Canvas 2D, `Game` điều phối qua `StateMachine`; React chỉ dùng trong admin. Bản gốc đã tách `update`/`render`, bind callback rAF một lần, có pooling, sprite/gradient cache, background cache ở mức Vừa/Thấp và pause khi tab ẩn. Tuy nhiên, update/render vẫn theo tần số màn hình, bước mô phỏng là delta biến thiên và frame chậm mới được chia đôi.

| Phần | Bản cuối |
| --- | --- |
| Lịch chạy | Một chuỗi rAF sở hữu bởi `Game`; `start`, resume lặp lại, resume trong update/render và destroy đều được kiểm tra. Callback được tạo một lần. |
| Mô phỏng | Accumulator với bước 1/60 giây; một frame render 30 FPS thường chạy hai bước update. Vận tốc, projectile, combo và thời gian feedback dùng thời gian mô phỏng. |
| Delta bất thường | Delta âm/NaN/Infinity hoặc khoảng cách >250 ms reset đồng hồ và accumulator. Delta thông thường bị chặn ở 50 ms, tối đa ba bước update/callback, bỏ backlog vượt hạn mức. |
| Chuyển trạng thái | Bỏ phần thời gian dư khi trạng thái đổi trong một substep; không đẩy thời gian của trận vừa kết thúc sang trạng thái mới. |
| Render | Deadline độc lập 60 hoặc 30 FPS, tolerance 0,5 ms; không vẽ mọi callback trên màn hình 120–240 Hz. Quality sampling chuẩn hóa theo cap để 30 FPS chủ động không bị coi là máy chậm. |
| Pause | Vẽ arena một lần rồi ngừng chuỗi rAF. Đổi thiết lập, chất lượng hoặc resize yêu cầu vẽ lại một lần. Tiếp tục chơi khởi động lại đúng một chuỗi. |
| Lifecycle | `visibilitychange`/`pagehide` dừng loop, bỏ accumulator và tạm dừng audio. `pageshow`/hiện tab reset clock; trận đang chơi vẫn ở pause để người chơi chủ động tiếp tục với countdown có sẵn. Destroy không thể bị `start` hoặc pageshow khởi động lại. |
| HUD | Score/time/combo/threat/boss được trình bày một lần trước khi vẽ, sau các bước update. Lifetime của thông báo vẫn tick theo từng bước mô phỏng. Giữ cơ chế chỉ ghi DOM khi giá trị hiển thị đổi. |
| Canvas | Gom đường kẻ tường/cột cùng kiểu vẽ thành path chung. Bỏ hai lượt `clearRect` bị lớp nền kín toàn arena che lại. Giữ thứ tự layer của enemy/rune/ink/lighting. |
| Allocation | Tái sử dụng kết quả combo/threat/boss; bỏ `find`/`filter` và closure ở phần đếm enemy của HUD; đưa bảng màu, orbit, potion, góc cobweb và danh sách rune ra ngoài hot path; dùng chung danh sách rỗng ở practice. |
| Thiết lập | **Cài đặt → Đồ họa → Tốc độ khung hình**, mặc định 60, chọn 30, lưu qua `SettingsStore`; không đổi schema cấu hình server/admin. |

Giới hạn chủ động: không nội suy vị trí giữa các bước fixed timestep; hình ảnh được lấy mẫu ở 60/30 FPS. Khi quá tải nặng, thời gian mô phỏng bị bỏ bớt để tránh vòng lặp bù vô hạn. Đây không phải cam kết chạy đúng thời gian thực khi thiết bị không đáp ứng ngân sách.

## Phương pháp đo

- Baseline được build từ source tại `4f353914bf796572991749005f51baca8e8a8c9f`, lưu riêng trước khi sửa. SHA-256 của các artifact nằm trong [artifacts.json](evidence/artifacts.json).
- Chrome `158.0.8127.108`, Apple M4, 10 cores, RAM 32 GB, ANGLE Metal, Canvas/GPU acceleration bật; headless trên cùng máy.
- Desktop: viewport 1440×900, DPR 2, không CPU throttle, khóa chất lượng Cao. Mobile: 390×844, DPR thiết bị 3, touch, CPU throttle 4×, khóa chất lượng Vừa; DPR render vẫn theo cap hiện có của game.
- Mỗi cảnh có ba lượt, warmup 2 giây rồi lấy mẫu 5 giây. Các bảng dùng **trung vị của ba kết quả**, kể cả p95/p99: đây là trung vị percentile từng lượt, không phải percentile gộp.
- `play30` nghĩa là **30 enemy**, không phải cap 30 FPS. Cảnh `particles` có 10 enemy và phát 14 explosion/giây; số particle sống dao động theo lifetime/timer. Tắt highlight recording, chặn spawner và sát thương để cảnh không tự kết thúc; dùng seed cố định.
- FPS game là số lần `Game.render`/giây. `gameFrameMs` đo khoảng cách giữa lúc thực sự gọi render bằng `performance.now`; `frameMs` riêng đo nhịp rAF màn hình. Vì vậy rAF 60 Hz không bị báo nhầm là game render 60 FPS khi bật cap 30.
- Update/render là thời gian JS gọi hàm, chưa gồm toàn bộ raster/GPU. Đọc cùng frame pacing và CPU để đánh giá ngân sách **16,67 ms ở 60 FPS**, **33,33 ms ở 30 FPS**.
- CPU renderer = chênh lệch `SystemInfo.getProcessInfo().cpuTime`/wall time; 100% tương ứng một core. Main-thread busy dùng CDP `TaskDuration`. Đây là CPU của tiến trình/trang, gồm UI, trình duyệt và overhead emulation, không phải riêng combat và không phải đo năng lượng pin.
- Đếm lệnh Canvas ở pass 600 ms riêng sau phép đo thời gian, gồm main/background/light context. Cột state đếm `save/restore/transform/translate/scale/rotate/setLineDash`; không đo mọi lần gán thuộc tính và không phải số GPU draw call nội bộ.

## Trước/sau ở 60 FPS

Nguồn đầy đủ: [before.json](evidence/before.json), [after.json](evidence/after.json). Mỗi ô ghi **trước → sau**; đơn vị thời gian là ms.

| Cấu hình/cảnh | FPS game | Frame p95 / p99 | CPU renderer % | Main-thread busy % | Update TB | Render TB |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop, 30 enemy | 60 → 60 | 17,40/17,60 → 17,50/17,80 | 19,9 → 18,9 | 13,7 → 12,5 | 0,076 → 0,038 | 1,218 → 1,132 |
| Desktop, particles | 60 → 60 | 17,50/17,60 → 17,50/17,70 | 14,9 → 16,4 | 12,5 → 13,9 | 0,071 → 0,048 | 1,126 → 1,160 |
| Mobile 4×, 30 enemy | 60 → 60 | 17,70/17,90 → 17,60/17,80 | 84,4 → 83,4 | 18,3 → 16,2 | 0,040 → 0,016 | 1,900 → 1,667 |
| Mobile 4×, particles | 60 → 59,9 | 17,70/17,90 → 17,60/17,90 | 81,8 → 86,4 | 11,8 → 23,7 | 0,038 → 0,131 | 1,353 → 2,551 |
| Desktop, pause | 0 → 0 | Không có frame mới | 5,9 → 3,9 | 3,5 → 2,2 | 0 → 0 | 0 → 0 |
| Mobile 4×, pause | 0 → 0 | Không có frame mới | 77,7 → 79,9 | 0,7 → 5,2 | 0 → 0 | 0 → 0 |

Thời gian HUD chuyển từ update sang render nên cần đọc cả hai cột, không diễn giải giảm update là toàn bộ phần tăng tốc. Cảnh 30 enemy giảm tổng update+render trung bình từ 1,294 xuống 1,170 ms trên desktop và 1,940 xuống 1,683 ms trên mobile emulation. Frame p95/p99 vẫn quanh nhịp màn hình; không có tăng FPS đáng kể khi baseline đã đạt 60.

Các lượt particle và pause có CPU tăng trong phép đo tuần tự. Đặc biệt mobile emulation đã có sàn CPU renderer khoảng 78% ngay khi không update/render; không thể quy phần CPU này cho loop game. Kết quả tăng vẫn được giữ nguyên trong bảng, không loại bỏ lượt chậm. Có thêm phép đo particle xen kẽ trước/sau bên dưới để kiểm tra độ nhạy với thời điểm đo.

Phép đo xen kẽ dùng cùng tiến trình Chrome, thứ tự trước/sau rồi sau/trước theo lượt, ba cặp cho mỗi profile. [particles-paired.json](evidence/particles-paired.json) cho thấy kết quả render/CPU nhạy với thời điểm đo; không xác nhận một hồi quy particle ổn định như lượt tuần tự, cũng không chứng minh CPU luôn giảm.

| Particle, đo xen kẽ | FPS | Frame p95 / p99 ms trước → sau | CPU renderer % | Main busy % | Update TB ms | Render TB ms |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop | 60 → 60 | 17,70/18,60 → 17,50/18,30 | 16,3 → 16,8 | 12,4 → 11,5 | 0,071 → 0,052 | 1,140 → 0,991 |
| Mobile 4× | 60 → 60 | 17,60/17,90 → 17,60/17,90 | 83,3 → 82,1 | 16,4 → 13,4 | 0,107 → 0,049 | 1,798 → 1,500 |

| Cảnh | Lệnh vẽ/frame trước → sau | State method/frame trước → sau |
| --- | --- | --- |
| Desktop, 30 enemy | 1739 → 1406 (**−19,1%**) | 754 → 744 |
| Desktop, particles | 1481,1 → 1147,3 (**−22,5%**) | 296 → 286 |
| Mobile, 30 enemy | 1111,5 → 987,5 (**−11,2%**) | 736,5 → 726,5 |
| Mobile, particles | 1172,5 → 1043,2 (**−11,0%**) | 278,5 → 268,5 |

## Chế độ 30 FPS

Nguồn: [after-30fps.json](evidence/after-30fps.json). Cùng bản cuối, mỗi cảnh ba lượt như trên; không có chế độ tương ứng trong baseline.

| Cấu hình/cảnh | FPS render | Bước update/giây | Frame p95 / p99 ms | CPU renderer % | Main busy % | Update TB / Render TB ms |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop, 30 enemy | 30 | 60 | 34,10 / 34,30 | 19,0 | 13,5 | 0,058 / 2,248 |
| Desktop, particles | 30 | 60 | 34,20 / 34,40 | 15,3 | 11,9 | 0,080 / 2,259 |
| Mobile 4×, 30 enemy | 30 | 60 | 34,30 / 34,70 | 82,2 | 13,5 | 0,038 / 2,770 |
| Mobile 4×, particles | 30 | 60 | 34,30 / 34,60 | 80,5 | 8,3 | 0,031 / 1,833 |

Cap giảm số lượt trình bày và lệnh vẽ theo giây. Chi phí mỗi render và CPU quan sát được không giảm theo tỷ lệ 1/2: nền mức Vừa vẫn cần cập nhật khoảng 30 Hz, mô phỏng vẫn 60 Hz và CPU/browser có overhead nền. Desktop 30-enemy không giảm CPU rõ rệt so với 60 FPS trong lượt đo này; không tự động bật 30 FPS hoặc khẳng định một mức tiết kiệm pin. Nhãn trong thiết lập thể hiện lựa chọn giảm tần suất render, chưa phải phép đo pin thiết bị thật.

## Thử nghiệm đã loại bỏ

Cache toàn bộ nền mức Cao ở 30 Hz giảm số lệnh vẽ nhưng thêm full-resolution blit. Với 30 enemy desktop, CPU trung vị 20,1% và render 1,410 ms ở candidate cache so với CPU 19,6% và render 1,268 ms khi vẽ trực tiếp trong lượt A/B riêng. Chưa có lợi ích CPU đủ rõ để giữ thay đổi; mức Cao tiếp tục vẽ trực tiếp, Vừa/Thấp giữ cache cũ. Bằng chứng: [background-cache-candidate.json](evidence/background-cache-candidate.json), [background-direct.json](evidence/background-direct.json).

OffscreenCanvas + Worker đã kiểm tra feature support và 2D context, render thử cùng `BackgroundRenderer` ở 30 Hz; worker tạo `ImageBitmap`, chuyển về main thread để blit và đóng bitmap, tối đa một job đang chạy. Không đưa worker vào bundle game.

| Thử nghiệm nền riêng | Main busy % main → worker | CPU renderer % main → worker | End-to-end p95 ms main → worker |
| --- | --- | --- | --- |
| Desktop | 4,33 → 1,97 | 6,74 → 9,69 | 1,40 → 2,00 |
| Mobile emulation | 4,62 → 1,61 | 79,69 → 81,09 | 1,40 → 1,10 |

Worker giải phóng main thread nhưng tổng CPU tăng trong cả hai phép thử; lợi ích pacing toàn game chưa được chứng minh. Đây là benchmark nền riêng ở kích thước ghi trong [worker.json](evidence/worker.json), không phải thay thế renderer toàn game. CPU throttle của Chrome chủ yếu áp dụng main thread, không bảo đảm worker bị throttle tương đương; không diễn giải thời gian worker nhanh hơn thành hiệu năng điện thoại thật. Kiến trúc vẫn dùng main canvas cho entity, input và highlight recorder; chưa có bằng chứng để trả thêm chi phí đồng bộ/transfer đó.

## Kiểm chứng và tái chạy

- `npm test`: 45/45 suite chạy đạt; ba suite quarantine có sẵn không chạy. Test mới thực thi `Game.loop` thật, kiểm tra chuyển động projectile trong một giây trên 30/60/120/144/240 Hz, cả cap 30/60; delta bất thường, catch-up, chuyển trạng thái, quality sampling, pause, hidden, destroy và một callback đang chờ. Test giả lập clamp cũ được thay bằng kiểm thử loop thực tế. [Log](evidence/tests.txt).
- Chạy cùng `game-loop.test.js` trên source baseline xuất bằng `git archive`: exit 1 tại kiểm tra bước mô phỏng (`61 !== 60`); bản sửa đạt cả 17 kiểm tra. [Bằng chứng test hồi quy đỏ trên baseline](evidence/loop-regression-before.txt).
- Test HUD xác nhận hai simulation tick chỉ tick lifetime, sau đó presentation một lần; dữ liệu combo/threat/boss tái sử dụng đúng object. [Log](evidence/feedback-tests.txt).
- `npm run build`: thành công, cập nhật artifact theo chính sách repository hiện tại; export vẫn một file, không script/CSS ngoài bắt buộc.
- Kiểm tra trình duyệt cho desktop, mobile, mobile 320 px và `file://` standalone được lưu tại [browser.json](evidence/browser.json), gồm pacing 30/60, HUD một lần/frame, start/resume lặp, pause ngủ, repaint sau setting, pagehide/pageshow, nút 30 FPS, overflow, destroy và lỗi runtime. Visibility trong phép kiểm tra này là sự kiện tổng hợp với thuộc tính hidden được override; không phải chứng nhận lifecycle iOS/Android thật.

```sh
npm run build
npm test
npm run test:loop:browser -- --out test-results/loop-browser.json
npm run perf:loop -- --out test-results/loop-60.json
npm run perf:loop -- --rates 30 --scenarios play30,particles --out test-results/loop-30.json
npm run perf:background-worker -- --out test-results/worker.json
```

Muốn tái tạo baseline, build source commit nêu trên trong một checkout riêng rồi truyền `--root <thư-mục-build>` cho `scripts/bench-game-loop.mjs`. Để đo xen kẽ hai bản trong cùng một tiến trình Chrome:

```sh
node scripts/bench-game-loop.mjs --root dist --baseline-root <baseline-build> \
  --label after --scenarios particles --out test-results/particles-paired.json
```

Benchmark không chạy song song với benchmark/visual test khác. `--profiles desktop,mobile`, `--seconds 5`, `--trials 3` là mặc định. Có thể đổi đường dẫn Chrome bằng biến `CHROME` như harness sẵn có.

Các giới hạn còn lại: chưa đo trên điện thoại thật, Safari/Firefox hoặc mức tiêu thụ điện; không khẳng định p95/p99/CPU mọi cảnh đều tốt hơn. Ưu tiên đợt đo tiếp theo là particle/raster với trace trên thiết bị mục tiêu; worker chỉ nên được triển khai khi benchmark toàn game cho lợi ích lặp lại được.
