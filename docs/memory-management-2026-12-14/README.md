# Memory management và asset lifecycle — 14/12/2026

Đã giảm asset còn giữ ở Menu, thêm preload theo màn, cache có giới hạn và cleanup khi rời trận/hủy game. Kiểm tra Chromium 10 vòng trước/sau và stress 30 vòng không thấy tăng trưởng kéo dài về listener, DOM, canvas hoặc buffer asset trong kịch bản này. JS heap không giảm: bộ quản lý mới có overhead nhỏ, cần xét cùng phần native memory đã giải phóng.

## Thay đổi

- `SceneAssets` khai báo asset theo Menu / Story / Gameplay / Practice / Game Over / Victory. Năm màn chơi dùng chung hai sheet Momo và audio `main`/`end`; bối cảnh và enemy được vẽ thủ tục nên không có bộ texture riêng cho từng level. Callback bắt đầu level khởi động preload; không tạo bản sao cho mỗi level. Pause giữ nguyên tài nguyên để Resume.
- Menu chỉ tải sheet idle; sheet hành động tải khi cần; sheet `main-png-sprite.png` không được animation nào dùng nên không preload. Intro và Victory audio tải khi vào màn tương ứng. Gameplay tiếp tục dùng vector/audio thủ tục trong lúc tải hoặc khi asset không khả dụng, kể cả bản `file:` offline.
- Một promise đang tải cho mỗi image/audio sheet; kết quả đã có được tái sử dụng. Lỗi được ghi nhớ 60 giây; input ngoài manifest bị từ chối. Image có deadline 8 giây, audio fetch có deadline 10 giây. Chuyển màn hủy request không còn cần; generation token chặn completion cũ cập nhật màn mới. Decode native không thể hủy giữa chừng; kết quả đến muộn bị bỏ hoặc đóng.
- Progress `completed/total` lấy từ job tải/decode đã settle, kèm số thất bại. Không dùng timer hay phần trăm giả lập; đây là số asset hoàn tất, không phải số byte truyền.
- Image dùng `ImageBitmap.close()` khi có hỗ trợ, với budget decoded 16 MiB. Trình duyệt cũ giữ Image fallback và bỏ tham chiếu khi giải phóng. Callback và timeout của image luôn được gỡ. Heap snapshot trong quá trình kiểm tra phát hiện Image bỏ `src` tạo broken-image shadow tree được Chromium giữ qua `ViewportChangeListener`; đường giải phóng mới tránh việc này.
- Audio giữ tối đa hai sheet PCM / 64 MiB, ưu tiên tái sử dụng `main` qua các lượt chơi và bỏ sheet thuộc màn trước. One-shot hoàn tất được disconnect, bỏ buffer và handler; BGM stop/pause disconnect source và bỏ buffer. Resume giữ đúng nhạc boss. AudioContext được đóng khi destroy.
- `CanvasCache` dùng LRU, giới hạn entry và byte; eviction, thay thế, đổi DPR và clear đều đặt canvas về `0×0`. Cache enemy: 128 entry / 8 MiB; particle/projectile head: 256 / 8 MiB; halo: 32 / 3 MiB; danger vignette: 4 / 64 KiB. Một raster đơn lớn hơn budget được giữ để caller vẽ ngay; các raster hiện dùng đều nhỏ hơn giới hạn. Cache enemy dùng chung được giải phóng khi Game sở hữu cuối cùng bị hủy.
- Về Menu: trả entity về pool, giới hạn pool còn 40 enemy / 50 projectile, xóa hiệu ứng/input/spawn queue, hủy upgrade timer/story/recording và bỏ clip. Game Over giữ cảnh cuối để render; Restart reset entity và effects; Pause giữ scene. Destroy xóa cả pool và backing store.
- Upgrade timer chuyển vào `ResourceScope`; cleanup listener/rAF/timer/interval hiện có được giữ và kiểm tra lại. Clip completion cũ không được gắn Blob vào lượt chơi mới hoặc Game đã destroy. Đóng clip gỡ source video, gọi `load()` để nhả decoder và revoke Blob URL.
- Giảm allocation trong hot path: cập nhật `_headAnchor` tại chỗ, tái sử dụng danh sách enemy rỗng, bảng màu wand và các bảng nhạc procedural. Giữ pool entity/particle và frame callback đã bind sẵn.

## So sánh tài nguyên

Baseline: build tại commit `00916131219644dd6f9c4c9d7eb0d87359ea0410`. Chromium Chrome/158.0.8127.108, Node v22.22.3, Apple M4, viewport mobile. Mỗi vòng: Menu → Gameplay → Pause → Resume → Game Over → Restart → Menu. Tạo 12 enemy và cast thật; Restart tạo lại 12 enemy để phát hiện scene bị giữ sau khi về Menu.

Sau vòng thứ 10, ở Menu:

| Đại lượng | Trước | Sau |
| --- | ---: | ---: |
| JS heap sau GC | 4.324 MiB | 4.435 MiB |
| PCM sheet đã decode | 32.663 MiB / 4 sheet | 16.674 MiB / 1 sheet |
| Sprite sheet đã decode | 19.849 MiB / 3 sheet | 0.807 MiB / 1 sheet |
| Enemy còn active | 12 | 0 |
| One-shot còn được giữ | 15 | 0 |
| Listener toàn document, gồm probe | 184 | 163 |

Ước tính PCM + sprite còn giữ giảm khoảng 35 MiB, từ 52,5 xuống 17,5 MiB. Số này không bao gồm cat buffer dùng chung, browser image cache, GPU allocation hoặc video decoder.

Heap Menu sau từng vòng (MiB), cùng DOM/listener của bản sửa:

| Vòng | Heap trước | Heap sau | DOM node sau | Listener sau |
| --- | ---: | ---: | ---: | ---: |
| 1 | 3.743 | 3.810 | 2584 | 163 |
| 2 | 3.839 | 3.932 | 2572 | 163 |
| 3 | 3.972 | 4.071 | 2572 | 163 |
| 4 | 4.015 | 4.121 | 2572 | 163 |
| 5 | 4.085 | 4.198 | 2564 | 163 |
| 6 | 4.118 | 4.217 | 2564 | 163 |
| 7 | 4.125 | 4.225 | 2564 | 163 |
| 8 | 4.155 | 4.284 | 2564 | 163 |
| 9 | 4.286 | 4.396 | 2572 | 163 |
| 10 | 4.324 | 4.435 | 2572 | 163 |

Chênh lệch từ vòng 3 đến vòng 10 ở cùng giai đoạn:

| Giai đoạn | Heap trước Δ KiB | Heap sau Δ KiB | Listener sau Δ |
| --- | ---: | ---: | ---: |
| gameplay | 378.3 | 475.5 | 0 |
| pause | 376.6 | 394.7 | 0 |
| resume | 377.3 | 317.2 | 0 |
| gameover | 385.1 | 556.9 | 0 |
| restart | 364.5 | 373.1 | 0 |
| menu | 360.9 | 372.6 | 0 |

Heap Menu tăng 360.9 KiB trước và 372.6 KiB sau. Stress 30 vòng tăng tổng 514.7 KiB từ vòng 3; heap vòng 20 là 4.550 MiB, vòng 30 là 4.574 MiB, chỉ tăng 24.7 KiB trong 10 vòng cuối. DOM giảm 8 node, listener không tăng, byte canvas/audio/image giữ nguyên. Mẫu này phù hợp với warmup rồi ổn định trong workload đã chạy; chưa phải chứng minh không có leak ở mọi tình huống.

Sau `destroy()`, bản sửa còn **0** rAF, timer, interval, active entity, pool entry, image job, image sheet, PCM sheet, one-shot, recorder stream và byte canvas game/particle/enemy cache. AudioContext đóng. Baseline vẫn giữ 3 image sheet (~19,85 MiB) và 12 enemy khi Game còn được debugger giữ tham chiếu. Listener probe/browser vẫn có thể tồn tại; listener Game được gỡ.

Menu còn một rAF phục vụ cảnh nền và một interval refresh LiveOps của UI; đây là tài nguyên instance đang dùng. Pause có 0 rAF game.

## Kiểm chứng và chạy lại

`npm test`: **47/47 suite đang bật pass**, gồm 10 kiểm tra asset lifecycle mới; 3 suite quarantine có sẵn không được chạy. `npm run build` pass và cập nhật cả các file standalone được repository theo dõi. Kiểm tra browser desktop/mobile + standalone offline pass; tạo/hủy Game ba lần pass, không tích lũy listener, rAF hay context audio.

```sh
npm run build
npm run test:memory
npm run test:memory:browser
node scripts/validate-memory.mjs --root dist --cycles 30 --assert --out test-results/memory-stress.json
node scripts/validate-lifecycle.mjs --root dist --assert --out test-results/memory-lifecycle.json
```

Có thể thêm `--snapshot` để lưu heap snapshot trước teardown. Browser test cần Chrome cài sẵn và quyền mở HTTP server loopback; không cài dependency mới.

Dữ liệu đầy đủ tại [before.json](before.json), [after.json](after.json), [stress-30.json](stress-30.json), [teardown.json](teardown.json) và [interactions.json](interactions.json). Mỗi mẫu lưu heap sau hai lần GC, DOM/listener, pending rAF/timer/interval, pool/entity, byte audio/image/canvas và trạng thái recorder. Các JSON có mọi giai đoạn của mọi vòng. Performance probe được xóa các mảng mẫu tạm trước phép đo để tránh tính tăng trưởng của benchmark.

Đây là test headless và combat tổng hợp ngắn; không phải peak-memory benchmark hay kiểm chứng Safari/iOS trên thiết bị thật. Byte native được ước tính từ kích thước decoded; GC không buộc browser/GPU trả ngay toàn bộ memory về hệ điều hành. Ngưỡng regression hiện tại: heap Menu sau warmup tăng dưới 2 MiB, DOM tăng tối đa 10 node, listener không tăng, cache không vượt budget và teardown trả tài nguyên về 0.
