# Arcane Paws — kiểm thử sau tối ưu, 18/12/2026

**Chưa đạt gate phát hành:** hành trình vẽ liên tiếp còn lỗi resize hủy nét đã tồn tại trên baseline; soak ngắn vượt budget DOM. Bộ benchmark đã thu thập đủ mẫu, chưa xác nhận performance regression mới từ các candidate. [Quy trình chạy lại](POST-OPTIMIZATION.md) và [mẫu phiên UX](UX-SESSION.csv) được bổ sung cùng runner `npm run perf:post`.

## Phạm vi và bằng chứng

So sánh bản trước `34e8de9` với bản sau tối ưu `c6c9d1c`, build bằng cùng Node/dependencies, không dùng các file benchmark lịch sử làm kết quả mới. Các thay đổi trong phiên này nằm ở test harness và tài liệu; không thay đổi game hoặc các HTML distribution đang track. [Build record và SHA-256](evidence/post-optimization-2026-12-18/builds.json).

Môi trường: Chrome 159.0.8154.108 headless, macOS/Darwin arm64, Apple M4 10 core, RAM 32 GB, GPU ANGLE Metal trên M4, Node 22.22.3. Tablet/mobile là viewport và input giả lập trên host. Chưa đo power/thermal/background-app load, GPU hardware utilization hay độ trễ màn hình vật lý.

Benchmark dùng 3 trial × 10 giây sau 2 giây warmup, high/60 FPS, CPU 1×, seed cố định. Hai tải: 10 enemy đứng yên và 30 enemy kèm particle; không spawn/damage/recorder trong timing. Trước/sau chạy luân phiên, không chạy đồng thời các bộ kiểm thử. Recognition là 8 nét/trial ở pha riêng; input-to-ink dừng tại lệnh vẽ, không phải scanout. Cache browser tắt, fonts stub; đây không phải tải qua production CDN hoặc cold OS cache.

## Benchmark trước/sau

<!-- BENCHMARK:START -->
**36/36 mẫu hoàn tất, 0 lỗi thực thi; 288/288 nét template đúng trong fixture benchmark.** Bắt đầu 07:29:14 18/12/2026 (Việt Nam). Đây là trạng thái thu thập dữ liệu, không phải gate phát hành.

Mỗi ô là **trước → sau**, median 3 trial. [Bảng đầy đủ, gồm % thay đổi](evidence/post-optimization-2026-12-18/BENCHMARK.md), [raw JSON, sample counts và min/max](evidence/post-optimization-2026-12-18/benchmark.json).

| Profile / enemy | Average FPS | FPS 1% low | Frame p95 ms | Frame p99 ms |
| --- | --- | --- | --- | --- |
| desktop/10 | 60.00 → 60.00 | 55.66 → 56.02 | 17.50 → 17.50 | 17.60 → 17.70 |
| desktop/30 | 60.00 → 60.00 | 54.79 → 55.66 | 17.30 → 17.50 | 17.60 → 17.70 |
| tablet/10 | 60.00 → 60.00 | 53.91 → 55.92 | 17.40 → 17.40 | 17.90 → 17.70 |
| tablet/30 | 60.00 → 59.90 | 56.07 → 49.26 | 17.40 → 17.30 | 17.70 → 17.60 |
| mobile/10 | 60.00 → 60.00 | 53.57 → 56.23 | 17.40 → 17.40 | 17.60 → 17.70 |
| mobile/30 | 60.00 → 60.00 | 56.18 → 54.95 | 17.40 → 17.30 | 17.60 → 17.60 |

