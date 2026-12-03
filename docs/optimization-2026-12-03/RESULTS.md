# Arcane Paws optimization results — 2026-12-03

## Scope and baseline

This run began from a clean working tree at revision `f0663f7efd544b67a2b33d0e6cf1699c3235a433`. Earlier reports in `docs/performance`, `docs/responsive` and `docs/gameplay-feedback` describe previous work; their improvements are not attributed to this sprint. The current game already has adaptive quality/DPR, cached particles/backgrounds, a recognition worker, pointer capture/cancellation, responsive HUD rails, alternative rune input, reduced effects, volume controls and guarded saves.

A fresh production build was frozen at `/tmp/arcane-2026-12-03/before` before implementation. The original Git revision was also exported to `/tmp/arcane-2026-12-03/source-before` for exact source reproductions. Build fingerprints are retained in [build-sizes.json](evidence/build-sizes.json). The temporary build/source folders are local reproduction aids, not permanent deliverables.

## Audit and disposition by workstream

| Workstream | Finding and action |
| --- | --- |
| Architecture/performance | Canvas 2D + DOM overlays and inline worker, built with Vite; separate React admin. All 39 initial game suites passed. Recorded 28 fresh frame scenarios rather than reusing historical FPS claims. The admin server contained committed merge-conflict markers and an import of a nonexistent unused throttle module. Recovered the existing server and its live-ops routing. |
| Responsive/adaptive UI | General baseline layout checks passed at 18 viewports, but did not open the tutorial. A new focused reproduction found the tutorial's invisible full-height box consumed drawing contacts. Empty overlay space now passes contacts through. Compact guided instructions preserve a drawing lane; short landscape places the guide to the left. The spellbook retains its scrollable card and close/tab controls have 44 px minimum height on compact screens. |
| Rendering/FPS | Baseline samples were already near 60 FPS. Retained existing render caches, fixed pools, paused-frame retention and adaptive tiers; no unsupported rendering improvement is claimed. Recorded the same 28 scenarios after changes. |
| Gesture input | Preserved recognition samples, worker, templates, thresholds and scoring. Verified all eight gestures through mouse, touch and pen streams; tested cancellation, multi-touch ownership, orientation recovery, exact coordinate alignment and Practice scoring. Fixed the tutorial hit-test layer that prevented events reaching this pipeline. |
| Combat HUD/feedback | Existing responsive health, threat/boss progress, combo warning, cooldowns, feedback priority and pause/countdown behavior passed focused browser checks. Tutorial changes leave these controls operational. No combat balance change. |
| Loading/navigation/onboarding | Configuration and story requests now start concurrently, retaining validation, local fallback, credentials policy and each loader's 2.5 s timeout. Play still starts after both settle. Added focused onboarding real-pointer checks and kept accessible settings/navigation/focus behavior under regression coverage. |
| Audio/effects/accessibility | Recorder callbacks from abandoned runs can no longer restore a discarded clip or settle another run's pending work. Track all active/flushing recorders, clear retained chunks on teardown, cap retained chunks per segment, and remove completed/timed-out waiters. `Game.destroy()` releases recording tracks. Existing sound/haptics, reduced effects, focus, keyboard, alternative input and offline audio-context checks pass; no audible-output or full screen-reader conformance claim. |
| Cross-device regression | Fresh Chrome matrix covers portrait/landscape phones, tablets, laptops and desktops, rotation/insets, HUD/rune-pad bounds, reachable dialogs and 44 px controls. New harness output/root options keep evidence separate from previous audits. Admin recovery also exposed its live-ops limit using the 16 KiB default; restored the tested 64 KiB boundary and passed the complete admin suites. |

## Completed tasks and dependencies

Implementation followed [PLAN.md](PLAN.md), with relevant checks before moving to the next task.

