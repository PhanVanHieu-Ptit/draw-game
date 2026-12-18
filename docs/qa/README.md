# Arcane Paws regression workflow

For the post-optimization before/after benchmark, actual-render 1% low, latency definitions, expanded gameplay cases, physical-device matrix and human UX protocol, use [POST-OPTIMIZATION.md](POST-OPTIMIZATION.md). Run `npm run perf:post` against the two production builds; unavailable measurements remain null.

The [latest verified results](RESULTS.md) include measurements, original failures, verified fixes, screenshots and the final quality assessment.

Run from the repository root with Node 22.12+ and the existing dependencies:

```sh
corepack pnpm install --frozen-lockfile
npm run test:qa
```

The command runs every active Node suite, builds and exports the production standalone, then drives real headless Chrome through the existing zero-dependency CDP harness. It does not install another browser automation framework. On macOS it finds Google Chrome in Applications; elsewhere set `CHROME` to a Chrome/Chromium executable. The browser needs permission to open localhost ports. Use a disposable test profile; the harness creates and removes its own profile and only writes fixture saves there.

For an isolated browser run after building:

```sh
npm run build
CHROME=/path/to/chrome npm run test:qa:browser -- --out test-results/qa/browser --seconds 5 --cycles 12
```

`--seconds` is the measured time per performance scenario (minimum 2), following one second of warmup. `--cycles` is the number of retained-memory samples after three warmup cycles (minimum 6). `--soak` is the duration of a separate sustained-casting memory scenario with highlight recording enabled, sampled after six seconds of warmup (minimum 10 seconds). The complete workflow defaults to 5 seconds, 12 cycles and a 60-second soak. It continues across assertion failures and exits nonzero for any failed gate or unavailable browser. A build failure blocks browser testing rather than testing a stale artifact. Browser protocol commands and page loads have 30-second deadlines; the orchestrator bounds its browser phase to 20 minutes.

## Viewport matrix

Every primary viewport receives menu/dialog, HUD, alternate-input, practice, keyboard/focus, reduced-motion, gesture, gameplay, save/reload, orientation, safe-area, loading, and performance checks. Dimensions are CSS pixels; this is viewport and touch emulation on the host GPU.

| Primary | Rotated | Input | DPR |
| --- | --- | --- | --- |
| 320 × 568 | 568 × 320 | Touch + keyboard | 3 |
| 360 × 800 | 800 × 360 | Touch + keyboard | 3 |
| 375 × 812 | 812 × 375 | Touch + keyboard | 3 |
| 390 × 844 | 844 × 390 | Touch + keyboard | 3 |
| 430 × 932 | 932 × 430 | Touch + keyboard | 3 |
| 768 × 1024 | 1024 × 768 | Touch + keyboard | 1 |
| 1024 × 768 | 768 × 1024 | Touch + keyboard | 1 |
| 1280 × 720 | 720 × 1280 | Mouse + keyboard | 1 |
| 1440 × 900 | 900 × 1440 | Mouse + keyboard | 1 |
| 1920 × 1080 | 1080 × 1920 | Mouse + keyboard | 1 |

The tablet pair overlaps, giving 18 unique layouts. The runner tests rotation during an active stroke at all ten primary sizes and tests menu/dialog, HUD and practice geometry at all eight additional rotated layouts. It uses the same shared matrix in `scripts/qa/config.mjs`; older responsive scripts retain their separate historical matrix.

## Coverage and test oracles