| Profile / enemy | Input → ink p95 ms | Recognition p95 ms | JS heap MiB | Ready ms | Renderer CPU % | GPU-process CPU % |
| --- | --- | --- | --- | --- | --- | --- |
| desktop/10 | 18.00 → 18.00 | 17.40 → 17.00 | 4.71 → 5.79 | 101.60 → 115.40 | 21.20 → 20.60 | 33.40 → 34.10 |
| desktop/30 | 18.60 → 18.50 | 17.40 → 17.00 | 6.47 → 4.70 | 103.20 → 101.00 | 23.30 → 22.40 | 28.60 → 27.10 |
| tablet/10 | 51.00 → 51.00 | 16.90 → 17.60 | 5.33 → 5.05 | 105.40 → 108.50 | 23.40 → 22.50 | 33.00 → 34.20 |
| tablet/30 | 51.30 → 32.90 | 17.20 → 17.00 | 6.68 → 6.97 | 109.30 → 102.20 | 23.60 → 23.00 | 28.90 → 28.10 |
| mobile/10 | 51.10 → 51.20 | 17.00 → 17.30 | 5.45 → 5.59 | 101.60 → 106.80 | 23.90 → 23.80 | 36.50 → 35.80 |
| mobile/30 | 51.40 → 51.20 | 17.70 → 17.80 | 6.36 → 5.92 | 106.10 → 103.80 | 23.80 → 23.20 | 29.70 → 28.80 |

CPU 100% = một core; cột GPU-process vẫn là CPU. **Physical input-to-visual và GPU hardware utilization chưa đo.** Heap là endpoint không ép GC; recognition chỉ 8 mẫu/trial, không phải accuracy của người chơi.

Cải thiện quan sát được: desktop/30 renderer CPU 23,30% → 22,40% (giảm 3,86% tương đối); endpoint heap 6,47 → 4,70 MiB (giảm 27,32%). Tablet/30 input-to-ink p95 51,30 → 32,90ms (giảm 35,87%), nhưng hai khoảng min/max đều xấp xỉ 32,70–51,30ms nên chưa chứng minh cải thiện ổn định. Không có bằng chứng tăng FPS trung bình đáng kể trên host đang cap 60 FPS.

Candidate cần chạy lại (ngưỡng phát hiện là 10%, không phải kết luận nhân quả):

| Kịch bản | Chỉ số | Trước | Sau | Thay đổi |
| --- | --- | --- | --- | --- |
| desktop/10 | JS heap at end (no forced GC) (MiB) | 4.71 | 5.79 | 23.03% |
| desktop/10 | Initial game ready (ms) | 101.60 | 115.40 | 13.58% |
| desktop/10 | First rAF after game ready (ms) | 107.20 | 121.10 | 12.97% |
| tablet/30 | FPS 1% low (fps) | 56.07 | 49.26 | -12.15% |

Loading và first-rAF callback cùng phản ánh một nhóm startup; không tính thành hai lỗi độc lập. Các range heap/loading/1% low có giao nhau và cửa sổ chỉ 10 giây. Chưa xác nhận performance regression mới hoặc memory improvement bền vững; cần 60 giây × 3, allocation/GC trace và thiết bị thật.
<!-- BENCHMARK:END -->

## Gameplay, responsive và regression