| Task | Result / evidence |
| --- | --- |
| A1 — baseline/audit | Initial 39/39 game suites; fresh build; original frame/load/recognition, responsive and tutorial reports. |
| R1 — recorder lifecycle | Added delayed-callback, restart, end/discard, timeout and oversized-chunk regressions; existing engagement/highlight and audio checks pass. |
| U1 — parallel startup | Four behavioral test cases cover local/no-network mode, concurrent request start + wait-for-both, independent valid/failing releases, and malformed/timeout fallback. Controlled browser comparison uses valid local release fixtures. |
| U2 — mobile tutorial | First reproduce the blocker against the frozen build, then change CSS/tab state, run feedback/accessibility checks and validate real horizontal/vertical contacts, spellbook opening and close control at five sizes. |
| R2 — destroy cleanup | Reproduced capture remaining live after game destruction; added destruction regression and reran recorder/runtime lifecycle suites. |
| A2 — admin recovery | Original admin command failed before UI tests could run. After parse recovery, the live-ops boundary test found the body-limit regression; corrected it and passed all integration/UI tests and the admin build. |
| V1/D1 — validation/documentation | Game/admin builds, full active suites, fixture evaluation, responsive/HUD/input/navigation/offline checks, production performance comparison, short memory diagnostics and documented backlog. |

## Measurements

See [MEASUREMENTS.md](MEASUREMENTS.md) for exact before/after results and their limitations. [Lifecycle comparison](evidence/lifecycle-comparison.json) independently reproduces both recorder defects against the original source and verifies the fixes.

The in-app browser execution tool was unavailable. The first sandboxed Chrome launch could not open its debugging port; the existing repository harness ran successfully with approved local browser/loopback access. No failed launch is counted as a measured result.

Method: real headless Chrome on Apple M4, with browser/OS/GPU metadata in the JSON reports. Frame scenarios sample 3 seconds after harness warmup, across desktop native/4× CPU and tablet/mobile 4× CPU, seven scenarios each. FPS comes from animation-frame intervals; paused `renderFps` counts actual game renders. Load numbers are medians of three fresh cache-disabled pages, with the harness's deterministic web-font stub. Slow-4G and CPU throttling are emulation. Controlled release-startup numbers use separate production builds with both release URLs enabled and local valid JSON responses delayed 400 ms each. Default builds do not have these URLs enabled.

Memory diagnostics use 30 seconds of active play, periodic explicit GC and retained heap/DOM/listener samples. These traces do not establish leak freedom or native/GPU/audio memory savings. Lifecycle tests establish the corrected ownership/callback behavior separately.

## Validation results

| Check | Result |
| --- | --- |
| Game Node suites | **41/41 passed** (39 baseline + 2 new suites); three pre-existing quarantined suites not executed. |
| Admin integration | **52/52 passed** after repair. Original parse failure and final logs are retained. |
| Admin UI | **28/28 passed**, across five files. |
| Gesture fixtures | **294/294** positives/rejections correct. |
| General responsive game matrix | **18/18 viewports, 252 checks passed**, plus six rotation/safe-area checks. Includes 320×568 through 1920×1080 and transposed dimensions. |
| Admin responsive matrix | **18/18 viewports passed** with local API fixtures; editor-width and simulated keyboard-viewport checks pass. This is not a deployed admin end-to-end test. |
| Tutorial regression | **5/5 viewports passed**: 320×568, 390×844, 568×320, 844×390, 1440×900. Both tutorial runes recognized, uncovered arena hit testing correct, spellbook/close controls work, no runtime errors. Measured free lane at 320×568: 290×235 CSS px; short landscape 568×320: 304×178 CSS px. |
| Combat feedback browser checks | **90/90 passed** (layout, cooldowns, reduced effects, notices, alternative controls, pause/countdown). |
| Input/worker browser checks | **104 strokes passed** across five profiles; real inline worker active, alignment error 0 logical px in each profile. Additional cancellation, multi-touch, rotation and Practice checks pass. Timings from this interaction run were collected alongside other correctness checks; use them for diagnostics, not a before/after latency claim. |
| Browser journeys | **94/94 checks passed** across five profiles, plus offline standalone enters PLAYING, recognizes a cast, has a running audio context/worker, and makes no external requests. |
| Builds | Game standalone export and admin production build pass. Existing Vite `inlineDynamicImports` and admin large-chunk warnings remain. |

