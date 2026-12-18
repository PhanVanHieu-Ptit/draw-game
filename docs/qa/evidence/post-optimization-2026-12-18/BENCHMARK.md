# Kiểm thử sau tối ưu Arcane Paws

Thời điểm UTC: 2026-12-18T00:29:14.602Z

Trạng thái thực thi: Đủ mẫu tự động đã yêu cầu. Đây không phải phê duyệt phát hành.

Browser: Chrome/159.0.8154.108; CPU: Apple M4.

Giá trị trong bảng là median của các lần chạy thực tế; dữ liệu thiếu ghi “Chưa đo”. Không có baseline thì không kết luận cải thiện.

| Kịch bản | Chỉ số | Trước | Sau | Thay đổi % | Đánh giá |
| --- | --- | --- | --- | --- | --- |
| desktop/10 | Average FPS (fps) | 60.00 | 60.00 | -0.00 | within-10-percent |
| desktop/10 | FPS 1% low (fps) | 55.66 | 56.02 | 0.65 | within-10-percent |
| desktop/10 | Frame time p95 (ms) | 17.50 | 17.50 | 0.00 | within-10-percent |
| desktop/10 | Frame time p99 (ms) | 17.60 | 17.70 | 0.57 | within-10-percent |
| desktop/10 | Input → ink submission p95 (ms) | 18.00 | 18.00 | 0.00 | within-10-percent |
| desktop/10 | Physical input → visible display (ms) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| desktop/10 | Recognition round trip p95 (ms) | 17.40 | 17.00 | -2.30 | within-10-percent |
| desktop/10 | JS heap at end (no forced GC) (MiB) | 4.71 | 5.79 | 23.03 | regression-candidate |
| desktop/10 | Initial game ready (ms) | 101.60 | 115.40 | 13.58 | regression-candidate |
| desktop/10 | First rAF after game ready (ms) | 107.20 | 121.10 | 12.97 | regression-candidate |
| desktop/10 | Renderer CPU (100% = one core) (%) | 21.20 | 20.60 | -2.83 | within-10-percent |
| desktop/10 | GPU process CPU (not GPU utilization) (%) | 33.40 | 34.10 | 2.10 | within-10-percent |
| desktop/10 | Hardware GPU utilization (%) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| desktop/30 | Average FPS (fps) | 60.00 | 60.00 | 0.00 | within-10-percent |
| desktop/30 | FPS 1% low (fps) | 54.79 | 55.66 | 1.58 | within-10-percent |
| desktop/30 | Frame time p95 (ms) | 17.30 | 17.50 | 1.16 | within-10-percent |
| desktop/30 | Frame time p99 (ms) | 17.60 | 17.70 | 0.57 | within-10-percent |
| desktop/30 | Input → ink submission p95 (ms) | 18.60 | 18.50 | -0.54 | within-10-percent |
| desktop/30 | Physical input → visible display (ms) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| desktop/30 | Recognition round trip p95 (ms) | 17.40 | 17.00 | -2.30 | within-10-percent |
| desktop/30 | JS heap at end (no forced GC) (MiB) | 6.47 | 4.70 | -27.32 | improvement-candidate |
| desktop/30 | Initial game ready (ms) | 103.20 | 101.00 | -2.13 | within-10-percent |
| desktop/30 | First rAF after game ready (ms) | 108.90 | 106.60 | -2.11 | within-10-percent |
| desktop/30 | Renderer CPU (100% = one core) (%) | 23.30 | 22.40 | -3.86 | within-10-percent |
| desktop/30 | GPU process CPU (not GPU utilization) (%) | 28.60 | 27.10 | -5.24 | within-10-percent |
| desktop/30 | Hardware GPU utilization (%) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| tablet/10 | Average FPS (fps) | 60.00 | 60.00 | 0.00 | within-10-percent |
| tablet/10 | FPS 1% low (fps) | 53.91 | 55.92 | 3.73 | within-10-percent |
| tablet/10 | Frame time p95 (ms) | 17.40 | 17.40 | 0.00 | within-10-percent |
| tablet/10 | Frame time p99 (ms) | 17.90 | 17.70 | -1.12 | within-10-percent |
| tablet/10 | Input → ink submission p95 (ms) | 51.00 | 51.00 | 0.00 | within-10-percent |
| tablet/10 | Physical input → visible display (ms) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| tablet/10 | Recognition round trip p95 (ms) | 16.90 | 17.60 | 4.14 | within-10-percent |
| tablet/10 | JS heap at end (no forced GC) (MiB) | 5.33 | 5.05 | -5.39 | within-10-percent |
| tablet/10 | Initial game ready (ms) | 105.40 | 108.50 | 2.94 | within-10-percent |
| tablet/10 | First rAF after game ready (ms) | 111.70 | 114.30 | 2.33 | within-10-percent |
| tablet/10 | Renderer CPU (100% = one core) (%) | 23.40 | 22.50 | -3.85 | within-10-percent |
| tablet/10 | GPU process CPU (not GPU utilization) (%) | 33.00 | 34.20 | 3.64 | within-10-percent |
| tablet/10 | Hardware GPU utilization (%) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| tablet/30 | Average FPS (fps) | 60.00 | 59.90 | -0.16 | within-10-percent |
| tablet/30 | FPS 1% low (fps) | 56.07 | 49.26 | -12.15 | regression-candidate |
| tablet/30 | Frame time p95 (ms) | 17.40 | 17.30 | -0.57 | within-10-percent |
| tablet/30 | Frame time p99 (ms) | 17.70 | 17.60 | -0.56 | within-10-percent |
| tablet/30 | Input → ink submission p95 (ms) | 51.30 | 32.90 | -35.87 | improvement-candidate |
| tablet/30 | Physical input → visible display (ms) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| tablet/30 | Recognition round trip p95 (ms) | 17.20 | 17.00 | -1.16 | within-10-percent |
| tablet/30 | JS heap at end (no forced GC) (MiB) | 6.68 | 6.97 | 4.34 | within-10-percent |
| tablet/30 | Initial game ready (ms) | 109.30 | 102.20 | -6.50 | within-10-percent |
| tablet/30 | First rAF after game ready (ms) | 115.90 | 107.90 | -6.90 | within-10-percent |
| tablet/30 | Renderer CPU (100% = one core) (%) | 23.60 | 23.00 | -2.54 | within-10-percent |
| tablet/30 | GPU process CPU (not GPU utilization) (%) | 28.90 | 28.10 | -2.77 | within-10-percent |
| tablet/30 | Hardware GPU utilization (%) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| mobile/10 | Average FPS (fps) | 60.00 | 60.00 | -0.00 | within-10-percent |
| mobile/10 | FPS 1% low (fps) | 53.57 | 56.23 | 4.97 | within-10-percent |
| mobile/10 | Frame time p95 (ms) | 17.40 | 17.40 | -0.00 | within-10-percent |
| mobile/10 | Frame time p99 (ms) | 17.60 | 17.70 | 0.57 | within-10-percent |
| mobile/10 | Input → ink submission p95 (ms) | 51.10 | 51.20 | 0.20 | within-10-percent |
| mobile/10 | Physical input → visible display (ms) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| mobile/10 | Recognition round trip p95 (ms) | 17.00 | 17.30 | 1.76 | within-10-percent |
| mobile/10 | JS heap at end (no forced GC) (MiB) | 5.45 | 5.59 | 2.48 | within-10-percent |
| mobile/10 | Initial game ready (ms) | 101.60 | 106.80 | 5.12 | within-10-percent |
| mobile/10 | First rAF after game ready (ms) | 107.70 | 113.10 | 5.01 | within-10-percent |
| mobile/10 | Renderer CPU (100% = one core) (%) | 23.90 | 23.80 | -0.42 | within-10-percent |
| mobile/10 | GPU process CPU (not GPU utilization) (%) | 36.50 | 35.80 | -1.92 | within-10-percent |
| mobile/10 | Hardware GPU utilization (%) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| mobile/30 | Average FPS (fps) | 60.00 | 60.00 | -0.01 | within-10-percent |
| mobile/30 | FPS 1% low (fps) | 56.18 | 54.95 | -2.20 | within-10-percent |
| mobile/30 | Frame time p95 (ms) | 17.40 | 17.30 | -0.57 | within-10-percent |
| mobile/30 | Frame time p99 (ms) | 17.60 | 17.60 | -0.00 | within-10-percent |
| mobile/30 | Input → ink submission p95 (ms) | 51.40 | 51.20 | -0.39 | within-10-percent |
| mobile/30 | Physical input → visible display (ms) | Chưa đo | Chưa đo | Chưa đo | not-comparable |
| mobile/30 | Recognition round trip p95 (ms) | 17.70 | 17.80 | 0.56 | within-10-percent |
| mobile/30 | JS heap at end (no forced GC) (MiB) | 6.36 | 5.92 | -6.90 | within-10-percent |
| mobile/30 | Initial game ready (ms) | 106.10 | 103.80 | -2.17 | within-10-percent |
| mobile/30 | First rAF after game ready (ms) | 112.30 | 109.70 | -2.32 | within-10-percent |
| mobile/30 | Renderer CPU (100% = one core) (%) | 23.80 | 23.20 | -2.52 | within-10-percent |
| mobile/30 | GPU process CPU (not GPU utilization) (%) | 29.70 | 28.80 | -3.03 | within-10-percent |
| mobile/30 | Hardware GPU utilization (%) | Chưa đo | Chưa đo | Chưa đo | not-comparable |

