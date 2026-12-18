# Audio, animation và loading — 17/12/2026

Trung vị ba lượt xen kẽ trước/sau (đơn vị ms trừ FPS và số lệnh canvas):

| Chỉ số | Desktop trước → sau | Mobile mô phỏng trước → sau |
|---|---:|---:|
| Startup | 374.1 → 359.3 | 547.7 → 557.7 |
| Asset sẵn sàng khi vào trận | 1704.1 → 528.8 | 1712.5 → 524.0 |
| Audio: lên lịch spell đầu tiên sau vào trận | 1.50 → 0.10 | 4.10 → 0.20 |
| Audio: lên lịch spell đã warm, P95 | 0.20 → 0.20 | 0.20 → 0.40 |
| JS render mỗi frame | 1.556 → 1.472 | 1.795 → 1.505 |
| Frame time P95 | 18.3 → 18.2 | 18.2 → 18.2 |
| Frame time P99 | 18.6 → 18.5 | 18.6 → 18.7 |
| FPS render thực | 59.9 → 60.0 | 59.9 → 59.9 |
| Lệnh draw canvas/frame | 1402 → 1036 | 972 → 606 |
| Nguồn SFX đang phát sau burst 100 spell | 100 → 48 | 100 → 48 |

Asset khi vào trận giảm khoảng **69%**; main/action đã được chuẩn bị trong menu ở bản sau. Startup dao động nhẹ (mobile tăng khoảng 10 ms trong lần đo cuối), chưa có bằng chứng tăng tốc startup đáng kể. Cảnh 30 enemy giữ khoảng 60 FPS; JavaScript render giảm khoảng **16% trên mobile**, số lệnh draw giảm khoảng **38%**. Frame pacing gần như giữ nguyên. Renderer CPU desktop đo được 18,6% → 21,0%, mobile 83,1% → 82,7%; không kết luận toàn hệ thống giảm CPU.

Lên lịch spell đầu tiên trên mobile giảm từ 4,1 ms xuống 0,2 ms nhờ buffer đã sẵn sàng. Spell đã warm vẫn dưới 1 ms; phần bookkeeping cho giới hạn voice làm tăng nhẹ số đo warm P95 ở vài lượt, không chứng minh giảm độ trễ tới loa. Browser báo trung vị base latency 5,33 ms và output latency 24 ms cho cả hai bản. Khi autoplay khóa, số nguồn được xếp hàng giảm từ 5 xuống 0. Sau burst 100 spell, bản trước còn 100 nguồn sprite, bản sau giữ tối đa 48 nguồn SFX.

Bản tối ưu dùng lại một AudioContext, các bus volume và AudioBuffer đã decode. Không tạo HTMLAudioElement cho mỗi lần thi triển phép. Mỗi AudioBufferSourceNode/OscillatorNode chỉ dùng một lần theo vòng đời Web Audio và được ngắt kết nối khi kết thúc.

- Giới hạn **48 nguồn SFX**, bao gồm âm thanh sprite, tiếng mèo và âm thanh tổng hợp. Khi quá tải, dừng nguồn cũ nhất; nhạc nền và tiếng vẽ liên tục được quản lý riêng. Gom tiếng spawn trong cửa sổ 65 ms; giữ cơ chế gom tiếng hit/death đã có.
- Khởi tạo context với `latencyHint: 'interactive'`. Khi autoplay còn khóa, bỏ cue đã cũ, không xếp hàng hàng loạt để phát sau khi mở khóa. Các listener mở khóa được gỡ sau khi context thực sự chạy. Mute và volume vẫn dùng SettingsStore hiện có và được kiểm tra qua reload.
- Dừng one-shot cũng hủy hiệu lực fanfare còn chờ. Buffer tiếng mèo thật có cleanup như các SFX khác. `audioSystem.getAudioStats()` cung cấp số voice hiện tại/đỉnh, số nguồn bị thay thế và latency do trình duyệt báo.
- Combo, máu boss và thanh độ chính xác tập vẽ dùng `scaleX`; minh họa đũa phép dùng translate và opacity. Đọc kích thước các dock trước khi ghi CSS; bỏ ghi dataset lặp lại và đo input trước khi chạy hiệu ứng spring.
- Từ **12 enemy**, giảm trang trí và chi tiết mặt của enemy thường. Giữ hình dáng, màu archetype, ánh nhìn, răng nanh, rune, mặt boss, power-up và biểu cảm trúng đòn. Simulation và nhận dạng gesture không thay đổi.
- Reduced motion của hệ điều hành được kết hợp với cài đặt trong game, áp dụng cho canvas, background, feedback, CSS và story/victory; theo dõi thay đổi trong phiên và gỡ listener khi destroy. Bỏ rung mắt, miệng và nhấp nháy trang trí còn sót lại.
- Menu chỉ tải sheet idle. Sau khi asset hiện tại hoàn tất, đợi 750 ms rồi dùng idle callback để chuẩn bị sheet action cho màn tiếp theo. Sau tương tác mở khóa âm thanh, chuẩn bị `main` dùng thường xuyên. Không speculative preload khi Save-Data/2G hoặc tab ẩn; công việc cũ được hủy khi đổi scene/destroy.
- Không dựng trước texture glow của enemy khi mở menu/story. Chuẩn bị trước frame combat đầu tiên và dựng lại khi quality/DPR đổi trong combat.
- Chỉ tải audio thuộc manifest hiện tại hoặc `main` dùng lại. Giữ giới hạn cache PCM 64 MiB/hai sheet, cache sprite và dedup request đã có. Build single-file vẫn giữ hợp đồng chạy offline; JavaScript chưa tách chunk theo scene.
- Có trạng thái khởi động ngay trong HTML, thông báo asset đang tải và thông báo lỗi có nút **Thử lại**. Retry bỏ negative cache của đúng asset lỗi; asset thành công được dùng lại. Hình vector/âm thanh tổng hợp tiếp tục phục vụ trong lúc tải/lỗi, và `file://` dùng các fallback này mà không báo lỗi asset giả.

