# Measurements — 16 December 2026

Implemented three graphics profiles, a live gameplay benchmark/recommendation controller, conservative automatic recovery, and saved manual selections. Settings now report the measured profile and frame timing. Node validation passes **49/49 active suites**; the repository's three existing quarantined suites remain excluded.

## Environment and method

- Apple M4, 10 cores, 32 GB RAM; macOS Darwin 24.6.0 arm64; Chrome 159.0.8154.107, ANGLE Metal, accelerated Canvas; Node 22.22.3.
- Baseline: build of clean revision `bebc8251170d85613d1e116950539231482fcaee`, captured before edits. Final source changes retain HIGH's visual settings and correct particle emission/background detail in MEDIUM/LOW.
- 36 samples: 2 viewport profiles × 3 tiers × 2 builds × 3 trials, 5 seconds each following 2 seconds warmup. Before/after order alternates. Metrics below are medians of the three independent trials; they are not pooled-frame percentiles.
- Identical logical scene: 10 parked enemies, repeated death effects, fixed 60 Hz simulation and 60 FPS target. Recording disabled. Seeded initialization; fewer emitted particles naturally consume fewer random samples. The harness parks enemies and prevents player death solely to keep benchmark load stable.
- Desktop: 1440×900, device DPR 2, CPU 1×. Mobile: 390×844, DPR 3, touch and CPU 4× emulation. The actual arena occupies less than the full viewport because of the existing HUD/layout.
- JS render time measures submission work. Delivered frame intervals include scheduling/raster effects. Renderer CPU is process CPU / elapsed time, where 100% means one core; it includes browser CPU-throttling overhead in the emulated profile.

Command used:

```sh
node scripts/bench-game-loop.mjs --root dist \
  --baseline-root /private/tmp/arcane-quality-before \
  --tiers high,medium,low --scenarios particles --trials 3 --seconds 5 \
  --label adaptive-quality --out test-results/adaptive-quality.json
```

Raw samples, GPU/environment metadata and all counters: [benchmark.json](benchmark.json).

## Before / after for each tier

A positive render reduction means less JS render submission time. Negative values explicitly report a regression in this run.

| Profile | Tier | Render mean ms, before → after | Render reduction | Delivered frame P95 ms, before → after | Renderer CPU %, before → after |
| --- | --- | --- | --- | --- | --- |
| Desktop | HIGH | 1.135 → 1.105 | 2.7% | 17.3 → 17.0 | 15.7 → 15.8 |
| Desktop | MEDIUM | 1.262 → 1.198 | 5.0% | 17.5 → 17.5 | 16.7 → 16.4 |
| Desktop | LOW | 0.922 → 0.992 | **−7.5%** | 17.6 → 17.5 | 16.1 → 18.6 |
| Mobile emulated | HIGH | 2.194 → 2.162 | 1.5% | 17.6 → 17.6 | 85.4 → 85.4 |
| Mobile emulated | MEDIUM | 2.368 → 2.107 | 11.0% | 18.0 → 18.3 | 85.1 → 84.5 |
| Mobile emulated | LOW | 1.242 → 1.289 | **−3.8%** | 17.7 → 17.6 | 82.9 → 82.9 |

All configurations deliver about 59.9–60.1 game FPS at the 60 FPS cap. These runs demonstrate no FPS uplift. HIGH has no deliberate visual-cost change; its small timing differences should be treated as run variance. MEDIUM improves submission cost, although mobile delivered P95 increases by 0.3 ms. LOW reduces visual work but **does not demonstrate a before/after render-time improvement**: its observed mean submission cost and desktop CPU are higher. Three short trials do not establish statistical significance or distinguish all thermal/scheduling variation.

## Cost of the final profiles

| Profile | Tier | Backing canvas | Median live particles | Median draw calls/render | JS render mean ms |
| --- | --- | --- | --- | --- | --- |
| Desktop | HIGH | 2856×1550 | 300 | 1151 | 1.105 |
| Desktop | MEDIUM | 2142×1163 | 214 | 761 | 1.198 |
| Desktop | LOW | 1214×659 | 172 | 395 | 0.992 |
| Mobile emulated | HIGH | 567×1079 | 301 | 880 | 2.162 |
| Mobile emulated | MEDIUM | 567×1079 | 208 | 625 | 2.107 |
| Mobile emulated | LOW | 321×611 | 168 | 394 | 1.289 |

Compared with final HIGH, LOW reduces median render submission time by **10.2% desktop / 40.4% mobile emulated**, draw calls by **65.7% / 55.2%**, and main backing-buffer pixel count by **81.9% / 67.9%**. These are profile tradeoffs, distinct from improvements over the previous implementation.

MEDIUM reduces draw calls by 33.9% desktop / 29.1% mobile. Its desktop backing buffer has 43.7% fewer pixels. Its desktop JS submission time remains slightly higher than HIGH on this host: cached-background blits introduce a cost, so lower graphics detail is not a guarantee of lower CPU time for every scene/device. The live benchmark makes the gameplay timing decision instead of assuming these presets guarantee an FPS value.

## Behavioral verification

The dedicated Node tests verify:

- Time-based sampling, warmup, consecutive-window hysteresis, 12-second cooldown, 60-second upgrade retry backoff and bounded telemetry.
- Slow mean and uneven P95 pacing, isolated spikes, state/visibility resets, and no menu/story/countdown measurements.
- Upgrade only after healthy cadence plus measured work headroom. 30 FPS and additional ink frames do not provoke upgrades or false downgrades.
- Manual selection survives storage/reload and stays locked under slow frames; Auto never overwrites the saved mode.
- Real particle density reaches the renderer and death/hit emissions. Enemy speed/movement, damage, rune consumption and recognition outputs on the same evaluation fixtures are identical across all three profiles.

Browser validation passed on **both desktop and mobile**, with no recorded runtime errors. MEDIUM → LOW occurred once at approximately 7.2 / 7.1 seconds on the page clock under sustained real CPU load. The last LOW windows measured mean 36.0 ms and P95 50.0–50.1 ms. A subsequent manual HIGH selection stayed HIGH with a MEDIUM recommendation (mean 36.3 ms, P95 50.0–50.1 ms). UI selection, pressed states, canvas density, unchanged logical arena and saved preference after reload also passed.

Raw browser traces: [browser-results.json](browser-results.json). Settings screenshots: [desktop](desktop-settings.png), [mobile](mobile-settings.png). The browser test adds 35 ms of real CPU work per render, then lets the production frame loop supply cadence measurements. It does not call `sampleFrame` with fabricated timings.

These measurements do not validate physical phones, sustained thermal throttling, GPU power use or battery consumption. Re-run the checked-in commands on representative devices before choosing device-specific budgets.
