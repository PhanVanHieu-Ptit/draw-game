# Arcane Paws — tối ưu combat, 13/12/2026

## Phạm vi và quyết định từ profiling

Hệ thống đã có pool enemy/projectile/particle, mảng trail cấp phát trước, AABB rejection trước circle collision và cache glow cho enemy. Giữ lại các cơ chế đó. Không thêm spatial grid/quadtree, worker hay hệ thống animation mới: ở 100 enemy, vòng collision chỉ tốn khoảng 1–2 ms cho cả giây đo trên desktop, còn cả cảnh vẫn đạt khoảng 60 FPS. Mỗi enemy chỉ kiểm tra player; mỗi projectile chỉ theo một target, không quét toàn bộ enemy. Chi phí hiện tại là O(E + P), không phải O(E × P).

Kịch bản nhiều phép cho thấy JS update thấp nhưng frame chậm nghiêm trọng. Phép thử tắt từng lớp vẽ trên bản trước tối ưu xác định raster/glow là điểm nóng:

| Thử nghiệm đồ họa desktop, logic giữ nguyên | FPS |
| --- | ---: |
| Đầy đủ hiệu ứng | 4,2 |
| Chỉ bỏ blur động ở projectile | 18,2 |
| Bỏ vẽ particle | 12,4 |
| Bỏ vẽ projectile | 19,7 |
| Bỏ cả hai lớp | 60,0 |

Đây là thí nghiệm chẩn đoán 1 lượt, không phải các chế độ sản phẩm. Dữ liệu: [effects-profile.json](effects-profile.json).

## Thay đổi triển khai

- Giữ pool enemy tối đa 150 object nhàn rỗi. Nâng khả năng giữ projectile nhàn rỗi từ 250 lên 500 để tái dùng các đợt nhiều mục tiêu; số này không giới hạn số projectile đang hoạt động hay số hit gameplay. Một config projectile được chia sẻ trong lúc khởi tạo toàn bộ target của cùng cast.
- Khi hết ngân sách particle, dừng phát phần hiệu ứng dư bằng O(1). Bản cũ dịch toàn bộ pool khi tái chế từng particle, làm burst nhiều mục tiêu có chi phí tăng mạnh.
- Thay cache particle theo từng mức size/life bằng raster chuẩn theo hình, màu, lõi sáng và glow; scale ở bước vẽ. Áp dụng cả khi tắt glow. Mỗi thay đổi kích thước không còn tạo canvas/texture mới.
- Dùng sprite chung cho đầu projectile. Cùng cache có giới hạn 256 entry, phân biệt DPR và chất lượng, được giải phóng khi destroy. Vòng shockwave dùng nét rộng trong suốt thay blur động. Có fallback vector khi không tạo được canvas phụ.
- Giới hạn particle theo cấu hình chất lượng có hiệu lực ngay cả với particle đang sống. `setActiveLimit(0)` tắt emission; số âm clamp về 0; NaN/Infinity bị bỏ qua. Desktop: ngân sách cơ sở 800; mobile: 380. High/medium dùng hệ số hiện có 1; low dùng 0,55; tùy chọn mật độ tiếp tục bị chặn bởi dung lượng pool.
- Projectile dừng trước bước trail/collision nếu target đã chết, đang ở pool, thiếu target hoặc khác `combatGeneration`. Thêm tuổi thọ tối đa 5 giây mô phỏng cho target không thể tiếp cận. Mọi đường kết thúc vẫn trả projectile vào pool và giảm `cast.pending` đúng một lần.
- Enemy chết không còn update animation/state, render hoặc collision. Enemy vừa hết hạn trong update cũng không thể hồi máu/gây damage trong tick cuối. Trả enemy về pool sẽ xóa status; refresh status đang hoạt động tái dùng record; trường hợp không có status không tạo iterator để tick/tính hệ số.

Hình ảnh có thay đổi có chủ đích: halo particle scale cùng sprite, shockwave dùng nét halo và projectile theo chế độ glow của particle. Đường đi, hit ledger, damage và score không phụ thuộc số particle phát thành công.

## Phương pháp đo

Bản trước là build mới từ commit `76a15978885dd1436c941be2e613dda012defdce`. SHA-256 `dist/index.html` trước: `103b2355959a68e04db9e7c38bec1eb26ee37313dba6b66b52b4a057afc564dc`; sau: `cbf4ace186413621d939a575dc6fb5940b9d829ae68ad659d61e14e9e3ee5d50`.

Chrome headless qua CDP, build production, fixed quality high trên desktop và medium trên mobile. Mobile chỉ mô phỏng viewport/touch/DPR và CPU chậm 4 lần. Tắt highlight recording, seed RNG, không có spawner theo wave; fixture enemy dùng movement/animation thật với speed 6 px/s. Các cảnh 10/30/50/100 giữ đúng số enemy. Cảnh `spells100` bắn 15 cast trong cùng một task mỗi 750 ms (3 lượt × 5 rune), bổ sung enemy chết mỗi 150 ms; số enemy sống trong cảnh này có dao động và được ghi trong JSON.

