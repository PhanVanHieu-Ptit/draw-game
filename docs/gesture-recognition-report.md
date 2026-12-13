# Eight-rune recognition — 12 December 2026

The recognizer still returns the existing eight rune IDs: `horizontal`, `vertical`, `caret`, `v_shape`, `lightning`, `heart`, `circle`, `spiral`. Spell execution, damage/status effects, cooldowns, equipment and the enemy's active-symbol order are unchanged. Finished strokes are delivered in release order, including races between worker and fallback responses.

## Accuracy and fixtures

Compare the same **572 deterministic synthetic strokes** against the pre-change engine at `64e1589fd8e21e4dd0922de2e930d10f2608741d` and the current engine. This corpus expands the original 294 fixtures with analytic hearts at different starting phases, ellipses, inward/outward spirals at different angles, freehand noise, narrow/wide angles, repeated loops, jitter, rounded U/arches, diamonds, triangles, figure-eights, chevrons and incomplete shapes. Traversal directions, scales, density and timestamps vary. These tests support regression decisions; they do **not** establish human/device accuracy or a production false-positive rate. Thresholds were developed against this corpus, not a held-out human dataset.

| Metric | Before | After |
| --- | ---: | ---: |
| Correct classification/rejection | 479/572 | 572/572 |
| Invalid strokes incorrectly accepted | 57/132 | 0/132 |
| Valid strokes rejected | 22/440 | 0/440 |
| Valid strokes classified as another rune | 14/440 | 0/440 |

| Expected class | Before correct | After correct |
| --- | ---: | ---: |
| horizontal | 40/40 | 40/40 |
| vertical | 40/40 | 40/40 |
| caret | 44/44 | 44/44 |
| v_shape | 44/44 | 44/44 |
| lightning | 36/36 | 36/36 |
| heart | 40/52 | 52/52 |
| circle | 44/52 | 52/52 |
| spiral | 116/132 | 132/132 |
| reject | 75/132 | 132/132 |

Raw reports contain class counts, confusion matrices, failure IDs and timing distributions: [before](performance/gesture-before-2026-12-12.json), [after](../tests/fixtures/gesture-evaluation.json). All 132 negative fixtures are additionally rejected at easy, normal and strict sensitivity. Strict mode intentionally rejects more positive variants; the table uses normal defaults.

## Input and preprocessing

1. Only an enabled arena receives primary `pointerdown`; mouse, touch and stylus share the same Pointer Events path. Other pointers/buttons and bubbled UI events cannot start or join the stroke. `getCoalescedEvents()` is optional and guarded; samples retain chronology, drop duplicate aggregate events and include the release endpoint. Interruptions and stale queued callbacks never cast.
2. Client coordinates map into logical arena coordinates using its cached rectangle and logical width/height. DPR is used by the backing canvas, never applied twice to input. Raw points remain unchanged for ink, replay and combat timing.
3. Recognition optionally scales logical coordinates isotropically by `600 / min(width, height)`. This makes minimum stroke length/span consistent as a fraction of the arena without stretching angles on wide/tall screens. Calls without a viewport retain their original coordinate units.
4. Reject malformed input, more than 8,192 samples, path length below 15, or span below 12. The span guard rejects stationary jitter even if repeated motion accumulates substantial length. Existing tap interactions use the same arena-relative length basis.
5. Bounded spatial simplification removes redundant points with at most 0.2% stroke-span deviation. Endpoints and meaningful corners survive. A monotonic projection check preserves collinear reversals, which ordinary spatial RDP could erase. A scan budget retains remaining points if exhausted. A separate 2% coarse pass rejects excessive travel before resampling: repeated loops must not alias into one circle at a fixed sample count.
6. Normalize the shape bounding box **before** equal-arc-length resampling to 32 points. This gives circles/ellipses consistent parametrization. Nearly 1D strokes retain aspect ratio so tiny jitter cannot inflate into a 2D shape.
7. Apply one smoothing pass to gentle turns only (cosine >= 0.85), bounded to 0.3% of box size. Endpoints and sharp turns stay fixed. Templates use the same normalization/resampling/smoothing path. Sampling and smoothing can be disabled independently.
8. Match templates and rank **geometrically valid** classes. An invalid circle candidate no longer hides a valid spiral. Horizontal/vertical strokes require direction, straightness and little backtracking; ∧/∨ require separated endpoints and a sharp central extremum; lightning requires opposed sharp bends; hearts need two upper lobes and a central cleft; circles require consistent curvature, limited turning and stable radius; spirals require sufficient turning and radius change. Hearts support both windings and multiple starting vertices; spiral templates cover start angles every 30°.

On the positive corpus, spatial sampling reduces 69,008 points to 35,581 before fixed 32-point matching. No matching runs in `pointermove`; completed strokes are recognized at release. Ink appears from contact on the regular render loop, independently of recognition, using the existing corner-aware quadratic trail, exact live endpoint and reduced-effects settings.

## Feedback, configuration and API

