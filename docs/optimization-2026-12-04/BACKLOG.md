# Backlog — 2026-12-04

| Priority | Task | Dependencies and acceptance |
| --- | --- | --- |
| P1 | Physical-device gameplay/performance sprint | Android Chrome low-end device + iOS Safari, portrait/landscape/notches, all eight gestures, tutorial, palm/multi-touch interruption, 15–30 min thermal/FPS capture, cold loading and audio unlock/resume. Include 120 Hz if available. Headless evidence does not close this task. |
| P1 | Extend automated release gates | Include tutorial hit testing and new lifecycle harness in scripts/qa/run.mjs; add supported root/file options to the QA matrix for immutable before/after runs. Do not accept missing browser tooling as green. |
| P1 | Long-session/native memory audit | Follow repeated complete mount/destroy, recording end/discard and clip-download cycles for 30+ min; profile native/audio/GPU resources. This sprint verifies bounded callbacks/listeners/contexts and short retained-heap scenarios only. |
| P1 | Monitor rotation setup stability | First final matrix had one pre-stroke failure at 375×812; stronger readiness checks passed the complete rerun. Exact initial cause was not captured. Retain diagnostics on any recurrence and test rapid start/rotate on real devices. |
| P1 | Repair three quarantined historical suites | Refresh obsolete boss/minion/cast mocks and seeded RNG; require full --include-quarantine pass. No quarantined suite counts as passing. |
| P1 | Profile real renderer/recorder CPU and battery | Use target hardware and seeded fixtures, explicit persisted settings, traces and repeated trials. Maintain raw worse samples. FPS parity alone does not establish CPU or battery savings. |
| P1 | Trace input-to-ink delay on target hardware | Fresh Chrome emulation measured tablet/landscape p95 about 67.5–67.6 ms and phone 50.8 ms to canvas submission; recognition round trips were 17–20.3 ms. Compare matched baseline traces before assigning a regression/cause; include compositor/recording work. |
| P1 | Save/storage stress | Physical-browser storage denial, quota, eviction and migrations. Automated save/reload and old-instance listener cleanup cover narrower scenarios. |
| P1 | Gameplay CMS request-size boundary | Separate integration fixtures for large gameplay releases; bounded request-drain behavior. Existing 16 KiB default is outside this game-focused follow-up. |
| P2 | Full screen-reader/composited contrast review | Manual reading order, nonvisual combat and glass/canvas contrast. Named dialogs, focus tests and solid-background checks are partial coverage. |
| P2 | Admin startup bundle splitting | Current build emits ~1.44 MB minified JS. Establish network baseline before route/editor splitting. |
| P2 | Pooled game architecture/ownership cleanup | Continue reducing the large Game/UIManager/MetaUI coordinators. ResourceScope now owns scheduled callbacks/listeners; broader game flow extraction needs its own tests. |

Next recommended sprint: target-device validation and release-gate integration, followed by evidence-driven renderer/recorder profiling. Do not spend the next sprint on decorative animation until actual low-end/mobile results are available.
