# Số đo và bằng chứng — 11/12/2026

## Phương pháp

Chrome 158.0.8127.108 headless, Apple M4 (10 cores), RAM 32 GB, Node 22.22.3; thông tin OS/GPU và lệnh đầy đủ nằm trong JSON. Hai build production được đóng băng riêng, cùng host/browser/profiles. Baseline là revision `48f3cc702e471f7be0caaa805d70f19c9b17d958`. Các lần bị thay thế giữa quá trình bổ sung bản sửa không được trộn vào kết quả cuối.

54 cặp kịch bản gồm menu, 10/30 enemy, burst particle, vẽ qua pointer, pause, story; desktop/laptop/tablet/phone/phone ngang, màn hình DPR cao/4K, CPU native/4×/6× và quality auto/medium/low. Mỗi mẫu có warmup khoảng 2–3 giây và cửa sổ 5 giây. Đo FPS bằng khoảng cách rAF; không dùng thời gian JavaScript thay cho frame time. CPU/GPU counters phụ thuộc host; particle randomness của harness cũ không được seed. Đây là so sánh smoke có kiểm soát cấu hình, không phải thí nghiệm nhân quả hay số đo pin/nhiệt.

Load là median ba trang mới cho mỗi profile, cache tắt, HTML gzip; mobile giả lập mạng 1,6 Mbps, latency 150 ms và CPU 4×. Font được harness thay bằng CSS rỗng với độ trễ xác định. Input latency dừng tại lệnh vẽ trong game, không phải hardware-to-photon latency. Benchmark nhận diện đo thuật toán trong trang; bộ pointer riêng kiểm tra worker thực.

## Kết quả toàn game

| Chỉ số | Trước | Sau |
| --- | ---: | ---: |
| Kịch bản frame thành công | 54/54 | 54/54 |
| Median FPS của 54 kịch bản | 59,8 | 59,8 |
| Khoảng FPS quan sát | 59,6–60,0 | 59,6–60,0 |
| Khoảng frame p95 | 16,7–16,8 ms | 16,7–16,8 ms |
| Tỷ lệ frame >50 ms lớn nhất | 0% | 0% |
| Desktop game-ready, median | 124,5 ms | 100,4 ms |
| Mobile game-ready, median | 1.438,6 ms | 1.443,8 ms |
| Desktop FCP | 196 ms | 156 ms |
| Mobile FCP | 1.564 ms | 1.488 ms |
| HTTP requests / failed requests, mỗi profile | 6 / 0 | 6 / 0 |
| Desktop vẽ, event→draw-command p95 | 17,8 ms | 18,1 ms |
| Mobile CPU 4× vẽ, event→draw-command p95 | 54,1 ms | 53,7 ms |
| Nhận diện, worst p95 native / CPU 4× | 0,2 / 1,0 ms | 0,2 / 0,9 ms |
| HTML raw bytes | 845.582 | 848.057 |
| HTML gzip-9 bytes | 223.656 | 224.760 |

Frame p95 không suy giảm đáng kể: tỷ lệ lớn nhất giữa hai mẫu tương ứng là 1,006, tức thay đổi 16,7→16,8 ms. Không có cơ sở tuyên bố tăng FPS chung khi cả hai bản đã gần trần 60 Hz. Mobile ready tăng 5,2 ms trong lượt này; desktop ready/FCP giảm nhưng số lần lấy mẫu còn nhỏ. Bundle tăng 2.475 byte raw (+0,29%) / 1.104 byte gzip (+0,49%).

CPU không giảm đồng đều: ví dụ main-thread của desktop native menu 4,4→12,7%, desktop CPU 4×/30 enemy 31,1→35,0%; tablet drawing 25,6→23,6%, mobile drawing 24,8→23,8%. Renderer counters cũng dao động mạnh (bao gồm ghi hình và worker). Giữ cả số xấu lẫn số tốt trong [comparison.txt](evidence/comparison.txt); không suy ra mức tiết kiệm pin/CPU chung từ các lượt này. Chạy lại chính baseline trên cùng máy cho menu native 13,0% và story 14,9% (lượt đầu 4,4% và 8,1%); xem [before-repeat.json](evidence/before-repeat.json). Vì vậy chênh lệch CPU menu trong cặp đầu không đủ để quy kết cho thay đổi mã.

Nguồn: [before.json](evidence/before.json), [after.json](evidence/after.json), [build hashes/sizes](evidence/build-sizes.json).

## Phép đo mục tiêu và tính đúng

Một nét stylus 1.200 raw samples; 30 lần warmup, năm batch × 120 lần render cùng geometry. Các số dưới chỉ đo JS gửi lệnh canvas cho nét đứng yên; không bao gồm GPU/raster/display và không đại diện chi phí khi nét thay đổi ở mọi frame. Các số sau tối ưu rất nhỏ, gần giới hạn độ phân giải đồng hồ, nên không dùng tỷ lệ speedup để suy ra FPS.

| Profile | Trước, ms/render | Sau, ms/render |
| --- | ---: | ---: |
| Desktop native | 0,0350 | 0,0008 |
| Tablet CPU 4× | 0,1458 | 0,0042 |
| Mobile CPU 4× | 0,1200 | 0,0025 |

Trong cùng kiểm tra production trên cả ba profile:

- Raw input giữ nguyên đủ 1.200 mẫu; không chỉnh tọa độ cho bộ nhận diện.
- Cache chỉ dựng một lần cho geometry không đổi. Test Node bổ sung kiểm tra endpoint mới, corner và fading stroke.
- Cached Path2D và fallback immediate path khác **0 kênh pixel** trong ảnh so sánh một lần. Readback nằm ngoài phần đo hiệu năng và trên canvas riêng.
- Đổi tùy chọn glow trong khi nền tĩnh, không đổi kích thước: bản cũ repaint 0 lần, bản mới 1 lần.
- Sau reduced effects, 20 vòng update/render: bản cũ repaint nền 20 lần, bản mới 0 lần và update nền 0 lần.
- Diện tích canvas phụ được theo dõi còn giữ sau destroy: desktop 3.508.596→0 pixel; tablet 1.701.280→0; mobile 431.880→0. Đây là kích thước backing store theo dõi, không phải phép đo VRAM/driver hay toàn bộ native memory.

Nguồn: [focused-before.json](evidence/focused-before.json), [focused-after.json](evidence/focused-after.json).

## Regression và khả năng tương thích

Tất cả job cuối thoát 0; [lệnh và exit code](evidence/verification-jobs.json). Các lượt ban đầu bị chặn hoặc bị thay thế được lưu riêng, không được tính là pass.

| Kiểm tra | Kết quả |
| --- | --- |
| Game baseline / cuối | 43/43 → 44/44 suite active; 3 quarantine giữ nguyên |
| Performance follow-up | 13/13; baseline cùng test: 1 pass, 12 fail |
| Nhận diện fixtures | 294/294 |
| Admin backend / UI | 52/52 và 28/28 |
| Game/admin production build; TypeScript | Pass; artifact thử nghiệm riêng |
| Focused production | 3/3 profile, raw 1.200 mẫu, 0 kênh pixel khác biệt |
| Feedback HUD không nới assertion | 82/90 trên baseline → 90/90 |
| QA Chrome cuối | 130/130, 18 layout, 10 viewport chính, 20 stress case |
| Input thực qua Chrome | 104/104 strokes, 5 profile, mouse/touch/pen; worker, Practice, cancel/multitouch/rotation pass |
| Lifecycle production | 3 chu kỳ destroy/recreate; rAF, resize, save callback muộn bằng 0; audio context đóng |
| Planning / whitespace | 67 task, 0 lỗi/0 cảnh báo; git diff --check pass |

Nguồn: [game tests](evidence/after-tests.txt), [regressions trên mã gốc](evidence/regressions-before-final.txt), [regressions mới](evidence/regressions-after.txt), [gesture fixtures](evidence/gestures.json), [admin](evidence/admin-tests-rerun.txt), [HUD trước](evidence/feedback-before.json) / [sau](evidence/feedback-after.json), [QA](evidence/qa-results.json), [pointer](evidence/pointer.json), [lifecycle](evidence/lifecycle.json).

Sau ba chu kỳ warmup và tám chu kỳ gameplay/practice/menu, post-GC heap tăng 219.448 byte ở 320×568 và 239.012 byte ở 1440×900; DOM tăng 0/12 node, listeners tăng 0/0. Soak cast + recorder 30 giây: heap +318.952 byte, DOM +0, listeners −3; có 144 cast và 299 kill. Tất cả dưới ngân sách hiện có. Đây là kiểm tra ngắn và không có một lượt baseline memory-cycle tương ứng, nên không tuyên bố cải thiện toàn bộ heap hoặc loại trừ mọi leak.

Baseline có 43/43 suite game xanh; bản cuối có 44/44, gồm 13 ca performance follow-up. Khi chạy 13 ca này với nguồn baseline, 12 ca thất bại và ca fallback vẽ không dùng Path2D vốn đã đúng tiếp tục pass. Không sửa ngưỡng nhận diện hoặc nới ngân sách frame/memory để làm xanh.

Bộ QA cũ có một precondition sai: yêu cầu logical arena bằng CSS display pixels trước khi xoay. Compact arena đã dùng `arenaZoom` ở baseline, nên điều kiện này báo lỗi dù canvas input sẵn sàng. Đã sửa thành kiểm tra `logical × arenaZoom = display`, đồng thời bổ sung đối chiếu tọa độ center thực tế của InputHandler với sai số ≤10⁻⁶. Test helper còn phải từ chối geometry cũ, mapping lệch, input tắt, resize đang chờ và overlay che canvas. Các assertion xoay máy/pause/hủy nét vẽ/giữ score phía sau không bị thay đổi. Báo cáo lỗi ban đầu được giữ riêng.

Ba quarantine từ baseline vẫn được giữ: `center-cat-boss-tutorial`, `boss-minions-and-scary-face`, `monster-sounds`. Chúng không được tính trong tổng suite xanh.

Physical iOS/Android, Apple Pencil thật, Safari/Firefox, thermal soak, pin và đầu ra âm thanh thực tế vẫn cần kiểm tra thủ công.

## Artifact kiểm thử cục bộ

Bản standalone cuối: [test-results/optimization-2026-12-11/after/arcane-paws-standalone.html](../../test-results/optimization-2026-12-11/after/arcane-paws-standalone.html). Toàn bộ screenshot/build/log đã được chuyển từ thư mục tạm vào `test-results/optimization-2026-12-11` (được gitignore); các đường `/tmp/...` trong JSON ghi lại vị trí lúc đo. Evidence và ảnh đại diện trong thư mục báo cáo được giữ để review cùng mã nguồn. Release được track ở root/dist chưa được ghi đè.