Mỗi tổ hợp chạy 2 lượt, xen kẽ thứ tự trước/sau, warmup 2 giây và lấy mẫu 5 giây/lượt. FPS tính bằng số lần game render, frame time là khoảng cách giữa các lần render. JS time không chứa chi phí raster/GPU trì hoãn. Tách instrumentation collision/stage sang lượt 1 giây sau timing để hạn chế ảnh hưởng phép đo. Tổng số liệu gốc, môi trường và sai số nằm trong [comparison.json](comparison.json).

Heap đang dùng là JS heap tại cuối cửa sổ timing. Heap retained đo sau forced GC ngoài cửa sổ timing; không bao gồm texture GPU hay buffer audio. Heap retained trước timing được lấy trước cả warmup. Chênh lệch vài phần mười MB trong mẫu ngắn không đủ kết luận memory leak. Cần kiểm tra thiết bị thật trước khi suy rộng số FPS tuyệt đối.

## Kết quả

FPS và JS update là trung bình 2 lượt; p95 là giá trị cao nhất trong 2 lượt. Heap là trung bình heap retained sau GC, đơn vị MiB. Mỗi ô thể hiện **trước → sau**.

| Profile | Cảnh | FPS | Frame p95 (ms) | JS update (ms/bước) | Heap retained (MiB) |
| --- | --- | ---: | ---: | ---: | ---: |
| desktop | 10 enemy | 60.0 → 60.0 | 17.6 → 17.5 | 0.076 → 0.073 | 3.71 → 3.70 |
| desktop | 30 enemy | 59.9 → 60.0 | 17.6 → 17.5 | 0.044 → 0.041 | 3.78 → 3.76 |
| desktop | 50 enemy | 60.0 → 60.0 | 17.7 → 17.6 | 0.039 → 0.036 | 3.78 → 3.78 |
| desktop | 100 enemy | 60.0 → 60.0 | 17.6 → 17.6 | 0.039 → 0.048 | 3.87 → 3.84 |
| desktop | 100 + burst phép | 4.3 → 60.0 | 318.5 → 17.8 | 0.787 → 0.168 | 4.77 → 4.71 |
| mobile | 10 enemy | 60.0 → 60.0 | 17.9 → 17.5 | 0.070 → 0.013 | 3.69 → 3.69 |
| mobile | 30 enemy | 60.0 → 60.0 | 17.7 → 17.7 | 0.071 → 0.064 | 3.76 → 3.76 |
| mobile | 50 enemy | 59.9 → 59.9 | 17.8 → 17.6 | 0.030 → 0.029 | 3.78 → 3.79 |
| mobile | 100 enemy | 60.0 → 59.9 | 17.7 → 17.8 | 0.046 → 0.066 | 3.85 → 3.86 |
| mobile | 100 + burst phép | 29.8 → 60.0 | 91.5 → 19.1 | 0.745 → 0.467 | 4.52 → 4.58 |

Ở tải nhẹ, các thay đổi vài phần trăm ms nằm trong nhiễu đo/JIT; không coi đó là cải thiện hay hồi quy có ý nghĩa. Lợi ích lớn nằm ở burst phép.

### Collision checks và nhịp gameplay

| Profile | Cảnh | Enemy–player AABB/bước, sau | Enemy–player circle/bước, sau | Projectile distance/bước, trước → sau |
| --- | --- | ---: | ---: | ---: |
| desktop | 10 enemy | 10.0 | 0.0 | 0.0 → 0.0 |
| desktop | 30 enemy | 30.0 | 0.0 | 0.0 → 0.0 |
| desktop | 50 enemy | 50.0 | 0.0 | 0.0 → 0.0 |
| desktop | 100 enemy | 100.0 | 0.0 | 0.0 → 0.0 |
| desktop | 100 + burst phép | 90.8 | 0.0 | 707.3 → 68.7 |
| mobile | 10 enemy | 10.0 | 0.0 | 0.0 → 0.0 |
| mobile | 30 enemy | 30.0 | 0.0 | 0.0 → 0.0 |
| mobile | 50 enemy | 50.0 | 0.0 | 0.0 → 0.0 |
| mobile | 100 enemy | 100.0 | 0.0 | 0.0 → 0.0 |
| mobile | 100 + burst phép | 94.6 | 0.0 | 63.1 → 50.3 |

Fixture đặt enemy xa player nên AABB loại hết circle checks; con số 0 không đại diện mọi cách bố trí enemy. Projectile distance là số lần tính khoảng cách thật trong homing update, gồm phép kiểm tra impact; không có vòng quét enemy cho mỗi projectile. Cảnh burst có số target sống biến thiên.