## Regression cần điều tra

- desktop/10 / JS heap at end (no forced GC): 23.03%; kiểm tra range trong JSON, trace và chạy lại.
- desktop/10 / Initial game ready: 13.58%; kiểm tra range trong JSON, trace và chạy lại.
- desktop/10 / First rAF after game ready: 12.97%; kiểm tra range trong JSON, trace và chạy lại.
- tablet/30 / FPS 1% low: -12.15%; kiểm tra range trong JSON, trace và chạy lại.

## Lỗi thực thi

Không có lỗi trong các bài đã chạy.

## Chưa đo và giới hạn

- Headless host GPU; mobile/tablet are viewport/touch emulation, not physical hardware.
- Input-to-ink is a software proxy. Physical input-to-visual requires high-speed camera or device instrumentation.
- JS heap excludes native, decoded audio, canvas and GPU allocations; no leak claim from endpoint heap.
- GPU process CPU is CPU time consumed by the GPU process, not hardware GPU utilization (unavailable).
- Local loading with cache disabled is not cold OS/disk cache or real production-network loading.
- Short trials are exploratory; run >=60s for release and review thermal state, traces and variability.
- Recognition uses deterministic templates, not human gesture accuracy.
- UX người thật, tỷ lệ hoàn thành tutorial, số nét sai, nhận biết mục tiêu, phép hỗ trợ và độ rõ HUD/phản hồi: chưa đo, 0 người tham gia.

## Bước tiếp theo

1. Chạy lại candidate ≥60 giây × 3 lần, xem Performance trace trước khi quy kết regression.
2. Kiểm tra thiết bị iOS/Android, tablet và stylus thật; đo scanout bằng camera ≥240fps.
3. Chạy QA gameplay/responsive và soak 15–30 phút; thực hiện phiên UX theo POST-OPTIMIZATION.md.
4. Chỉ chọn tối ưu CPU, GPU, gesture hoặc tải tài nguyên tiếp theo khi trace xác định nút thắt.
