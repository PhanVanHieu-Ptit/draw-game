import assert from 'node:assert/strict';
import { QualityManager, QUALITY_POLICY as P } from '../src/systems/QualityManager.js';
import { SettingsStore } from '../src/core/Settings.js';
import { Game } from '../src/core/Game.js';
import { ParticleSystem } from '../src/systems/ParticleSystem.js';
import { BackgroundRenderer } from '../src/systems/BackgroundRenderer.js';
import { Enemy } from '../src/entities/Enemy.js';
import { Player } from '../src/entities/Player.js';
import { CombatSystem } from '../src/combat/CombatSystem.js';
import { GestureEngine } from '../src/GestureEngine.js';
import { evaluationFixtures } from './fixtures/gestures.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`  ✅ PASS: ${name}`); };
const feed = (q, duration, ms = 1000 / 60, options = {}) => {
  const elapsedMs = options.elapsedMs ?? ms;
  for (let i = 0; i < Math.ceil(duration / elapsedMs); i++) q.sampleFrame(ms, { workMs: 3, ...options });
};
const ready = (tier = 'high') => { const q = new QualityManager({ initialTier: tier }); feed(q, P.warmupMs); return q; };

check('device hints cannot preselect quality before measurement', () => {
  for (const opts of [{}, { isMobile: true }, { lowEndDevice: true }, { initialTier: 'invalid' }]) {
    const q = new QualityManager(opts);
    assert.equal(q.tier, 'medium'); assert.equal(q.recommendedTier, null); assert.equal(q.lastBenchmark, null);
  }
});
check('one slow window or isolated GC spikes cannot downgrade; sustained slow windows do', () => {
  const q = ready();
  feed(q, 2100, 30); assert.equal(q.tier, 'high');
  feed(q, 2100); assert.equal(q.tier, 'high');
  for (let i = 0; i < 300; i++) q.sampleFrame(i % 60 === 0 ? 150 : 1000 / 60, { workMs: 3 });
  assert.equal(q.tier, 'high');
  feed(q, 6500, 30); assert.equal(q.tier, 'medium'); assert.equal(q.recommendedTier, 'medium');
});
check('p95 with a sustained slow-frame fraction detects uneven pacing even near an acceptable mean', () => {
  const q = ready();
  for (let i = 0; i < 400; i++) q.sampleFrame(i % 4 === 0 ? 40 : 15, { workMs: 3 });
  assert.equal(q.tier, 'medium');
});
check('downgrade cooldown, recovery hysteresis and retry backoff prevent bouncing', () => {
  const q = ready(); const changes = [];
  q.onChange(settings => changes.push(settings.name));
  feed(q, 4200, 30); assert.equal(q.tier, 'medium');
  feed(q, 8000, 30); assert.equal(q.tier, 'medium', '12-second cooldown still active');
  feed(q, 6500, 30); assert.equal(q.tier, 'low');
  feed(q, 30000); assert.equal(q.tier, 'low', 'do not retry a recently failed tier');
  feed(q, 40000); assert.equal(q.tier, 'medium');
  assert.deepEqual(changes.slice(0, 3), ['medium', 'low', 'medium']);
});
check('steady 60 Hz with measured work headroom can upgrade; high CPU cost cannot', () => {
  const fast = ready('medium');
  feed(fast, 9000); assert.equal(fast.tier, 'medium');
  feed(fast, 1500); assert.equal(fast.tier, 'high');
  const busy = ready('medium'); feed(busy, 20000, 1000 / 60, { workMs: 14 });
  assert.equal(busy.tier, 'medium');
  const unknown = ready('medium'); feed(unknown, 20000, 1000 / 60, { workMs: undefined });
  assert.equal(unknown.tier, 'medium', 'missing work telemetry cannot prove upgrade headroom');
});
check('30 FPS uses real elapsed time for windows and stays stable without opportunistic upgrades', () => {
  const q = ready('medium');
  feed(q, 2200, 1000 / 60, { elapsedMs: 1000 / 30, targetFps: 30 });
  assert.ok(q.lastBenchmark.durationMs >= 2000 && q.lastBenchmark.durationMs < 2040);
  assert.ok(q.lastBenchmark.samples >= 59 && q.lastBenchmark.samples <= 61);
  feed(q, 20000, 1000 / 60, { elapsedMs: 1000 / 30, targetFps: 30 });
  assert.equal(q.tier, 'medium');
  feed(q, 5000, 30, { elapsedMs: 60, targetFps: 30 }); assert.equal(q.tier, 'low');
});
check('manual choices persist and stay locked while measurements still recommend a cheaper tier', () => {
  const values = new Map(); const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const settings = new SettingsStore(storage); const q = new QualityManager();
  settings.onChange((key, value) => { if (key === 'quality') q.setPreference(value); });
  settings.set('quality', 'high'); feed(q, 16000, 40);
  assert.equal(q.tier, 'high'); assert.equal(q.mode, 'high'); assert.equal(q.recommendedTier, 'medium');
  assert.equal(new SettingsStore(storage).get('quality'), 'high');
  settings.set('quality', 'auto'); feed(q, 9000, 40);
  assert.equal(q.tier, 'medium'); assert.equal(new SettingsStore(storage).get('quality'), 'auto');
  assert.doesNotThrow(() => new SettingsStore({ getItem() { throw Error('blocked'); } }));
});
check('pauses and suspension discard partial windows/streaks; malformed timings cannot contaminate telemetry', () => {
  const q = ready(); feed(q, 2100, 30);
  q.resetSampling(2000); feed(q, 1800, 40); assert.equal(q.tier, 'high');
  q.sampleFrame(900); feed(q, 4000); assert.equal(q.tier, 'high');
  const before = q._samples.length;
  for (const ms of [NaN, Infinity, -1, 0]) q.sampleFrame(ms);
  assert.equal(q._samples.length, before);
  feed(q, 5000, 30); assert.equal(q.tier, 'medium');
  assert.ok(Object.keys(q.benchmarks).length <= 3);
});
check('tier application changes graphics while preserving enemy motion, damage and every recognition fixture', () => {
  const q = new QualityManager(); const settings = new SettingsStore(null);
  const particles = new ParticleSystem(800);
  const g = Object.assign(Object.create(Game.prototype), { quality: q, settings, particleSystem: particles,
    particleBudget: 800, backgroundRenderer: new BackgroundRenderer(), _invalidateFrame() {} });
  q.onChange(() => g._applyQuality());
  const engine = new GestureEngine(); const combat = new CombatSystem();
  const outcomes = [], counts = [];
  for (const tier of ['high', 'medium', 'low']) {
    q.setPreference(tier); g._applyQuality(); particles.clear();
    particles.emitMonsterDeathExplosion(100, 100); counts.push(particles.activeParticleCount);
    const e = new Enemy({ x: 100, y: 100, symbolQueue: ['horizontal', 'horizontal'], targetPlayerPos: { x: 800, y: 100 } });
    e.time = 0; e.phase = 0; // Compare the same idle-animation phase across profiles.
    e.update(1 / 60, { x: 800, y: 100 });
    const hit = combat.hit(combat.beginCast({ gesture: 'horizontal' }), e);
    const player = new Player(800, 600); combat.damagePlayer(player);
    outcomes.push({ speed: e.speed, x: e.x, y: e.y, runes: e.symbolQueue.length, matched: hit.matched,
      hp: player.hp, recognition: evaluationFixtures.map(f => engine.recognize(f.points)) });
    assert.equal(particles.particleDensity, q.particleDensity);
    assert.equal(g.backgroundRenderer.detail, q.backgroundDetail);
  }
  assert.deepEqual(outcomes[0], outcomes[1]); assert.deepEqual(outcomes[1], outcomes[2]);
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2], counts.join(','));
});
console.log(`Adaptive quality: ${passed} checks passed.`);
