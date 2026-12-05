# Measurements — 2026-12-04

## Method and reproducibility

Real headless Chrome 158.0.8127.37 on Apple M4, Darwin 24.6.0 arm64, 10 cores, 32 GiB. Node v22.22.3. No browser package or other dependency was installed. Browser profiles are disposable and use local fixture saves. Raw timestamps are UTC; the sprint date is 2026-12-04 in Asia/Ho_Chi_Minh.

The original working tree was clean at `f41654e8ccdb0ff9240b53cac91d64c584b0d0fc`. A Vite production build was frozen before implementation at `/tmp/arcane-2026-12-04/before`; the final build was frozen at `/tmp/arcane-2026-12-04/after`. Fingerprints and sizes are in [build-sizes.json](evidence/build-sizes.json). These temporary folders are local aids; the revision, scripts and raw evidence permit reproduction. The second full QA pass runs on the final artifact after the codex delegation correction; the earlier QA pass is explicitly intermediate evidence.

Use the existing harness, with localhost/Chrome access:

```sh
npm test
npm run test:admin
npm run build
npm --prefix admin run build
node scripts/validate-lifecycle.mjs --root dist --assert --out test-results/lifecycle.json
node scripts/validate-pointer-input.mjs --root dist --out test-results/pointer.json --screenshots test-results/pointer
node scripts/validate-optimization.mjs --root dist --assert --out test-results/tutorial.json
node scripts/validate-gameplay-feedback.mjs --root dist --out test-results/feedback
node scripts/qa/browser.mjs --out test-results/qa-final --seconds 3 --cycles 8 --soak 20
node scripts/perf-bench.mjs --root dist --label after --matrix quick --seconds 3 --only load,frames,recognize --out test-results/after-perf.json
node scripts/perf-bench.mjs --compare before-perf.json test-results/after-perf.json
```

The general benchmark measures 28 scenarios: seven scenes (menu, play10, play30, particles, drawing, pause, story) at desktop CPU1, desktop CPU4, tablet CPU4 and mobile CPU4. Each samples three seconds after three seconds of warmup. It compares full adaptive behavior: desktop starts high, touch profiles medium, and the chosen final tier is recorded per row. It is not a fixed-tier renderer-isolation experiment. The QA stress matrix separately locks high quality and uses seeded fixtures. Frame intervals come from requestAnimationFrame; no per-frame getImageData is used. Loading medians use three runs per profile, cache disabled, controlled font stubs; the mobile profile applies four-times main-thread CPU throttle and simulated slow 4G. Browser recognition timing measures recognizer calls; real pointer-worker round trips are separately reported.

Single short samples are smoke measurements, without confidence intervals. Retain both faster and slower outcomes. Emulated CPU/network/viewport/touch cannot establish iOS/Android behavior, phone GPU/thermal limits, battery savings or physical input-to-photon latency. Full lifecycle checks count callbacks, event listeners and context states; they do not prove absence of every memory leak.

## Lifecycle before/after

The same production assertions fail on the original build and pass on the final build. See [original](evidence/before-lifecycle-strict.json) and [final](evidence/final-lifecycle.json).

| Measurement | Original, cycles 1 / 2 / 3 | Final, cycles 1 / 2 / 3 |
| --- | --- | --- |
| Active animation frames after destroy | 1 / 2 / 3 | 0 / 0 / 0 |
| Delayed resize callbacks after destroy | 3 / 3 / 3 | 0 / 0 / 0 |
| Destroyed-instance save callbacks on pagehide | 1 / 2 / 3 | 0 / 0 / 0 |
| Window event listeners | 11 / 17 / 23 | 5 / 5 / 5 |
| Document event listeners | 4 / 6 / 8 | 2 / 2 / 2 |
| Endless-start button handlers | 1 / 2 / 3 | 0 / 0 / 0 |
| Audio context after destroy | running / running / running | closed / closed / closed |
| Story/victory animation with reduced effects | active | no recurring scene frames |
| Decorative scene animation after hidden-page event | active | suspended |

The remaining five window/two document listeners belong to page-level infrastructure; the comparison asserts stable counts rather than requiring a browser document to have zero listeners. The save reproduction counts instrumented `save()` invocations; it does not alter a real user save or assert that an existing save was corrupt.

Static story and victory illustrations were visually inspected at the emulated phone viewport. Portrait gameplay/alternate-input/settings and short-landscape screenshots were also reviewed. No approved pixel-diff baseline or physical-device review exists.

## Frame, loading, input and memory results

All 28 matched frame scenarios completed. Every p95 stayed within the 50 ms smoke budget and within 25% of its matched baseline. Raw observations are in [before-perf.json](evidence/before-perf.json), [after-perf.json](evidence/after-perf.json) and [performance-comparison.json](evidence/performance-comparison.json).

| Profile / CPU throttle | Before frame p95 range | After frame p95 range | Before FPS range | After FPS range |
| --- | --- | --- | --- | --- |

| desktop / 1× | 16.7–16.8 ms | 16.7–16.8 ms | 59.6–59.7 | 59.6–59.9 |
| desktop / 4× | 16.7–16.8 ms | 16.7–16.8 ms | 58.0–59.8 | 59.3–59.6 |
| tablet / 4× | 16.7–16.8 ms | 16.7–16.8 ms | 59.2–59.9 | 59.6–59.8 |
| mobile / 4× | 16.7–16.8 ms | 16.7–16.8 ms | 58.1–59.7 | 59.6–59.8 |

