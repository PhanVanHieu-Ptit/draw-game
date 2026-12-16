# Adaptive Graphics Quality

`QualityManager` controls presentation only. `Game` applies the profile to the existing Canvas renderers, caches, particles and canvas backing buffers. `SettingsStore` remains the single persistence path for the player's `auto | high | medium | low` choice. No new dependency or startup benchmark blocks gameplay.

| Profile | Particle density / pool budget | Glow | Background | Dynamic lighting | Main buffer |
| --- | --- | --- | --- | --- | --- |
| HIGH | 100% | Full, including particles | All ambient details, every rendered frame | 0.5× lightmap | DPR ≤2 desktop, ≤1.5 touch |
| MEDIUM | 70% | 60% strength; no particle blur | 60% ambient objects, cached ~30 Hz | 0.4× lightmap | DPR ≤1.5 |
| LOW | 55% | No shadow blur or glow | Static cached scene; no ambient mist, wisps or motes | Off | DPR ≤1, resolution multiplier 0.85 |

Density affects spark, hit and death emissions even before the pool fills. The live pool shrinks immediately on downgrade. Shockwave rings, floating feedback, rune glyphs, enemy movement, casts and player animations remain available. LOW changes only pixel density: logical arena size, pointer mapping and hitboxes stay the same. HIGH is the previous full-detail profile.

## Live benchmark and recommendation

Every device starts at MEDIUM unless a saved manual preference applies. Hardware cores, RAM and user agent do not select the tier. Mobile layout detection only caps buffer density and sizes the existing particle pool.

After 3 seconds of warmup during visible PLAYING/PRACTICE, each window gathers at least 2 seconds and 30 rendered frames. The bounded benchmark records mean cadence, P95, fraction of frames over 22 ms and P95 update+render submission cost. Delivered cadence includes the effects of raster/compositor delays; JS submission cost is only an additional upgrade gate, not a replacement for cadence.

- Downgrade one tier after **two consecutive slow windows**: mean >22 ms, or P95 >34 ms with at least 20% of frames >22 ms.
- Upgrade one tier after **five consecutive healthy windows**: mean <18 ms, P95 <20 ms, measured work P95 <8 ms and work samples present for ≥90% of frames.
- Every automatic change starts a **12-second cooldown** and 1.5-second settling warmup. Downgrades also prevent another upgrade attempt for **60 seconds**. Timers count visible gameplay time.
- At 30 FPS, cadence is normalized to its intentional budget while windows and timers retain actual elapsed time. Automatic upgrades are disabled at this cap, including while drawing extra ink frames.
- Menu, story, pause, hidden tabs and resume countdown do not contribute. State changes, suspension gaps >250 ms and visibility recovery clear partial windows and consecutive-window streaks.
- Manual tiers still collect measurements and recommendations, but never adapt. Returning to Auto restarts sampling. The derived tier is never written back over the saved `auto` preference.

The settings panel displays the active profile, description, last measured profile, mean/P95 and recommendation. Until enough gameplay has been measured it explicitly says measurement is pending. `quality.lastBenchmark`, `quality.benchmarks` (last window per tier) and `quality.recommendedTier` expose session diagnostics without retaining an unbounded history.

## Verification and reproduction

```sh
npm test
npm run build
npm run perf:quality -- --trials 3 --seconds 5 --out test-results/adaptive-quality.json
node scripts/validate-adaptive-quality.mjs --root dist
```

To compare a previous build, add `--baseline-root /path/to/previous-dist`. The benchmark uses the existing CDP harness, seeded scene initialization, 10 parked enemies and repeated death effects, 2 seconds of warmup, independently paced 60 FPS rendering, and a separate canvas-call counting pass. Before/after order alternates each trial. Desktop uses 1440×900 @2×; mobile uses 390×844 @3× with touch and 4× CPU throttling. Recording is disabled in both builds so it cannot obscure graphics differences.

The additional Node suite covers sustained slowdown versus isolated spikes, uneven cadence, cooldown/backoff, real 60 Hz upgrade headroom, 30 FPS budgets, suspension, manual locking/persistence, real density application and unchanged movement/damage/recognition results across all profiles. Existing loop tests preserve fixed 60 Hz simulation independently of rendering.

Measured results and environment: [RESULTS.md](RESULTS.md). These are headless Chrome measurements on one host; the mobile profile is emulation, not a physical-phone or thermal/battery result.
