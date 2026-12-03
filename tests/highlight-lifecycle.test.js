import assert from 'node:assert/strict';
import { HighlightRecorder } from '../src/systems/HighlightRecorder.js';
import { Game } from '../src/core/Game.js';

const original = globalThis.MediaRecorder;
const timers = [globalThis.setTimeout, globalThis.clearTimeout];
const queued = [];
const tracks = [];
let checks = 0;
async function check(name, run) { await run(); checks++; console.log(`PASS ${name}`); }
class DelayedRecorder {
  static isTypeSupported() { return true; }
  constructor() { this.state = 'inactive'; }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['clip']) });
    // Capture callbacks to model events already queued before teardown.
    queued.push(this.onstop);
  }
}
globalThis.MediaRecorder = DelayedRecorder;
const create = (opts = {}) => new HighlightRecorder({ captureStream() {
  const track = { stopped: false, stop() { this.stopped = true; } };
  tracks.push(track);
  return { getTracks: () => [track] };
} }, { segmentSeconds: 2, ...opts });
const flush = () => { for (const fn of queued.splice(0)) fn?.(); };
try {
  await check('destroying the game stops highlight capture and invalidates pending callbacks', () => {
    const rec = create(); rec.begin(); rec.noteHit(9); rec.tick(2);
    const game = Object.assign(Object.create(Game.prototype), { isRunning: true, _suspendFrameLoop() {}, highlight: rec });
    game.destroy(); flush();
    assert.equal(game.isRunning, false);
    assert.equal(rec.running, false);
    assert.equal(rec.best, null);
    assert.ok(tracks.every(t => t.stopped));
  });
  await check('discard invalidates rotated callbacks and releases every capture track', () => {
    const rec = create(); rec.begin(); rec.noteHit(10); rec.tick(2);
    rec.discard(); flush();
    assert.equal(rec.best, null);
    assert.equal(rec._pending, 0);
    assert.equal(rec._recorders.size, 0);
    assert.ok(tracks.every(t => t.stopped));
  });
  await check('an old run cannot overwrite a new clip or settle its pending flush', async () => {
    const rec = create(); rec.begin(); rec.noteHit(20); rec.tick(2);
    const stale = queued.splice(0);
    rec.begin(); rec.noteHit(3); rec.tick(2);
    const result = rec.end();
    const pending = rec._pending;
    for (const fn of stale) fn?.();
    assert.equal(rec._pending, pending);
    assert.equal(rec.best, null);
    flush();
    assert.equal((await result).peak, 3);
    assert.equal(rec._recorders.size, 0);
  });
  await check('discard resolves pending end promises with null before another run begins', async () => {
    const rec = create(); rec.begin(); rec.noteHit(5); rec.tick(2);
    const ending = rec.end(); rec.discard(); rec.begin(); flush();
    assert.equal(await ending, null);
    assert.equal(rec.best, null);
    assert.equal(rec._waiters.length, 0);
    rec.discard();
  });
  await check('flush timeout removes its waiter and completion cancels timeout work', async () => {
    const active = new Map(); let sequence = 0;
    globalThis.setTimeout = fn => { active.set(++sequence, fn); return sequence; };
    globalThis.clearTimeout = id => active.delete(id);
    try {
      const rec = create(); rec.begin(); rec.noteHit(4); rec.tick(2);
      const result = rec.end(); flush();
      assert.equal((await result).peak, 4);
      assert.equal(active.size, 0);
      rec.begin(); rec.noteHit(4); rec.tick(2);
      const timed = rec.end();
      for (const fn of [...active.values()]) fn();
      assert.equal(await timed, null);
      assert.equal(rec._waiters.length, 0);
      rec.discard(); flush();
    } finally { [globalThis.setTimeout, globalThis.clearTimeout] = timers; }
  });
  await check('oversized chunks are released during recording and cannot produce a partial clip', async () => {
    const rec = create({ maxBytes: 6 }); rec.begin(); rec.noteHit(4);
    const native = rec.recorder;
    native.ondataavailable({ data: new Blob(['1234']) });
    native.ondataavailable({ data: new Blob(['5678']) });
    assert.equal(rec.chunks.length, 0);
    native.ondataavailable({ data: new Blob(['tiny']) });
    assert.equal(rec.chunks.length, 0);
    rec.tick(2); const result = rec.end(); flush();
    assert.equal(await result, null);
  });
} finally {
  if (original === undefined) delete globalThis.MediaRecorder;
  else globalThis.MediaRecorder = original;
  [globalThis.setTimeout, globalThis.clearTimeout] = timers;
}
console.log(`Highlight Lifecycle Tests: ${checks} Passed, 0 Failed`);