There is no measured improvement in gameplay frame p95: the existing build already tracked the roughly 60 Hz host cadence. Main-thread/process CPU samples are retained per scenario in the comparison JSON, including worse outcomes. They vary across runs and cannot establish a battery or causal CPU improvement. Process CPU can exceed 100% because it aggregates multiple threads. No renderer algorithm, particle budget or quality threshold changed.

| Loading median (3 runs) | Before | After |
| --- | --- | --- |
| desktop, no throttle: game ready | 63.5 ms | 72.1 ms |
| desktop, no throttle: first contentful paint | 108 ms | 124 ms |
| phone, 4x CPU + slow-4G (emulated): game ready | 1324.9 ms | 1328.7 ms |
| phone, 4x CPU + slow-4G (emulated): first contentful paint | 1380 ms | 1364 ms |

Loading did not improve in this sprint. Desktop game-ready increased 8.6 ms; emulated mobile increased 3.8 ms. Requests remained 6 with zero failed requests, while transfer increased from 847 to 848 KiB in the harness. The HTML grew from 815,952 to 821,226 bytes (+5,274, 0.65%); Python gzip level 9 grew from 216,923 to 218,083 bytes (+1,160). Build-size compression is separate from measured network transfer.

Browser recognizer-call worst p95 stayed 0.2 ms at native CPU and 1.0 ms at 4× throttle across the twelve shape/size cases. Recognition correctness remained 294/294 fixtures and 104/104 real pointer strokes. The separate input harness measured p95 event-to-canvas-submission of 17.6 ms desktop, 17.8 ms laptop, 67.5 ms tablet, 50.8 ms phone and 67.6 ms landscape phone; worker recognition round-trip p95 ranged 17.0–20.3 ms. These are measured limitations, not a claimed improvement or physical input-to-photon timing. A matched trace/device investigation remains in the backlog.

## Final responsive/QA verification

The first complete run passed 130/130 on the intermediate build. A second run on the final artifact passed 129/130: the 375×812 rotation setup could not establish its pre-rotation stroke. The report/screenshot are retained in [qa-final-first-attempt.json](evidence/qa-final-first-attempt.json) and [qa-final-first-failures.json](evidence/qa-final-first-failures.json). A 60-trial simple menu/play diagnostic did not reproduce the failure. Two automatic approval-review timeouts prevented the extended temporary diagnostic; this was not an unsafe-action finding.

The QA setup now waits two animation frames after the HUD/rune-pad layout transition and additionally asserts input enabled, no queued resize, matching logical/display size and a canvas hit target before pressing. Original stroke/rotation/progress/pause/safe-area assertions remain. Layout readiness is a plausible race mechanism based on the asynchronous resize path; the exact cause of the original event was not captured. The strengthened full rerun passed 130/130 with zero unhandled-error checks failing. This verifies the revised preconditions and executed paths; the exact cause of the original one-off event remains unconfirmed.


Final report: [qa-verified.json](evidence/qa-verified.json), [JUnit](evidence/qa-verified-junit.xml), [verification summary](evidence/verification-summary.json).

- Ten primary viewports: 320×568, 360×800, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1280×720, 1440×900, 1920×1080. Eight additional transposed sizes give 18 unique layouts.
- HUD/alternate targets/practice, dialog scrolling, 44 px controls, keyboard focus, real spawning/eight gestures/combo, save/reload, rotation/cancellation and simulated insets passed in the matrix. Focused tutorial, HUD feedback and pen/multitouch tests supplement it.
- Twenty seeded, high-quality stress scenarios (10 and 30 enemies at every primary viewport), three seconds each, passed p95 ≤ 50 ms and frame-tail budgets. Maximum observed p95 was 16.8 ms.
- Ten local loading/asset checks and offline file:// gameplay/worker checks passed. No physical network/browser-host result is inferred.
- The runner produced 101 screenshots. Full sets remain locally under `/tmp/arcane-2026-12-04/qa-verified/screenshots`; selected reviewed images are copied into evidence. Raw report screenshot paths are relative to that original output directory. Selected permanent examples: [small-phone HUD](evidence/320x568-playing.png), [small-phone alternate input](evidence/320x568-alternative-input.png), [short landscape](evidence/568x320-alternative-input.png), [settings](evidence/320x568-settings.png), [static story](evidence/final-lifecycle-reduced-story.png), [static victory](evidence/final-lifecycle-reduced-victory.png).

| Post-GC retained growth | Heap bytes | DOM nodes | Listeners |
| --- | --- | --- | --- |
| 320x568 / 8 gameplay cycles after 3 warmups | 237,108 | +0 | +0 |
| 1440x900 / 8 gameplay cycles after 3 warmups | 225,528 | +15 | +0 |
| 1440x900 / 20 s casting, recorder on | 277,564 | +2 | -2 |

All bounded growth checks stayed within the existing 5 MiB / 30-node / five-listener budgets. The sustained sample recorded 104 casts and 214 kills with recording enabled. Positive retained growth is disclosed; these short samples cannot establish long-session memory stability, native/GPU retention or leak freedom. The separate destroy/recreate counters are the direct evidence for the lifecycle fixes.