| Area | Automated evidence | Manual completion |
| --- | --- | --- |
| Overflow/clipping | Scroll width, viewport bounds, scroll-to-reach every dialog control, center-point hit testing; returning-player Continue label with wave 123 and score 123,456,789 | Text at 150%/200% zoom; real web fonts and long translated labels |
| Controls/HUD | HUD rectangle intersections, arena separation, 44px HUD and rune targets, eight rune buttons outside drawing area | Finger usability, visual crowding, transparent decorative overlays |
| Dialogs | Settings, companion, achievements and story fit and controls remain reachable | All progression-gated dialogs, upgrades, game-over and victory |
| Orientation | Real pointer-down, device metrics rotation, stroke cancellation, touch rotation pause, desktop resize score preservation, rotated pause dialog | OS rotation lock, browser toolbars, split screen, fullscreen rejection |
| Safe areas | Simulated 24px top, 34px bottom, 20px side insets protect HUD/arena | iOS notch, home indicator, Android edge gestures |
| Gestures | All eight shape templates through real CDP touch/mouse streams and the recognition worker; exactly one recognition per stroke | Human-drawn fast/slow/noisy shapes, stylus pressure, wet/multi-finger input |
| Alternate input | Keys 1–8, pointer activation, Enter/Space activation exactly once | One-handed comfort and screen-reader instructions |
| Gameplay | UI starts Endless, natural spawner produces an enemy, then deterministic combat fixture verifies combo and score; pause freezes score/HP/timer, held key ignored; resume countdown and focus | Extended real waves, balance and all boss phases |
| Persistence | Save wave/score/HP/max combo, reload document and restore through production save logic | Storage denied/quota exhausted, browser eviction, version migrations |
| Loading/assets | Cache disabled, game-ready and first-frame markers, paint/resource timings, fetch failures, broken images and decoded player sprite | Cold slow network, unavailable CDN fonts, visual fallback quality |
| Frames/long tasks | Sequential 10-enemy and 30-enemy + particle scenarios at every primary viewport; p50/p95/p99/max intervals, long tasks, CPU, frame-tail percentages | Physical low-end hardware, thermal throttling, 120Hz |
| Memory | Post-GC heap, DOM and listeners after repeated play/heavy wave/pause/practice/menu cycles on smallest phone and desktop; sustained desktop casting with recorder enabled | 15–30 minute soak, full recorder/audio lifecycle, GPU memory and device process memory |
| Accessibility | Forward/reverse modal Tab containment, visible focus styling, modal naming, focus restoration, OS reduced-motion defaults/CSS | Screen reader, reading order, announcements, canvas equivalent, cognitive usability |
| Contrast | WCAG text ratios only for opaque solid backgrounds; gradients, translucency and canvas explicitly listed for manual review | Measure composited pixels across gameplay and glass surfaces, 4.5:1 normal / 3:1 large text; 3:1 meaningful UI boundaries |
| Standalone | Build/export, actual offline `file://` loading, inline worker, rune input and no remote requests | Double-click on each supported browser and iframe host |
| Runtime errors | Window errors, unhandled promise rejections and CDP exceptions in executed journeys | Console during manual/device scenarios |

The existing `npm test` suite supplies deeper gesture edge cases, combat tiers/decay, spawning/boss behavior, runtime lifecycle, audio/assets, and save sanitization. Three known suites remain quarantined in `tests/manifest.json`; they are disclosed, never counted as passing. `npm run test:input:browser` additionally covers pen input, real touch cancellation and multitouch, using its existing profile matrix. `npm run test:menu-text` adds 100%/150%/200% root text sizing. Those extended commands are separate from the default QA run.

## Performance methodology and gates

Performance runs are sequential, after interaction tests. Screenshots are captured outside measurement windows. Record browser/OS/CPU/GPU, seed, viewport, DPR, quality, sample time and bundle SHA-256 with each run. The heavy fixture uses 30 stationary production enemies at high quality plus 14 particle bursts/sec of 28 particles each. It disables scripted spawning, player damage and highlight recording to keep the load bounded and comparable; natural spawning is tested separately. These are synthetic stress measurements, not estimates of phone FPS or live-wave difficulty. Remote Google Fonts are stubbed, so the captured UI uses system fonts.

Default smoke budgets live in `scripts/qa/config.mjs`:

- No responsive or gameplay assertion failures; no unhandled errors; offline standalone works.
- Game ready within 5,000ms on the local unthrottled host.
- Frame p95 ≤ 50ms and ≤ 10% intervals above 50ms; at least ten sampled frames/sec. These broad automation budgets do not replace a product target of stable 60 FPS on supported hardware.
- After warmup, last-minus-first retained heap ≤ 5 MiB, DOM growth ≤ 30 nodes, listener growth ≤ 5 across tested cycles. Bounded pooled allocations are allowed. This detects substantial retention; it is not proof that no memory leak exists.

To compare a reviewed baseline from the same machine/browser/configuration:

```sh
npm run test:qa -- --baseline /absolute/path/to/approved-browser-results.json
```

