# Arcane Paws optimization follow-up — 2026-12-04

## Scope and architecture audit

Started from a clean working tree at revision `f41654e8ccdb0ff9240b53cac91d64c584b0d0fc`. Canvas 2D game plus DOM HUD/dialogs, inline recognition worker, Web Audio, localStorage saves; Vite single-file build; independent React admin and shared schemas. Existing caches, pools, quality adaptation, gesture scoring, responsive rails, startup parallelization and tutorial layout were retained. This sprint targets remaining lifecycle and decorative-motion defects, using new measurements rather than historical performance claims.

See [PLAN.md](PLAN.md) for dependency order, affected files and per-task checks. Raw evidence and final measurements accompany this report. No changes were made to gesture thresholds, combat balance, save schema or graphics tier policy.

## Completed tasks

1. Audit and freeze original production baseline; run active suites and real Chrome frame/load/recognition scenarios.
2. Reproduce delayed game resize after destroy; cancel resize frames, orientation timers, pending upgrades and progress listeners; unsubscribe settings.
3. Implement missing audio teardown: close context; stop music/one-shots/draw effects, cancel sound timers, remove unlock listeners, abort track fetches, ignore late decoders, stop recording tracks and release nodes/buffers.
4. Release UI resources: button/global listeners, settings/live-ops subscriptions, timers, scene loops, focus holds, clip video/blob URLs. Completed/cancelled timers no longer accumulate cleanup handles. Rebuilt codex cards use one delegated chapter-navigation listener.
5. Honor reduced effects in story/victory scenes: paint static illustrations and refresh each slide, stop when hidden, restore a single loop only for active scenes when visible, follow runtime preferences.
6. Production builds, cross-device regression and documentation: final verification results below. README's pre-existing conflict markers were removed while adding this report link.

## Workstream disposition

| Workstream | Action / validation |
| --- | --- |
| Architecture/performance | Shared resource ownership added; measured production before/after; large coordinators remain technical debt. |
| Responsive/adaptive layouts | Existing HUD/dialog/practice layouts exercised in viewport/touch emulation with rotations and simulated insets. No new layout defect attributed to this sprint. |
| Rendering/FPS | Decorative loops now stop on reduced effects, hidden pages and destruction. Existing gameplay rendering/pools/quality tiers retained; report raw FPS and CPU, without claiming general improvement. |
| Gesture input | Recognition/input algorithms unchanged; fixture suite and real mouse/touch/pen, cancellation, multitouch and orientation checks. |
| Combat HUD/feedback | Score/health, combo, cooldowns, threats, boss phases and feedback priority regression checks. |
| Loading/navigation/onboarding | Fresh load measurements, keyboard/menu/focus checks, tutorial strokes and offline standalone validation. No startup redesign. |
| Audio/effects/accessibility | Audio teardown/late callbacks fixed; static scenes respect reduced effects; automated focus, labels and keyboard checks. No audible-output or full WCAG-conformance claim. |
| Cross-device regression | Real headless Chrome with emulated device profiles. Physical iOS/Android, Safari/Firefox and thermal testing remain open. |

## Verification and measurements

Final measured results are recorded in MEASUREMENTS.md and evidence/*.json. Initial sandbox browser/server failures and the intermediate story test-fixture mismatch are retained in evidence; they are not counted as passing runs. The fixture now supplies the same ResourceScope as the production class, with all original assertions intact.

## Test evidence available

| Check | Result |
| --- | --- |
| Initial active game suites | 41/41; ~1602 reported assertions |
| Final active game suites | 43/43; ~1610 reported assertions; three existing suites quarantined and excluded |
| Admin backend/UI | 52/52 integration and 28/28 UI; successful rerun with required loopback access |
| Game/admin production builds | Passed; game artifacts refreshed together |
| Recognition fixtures | 294/294 correct |
| Real pointer streams | 104/104 strokes across five profiles; mouse/touch/pen, cancellation, multitouch, rotation and Practice passed; logical alignment error 0 |
| Tutorial | 5/5 viewports; horizontal/vertical strokes, exposed arena hit tests, spellbook and close controls passed |
| Focused HUD/feedback | 90/90 checks passed |
| Production teardown/motion | Original strict reproduction exits 1 as expected; final exits 0; three destroy/recreate cycles |
| Full final Chrome QA | 130/130; 18 unique layouts, 20 high-quality stress scenarios, save/rotation/focus/offline and bounded memory checks; earlier 129/130 report retained |
| Planning consistency | 67 tasks; 0 errors, 0 warnings |

The final production comparison found frame p95 unchanged at 16.7–16.8 ms across 28 matched scenarios. Desktop game-ready rose 63.5 → 72.1 ms; emulated mobile 1324.9 → 1328.7 ms. HTML size rose 0.65%. These are smoke measurements, not a general performance improvement. The verified improvements are bounded resource cleanup and eliminating decorative scene animation under reduced effects/hidden pages. See [MEASUREMENTS.md](MEASUREMENTS.md) for raw results, limitations and the failed first final rotation setup.

## Files changed

- `src/core/ResourceScope.js`, `src/core/Game.js`: callback/listener ownership and teardown.
- `src/systems/SoundSystem.js`: audio context/load/track/timer teardown.
- `src/ui/UIManager.js`, `MetaUI.js`, `FocusManager.js`: UI/focus lifecycle, delegated codex navigation and reduced-motion scenes.
- `tests/audio-lifecycle.test.js`, `ui-lifecycle.test.js`, `runtime-lifecycle.test.js`, `test-doodle-levels-story.js`, `tests/manifest.json`: regressions and fixture ownership.
- `scripts/validate-lifecycle.mjs`: before/after production Chrome reproduction and assertions.
- `scripts/qa/browser.mjs`: explicit layout/input readiness before the rotation test stroke; existing assertions retained.
- `dist/index.html`, `dist/arcane-paws-standalone.html`, `arcane-paws-standalone.html`: refreshed build/export.
- `README.md`, this directory, `docs/ai-planning/tasks.json`, `GAP_ANALYSIS.md` and generated planning files: results and backlog tracking.

The final HTML SHA-256 is `eaf830881d6a53af7efd9e304a8918dbd6de1e043bbebb8b99d6c2817546ce1d`; the QA report matches it. The full source/file list is in [FILES_CHANGED.md](FILES_CHANGED.md). Implementation and verification are complete for this follow-up; roadmap task REL-07 remains `needs_review` pending maintainer review, with no commit/merge performed.

## Remaining work

See [BACKLOG.md](BACKLOG.md). The next sprint should test actual low-end Android and iOS devices, integrate tutorial/lifecycle checks into the release orchestrator, and collect longer native/GPU/audio/recording traces. Three historical suites remain quarantined; short emulated checks do not establish leak freedom, supported-device FPS or battery savings.