```js
const engine = new GestureEngine({
  minScore: 0.65,
  thresholds: { caret: 0.78, v_shape: 0.78, circle: 0.78,
    heart: 0.78, lightning: 0.76, spiral: 0.76 },
  minMargin: 0.025,
  minPathLength: 15,
  minSpan: 12,
  maxPathRatio: 8,       // coarse length / normalized box size
  samplingTolerance: 0.002,
  smoothing: 0.003,
  pointCount: 32,       // constructor supports 8..256; geometry tuned/tested at default 32
  boxSize: 100,
  oneDThreshold: 0.25,
  maxInputPoints: 8192
});
const result = engine.recognize(logicalPoints, {width: game.width, height: game.height});
const practiceScore = engine.scoreResult(result, 'heart'); // reuse completed analysis
```

`gesture`, `candidate`, `score`, `confidence`, `margin`, `reason` remain available. Confidence is template similarity in [0,1], **not a calibrated probability**. `scores` and `geometryReasons` expose per-class analysis for reuse in Practice; no second matching pass is needed at release. `scoreFor(points, target, viewport?)` remains supported. Worker and main-thread methods accept the same optional logical viewport.

Acceptance uses unrounded scores: `max(minScore, classFloor + sensitivityShift)` and the margin to the next geometrically valid class. Easy/normal/strict use shifts −0.10/0/+0.10 and preserve geometric guards. Constructor validation rejects invalid preprocessing/threshold settings; floors above 1 can intentionally disable a class.

Rejected strokes use existing HUD feedback, labeled match percentage, optional Vietnamese hints and guide overlays. New hints distinguish curved lines, backtracking, rounded angles, narrow angle endpoints, missing heart clefts, irregular circles, changing circle radius and insufficient spiraling. Cancellations are discarded; invalid completed strokes never enter the spell path as valid runes.

## Latency and scheduling

A ready inline worker performs recognition. A worker still loading at release immediately uses the deferred local fallback rather than waiting for startup; failed/hung workers fall back after a 120 ms watchdog (previously 1,500 ms). Timer/event-loop scheduling can add delay; this is not a hard real-time bound. Settings/templates are snapshotted per request. Pause/reset/destruction invalidate results and clean timers. Practice reuses the finished result and keeps its existing throttled live scoring.

Node `v22.22.3` benchmark: 500 warm-up calls, then 3,000 individual recognitions on the same fixture schedule. Allocations/GC and host scheduling are included; template compilation and browser rendering are excluded.

| Recognition latency (ms) | Before | After |
| --- | ---: | ---: |
| Median | 0.094 | 0.049 |
| p95 | 0.170 | 0.113 |
| p99 | 0.247 | 0.289 |
| Maximum | 0.792 | 0.593 |

Dense 8,001-point spiral p95: 0.521 → 0.326 ms (200 calls). Actual Node worker round trip p95: 0.547 ms (500 requests). A permanently loading worker returned through cold fallback in 1.757 ms in this run. Template compilation increased from 4.456 to 10.313 ms; it occurs at engine/worker construction, outside per-stroke timings. p99 and maxima are reported even when they worsen; no physical-device speedup is inferred.

## Verification and reproduction

- `npm run test:gestures`: 572 classification/rejection fixtures, sampling error/immutability and anti-aliasing guards, 360 pointer matrix strokes, all 572 fixtures through the actual worker, preprocessing/viewport parity, sensitivity/thresholds, cold/hung/error fallback, release ordering, Practice reuse, visual corners/endpoints, lifecycle cleanup and the existing 21 enhancement tests.
- `npm test`: 45/45 active suites pass; three existing quarantined suites are excluded by the project manifest.
- `npm run build`: updates the three tracked single-file exports.
- `npm run evaluate:gestures`: writes the current report and exits nonzero on classification regressions.
- `node scripts/evaluate-gestures.js --baseline-ref 64e1589fd8e21e4dd0922de2e930d10f2608741d --out /tmp/gesture-before.json`: reproduces the comparison against the same expanded fixtures. `--baseline` retains the older historical revision option.
- Real Chrome: 104/104 matrix strokes across desktop, laptop, tablet, mobile portrait/landscape; active workers, float-tolerance coordinate alignment, cancellation, multi-touch, rotation and Practice checks passed. [Browser matrix evidence](performance/gesture-pointer-2026-12-12.json). This matrix preceded the final repeated-loop guard; the rebuilt final export also passed desktop/mobile/offline smoke checks, including all eight drawn/keyboard runes, native menu scrolling, zoom-aware logical dimensions, DPR backing dimensions and zero external requests offline. [Final smoke evidence](performance/gesture-final-smoke-2026-12-12.json).

Browser timing includes event dispatch, messaging, scheduling and scene rendering; it differs from the Node algorithm benchmark. The Chrome harness uses emulated input/DPR, not physical touch/stylus hardware. Physical Safari/iPadOS/Android checks and consented human stroke data remain necessary to tune production false-positive/false-negative tradeoffs.