The baseline must be green and match browser, OS, CPU, GPU, sampling and budgets. All 20 viewport/scenario pairs must exist. A frame p95 increase above 25% fails. Do not create a baseline from a failing run or compare different host/Chrome versions. Without an approved baseline the report makes an absolute-budget assessment only; it cannot establish that a leak/performance regression is newly introduced. Repeat performance comparisons three times on an otherwise idle machine before changing a budget.

## Evidence, failures and CI

`test-results/qa/` contains phase logs, Node JSON, build hashes, `summary.json` and a generated `ASSESSMENT.md` with viewport performance, retained memory, failures and remaining risks. `browser/` contains incremental `results.json`, `failures.json`, JUnit XML and real PNG screenshots for each layout's menu/settings/gameplay/alternate controls/practice, rotated pause states and standalone. Each failed assertion links to a failure screenshot when the tab still responds. An infrastructure failure is recorded as a failure, never an empty green matrix. Files under `test-results/` are ignored; copy reviewed evidence to `docs/qa/evidence/` when recording a release assessment.

`.github/workflows/qa.yml` runs this workflow on pull requests and manual dispatch, sets Chrome's executable, and uploads logs/screenshots even when tests fail. This configuration must be observed on CI before claiming Linux parity. Pixel screenshot comparisons are not yet gated: no approved visual baseline is committed. Review the new screenshots before approving a release; only bless a baseline after that review.

Failure triage: retain the failing JSON/screenshot and bundle hash, reproduce at the exact viewport with the same returning-player save state, fix the cause, rebuild, and run the full gate again. Keep both original and verification reports. Never overwrite a failure report and present the replacement as the only outcome.

## Reproducible manual session

1. Run `npm run build` then `npm run preview -- --host 127.0.0.1`. Open the printed local URL in a fresh browser profile. Open DevTools Console, enable Preserve log and clear it. Reset only this disposable profile's storage.
2. For each matrix row, set Responsive mode to the exact CSS dimensions. Test fresh and returning players: reach Endless wave 2+, leave and reopen the menu. Read every label; scroll every dialog to its final action. Check horizontal overflow, clipping, overlapping controls and hit targets. Repeat at 150%/200% browser zoom and with the production fonts loaded. Save screenshots with viewport, state and zoom in the filename.
3. Start a run. Draw each of horizontal, vertical, caret, V, lightning, heart, circle and spiral at fast/slow speeds. Use mouse then touch on appropriate devices. Cancel a stroke outside the canvas, rotate during a stroke, and try two fingers. Expect one cast per completed primary contact and recovery after cancellation.
4. Enable alternate rune input in Settings. Cast all eight runes by touch/mouse and keys 1–8. Tab through controls, use Enter/Space, Shift+Tab and Escape. Verify a visible focus indicator, dialog containment, focus return, pause shortcut and resumed countdown. Test with VoiceOver or NVDA; confirm announcements and a useful alternative to canvas-only information.
5. Create a multi-hit combo, let it expire, take damage, pause for ten seconds and resume. Confirm that HP/score/combo stop changing while paused. Reach wave 2+ in Endless, record score/HP/wave/upgrades, reload and Continue; expect the start-of-wave snapshot, not a mid-frame restore.
6. On a real notched iPhone and an Android phone, test portrait/landscape, orientation lock, address-bar collapse, home indicator and edge gestures. Test tablet split-screen and fullscreen request rejection. No essential control should enter an unsafe region.
7. Enable OS Reduce Motion before a fresh visit, then test an explicitly saved shake preference. Inspect animations and feedback. Measure text/control contrast on actual composited backgrounds; document every gradient/canvas state that the automated solid-background audit cannot measure.
8. Record a Performance trace during initial load and at least 60 seconds of dense waves. Record a 15–30 minute run with highlight recording/audio on. Take heap snapshots after GC at warmup, midpoint and end; compare detached nodes, listeners and dominant retainers. Repeat on the slowest supported device. Record browser/device, quality, power/thermal state and observed frame/long-task tails.
9. Disconnect the network and double-click the exported standalone. Start, draw, pause/resume and restore a save. Review Console for unhandled errors, requests and asset failures. Record actual failures and attach original evidence.

If browser automation cannot start, keep its infrastructure report, run `npm test` and `npm run build`, then use the manual session above. State explicitly that browser screenshots, frame timings and device UX were not measured in that environment. Do not treat old evidence as current verification.
