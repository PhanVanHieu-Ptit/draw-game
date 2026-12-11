# Arcane Paws — kiểm toán hiệu năng và UX, 11/12/2026

## Phạm vi và nguyên tắc

Baseline: `48f3cc702e471f7be0caaa805d70f19c9b17d958`, working tree sạch trước khi triển khai. Rà soát kiến trúc `main.js`, `src/`, CSS/HTML, hợp đồng `shared/`, ranh giới admin/API, cơ chế build và QA; đọc sâu các đường nóng rendering, input, nhận diện, spawning, collision, hiệu ứng và vòng đời. Danh mục mã nguồn nằm trong [evidence/source-inventory.txt](evidence/source-inventory.txt).

Giữ Canvas 2D/JavaScript hiện có, không thêm dependency. Không sửa ngưỡng/template nhận diện, combat, damage, tốc độ enemy, luật spawning, điểm/combo, save schema, Story, Endless, Daily/Weekly, Boss Rush hoặc Practice. Các thay đổi chất lượng chỉ tác động trình bày. Build thử nghiệm và export standalone được thực hiện trong thư mục tạm; các release được track ở `dist/` và HTML gốc không bị ghi đè.

Kế hoạch và phạm vi file: [PLAN.md](PLAN.md). Số đo cuối và trạng thái kiểm chứng: [MEASUREMENTS.md](MEASUREMENTS.md).

## Vấn đề theo mức độ