Lượt baseline desktop burst thứ hai không chạy bước gameplay nào trong cửa sổ diagnostics 1 giây do stall. Giữ nguyên số 0 trong JSON, loại lượt đó khi chia theo số bước; số liệu collision baseline desktop burst ở bảng dùng lượt thứ nhất (9 bước), có độ chắc chắn thấp hơn các cảnh ổn định. Timing/FPS của cả hai lượt vẫn được giữ. Không so tổng checks/giây trực tiếp khi số bước gameplay khác nhau.

| Profile, burst phép | Bước mô phỏng/giây, trước → sau | Projectile tạo mới trong 5 giây sau warmup, mỗi lượt trước → sau | Projectile hoạt động đỉnh, trước → sau | Heap cuối timing (MiB), trước → sau |
| --- | ---: | --- | ---: | ---: |
| desktop | 10.2 → 60.0 | 512, 877 → 0, 0 | 1416 → 300 | 5.25 → 5.15 |
| mobile | 47.4 → 59.9 | 350, 350 → 0, 0 | 342 → 300 | 5.40 → 4.95 |

Pooling làm tăng nhẹ bộ nhớ giữ lại để tránh tạo/thu hồi liên tục; không tuyên bố heap giảm trong mọi cảnh. Burst desktop sau tối ưu giữ khoảng 4,63–4,78 MiB, mobile khoảng 4,58 MiB; không phát sinh projectile mới trong cửa sổ timing của cả 4 lượt sau warmup. Particle hoạt động không vượt 800 desktop và 380 mobile. Không thấy browser exception trong 40 lượt. Các cửa sổ ngắn này chưa đủ chứng minh không có leak khi chơi nhiều giờ.

### Pool particle khi bão hòa

Với 700 particle đang sống và 10.000 hit burst, các lượt đã warmup mất 2243.7–2264.2 ms ở bản cũ; bản mới mất 0.124–0.246 ms. Bản mới chủ động bỏ phần hiệu ứng vượt budget nên đây là bằng chứng chi phí saturation được chặn, không phải phép so sánh hai lượng particle được phát bằng nhau. Dữ liệu: [trước](particle-pool-before.json), [sau](particle-pool-after.json).

Ảnh chụp cảnh burst được lưu ở [desktop trước](screenshots/before-desktop-spells100.png), [desktop sau](screenshots/after-desktop-spells100.png), [mobile trước](screenshots/before-mobile-spells100.png), [mobile sau](screenshots/after-mobile-spells100.png). Ảnh chụp sau lượt diagnostics và dừng phát cast; vì tốc độ mô phỏng khác nhau, ảnh không ở cùng một tick để so pixel.

## Kiểm thử và tái chạy

- `npm test`: 46/46 suite hoạt động pass; 3 suite cũ đã quarantine trong manifest vẫn không chạy. Có 9 kiểm thử hồi quy mới về budget, pool lifecycle, target identity, cast completion, sprite reuse và fallback. [Log kiểm thử](unit-validation.txt).
- Kiểm thử thực thi `Game.updatePlaying`: 3 cast × 100 mục tiêu, budget particle 0/5/800 đều cho đủ 100 kill, cùng điểm số, 3 sự kiện hoàn tất cast, không còn enemy/projectile hết vòng đời trong mảng hoạt động.
- Kiểm thử target được tái dùng và TTL bảo đảm không gây damage cho enemy mới; heart hết hạn không hồi máu ở tick cuối; refresh status không cấp phát record mới; cache hình không tạo thêm raster theo từng frame co kích thước.
- `npm run build`: cập nhật cả bản hosted và hai bản standalone được repository theo dõi.
- Browser validation desktop/mobile pass toàn bộ kiểm tra: 8 gesture, 8 phím rune, không double cast, pause/resume/countdown, cache particle và không runtime error. Standalone `file://` chạy, cast được và không gửi request ra mạng. [Kết quả trình duyệt](browser-validation.json).

```sh
npm run build
npm run perf:combat -- --trials 2 --seconds 5 --screenshots 1 --out test-results/combat.json
# So sánh với bản dist đã lưu trước khi sửa:
npm run perf:combat -- --baseline-root /tmp/arcane-before-dist --out test-results/combat-comparison.json
node scripts/profile-combat-effects.mjs --root /tmp/arcane-before-dist
node scripts/profile-particle-pool.mjs
node tests/combat-performance.test.js
npm test
```

Các file `before.json` và `after-probe.json` là lượt thăm dò ban đầu. Chỉ dùng `comparison.json` để đối chiếu kết quả cuối cùng cùng phương pháp instrumentation. Không có kỹ thuật phân vùng không gian hay giảm tần suất update gameplay/animation được thêm vào vì profiling không cho thấy chúng cần thiết ở mức tải yêu cầu.
