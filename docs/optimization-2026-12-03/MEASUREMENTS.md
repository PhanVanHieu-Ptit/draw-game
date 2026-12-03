# Measured before/after results

All results are observations on the recorded host/browser. See [RESULTS.md](RESULTS.md) for the audit, changed files, validation and limits.

| Metric | Before | After | Interpretation |
| --- | ---: | ---: | --- |
| Configured startup, desktop, median ready | 886.4 ms | 473.7 ms | 46.6% lower in this fixture |
| Configured startup, mobile, median ready | 1064.1 ms | 664.0 ms | 37.6% lower in this fixture |
| Release request start gap, desktop, median | 405.1 ms | 0.1 ms | Independent requests overlap |
| Release request start gap, mobile, median | 405.8 ms | 0.8 ms | Independent requests overlap |
| desktop CPU×1 particles, FPS / frame p95 | 59.6 / 16.8 ms | 59.6 / 16.8 ms | Frame pacing preserved in sampled cases |
| desktop CPU×4 draw, FPS / frame p95 | 59.7 / 16.7 ms | 59.2 / 16.8 ms | Frame pacing preserved in sampled cases |
| mobile CPU×4 particles, FPS / frame p95 | 59.6 / 16.7 ms | 59.6 / 16.7 ms | Frame pacing preserved in sampled cases |
| mobile CPU×4 draw, FPS / frame p95 | 59.9 / 16.7 ms | 59.8 / 16.8 ms | Frame pacing preserved in sampled cases |
| Full 28-scenario FPS range | 59.4–59.9 | 59.2–59.9 | No general FPS gain claimed |
| Paused game render rate, all four profiles | 0/s | 0/s | Existing frozen-frame behavior retained |
| Default FCP, desktop, no throttle, matrix run | 124 ms | 132 ms | Three-page medians |
| Default FCP, phone, 4x CPU + slow-4G (emulated), matrix run | 1360 ms | 1468 ms | Three-page medians |
| Default FCP, desktop, no throttle, isolated repeat | 112 ms | 108 ms | Three-page medians |
| Default FCP, phone, 4x CPU + slow-4G (emulated), isolated repeat | 1368 ms | 1392 ms | Three-page medians |
| 30 s retained JS heap, first→last post-GC sample | 3.57→3.80 MB | 3.51→3.74 MB | Both approximately +0.23 MB |
| Short fitted heap slope | 0.792 MB/min | 0.684 MB/min | Too short for a leak/battery claim |
| Discarded highlight reappears after delayed stop | Yes | No | Controlled original-source reproduction |
| Recording track remains live after game destruction | Yes | No | Controlled track-ownership reproduction |
| 320×568 tutorial horizontal contact recognized | No | Yes | Real emulated touch stream |
| Hosted HTML, raw / gzip-9 bytes | 814,050 / 217,597 | 815,952 / 218,037 | +440 gzip bytes |

Configured startup: valid configuration and story fixtures, 400 ms response delay per endpoint, three fresh pages per profile. Desktop uses native CPU; mobile uses 4× CPU throttling. Baseline configured build was rebuilt from the original Git source. The optimized configured build contains the parallel loader; the default production build has neither URL enabled. Reported percentage changes apply to these fixtures, not to ordinary startup, real mobile hardware or arbitrary remote deployments.

The initial default phone-load matrix showed FCP +108 ms and TBT 27→98 ms. A sequential isolated repeat measured FCP +24 ms and TBT 28→32 ms. These repeats do not establish a general loading speedup or a causal performance regression. The bundle grew by 440 gzip bytes; repeated measurements are retained rather than replacing the slower original sample. Game-ready times for both runs are in the raw JSON.

CPU counters varied materially despite similar frame pacing: desktop 4× particle renderer CPU was 180.5→297.1% of one core, main-thread busy 36.9→46.1%. Mobile 4× particle renderer CPU was 85.4→82.3%, main-thread busy 21.4→14.2%. These short samples include recording/raster worker costs; no CPU, energy or battery saving is claimed. Investigating repeatability and causes of these counters belongs in the next profiling sprint. FPS interval p95 stayed at or below 16.8 ms in all 28 scenarios; desktop 4× drawing included one longer interval in the after sample (0.5% over 33 ms).

A focused particle repeat also preserved 59.6 FPS in all four profiles, but desktop renderer CPU again increased: native 164.2→320.2%, 4× 262.4→461.6%; mobile was 87.8→84.5%. This remains an open effects/recording performance concern. A further native desktop 10-enemy isolation sample measured 161.8→125.7% with default recording settings, and 22.7→22.7% with recording explicitly disabled. The increase is not uniform across gameplay scenarios; the cause has not been established. Do not infer that the callback cleanup reduces recording CPU.

The optional recording-isolation scenarios exposed a harness limitation: disabling highlights persists across subsequent pages at the same origin. Therefore the later 4× `play10` samples in that isolation run are not treated as verified recording-on samples. The primary 28-scenario matrix and particle-only repeats do not run the disabling scenario. Future recording A/B measurements must explicitly set and record preferences per scenario and seed particle randomness.

The soak simulates approximately 124 casts and 261–263 kills per run. First/last retained listener counts were 178→176 in both. DOM nodes were 2820→2555 before, 2812→2810 after; collection timing and UI lifetimes differ. These values do not prove absence of memory leaks. Capture ownership and callback invalidation are directly established by focused lifecycle tests and the original-source reproduction; native/GPU/audio memory remains unmeasured.

Raw evidence:

- [Baseline frame/load/recognition matrix](evidence/before-performance.json), [after matrix and soak](evidence/after-performance.json), [all frame comparisons](evidence/performance-comparison.txt).
- [Baseline isolated load repeat](evidence/before-load-repeat.json), [after repeat](evidence/after-load-repeat.json).
- [Configured startup before](evidence/before-startup.json), [after](evidence/after-startup.json).
- [Baseline soak](evidence/before-soak.json), [capture lifecycle before/after](evidence/lifecycle-comparison.json).
- [Tutorial before](evidence/before-tutorial.json), [after](evidence/after-tutorial.json).
- [Build byte counts and SHA-256](evidence/build-sizes.json).

Supplementary profiling: [particle repeat before](evidence/before-particles-repeat.json), [after](evidence/after-particles-repeat.json); [recording isolation before](evidence/before-recording-isolation.json), [after](evidence/after-recording-isolation.json). The interpretation and preference-persistence limitation above apply.