| Mức | Vấn đề và tác động | Xử lý / kiểm chứng |
| --- | --- | --- |
| Critical | Chưa tìm thấy lỗi mức Critical được tái hiện trong phạm vi lần kiểm toán này. | Không suy diễn rằng toàn bộ game không còn lỗi. |
| High | `Enemy.onGoldenEscape` là callback ở cấp module giữ closure đến Game; sau `destroy()` vẫn có thể giữ cả hệ thống và buffer. | Gắn callback với owner; destroy chỉ xóa callback của chính instance, không xóa callback của instance khác. Test hồi quy kiểm tra cả hai trường hợp. |
| High | Accessor `shadowBlur` trên canvas context giữ callback quality đến Game cũ; canvas DOM còn sống sau destroy, và marker cũ ngăn instance mới cài policy khác. | Tháo accessor/marker khi destroy. Marker có thể được xóa; canvas tái sử dụng nhận đúng policy mới. Test native accessor, destroy và reinstall. |
| High | Khi có cấu hình publish, startup thay `game.settings` sau khi Game/UI đã subscribe. Listener UI tiếp tục bám store cũ; mute, alternative input, assist, reduced motion có thể không đồng bộ; subscription mới không được cleanup. | Áp dụng defaults ngay trên store hiện có. Bảo toàn lựa chọn đã lưu và lựa chọn trong lúc tải. Test store identity, hai subscriber, unsubscribe, sanitized values và không tự ghi defaults vào storage. |
| Medium | Mỗi khung vẽ lại chạy RDP, cấp phát mảng và dựng đường cong dù stylus đứng yên; nét đang mờ cũng dựng lại hình học. | Giữ geometry/Path2D đến khi có dữ liệu hình học mới; nét mờ tái sử dụng đường vẽ. Không thay raw recognition input. Đo JS submission riêng, kiểm tra raster parity và mẫu đầu vào. |
| Medium | Đổi tùy chọn đồ họa không đổi kích thước có thể không làm mới cache nền; người chơi nhìn hình cũ. | Invalidate cache khi quality hoặc tùy chọn nét vẽ/reduced effects thay đổi. Kiểm tra production: repaint đúng một lần. |
| Medium | Reduced effects chưa dừng nền gameplay và chưa cập nhật lựa chọn reduced motion cho LiveOpsEffects. Quality Low có thể bị cài đặt screen shake bật lại. | Dừng update và repaint nền trang trí, truyền reduced motion đến LiveOpsEffects, kết hợp lựa chọn người chơi với policy của tier. Giữ animation và thông tin cần cho combat. |
| Medium | Nền sân thượng có thể cache trúng khung chớp sét rồi giữ sáng khi animation bị tắt. | BackgroundRenderer bỏ flash trên nền tĩnh; test tái hiện với lightning đang active. |
| Medium | Header mobile khi có bảo vệ/combo cao 55–56 px nhưng chỉ chừa 52 px, đè lên threat rail 3–4 px. | Tăng reservation thành 60 px; giữ nguyên assertion không chồng lấn, control ≥44 px và diện tích chơi tối thiểu. Bộ feedback 90 assertion kiểm tra cả compact/standard, portrait/landscape. |
| Medium | Refresh live ops, listener fullscreen và delayed victory audio chưa có owner hoàn chỉnh. Audio thắng có thể phát khi đã rời màn kết quả. | Đưa interval/listener vào ResourceScope; ScreenMode được hủy cùng game; timer chiến thắng bị hủy khi exit/destroy. Chặn startup tiếp tục sau destroy. |
| Medium | Fallback nhận diện dùng timer không nằm trong `pending`; destroy không hủy timer và Promise chỉ settle khi callback chạy. | Theo dõi worker/fallback jobs chung một map, hủy timer và resolve `null` ngay khi destroy, kể cả sau worker failure. |
| Medium | `destroy()` mới clear particle đang chạy; lightmap, nền, halo và cache sprite vẫn có backing store khi embedder/debugger giữ Game. | Reset kích thước canvas phụ về 0, clear map/context và callback của particle system. Không reset canvas DOM dùng chung giữa hai instance. Đo số pixel buffer còn giữ trước/sau. |
| Medium, còn lại | Particle pool tràn dùng `copyWithin`, O(n) mỗi lần thay particle; capture highlight, blur và raster trên màn hình DPR cao vẫn có chi phí lớn. | Pool/cache đều có giới hạn; stress test và số đo còn đi kèm. Chưa thay thuật toán recycle hoặc chính sách ghi highlight vì chưa có số đo chứng minh chúng là nút nghẽn cần đổi trong vòng này. |
| Medium, còn lại | Admin Gameplay timeline cập nhật state ở cấp trang 100 ms/lần; validate/JSON.stringify lại dữ liệu cấu hình. Một số loader từng trang chưa chống response cũ khi đổi environment nhanh. | Nợ kỹ thuật được xác định bằng source inspection, chưa profile tải CMS lớn hoặc tái hiện race. Không ảnh hưởng vòng rAF game. Ưu tiên profile, memo theo nội dung và bổ sung test race trước khi sửa. |
| Low, còn lại | `Game.js` và `UIManager.js` lớn; single-file build gom cả logic/UI/content. Admin build vẫn cảnh báo chunk lớn; Vite game cảnh báo `inlineDynamicImports` bị bỏ qua. | Không tách toàn bộ kiến trúc hoặc thay chính sách artifact/offline. Tách dần theo feature ở công việc tiếp theo, dựa trên profile và hợp đồng standalone. |
| Low | QA browser trước đây luôn đọc `dist/` và HTML gốc, dễ kiểm nhầm artifact cũ khi build thử ở thư mục tạm. | Thêm `--root` và `--file`, mặc định cũ được giữ nguyên; QA cuối trỏ vào đúng build đang đo. |

## Kiến trúc và các đường nóng

### Rendering, CPU và GPU

Game dùng một rAF điều phối state machine, Canvas 2D cho arena và DOM cho HUD/menu. Không có React re-render trong vòng game; React thuộc admin riêng. HUD đã cache các giá trị hiển thị, score/giây/combo được lượng tử hóa trước khi ghi DOM. Các đường đó được bảo toàn, không bổ sung polling hay framework UI mới.

Game loop đang clamp delta và chia hai bước khi khung chậm. Hidden/pagehide dừng rAF và audio; pause giữ một khung arena đã vẽ. Các cơ chế này có test sẵn và tiếp tục được kiểm tra. Không đổi timestep vì sẽ có nguy cơ thay cảm giác di chuyển và thời điểm combat.

