import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { distribution, frameStats, compareRows } from '../scripts/qa/metrics.mjs';

assert.deepEqual(distribution([]), { n: 0, mean: null, p50: null, p95: null, p99: null, max: null });
assert.equal(frameStats([]).averageFps, null);
const steady = frameStats(Array(100).fill(20));
assert.equal(steady.averageFps, 50);
assert.equal(steady.fps1PercentLow, 50);
const tails = frameStats([...Array(198).fill(10), 50, 150]);
assert.equal(tails.frameMs.p99, 10);
assert.equal(tails.fps1PercentLow, 10); // slowest two average 100ms; p99 reciprocal would be wrong
assert.equal(tails.averageFps, 200000 / 2180);
assert.equal(frameStats([0, -1, NaN, Infinity]).frameMs.n, 0);
console.log('PASS actual-frame statistics, tail definition and absent samples');

const rows = [10, 20, 30].flatMap((x, i) => [
  { variant: 'before', profile: 'desktop', enemies: 30, trial: i + 1, averageFps: 50, frameMs: { p95: x } },
  { variant: 'after', profile: 'desktop', enemies: 30, trial: i + 1, averageFps: 40, frameMs: { p95: x * .5 } },
]);
const comparison = compareRows(rows, 3);
assert.equal(comparison.find(r => r.key === 'frameMs.p95').improvementPct, 50);
assert.equal(comparison.find(r => r.key === 'averageFps').status, 'regression-candidate');
assert.equal(comparison.find(r => r.key === 'recognitionMs.p95').status, 'not-comparable');
assert.equal(compareRows(rows.filter(r => r.variant === 'after'), 3)[0].improvementPct, null);
assert.equal(compareRows(rows.slice(0, -1), 3)[0].status, 'not-comparable');
assert.deepEqual(comparison.find(r => r.key === 'frameMs.p95').beforeRange, [10, 30]);
assert.equal(compareRows(rows.map(r => ({ ...r, averageFps: 0 })), 3)[0].changePct, null);
console.log('PASS direction, median, ranges, missing baseline/trials and zero baseline');

// Instrumentation must preserve the recognizer viewport argument. This fails on the old wrapper.
const source = fs.readFileSync(new URL('../scripts/perf-bench.mjs', import.meta.url), 'utf8');
const benchSource = source.match(/const BENCH_SRC = `([\s\S]*?)`;/)[1];
let received;
const context = { performance: { now: () => 1 }, window: {
  __ARCANE_GAME__: { update() {}, render() {}, inputHandler: { recognition: { recognize(...args) { received = args; return { gesture: 'horizontal' }; } } } },
  __perf: { pend: [], in2js: [] },
} };
vm.runInNewContext(benchSource, context);
const points = [{ x: 1, y: 2 }], viewport = { width: 320, height: 568 };
context.window.__ARCANE_GAME__.inputHandler.recognition.recognize(points, viewport);
assert.deepEqual(received, [points, viewport]);
console.log('PASS browser timing instrumentation preserves recognition coordinate mapping');

// A supplied rAF timestamp can predate subscription if initialization occupies that frame.
let now = 100, frameCallback;
const probeContext = { window: { addEventListener() {}, fetch() {} }, performance: { now: () => now },
  requestAnimationFrame: cb => { frameCallback = cb; } };
vm.runInNewContext(source.match(/const PROBE_SRC = `([\s\S]*?)`;/)[1], probeContext);
probeContext.window.__ARCANE_GAME__ = {};
now = 150;
frameCallback(80);
assert.equal(probeContext.window.__perf.gameReadyAt, 100);
assert.equal(probeContext.window.__perf.firstFrameAt, 150);
console.log('PASS first-frame callback timing cannot predate the ready marker');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'arcane-post-qa-'));
try {
  const runner = fileURLToPath(new URL('../scripts/qa/post-optimization.mjs', import.meta.url));
  const args = [runner, '--root', path.join(temp, 'missing-build'), '--out', temp];
  const failed = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 10000 });
  assert.equal(failed.status, 1);
  const report = JSON.parse(fs.readFileSync(path.join(temp, 'results.json')));
  assert.equal(report.ok, false);
  assert.equal(report.rows.length, 0);
  assert.equal(report.failures.length, 1);
  assert.equal(report.ux.participants, 0);
  const original = fs.readFileSync(path.join(temp, 'results.json'), 'utf8');
  const repeated = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 10000 });
  assert.equal(repeated.status, 1);
  assert.match(repeated.stderr, /already exists/);
  assert.equal(fs.readFileSync(path.join(temp, 'results.json'), 'utf8'), original);
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
console.log('PASS missing build cannot produce green evidence and existing reports cannot be overwritten');