Selected visual reviews: [320 px tutorial before](evidence/before-tutorial-320x568.png), [after](evidence/after-tutorial-320x568.png), [short landscape tutorial](evidence/after-tutorial-568x320.png), [portrait gameplay](evidence/responsive-screenshots/320x568-playing.png), [landscape gameplay](evidence/responsive-screenshots/844x390-playing.png), [settings](evidence/responsive-screenshots/320x568-settings.png). Screenshots support inspection; no approved pixel-diff baseline exists.

## Files changed

- Startup: `main.js`, new `src/core/Startup.js`.
- Recording ownership: `src/systems/HighlightRecorder.js`, `src/core/Game.js`.
- Adaptive tutorial/input surface: `src/ui/UIManager.js`, `styles/responsive.css`.
- Admin parse/API recovery: `admin/server/app.mjs`.
- Regression coverage: new `tests/highlight-lifecycle.test.js`, `tests/startup-loading.test.js`; updated `tests/manifest.json`, `package.json`.
- Browser harnesses: new `scripts/validate-optimization.mjs`; root/output options in `scripts/validate-responsive.mjs`, `scripts/validate-pointer-input.mjs`, `scripts/validate-gameplay-feedback.mjs`.
- Rebuilt distributions: `dist/index.html`, `dist/arcane-paws-standalone.html`, `arcane-paws-standalone.html`.
- Documentation and current-run evidence: this directory. No runtime dependency added.
- Repository tracking: `README.md`; authoritative `docs/ai-planning/tasks.json` entry `REL-06`, gap cross-references and regenerated backlog/sprint/progress files. `REL-06` is `needs_review`; no commit/merge or product decision was made, and broader existing roadmap tasks remain open.

## Remaining debt and recommended next sprint

The next sprint should prioritize physical iOS Safari/Android Chrome onboarding and all-eight-rune checks, followed by long-session native/GPU/audio memory and recording lifecycle validation. Restore the three quarantines and add the tutorial regression to mandatory release QA. The effects-heavy desktop recording CPU increase repeated and remains unresolved; the recording-disabled sample was unchanged. Other remaining items include full teardown of every listener/audio subsystem, gameplay-editor upload boundaries, configured-release version pairing, screen-reader combat design and admin bundle splitting. Acceptance criteria are in [BACKLOG.md](BACKLOG.md).

Physical devices, Safari/Firefox, thermal/battery behavior, audible output, assistive technology and long-duration memory behavior were unavailable or outside this tooling. These remain open validation work, not assumed passes.

## Reproduction

```sh
npm run build
npm test
npm run test:admin
npm --prefix admin run build
npm run test:optimization:browser
node scripts/validate-responsive.mjs --out /tmp/responsive.json --screenshots /tmp/responsive-screenshots
node scripts/validate-pointer-input.mjs --out /tmp/input.json --screenshots /tmp/input-screenshots
node scripts/validate-gameplay-feedback.mjs --out /tmp/feedback
node scripts/validate-browser.mjs --root dist --file arcane-paws-standalone.html --assert 1 --out /tmp/browser.json
node scripts/perf-bench.mjs --root dist --matrix quick --seconds 3 --only load,frames,recognize,soak --soak 30 --out /tmp/performance.json
```

For the controlled release-startup fixture, build to a separate directory with `VITE_GAME_CONFIG_URL=/__audit-config VITE_GAME_CONFIG_ENV=staging VITE_STORY_CONTENT_URL=/__audit-story npm exec vite build -- --outDir /tmp/configured`, then run `node scripts/validate-optimization.mjs --mode startup --root /tmp/configured --out /tmp/startup.json --assert`. Fixture endpoints are provided by that harness, without external services.