<!-- QA:START -->
| Kiểm tra | Kết quả thực thi |
| --- | --- |
| Node | **50/50 suite pass**, 3 suite cũ quarantined, không chạy; [report](evidence/post-optimization-2026-12-18/node.json), [log](evidence/post-optimization-2026-12-18/node.log) |
| Build | Hai revision production + export standalone trong thư mục riêng; SHA-256 ở build record |
| Benchmark | **36/36 mẫu hoàn tất**, **288/288** nét template đúng trong fixture; không suy thành tỷ lệ đúng của người chơi |
| QA hành trình bản sau | **33 pass / 3 fail**, phone 320×568, tablet 768×1024, desktop 1440×900, cộng 3 layout xoay; [JSON](evidence/post-optimization-2026-12-18/qa-final.json), [JUnit](evidence/post-optimization-2026-12-18/qa-final.xml) |
| Đối chiếu bản trước | **11 pass / 1 fail**, 320×568 và 568×320; cùng lỗi vẽ; [JSON](evidence/post-optimization-2026-12-18/qa-baseline.json) |
| Gameplay ngoài lỗi vẽ | Shortcut/alternate activation, natural spawn trước vòng vẽ, multi-hit 3 enemy/1 cast, combo 4→5 và multiplier 1→2, collision mất HP, heal/freeze/pushback, pause/resume, restart/play again, chuyển màn 1→2 và game over qua các oracle đã thực thi |
| UI responsive | Menu/dialog, HUD/rune pad, keyboard focus, resize/rotation và safe-area simulation qua tại 6 layout của lượt cuối; không có pixel baseline hoặc thiết bị thật |
| Offline standalone | Pass trong lượt QA trung gian, worker hoạt động, cast được, không có remote request; không chạy lại ở lượt `--journeys-only` |
| Memory | 2 bài lifecycle trong budget; sustained casting +54 DOM node, fail budget 30; số liệu ở dưới |
| Runtime | 0 unhandled JS errors trong các hành trình đã chạy; timeout gesture vẫn tính là fail |

**Lỗi còn tồn tại: resize hủy nét đang vẽ.** Trong Endless, vẽ tuần tự ngang, dọc, V, caret, sét, tim, tròn rồi xoắn. Bản sau ở cả ba viewport chỉ trả 7 callback; trace ghi `Game.resize → cancelStroke` khi nét xoắn còn 3/8/14 điểm tùy viewport. Bản trước ở 320×568 cũng chỉ trả 7 callback và hủy nét khi có 2 điểm. Đây là lỗi có sẵn tại viewport đã đối chiếu, không phải bằng chứng regression gameplay mới do `c6c9d1c`. Cần điều tra tiếp sự thay đổi layout gây resize. Chưa đối chiếu gameplay baseline ở hai viewport lớn.

Các test shortcut/combo/pause chạy độc lập để timeout vẽ không che các kết quả khác. Ba failure ở lượt cuối đều là hành trình vẽ này; không tự skip, xóa test hay nới budget. Gameplay fixture không thay thế chơi trọn các màn/boss thật. Các gói QA mặc định vẫn có toàn ma trận 18 layout; lượt xác minh cuối dùng subset 6 layout và không được báo là toàn bộ ma trận xanh.

Ảnh từ fixture QA: [menu phone](evidence/post-optimization-2026-12-18/screenshots/320x568-menu.png), [HUD desktop](evidence/post-optimization-2026-12-18/screenshots/1440x900-playing.png), [rune pad tablet](evidence/post-optimization-2026-12-18/screenshots/768x1024-alternative-input.png), [hành trình mất nét](evidence/post-optimization-2026-12-18/screenshots/failure-5.png). Chỉ ảnh đại diện được lưu trong docs; toàn bộ ảnh ở `test-results/post-qa-final/screenshots`. Chúng không phải đánh giá UX người thật.
<!-- QA:END -->

Lần đầu chạy toàn ma trận ghi 81 pass/59 fail. Đây không phải 59 regression do tối ưu: oracle cũ kiểm tra cả control bên trong disclosure đang đóng, focus vào Settings chưa mở, chưa đợi animation 350ms; fixture chuyển màn cũng bỏ qua chọn nâng cấp. Sau khi sửa thao tác test, các nhánh này qua ở phone/tablet/desktop đại diện. Không nới budget hoặc sửa production để làm xanh. [Lần đầu](evidence/post-optimization-2026-12-18/qa-initial.json), [lượt xác minh trung gian](evidence/post-optimization-2026-12-18/qa-corrected.json). Hai lượt khác phạm vi nên không dùng chênh lệch số pass/fail làm % cải thiện sản phẩm.

