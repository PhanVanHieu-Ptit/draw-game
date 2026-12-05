# Optimization program — 2026-12-04

Objective: reproduce remaining gameplay/mobile lifecycle and accessibility faults, fix one independently verifiable task at a time, then measure the same production scenarios and validate existing responsive/HUD/input flows.

Baseline: clean working tree; Node v22.22.3; 41 active suites passed (~1602 parsed assertions), three existing quarantined suites not run. Frozen build: /tmp/arcane-2026-12-04/before (815952 bytes). Existing performance reports are historical, not this run's baseline. Browser launch requires approved local Chrome/loopback access; initial sandbox launch failed and contributes no measurements.

| Order | Task | Dependency | Affected files | Verification |
| --- | --- | --- | --- | --- |
| 1 | Audit, fresh build and measurement baseline | none | this directory, scripts/validate-lifecycle.mjs | npm test; fresh production benchmark; failing teardown reproduction |
| 2 | Cancel game-owned callbacks and persistence listeners on destruction | 1 | src/core/Game.js, src/core/ResourceScope.js, tests/runtime-lifecycle.test.js | regression red on original, green after fix; runtime and combat suites |
| 3a | Close audio context, abort loads and cancel sounds on teardown | 2 | src/systems/SoundSystem.js, tests/audio-lifecycle.test.js | delayed decode/unlock/timer regressions; audio suite |
| 3 | Release UI listeners, timers, subscriptions, focus and clip resources | 3a | src/ui/{UIManager,MetaUI,FocusManager}.js, tests/ui-lifecycle.test.js, tests/manifest.json | regression tests; accessibility/feedback; browser teardown comparison |
| 4 | Stop decorative story/victory animation for reduced effects and hidden pages | 3 | src/ui/UIManager.js, tests/ui-lifecycle.test.js | deterministic frame counts; preference toggles; story regression |
| 5 | Validate all eight workstreams and measure production again | 4 | reports/evidence, generated bundles, README.md | full suites/builds, browser QA matrix, pointer/tutorial/HUD/offline checks, before/after performance |
| 6 | Publish evidence and update backlog | 5 | docs/ai-planning/{tasks.json,GAP_ANALYSIS.md,generated files}, this directory | planning validation; reviewed diff |

Tasks 2–4 require reproductions before implementation. Additional verified P0 responsive/input failures take precedence over optional polish. Keep gesture algorithms, save formats and combat balance stable. Do not infer physical-device FPS, leak freedom or audible output from headless results. No packages or git mutations required. Record remaining unsupported scenarios and any failures explicitly.

Task 2 result: regression failed on original with 3 late resize callbacks; fixed runtime suite 11/11 and combat suite pass. Audio audit found missing SoundSystem.destroy; added task 3a before UI cleanup.

Task 3a result: original regression fails with missing audio.destroy. Fixed lifecycle 3/3, existing audio-loading 12/12 and sound-system 51/51 pass. Pending decoders cannot refill disposed buffers; track fetches abort; unlock handlers/timers/sequencer/context are released.

Task 3 result: original UI regression fails with missing ui.destroy. Fixed UI lifecycle 2/2, accessibility 16/16 and gameplay feedback 15/15 pass. Global/DOM listeners, live operations/settings subscriptions, timers, animation handles, focus holds and clip URLs are released.

Task 4 result: reduced-motion regression failed on original (no static paint and continued frame scheduling). Fixed UI lifecycle 3/3, story-lore and accessibility pass. Static illustrations refresh on each slide; active scene loops suspend on page visibility and follow runtime preference changes.

Validation follow-up: final artifact's first full QA run had 129 passes / one failed rotation precondition at 375×812. The earlier intermediate run was 130/130. Preserve both reports. The QA fixture now settles the HUD/rune-pad geometry, then asserts enabled input, a canvas hit target, matching logical/display geometry and no queued resize before starting the stroke. Original rotation assertions are unchanged. The exact cause of the original event was not captured; a simple 60-attempt diagnostic did not reproduce it. Extended temporary diagnostic approval timed out twice. Existing QA-workflow tests pass 4/4; rerun full QA using the existing approved harness.

Final verification: strengthened full QA 130/130; same final artifact SHA-256 matched. Before/after frame p95 unchanged, startup slightly slower; raw measurements and worse samples retained. Bounded memory checks passed. Program implementation/validation complete and ready for maintainer review; physical-device work remains open.
