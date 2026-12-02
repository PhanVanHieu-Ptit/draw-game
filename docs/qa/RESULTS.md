# Arcane Paws QA results — 2 December 2026

**Automated gates passed. Release sign-off remains conditional on physical-device, full contrast and visual-baseline review.** One minor asset issue remains: the implicit `/favicon.ico` request returns HTTP 404. Three existing Node suites remain quarantined. No claim of universal leak freedom or physical-phone performance is made.

The full run used `node scripts/qa/run.mjs --out test-results/qa-verified`, with the default five-second performance samples, 12 measured lifecycle cycles after three warmup cycles, and a 60-second sustained-casting memory sample after six seconds of warmup. The in-app automation tool was unavailable; the repository's existing local Chrome/CDP harness worked after permission to open its local debugging port was granted.

Environment: headless Chrome **158.0.8127.37**, Apple M4, 10 CPU cores, 32 GB RAM, Node **22.22.3**, macOS host GPU. Hosted font requests were stubbed; screenshots use system fallback fonts. Performance stress scenarios force high quality and disable the highlight recorder; the separate sustained memory scenario enables it. Viewport/touch/CPU/network emulation is not physical-device testing.

The tested hosted bundle SHA-256 is `7a21643257d78b9650979b04bde968887bc8952ade26b0612e95b0502ccf7502`. Standalone hashes and phase durations are recorded in [summary.json](evidence/verified/summary.json).

## Actual execution

| Check | Result |
| --- | --- |
| Node suites | **39/39 passed**, 3 existing quarantines not run |
| Browser regression checks | **130/130 passed**, 0 failed |
| Responsive coverage | All 10 requested sizes, plus 8 additional rotated layouts: **18 unique layouts** |
| Gameplay | All eight gestures via real touch/mouse streams; keys 1–8; alternate activation; natural first spawn; combo/score; pause/resume; save/reload/restore passed |
| Accessibility automation | Modal Tab/Shift+Tab containment, focus styling/restoration, naming and reduced motion passed; opaque-text contrast subset passed |
| Menu text extension | **33/33 passed**, 11 historical viewports at 100%, 150%, 200% root text size |
| Production build/export | Passed; all three tracked HTML distributions refreshed |
| Standalone | Real offline `file://` gameplay, inline recognition worker, rune input and no remote requests passed |
| Unhandled JavaScript errors | **0** in tested journeys |
| Screenshots | **101 real PNGs** in the main run; 6 additional text-suite screenshots |
| Performance | **20/20** scenarios passed configured budgets |
| Memory | Both lifecycle checks and the 60-second sustained scenario passed bounded retention budgets |
| CI | Workflow implemented; GitHub-hosted execution was not performed in this session |

The [workflow and test matrix](README.md) specify automated oracles, manual coverage, budgets, reproducible commands and remaining device checks. [Full browser results](evidence/verified/results.json), [JUnit](evidence/verified/junit.xml), [final failures](evidence/verified/failures.json), [Node results](evidence/verified/node-final.json), [build log](evidence/verified/build.log) and [text-sizing log](evidence/verified/menu-text.log) preserve the measured evidence. Final browser failures are an empty list.

## Performance measurements

Measurements below use five-second windows after one-second warmup, sequentially, on the host above. The 30-enemy scenario adds 14 particle bursts/sec of 28 particles each. Overall sampled frame rate was **59.5–59.9 FPS**. All 20 windows recorded **zero long tasks**. These figures do not include initial-load long tasks and do not estimate mobile hardware performance.

| CSS viewport | Local ready ms | 10 enemies p95 ms | 30 enemies + particles p95 ms |
| --- | --- | --- | --- |
| 320 × 568 | 82.1 | 16.8 | 16.8 |
| 360 × 800 | 87.7 | 16.8 | 16.7 |
| 375 × 812 | 80.2 | 16.8 | 16.7 |
| 390 × 844 | 101.8 | 16.7 | 16.7 |
| 430 × 932 | 90.0 | 16.8 | 16.7 |
| 768 × 1024 | 79.6 | 16.7 | 16.8 |
| 1024 × 768 | 73.5 | 16.8 | 16.7 |
| 1280 × 720 | 92.5 | 16.8 | 16.7 |
| 1440 × 900 | 87.8 | 16.7 | 16.7 |
| 1920 × 1080 | 65.7 | 16.8 | 16.8 |

The JSON also records p50/p99/max intervals, frame-tail percentages, render frequency, update/render CPU time, process CPU, heap, canvas resolution, resources and paint markers.

An additional execution of the existing loading benchmark used one sample per profile, cache disabled, a simulated 300ms remote-font stylesheet delay, and both HTTP and standalone targets:

| Profile | Game ready ms | FCP ms | Loading TBT ms | Failed requests |
| --- | --- | --- | --- | --- |
| HTTP desktop, native CPU | 93.0 | 164 | 0 | 404 `/favicon.ico` |
| HTTP phone viewport, 4× CPU + slow 4G | 1339.0 | 1368 | 28 | None |
| Standalone desktop | 63.0 | 104 | 0 | None |
| Standalone phone viewport, 4× CPU + network emulation | 250.3 | 316 | 139 | None |