Các chi phí GPU chính: diện tích backing store × DPR, blur/glow, lightmap, nền nhiều path/gradient, particle và ghi hình highlight. Enemy glow và particle sprite đã có cache; quality cap DPR/resolution có sẵn. Vòng này giải quyết geometry nét vẽ, invalidation và tài nguyên còn giữ, không giảm độ phân giải nhận diện hoặc đổi nét phép.

QualityManager hiện có và được bảo toàn:

| Tier | DPR cap desktop / touch | Nền | Particle / lighting |
| --- | --- | --- | --- |
| High | 2 / 1,5 | Theo khung | Full budget, glow và dynamic lighting |
| Medium | 1,5 / 1,5 | Cache khoảng 30 Hz | Tắt particle glow, lightmap nhỏ hơn |
| Low | 1 / 1, với resolution scale 0,85 | Tĩnh | 55% budget, không dynamic lighting/glow/shake |

Auto chọn tier ban đầu bằng touch/viewport, core/RAM/save-data; sau warmup lấy trung bình 60 frame intervals. Khung chậm kéo dài làm hạ tier, có cooldown; mặc định không tự nâng để tránh dao động. Khoảng gián đoạn lớn bị bỏ qua; lựa chọn tier cố định của người chơi được giữ. Các ngưỡng này không thay đổi trong vòng tối ưu; phần sửa đảm bảo policy thực sự được áp dụng và cache phản ánh đúng lựa chọn.

### Nhận diện và thao tác chuột/cảm ứng/stylus

Input dùng Pointer Events, pointer capture, một pointer chính, mẫu coalesced theo thứ tự, endpoint lúc thả và mapping client→logical được cache theo stroke. Resize/scroll/rotation/cancel làm hủy stroke chưa hoàn tất. Menus tiếp tục cuộn/zoom tự nhiên; chỉ arena nhận touch-action riêng.

Raw points và visual points tiếp tục độc lập. Cache mới chỉ giữ hình học để vẽ; endpoint mới, kể cả dưới khoảng lấy mẫu visual, vẫn làm mới đầu nét. Màu, alpha, width, reduced effects và cosmetic vẫn được áp dụng khi render; có fallback không dùng Path2D. Worker và fallback vẫn chạy cùng GestureEngine, không thay template, sensitivity hay bộ lọc hình học.

### Spawning và collision

WaveSystem điều phối queue, squad, power-up, boss và giới hạn enemy. Game đã đếm nhóm enemy trong một lượt thay vì tạo nhiều mảng tạm. Entity collision có AABB rejection rồi squared circle distance; projectile homing kiểm tra target trực tiếp và có generation identity chống reuse pool. Chi phí chính tuyến tính theo enemy/projectile; chưa cần spatial hash/quadtree cho các stress case 10/30 enemy đang dùng. Không sửa điều kiện chạm, thứ tự hit, boss retreat hoặc luật spawn.

### Memory, audio và animation

ObjectPool, particle/text pool, cache sprite giới hạn 256, worker off-thread và ResourceScope đã có trước. Teardown audio, scene loops, focus và observer đã có test sẵn. Những phần thiếu ở entrypoint, victory, fallback recognition, static callback và buffer đã được sửa trong vòng này.

Reduced effects giờ bao phủ thêm nền gameplay và live event. Story/victory, UI spring, trail, shake và enemy/player vẫn dùng các đường reduced motion hiện có. Không thêm cooldown hay delay phản hồi thao tác. Victory audio chỉ phát khi màn chiến thắng còn sở hữu timer.

### Responsive, HUD, menu, loading và chuyển cảnh

Giữ CSS safe area, HUD dock, container resize, logical arena zoom, touch targets, dialog cuộn, keyboard/focus, tutorial lane và thông báo ưu tiên hiện có. Sửa đúng reservation của header compact sau khi tái hiện lỗi overlap; không thay kích thước mục tiêu chạm hoặc luật mô phỏng. QA kiểm tra các khung nhỏ đến desktop, màn xoay, HUD, tutorial, dialog và tương tác thật qua Chrome.

