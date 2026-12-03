# Arcane Paws optimization program — 2026-12-03

## Baseline and execution contract

Initial tree was clean. Preserve previous audits as historical evidence; this directory contains this run only. Architecture: Vite single-file ES modules, Canvas 2D game, DOM HUD/dialogs, inline recognition worker, localStorage persistence; separate React admin. No migration or gameplay rebalance planned.

Build the untouched source, freeze production files at `/tmp/arcane-2026-12-03/before`, run all active tests and the existing real-Chrome harness. Compare the same scenario matrix after changes. Measure animation-frame intervals, not update execution time. Browser emulation cannot establish physical-phone FPS, thermal/battery behavior, Safari correctness or hardware-to-photon latency.

## Sprint 1 — correctness and resource lifecycle

| ID | Priority | Task / affected files | Dependency | Verification |
| --- | --- | --- | --- | --- |
| A1 | P0 audit | Inspect architecture, input cancellation/worker delivery, saves, quality policy, rendering, audio, layout, navigation and historical evidence | none | fresh build, 39-suite baseline, Chrome performance matrix |
| R1 | P0 lifecycle | Prevent asynchronous recorder callbacks crossing run boundaries; release capture resources and flush waiters (`src/systems/HighlightRecorder.js`) | A1 | reproduce discarded clip resurrection, delayed-stop / restart / timeout regressions, existing engagement/audio suite |
| U1 | P1 loading | Remove independent configuration/story request waterfall (`main.js`, startup helper) | A1, R1 tested | deterministic request scheduling/failure tests; controlled browser loading measurement |
| U2 | P0 mobile | Keep the tutorial container transparent to pointer hit testing, compact guided instructions and preserve a drawing lane (`styles/responsive.css`, `src/ui/UIManager.js`) | U1 tested, baseline tutorial reproduction | real touch/mouse horizontal + vertical strokes, native spellbook/close controls, five viewport screenshots |
| R2 | P0 lifecycle | Release highlight capture when `Game.destroy()` runs (`src/core/Game.js`) | R1, U2 tested | track ownership reproduction + recorder/game lifecycle suites |
| A2 | P0 tooling/API | Recover the admin server from committed merge markers and restore the tested live-ops body limit (`admin/server/app.mjs`) | V1 broader regression discovery | admin integration and UI suites + production build |
| V1 | P1 cross-device | Run viewport matrix, pointer/gesture, HUD feedback, audio and navigation checks; fix reproduced failures sequentially | R1, U1 tested | game suites, gesture fixtures, responsive/interaction harness and screenshots |
| D1 | P1 evidence | Compare production metrics and document completed changes, limitations and remaining backlog | V1 | report linked to raw current-run evidence |

## Sprint 2 — evidence-led mobile/HUD/rendering work

The fresh general matrix passed, but a focused onboarding reproduction found a P0 touch blocker and supplied U2. All 28 baseline frame samples ran near 60 FPS; no additional rendering rewrite is justified by this run. Existing responsive HUD, alternative input, reduced effects, audio controls, adaptive DPR/quality, cached particle sprites and paused-frame behavior were retained and validated. Next-sprint priorities and device limitations are in BACKLOG.md.

## Completion constraints

Each implemented task requires passing relevant tests and documented results. Log unavailable tooling and failed attempts explicitly. Do not silently treat quarantines, emulator results or unmeasured memory claims as validation.