Hai lỗi của công cụ đo được sửa và có regression tests: wrapper recognizer làm mất tham số viewport; first-frame marker lấy rAF timestamp thay cho thời điểm callback, có thể cho giá trị trước game ready. Các marker first-frame trong evidence trung gian không được dùng để đánh giá trước/sau. Lượt benchmark cuối dùng cùng harness đã sửa cho cả hai revision. [Reproduction viewport trên mã cũ](evidence/post-optimization-2026-12-18/harness-before.json), [marker lỗi trong lượt đã dừng và loại khỏi so sánh](evidence/post-optimization-2026-12-18/harness-timing-before.json).

## Memory và vấn đề còn tồn tại

Lượt QA trung gian, post-GC sau ba warmup cycles:

| Bài đo | Heap tăng | DOM tăng | Listener tăng | Kết quả |
| --- | --- | --- | --- | --- |
| Phone 320×568, 6 cycles | 213.500 byte | 0 | 0 | Trong budget |
| Desktop 1440×900, 6 cycles | 214.012 byte | 0 | 0 | Trong budget |
| Desktop casting 10 giây sau warmup 6 giây, recorder bật | 207.804 byte | **54** | 0 | **DOM vượt budget 30 node** |

Soak trên thực hiện 64 casts/124 kills. Một lượt độc lập trước đó cũng tăng 54 node. Đây là failure thực đo; chưa đủ chứng minh leak hoặc quy cho tối ưu, vì còn thiếu đối chiếu retained-memory trên baseline và soak dài với retainer snapshots. Endpoint heap trong benchmark không ép GC, không được dùng thay cho retained heap, process RSS hoặc VRAM.

## UX và thiết bị chưa đo

| Hạng mục | Trạng thái |
| --- | --- |
| Thời gian người chơi bắt đầu chơi | Chưa đo |
| Tỷ lệ hoàn thành/skip/abandon tutorial | Chưa đo |
| Số nét sai và nhận nhầm của người chơi | Chưa đo |
| Nhận biết mục tiêu, sử dụng ba phép hỗ trợ | Chưa đo với người thật; automation kiểm tra logic riêng |
| Độ rõ HUD, hiểu phản hồi | Chưa có đánh giá của người chơi |
| Touch/stylus trên phần cứng thật, Safari/Firefox | Chưa kiểm tra |
| Physical input-to-visual, GPU hardware utilization | Không có phép đo hỗ trợ trong phiên này |

Số người tham gia **0**; không có tỷ lệ hoặc rating UX được suy ra từ bot, screenshots hay Node tests. [CSV](UX-SESSION.csv) chỉ có header. Quy trình UX quy định task, clock, mẫu số completion/error rate, tiêu chí đúng/sai và thứ tự AB/BA trước/sau.

## Bước tiếp theo

1. Ưu tiên lỗi input trong Endless: ổn định arena/rail HUD khi chuyển từ circle sang spiral, đối chiếu layout resize và `cancelStroke`; giữ thao tác hủy nét khi xoay/resize màn thật. Thêm regression case không mất nét khi feedback nội bộ đổi kích thước. Chưa thay đổi production trong phiên kiểm thử này.
2. Chụp heap/DOM retainers và soak 15–30 phút với audio/recorder; kiểm tra 54 node là tích lũy, cache hữu hạn hay UI transient. Chạy cùng bài trên baseline trước khi gọi là regression.
3. Chạy lại performance candidate ≥60 giây × 3 lần với trace; xem cả chênh lệch tuyệt đối và min/max. Pre-register thêm tải 50/100 enemy bằng benchmark combat có sẵn để thấy giới hạn bên ngoài cap 60 FPS, không thay bài đo sau khi xem kết quả.
4. Đo thiết bị yếu nhất được hỗ trợ, mạng production cold/warm, Safari/Firefox và stylus thật; quay ≥240fps nếu cần physical latency.
5. Thực hiện phiên UX người mới theo protocol. Chỉ chọn tối ưu rendering, collision, worker hoặc asset tiếp theo khi dữ liệu xác định nút thắt.