Ảnh đại diện: [HUD mobile trước](screenshots/mobile-hud-before.png), [HUD mobile sau](screenshots/mobile-hud-after.png), [màn ngang ngắn](screenshots/landscape-hud-after.png), [desktop](screenshots/desktop-hud-after.png), [settings mobile](screenshots/mobile-settings.png). Đã xem các ảnh chơi đại diện; không có baseline pixel đã duyệt cho toàn bộ UI.

Tải config/story vẫn song song với fallback local có timeout; live ops không chặn menu. Startup mới bảo toàn subscribers và không khởi động instance đã hủy. Giữ font không chặn first paint, URL asset đầu tiên có sẵn và standalone offline. Không thêm màn loading hoặc thời gian chờ nhân tạo.

### Admin và shared

Admin là React/TypeScript + API Node riêng; không đi vào bundle game ngoại trừ hợp đồng shared và dữ liệu được publish. Shared schema/content không bị thay đổi. Đã chạy kiểm tra API/UI, TypeScript và production build. Các điểm có thể tối ưu trong editor được phân biệt với nút nghẽn gameplay; không coi việc gọi một phép tính khi React render là bằng chứng về lỗi FPS game.

## Thứ tự ưu tiên

1. **Đã triển khai:** giải phóng static reference, giữ settings store xuyên startup, sở hữu và hủy callback/timer.
2. **Đã triển khai:** cache geometry nét vẽ với raw samples/raster parity được kiểm chứng.
3. **Đã triển khai:** quality invalidation, reduced background/live effects, Low screen shake và rooftop flash guard.
4. **Đã triển khai:** giải phóng canvas/sprite khi destroy; QA nhắm đúng production artifact.
5. **Tiếp theo:** kiểm tra iOS Safari/Apple Pencil, Android Chrome, desktop Safari/Firefox và thermal soak trên phần cứng thật.
6. **Theo profile:** chi phí highlight ở DPR cao, overflow của particle pool và cấu hình CMS lớn. Chỉ đổi sau khi có kịch bản tái hiện và baseline.
7. **Dài hạn:** tách coordinator theo chức năng, chốt chính sách single-file/artifact và xử lý ba bộ test quarantined hiện có.

## Cách chạy lại

Không cần cài dependency mới. Các lệnh dưới dùng Node/Chrome và package đã có trong dự án; `<build>` là thư mục Vite production vừa build, `<standalone>` là bản export từ chính build đó.

```sh
npm test
npm run test:admin
node tests/performance-followup.test.js
node scripts/validate-performance-followup.mjs --root <build> --out <evidence>/focused.json --assert
node scripts/perf-bench.mjs --root <build> --matrix full --seconds 5 --only load,frames,recognize --out <evidence>/performance.json
node scripts/qa/browser.mjs --root <build> --file <standalone> --out <evidence>/qa --seconds 3 --cycles 8 --soak 30
node scripts/validate-pointer-input.mjs --root <build> --out <evidence>/pointer.json --screenshots <evidence>/pointer-screenshots
node scripts/validate-lifecycle.mjs --root <build> --out <evidence>/lifecycle.json --assert
node scripts/validate-gameplay-feedback.mjs --root <build> --out <evidence>/feedback
```

## Giới hạn kiểm chứng

Chrome headless trên máy host với viewport/touch/DPR/CPU/network giả lập không thay thế điện thoại hoặc tablet thật. Pixel parity chỉ xác nhận nét vẽ trong kịch bản kiểm tra. Bounded memory test không chứng minh tuyệt đối không leak; số pixel buffer không phải số đo VRAM/driver thực tế. Không có phép đo pin/nhiệt, Apple Pencil trên iPad thật, audible audio output hoặc chứng nhận WCAG trong lần chạy này. Ba suite đã quarantined từ baseline được liệt kê trong manifest và không được tính là đã pass. Các lần chạy sandbox bị chặn và benchmark bị thay thế không được tính vào kết quả cuối.
