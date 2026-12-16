import assert from 'node:assert/strict';
import { Game } from '../src/core/Game.js';
import { SettingsStore } from '../src/core/Settings.js';
import { QualityManager } from '../src/systems/QualityManager.js';
import { Projectile } from '../src/entities/Projectile.js';
import { tickCombo } from '../src/combat/CombatSystem.js';

const saved = Object.fromEntries(['document', 'requestAnimationFrame', 'cancelAnimationFrame'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let id = 0, passed = 0;
const requests = new Map();
globalThis.document = { hidden: false };
globalThis.requestAnimationFrame = callback => { requests.set(++id, callback); return id; };
globalThis.cancelAnimationFrame = key => requests.delete(key);
const check = (name, fn) => { requests.clear(); fn(); passed++; console.log(`  ✅ PASS: ${name}`); };
function arena(rate = 60) {
  const g = Object.create(Game.prototype);
  Object.assign(g, { isRunning: true, _rafId: 0, lastTime: 1000, _resetFrameTiming: true,
    settings: new SettingsStore(null, { frameRate: rate }),
    state: 'PLAYING', stateMachine: { getCurrentStateName: () => g.state, changeState: state => { g.state = state; g._resetFrameTiming = true; } },
    quality: new QualityManager({ initialTier: 'high' }), steps: [], renders: [],
    update(dt) { this.steps.push(dt); }, render() { this.renders.push(this.lastTime); }
  });
  g._boundLoop = time => g.loop(time);
  g._resumeFrameLoop();
  return g;
}
function frame(g, timestamp) {
  assert.equal(requests.size, 1, 'exactly one pending game callback');
  const cb = requests.get(g._rafId); requests.delete(g._rafId); cb(timestamp);
  assert.ok(requests.size <= 1, 'never two frame chains');
}
try {
  check('fresh ink bypasses 30 FPS pacing without advancing the simulation or adding a frame chain', () => {
    const g = arena(30);
    g.inputHandler = { visualDirty: false };
    const render = g.render;
    g.render = function() { render.call(this); this.inputHandler.visualDirty = false; };
    frame(g, 1000);
    frame(g, 1008); assert.equal(g.renders.length, 1);
    g.inputHandler.visualDirty = true;
    frame(g, 1016); assert.equal(g.renders.length, 2, 'next available refresh shows input');
    assert.equal(g.steps.length, 0, 'no fabricated simulation time');
    frame(g, 1024); assert.equal(g.renders.length, 2, 'idle pacing resumes');
    frame(g, 1034); assert.equal(g.renders.length, 3);
    assert.equal(g.steps.length, 2);
  });
  for (const rate of [60, 30]) for (const hz of [30, 60, 120, 144, 240]) {
    check(`${rate} FPS rendering on ${hz} Hz preserves one second of fixed-step projectile motion`, () => {
      const g = arena(rate);
      const projectile = new Projectile({ startX: 0, startY: 0, targetEnemy: { x: 100000, y: 0, radius: 1 } });
      const update = g.update;
      g.update = function(dt) { update.call(this, dt); projectile.update(dt); };
      frame(g, 1000);
      for (let i = 1; i <= hz; i++) frame(g, 1000 + i * 1000 / hz);
      assert.equal(g.steps.length, 60);
      assert.ok(g.steps.every(dt => dt === 1 / 60));
      assert.ok(Math.abs(projectile.x - 880) < 1e-7);
      assert.ok(Math.abs(g.renders.length - (Math.min(rate, hz) + 1)) <= 1);
    });
  }
  check('bounded catch-up and suspension/invalid timestamps never send invalid deltas into gameplay', () => {
    const g = arena(); frame(g, 1000); frame(g, 1050); assert.equal(g.steps.length, 3);
    frame(g, 1250); assert.equal(g.steps.length, 6, '200ms lag does at most three steps');
    frame(g, 10000); assert.equal(g.steps.length, 6, 'suspension time discarded');
    frame(g, 9999); frame(g, NaN); frame(g, Infinity); frame(g, 10001);
    assert.equal(g.steps.length, 6);
    frame(g, 10001 + 1000 / 60); assert.equal(g.steps.length, 7);
  });
  check('30 FPS cap does not force automatic quality down under a healthy display cadence', () => {
    const g = arena(30); g.quality._warmupLeft = 0;
    frame(g, 1000);
    for (let i = 1; i <= 600; i++) frame(g, 1000 + i * 1000 / 60);
    assert.equal(g.quality.tier, 'high'); assert.equal(g.steps.length, 600);
  });
  check('menu/story and countdown never contribute benchmark windows; gameplay does', () => {
    const g = arena(); g.state = 'MENU'; frame(g, 1000);
    let time = 1000;
    for (const state of ['MENU', 'STORY', 'PLAYING']) {
      g.state = state; g.resumeCountdown = state === 'PLAYING' ? 1 : 0;
      for (let i = 0; i < 600; i++) frame(g, time += 1000 / 60);
      assert.equal(g.quality.lastBenchmark, null);
    }
    g.resumeCountdown = 0;
    for (let i = 0; i < 360; i++) frame(g, time += 1000 / 60);
    assert.ok(g.quality.lastBenchmark.samples >= 119);
  });
  check('continuous ink at the 30 FPS cap cannot cause quality oscillation', () => {
    const g = arena(30); g.quality.setPreference('medium');
    g.inputHandler = { visualDirty: true }; frame(g, 1000);
    for (let i = 1; i <= 1800; i++) frame(g, 1000 + i * 1000 / 60);
    assert.equal(g.quality.tier, 'medium');
    assert.equal(g.quality.lastBenchmark.targetFps, 30);
    assert.equal(g.steps.length, 1800);
  });
  check('transition during catch-up prevents subsequent steps from advancing the new state', () => {
    const g = arena(); frame(g, 1000);
    g.update = dt => { g.steps.push(dt); g.state = 'GAMEOVER'; g._resetFrameTiming = true; };
    frame(g, 1050); assert.equal(g.steps.length, 1); assert.equal(g._updateAccumulator, 0);
  });
  check('resuming or invalidating during update/render cannot queue another loop', () => {
    const g = arena(); const update = g.update;
    g.update = function(dt) { update.call(this, dt); this._resumeFrameLoop(); };
    g.render = function() { this._invalidateFrame(); this._resumeFrameLoop(); };
    frame(g, 1000); frame(g, 1017); assert.equal(requests.size, 1);
  });
  check('pause sleeps; invalidation repaints once; visibility cannot restart a destroyed game', () => {
    const g = arena(); g.state = 'PAUSE'; frame(g, 1000);
    assert.equal(requests.size, 0); assert.equal(g.steps.length, 0);
    g._invalidateFrame(); frame(g, 2000); assert.equal(g.renders.length, 2); assert.equal(requests.size, 0);
    g._destroyed = true; g._onVisibilityChange(); g.start(); assert.equal(requests.size, 0);
  });
  check('hidden tab cancels pending work and discards accumulated time on return', () => {
    const g = arena(); frame(g, 1000); frame(g, 1008);
    document.hidden = true; g._onVisibilityChange(); assert.equal(requests.size, 0);
    document.hidden = false; g._onVisibilityChange(); g._onVisibilityChange(); frame(g, 60000);
    assert.equal(g.steps.length, 0); assert.equal(g.state, 'PAUSE');
    g.state = 'PLAYING'; g._invalidateFrame(); frame(g, 60001); frame(g, 60018); assert.equal(g.steps.length, 1);
  });
  check('frame rate preference validates and persists; combo tick reuses caller-owned storage', () => {
    const store = new Map(); const storage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
    const settings = new SettingsStore(storage);
    assert.equal(settings.get('frameRate'), 60); assert.ok(settings.set('frameRate', '30'));
    for (const invalid of [0, -1, 120, NaN, Infinity, null, 'auto']) assert.equal(settings.set('frameRate', invalid), false);
    assert.equal(new SettingsStore(storage).get('frameRate'), 30);
    const result = {}; assert.equal(tickCombo(5, 2, 1 / 60, result), result);
    assert.equal(result.count, 5); assert.equal(tickCombo(5, 0, 1 / 60, result), result); assert.equal(result.count, 0);
  });
} finally {
  for (const [key, desc] of Object.entries(saved)) { if (desc) Object.defineProperty(globalThis, key, desc); else delete globalThis[key]; }
}
console.log(`\nGame Loop Tests: ${passed} Passed, 0 Failed`);
