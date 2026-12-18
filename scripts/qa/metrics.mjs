// Statistics use nearest-rank percentiles. Empty/unsupported measurements stay null.
export function distribution(values) {
  const a = values.filter(x => Number.isFinite(x) && x >= 0).sort((a, b) => a - b);
  const at = p => a[Math.max(0, Math.ceil(a.length * p) - 1)] ?? null;
  return { n: a.length, mean: a.length ? a.reduce((s, x) => s + x, 0) / a.length : null,
    p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}

export function frameStats(intervals) {
  const a = intervals.filter(x => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  const tail = a.slice(-Math.ceil(a.length * .01));
  return { frameMs: distribution(a),
    averageFps: a.length ? 1000 * a.length / a.reduce((s, x) => s + x, 0) : null,
    // Reciprocal of the MEAN slowest 1% of intervals, not reciprocal of p99.
    fps1PercentLow: tail.length ? 1000 * tail.length / tail.reduce((s, x) => s + x, 0) : null };
}

export const METRICS = [
  ['averageFps', 'Average FPS', 'fps', false],
  ['fps1PercentLow', 'FPS 1% low', 'fps', false],
  ['frameMs.p95', 'Frame time p95', 'ms', true],
  ['frameMs.p99', 'Frame time p99', 'ms', true],
  ['inputToInkMs.p95', 'Input → ink submission p95', 'ms', true],
  ['physicalInputToVisualMs', 'Physical input → visible display', 'ms', true],
  ['recognitionMs.p95', 'Recognition round trip p95', 'ms', true],
  ['heapMiB', 'JS heap at end (no forced GC)', 'MiB', true],
  ['readyMs', 'Initial game ready', 'ms', true],
  ['firstFrameMs', 'First rAF after game ready', 'ms', true],
  ['rendererCpuPct', 'Renderer CPU (100% = one core)', '%', true],
  ['gpuProcessCpuPct', 'GPU process CPU (not GPU utilization)', '%', true],
  ['gpuUtilizationPct', 'Hardware GPU utilization', '%', true],
];
const get = (row, key) => key.split('.').reduce((v, k) => v?.[k], row);
const median = values => {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b), i = Math.floor(a.length / 2);
  return a.length ? (a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2) : null;
};

export function compareRows(rows, expectedTrials) {
  const groups = new Map();
  for (const row of rows) {
    const key = `${row.profile}/${row.enemies}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups].flatMap(([scenario, group]) => METRICS.map(([key, label, unit, lowerIsBetter]) => {
    const samples = variant => group.filter(r => r.variant === variant).map(r => get(r, key)).filter(Number.isFinite);
    const b = samples('before'), a = samples('after'), before = median(b), after = median(a);
    const complete = b.length === expectedTrials && a.length === expectedTrials;
    const changePct = complete && before > 0 ? (after - before) / before * 100 : null;
    const improvementPct = changePct === null ? null : changePct * (lowerIsBetter ? -1 : 1);
    return { scenario, key, label, unit, before, after, beforeSamples: b.length, afterSamples: a.length,
      beforeRange: b.length ? [Math.min(...b), Math.max(...b)] : null,
      afterRange: a.length ? [Math.min(...a), Math.max(...a)] : null,
      changePct, improvementPct,
      status: !complete ? 'not-comparable' : changePct === null ? 'zero-baseline' :
        improvementPct < -10 ? 'regression-candidate' : improvementPct > 10 ? 'improvement-candidate' : 'within-10-percent' };
  }));
}