Số đo tổng hợp nằm trong [comparison.json](comparison.json); dữ liệu gốc ở [media-loading.json](media-loading.json), [game-loop.json](game-loop.json) và [unit-tests.json](unit-tests.json). Ảnh kiểm tra: [lỗi asset và nút thử lại](screenshots/asset-retry.png), [standalone offline có nhiều enemy](screenshots/offline-crowd.png).

## Cách đo và giới hạn

Chrome headless trên Apple M4, desktop 1440×900 @2×; mobile 390×844 @3× và CPU throttle 4×. Mỗi cấu hình có ba lượt, xen kẽ trước/sau. Bản trước được build từ commit `963f7e204147cb0a6f22ec5dcf78a9826c66e7c6`, trước khi sửa workspace.

Startup tính từ navigation đến game được expose và chạy; phép đo asset bao gồm transfer/decode. Mạng loading: cache lạnh, latency 40 ms, download 1.000.000 byte/s; Google Fonts được stub. Thời gian vào trận được đo sau cùng cửa sổ tương tác menu 1,6 giây ở cả hai bản: lợi ích là chuyển việc tải ra trước lúc vào trận, không làm byte tải qua mạng biến mất. Raw JSON giữ duration và transfer size của từng tài nguyên.

Audio latency đo từ lời gọi `playSpell()` đến `source.start()` đầu tiên; `baseLatency`/`outputLatency` được ghi riêng. Đây là độ trễ lên lịch và thông tin browser, **chưa đo âm thanh thực tế tới loa**. Mỗi lượt đo 20 lần thi triển phép đã warm buffer và burst 100 spell. Autoplay dùng `document-user-activation-required`, mở khóa qua sự kiện input đáng tin cậy của Chrome.

Frame benchmark dùng 30 enemy đứng yên, 60 FPS, recorder tắt; desktop ép quality high, mobile medium; warmup hai giây rồi đo bốn giây. Báo cáo cả khoảng thời gian giữa các frame render thật, CPU update/render và số lệnh canvas; thời gian JavaScript render không bao gồm toàn bộ raster/GPU. Kết quả không thay thế phép đo điện thoại thật hoặc tình huống nhiệt độ cao.

Chrome CDP ở môi trường này đổi `prefers-reduced-motion` nhưng không tự phát `MediaQueryList.change`. Kiểm tra đổi OS trong phiên gửi `change` trên MediaQueryList thật sau khi đổi media override; giới hạn này được ghi trong JSON. Kiểm tra tải lại trang với reduced motion bật dùng media query thực.

## Chạy lại

```sh
npm test
npm run build
npm run perf:media -- --trials 3 --out test-results/media-loading.json
node scripts/bench-game-loop.mjs --root dist --profiles desktop,mobile --scenarios play30 --seconds 4 --trials 3 --out test-results/media-loop.json
```

Thêm `--baseline-root /path/to/before-dist` vào hai benchmark để so sánh. Bộ kiểm tra media còn thử request PNG/MP3 thất bại rồi phục hồi, lưu mute/volume qua reload, reduced motion và bản standalone `file://` không fetch asset cục bộ. Ba suite cũ đang quarantine được liệt kê trong báo cáo test; không tính chúng là đã chạy thành công.