Network throttling does not turn local standalone-file reads into network transfers. These are single exploratory load samples, not statistically stable baselines. See [loading measurements](evidence/verified/load-profiles.json) and [log](evidence/verified/load-profiles.log). The favicon request is noncritical and is not an unhandled JavaScript exception; it remains an open asset issue.

## Memory measurements

Values are last-minus-first post-GC retained heap, DOM and listener counts. Limits were 5 MiB, 30 nodes and 5 listeners respectively.

| Scenario | Heap growth MiB | DOM growth | Listener growth |
| --- | --- | --- | --- |
| 320 × 568, 12 lifecycle cycles | +0.254 | 0 | 0 |
| 1440 × 900, 12 lifecycle cycles | +0.243 | +15 | 0 |
| 1440 × 900, 60s sustained casting, recording enabled | +0.487 | -1 | -2 |

The desktop lifecycle DOM count reached 2,761 and remained there over its final five samples. The sustained scenario executed **264 casts and 553 kills**, maintaining 12 enemies with repeated particle effects. Its heap grew from 3,659,320 to 4,170,260 bytes. Raw samples are retained in the browser JSON. Growth remained within the selected budgets; no trusted comparable green historical baseline exists, so attribution of a newly introduced leak remains unproven. Native/GPU allocations and a 15–30 minute device soak remain outside these checks.

## Original failures and verified changes

The initial run recorded **98 passing and 5 failing checks**. [Original failures](evidence/before/failures.json) and [original results](evidence/before/results.json) are retained separately from verification.

1. **Real responsive defect:** after an Endless save existed, the Continue label overflowed the menu at 360 × 800, 375 × 812 and 390 × 844. A single span matched both `:first-child` and `:last-child`, so the trailing-icon flex rule also prevented the entire label from shrinking. `styles/menu.css` now restricts that rule to a distinct trailing span. The rebuilt run verifies every layout with a deliberately longer wave-123 / score-123,456,789 label. All pass; visual inspection confirms wrapping inside the 360px button.
2. **Two test-oracle errors:** desktop metrics changes at 1440 × 900 and 1920 × 1080 were incorrectly required to emit a phone orientation pause. The product pauses on the phone orientation event. The corrected desktop check requires preserved score and cancelled input, then uses the pause shortcut to validate the resized dialog. Touch rotation continues to require pause. No gameplay source was changed to accommodate these checks.
3. **Harness reliability:** the shared Chrome harness now records unhandled promise rejections and bounds protocol commands/page loading with 30-second deadlines. Orchestrator regression tests exercise successful runs, failing Node gates, unavailable browser checks and blocked builds with planted stale green evidence. All four orchestration scenarios pass.

Original overflow: [360px failure screenshot](evidence/before/screenshots/failure-8.png). Verified wrapping: [360px menu screenshot](evidence/verified/screenshots/360x800-menu.png).

## Screenshots and visual review

Reviewed representative screenshots are retained here:

- [360 × 800 returning-player menu](evidence/verified/screenshots/360x800-menu.png)
- [320 × 568 alternative-input HUD fixture](evidence/verified/screenshots/320x568-alternative-input.png)
- [1440 × 900 desktop HUD fixture](evidence/verified/screenshots/1440x900-playing.png)
- [844 × 390 landscape practice](evidence/verified/screenshots/844x390-practice.png)

The complete 101-image set and per-test screenshot references are in the local [run output](../../test-results/qa-verified/browser/screenshots), which is ignored by Git. Only representative screenshots and original failures are retained in `docs/qa/evidence`. The CI workflow uploads the complete generated run. Screenshots are real browser captures of deterministic test fixtures, including deliberately large HUD/menu values; no images or results were fabricated. Representative visual review is complete, but automated pixel comparison is not configured without an approved baseline.

## Final quality assessment

| Requested gate | Assessment |
| --- | --- |
| No critical responsive regressions | Passed in the 18 automated layouts; saved-run label defect fixed and verified |
| No broken gameplay input | Passed executed touch/mouse, eight gestures, keyboard and alternative-input journeys |
| No newly introduced memory leaks | Bounded scenarios passed; historical attribution and native/device memory remain unverified |
| No unexpected standalone build failures | Build/export and actual offline standalone journey passed |
| No unhandled errors in tested journeys | Passed, zero captured JavaScript errors/rejections/exceptions |

Remaining work before broad device release: physical iOS/Android and Safari/Firefox, real safe areas and system gestures, screen readers, composited glass/canvas contrast, an approved screenshot baseline, a longer thermal/memory soak, and CI execution. The three pre-existing quarantined suites remain excluded for the reasons recorded in the Node report. The missing favicon is a minor open issue. These limitations are not counted as passing manual tests.
