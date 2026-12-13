import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { GestureEngine, sampleStroke, getBoundingBox } from '../src/GestureEngine.js';
import { GestureRecognition } from '../src/systems/GestureRecognition.js';
import { evaluationFixtures, shapes, interpolate } from '../tests/fixtures/gestures.js';

const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
// --baseline preserves the historical report; --baseline-ref allows a fair comparison to any revision.
const requestedRevision = option('--baseline-ref', args.includes('--baseline') ? 'fec3cf1c5b08cf131d5c2d7d5580f0b5441a325b' : null);
const revision = requestedRevision ? execFileSync('git', ['rev-parse', requestedRevision], { encoding: 'utf8' }).trim() : null;
let Engine = GestureEngine;
if (revision) {
  const source = execFileSync('git', ['show', `${revision}:src/GestureEngine.js`], { encoding: 'utf8' })
    .replace("'./core/Constants.js'", JSON.stringify(new URL('../src/core/Constants.js', import.meta.url).href));
  Engine = (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).GestureEngine;
}
const distribution = samples => {
  const values = [...samples].sort((a, b) => a - b);
  const at = p => values[Math.min(values.length - 1, Math.floor(values.length * p))] || 0;
  return { samples: values.length, median: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
};
const start = performance.now();
const engine = new Engine();
const compilationMs = performance.now() - start;
const failures = [], perGesture = {}, confusion = {};
let falsePositives = 0, falseNegatives = 0, wrongClasses = 0;
for (const f of evaluationFixtures) {
  const r = engine.recognize(f.points), ok = r.gesture === f.gesture;
  const key = f.gesture || 'reject', actual = r.gesture || 'reject';
  const row = perGesture[key] ??= { correct: 0, total: 0 };
  row.total++; row.correct += Number(ok);
  const matrix = confusion[key] ??= {};
  matrix[actual] = (matrix[actual] || 0) + 1;
  if (!ok) failures.push({ id: f.id, expected: f.gesture, actual: r.gesture, reason: r.reason });
  if (!f.gesture && r.gesture) falsePositives++;
  if (f.gesture && !r.gesture) falseNegatives++;
  if (f.gesture && r.gesture && f.gesture !== r.gesture) wrongClasses++;
}
for (let i = 0; i < 500; i++) engine.recognize(evaluationFixtures[i % evaluationFixtures.length].points);
const timings = [];
for (let i = 0; i < 3000; i++) {
  const f = evaluationFixtures[i % evaluationFixtures.length], t = performance.now();
  engine.recognize(f.points);
  timings.push(performance.now() - t);
}
const dense = interpolate(shapes.spiral, 100); // 8,001 samples, below the input budget
const denseTimings = [];
for (let i = 0; i < 200; i++) {
  const t = performance.now(); engine.recognize(dense); denseTimings.push(performance.now() - t);
}
const positives = evaluationFixtures.filter(f => f.gesture).length;
const report = {
  samples: evaluationFixtures.length, positives, negatives: evaluationFixtures.length - positives,
  correct: evaluationFixtures.length - failures.length, falsePositives, falseNegatives, wrongClasses,
  perGesture, confusion, failures,
  latencyMs: distribution(timings), denseLatencyMs: { inputPoints: dense.length, ...distribution(denseTimings) },
  compilationMs, templates: engine.templates.length, runtime: process.version,
  baselineRevision: revision,
  method: 'Synthetic fixtures; 500 warm-up calls, 3000 timed recognitions; timings include allocations/GC, exclude template compilation and canvas/browser/display.'
};
if (!revision) {
  const reductions = evaluationFixtures.filter(f => f.gesture).map(f => {
    const box = getBoundingBox(f.points);
    return { input: f.points.length, sampled: sampleStroke(f.points, Math.max(box.width, box.height) * engine.samplingTolerance).length };
  });
  report.sampling = {
    inputPoints: reductions.reduce((n, r) => n + r.input, 0),
    sampledPoints: reductions.reduce((n, r) => n + r.sampled, 0),
    matcherPointsPerStroke: engine.pointCount,
    maxDeviationFraction: engine.samplingTolerance,
    maxSmoothingDisplacementFraction: engine.smoothing
  };
  // Transport benchmark uses the actual worker module with a thin Node host adapter.
  const workerURL = new URL('../src/workers/gesture.worker.js', import.meta.url).href;
  const service = new GestureRecognition(engine, () => {
    const source = `import {parentPort} from 'node:worker_threads';globalThis.self={postMessage:m=>parentPort.postMessage(m)};await import(${JSON.stringify(workerURL)});parentPort.on('message',data=>self.onmessage({data}));`;
    const w = new Worker(new URL(`data:text/javascript,${encodeURIComponent(source)}`));
    return { postMessage: data => w.postMessage(data), terminate: () => w.terminate(),
      set onmessage(fn) { w.on('message', data => fn({ data })); },
      set onerror(fn) { w.on('error', fn); }, set onmessageerror(fn) { w.on('messageerror', fn); } };
  });
  try {
    await service.ready;
    for (let i = 0; i < 50; i++) await service.recognize(shapes.circle);
    const transport = [];
    for (let i = 0; i < 500; i++) {
      const f = evaluationFixtures[i % evaluationFixtures.length], t = performance.now();
      await service.recognize(f.points); transport.push(performance.now() - t);
    }
    if (!service.worker) throw new Error('Worker benchmark unexpectedly used fallback');
    report.workerRoundTripMs = distribution(transport);
  } finally { service.destroy(); }
  const cold = new GestureRecognition(engine, () => new Promise(() => {}));
  try {
    const t = performance.now(); await cold.recognize(shapes.circle);
    report.coldFallbackMs = performance.now() - t;
  } finally { cold.destroy(); }
}
const out = option('--out', revision ? 'tests/fixtures/gesture-baseline.json' : 'tests/fixtures/gesture-evaluation.json');
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
// Historical comparisons intentionally include failures; current evaluation is a regression gate.
if (!revision && failures.length) process.exitCode = 1;
