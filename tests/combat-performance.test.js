import assert from 'node:assert/strict';
import { Game } from '../src/core/Game.js';
import { ObjectPool } from '../src/core/ObjectPool.js';
import { Enemy } from '../src/entities/Enemy.js';
import { Projectile } from '../src/entities/Projectile.js';
import { ParticleSystem } from '../src/systems/ParticleSystem.js';
import { CombatSystem } from '../src/combat/CombatSystem.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`PASS ${name}`); };
const noop = () => {};
function arena(limit = 800) {
  const g = Object.assign(Object.create(Game.prototype), {
    enemies: [], projectiles: [], settings: { get: () => false }, metrics: { enemiesDefeated: 0, damageTaken: 0 },
    particleSystem: new ParticleSystem(800), combat: new CombatSystem(),
    enemyPool: new ObjectPool(() => new Enemy(), e => e.reset(), 0, 150),
    projectilePool: new ObjectPool(() => new Projectile(), p => p.reset(), 0, 500),
    player: { x: 100, y: 100, radius: 20, setDrawing: noop, update: noop },
    inputHandler: { update: noop }, waveSystem: { update: () => null },
    uiManager: {}, audioSystem: { playHit: noop, playEnemyDeath: noop },
    score: 0, displayedScore: 0, comboCount: 0, comboMultiplier: 1, comboTimer: 0, upgrades: { comboTimeBonus: 0 },
    _onEnemyDefeated: noop,
    _addScore(points) { this.score += points; return points; }
  });
  g.particleSystem.setActiveLimit(limit);
  return g;
}
function enemy(g, config = {}) {
  const e = g.enemyPool.acquire();
  e.init({ type: 'REGULAR', symbolQueue: ['horizontal'], x: 600, y: 100, ...config });
  e.speed = 0; g.enemies.push(e); return e;
}
function fire(g, cast, target, startX = target.x) {
  const p = g.projectilePool.acquire();
  p.init({ startX, startY: target.y, targetEnemy: target, gesture: cast.gesture, cast, particleSystem: g.particleSystem });
  cast.pending = (cast.pending || 0) + 1; g.projectiles.push(p); return p;
}

check('saturated emissions keep live particles and pool order, and never shift the pool', () => {
  const ps = new ParticleSystem(20); ps.emitMagicSparks(0, 0, 20);
  const order = [...ps.particlePool], state = JSON.stringify(order);
  ps.particlePool.copyWithin = () => { throw Error('full-pool shift'); };
  for (let i = 0; i < 100; i++) {
    ps.emitHitBurst(100, 200); ps.emitMonsterDeathExplosion(100, 200); ps.emitSparkle(100, 200);
  }
  assert.equal(ps.activeParticleCount, 20); assert.equal(JSON.stringify(order), state);
  for (let i = 0; i < 20; i++) assert.equal(ps.particlePool[i], order[i]);
  ps.update(10); assert.equal(ps.activeParticleCount, 0);
  ps.emitHitBurst(1, 2); assert.equal(ps.activeParticleCount, 16);
});
check('lowering quality trims live particles immediately; zero and empty pools safely drop effects', () => {
  const ps = new ParticleSystem(50); ps.emitMagicSparks(0, 0, 50);
  ps.setActiveLimit(7); assert.equal(ps.activeParticleCount, 7);
  assert(ps.particlePool.slice(7).every(p => !p.active));
  ps.setActiveLimit(NaN); ps.setActiveLimit(Infinity); assert.equal(ps.activeLimit, 7);
  ps.setActiveLimit(0); ps.emitMonsterDeathExplosion(0, 0); assert.equal(ps.activeParticleCount, 0);
  ps.setActiveLimit(5000); ps.emitMagicSparks(0, 0, 100); assert.equal(ps.activeParticleCount, 50);
  assert.equal(new Set(ps.particlePool).size, 50);
  const empty = new ParticleSystem(0); empty.emitHitBurst(0, 0); assert.equal(empty.activeParticleCount, 0);
});
check('dead, missing, pooled, recycled and unreachable targets retire before emitting a trail', () => {
  for (const invalidate of [p => { p.targetEnemy.isDead = true; }, p => { p.targetEnemy = null; },
    p => { p.targetEnemy.inPool = true; }, p => { p.targetEnemy.combatGeneration++; }, p => { p.time = p.maxLifetime; }]) {
    const target = new Enemy({ type: 'REGULAR', x: 1000, symbolQueue: ['horizontal'] });
    const p = new Projectile({ startX: 0, startY: 0, targetEnemy: target,
      particleSystem: { emitSparkle() { throw Error('stale trail'); } } });
    invalidate(p); assert.equal(p.update(1 / 60), true); assert.equal(p.isDead, true);
    assert.equal(p.targetEnemy, null); assert.equal(p.x, 0);
  }
});
check('expired enemy cannot move, render, collide, heal or damage on its final update', () => {
  const g = arena();
  g.combat.heal = g.combat.damagePlayer = () => { throw Error('expired collision'); };
  const e = enemy(g, { x: 100, isHeartGhost: true, symbolQueue: ['heart'] });
  e.heartLifetime = 0.001;
  g.updatePlaying(1 / 60); assert.equal(g.enemies.length, 0); assert.equal(g.enemyPool.size, 1);
  e.update(1, { x: 999, y: 999 }); e.render({ save() { throw Error('dead render'); } });
  assert.equal(e.collidesWith(g.player), false); assert.equal(e.x, 100);
});
check('three simultaneous 100-target casts resolve every kill and completion even with no particle budget', () => {
  const scores = [];
  for (const limit of [0, 5, 800]) {
    const g = arena(limit), completed = [], casts = [];
    g.combat.onEvent(event => { if (event.type === 'cast:completed') completed.push(event.cast.id); });
    for (let i = 0; i < 100; i++) enemy(g, { y: i * 3 + 200 });
    for (let i = 0; i < 3; i++) {
      const cast = g.combat.beginCast({ gesture: 'horizontal' }); casts.push(cast);
      for (const e of g.enemies) fire(g, cast, e);
    }
    g.updatePlaying(1 / 60);
    assert.equal(g.metrics.enemiesDefeated, 100); assert.equal(g.enemies.length, 0); assert.equal(g.projectiles.length, 0);
    assert.equal(g.enemyPool.size, 100); assert.equal(g.projectilePool.size, 300);
    assert.equal(completed.length, 3); assert.equal(new Set(completed).size, 3);
    assert(casts.every(c => c.pending === 0)); assert.equal(casts.reduce((sum, c) => sum + c.hitCount, 0), 100);
    assert(g.particleSystem.activeParticleCount <= limit); scores.push(g.score);
    g.updatePlaying(1 / 60); assert.equal(completed.length, 3);
  }
  assert.equal(new Set(scores).size, 1);
});
check('recycled target and lifetime expiry complete their casts without damaging a replacement enemy', () => {
  for (const expired of [false, true]) {
    const g = arena(), e = enemy(g), completed = [];
    const cast = g.combat.beginCast({ gesture: 'horizontal' }), p = fire(g, cast, e, 0);
    g.combat.onEvent(event => { if (event.type === 'cast:completed') completed.push(event.cast.id); });
    if (expired) p.time = p.maxLifetime;
    else { g.enemyPool.release(e); g.enemies.length = 0; assert.equal(enemy(g), e); }
    g.updatePlaying(1 / 60);
    assert.equal(g.projectiles.length, 0); assert.equal(g.projectilePool.size, 1);
    assert.equal(e.symbolQueue.length, 1); assert.equal(e.isDead, false); assert.equal(cast.pending, 0);
    assert.deepEqual(completed, [cast.id]); assert.equal(g.metrics.enemiesDefeated, 0);
  }
});
check('status refresh reuses its live record; releasing an enemy clears retained combat status', () => {
  const e = new Enemy({ type: 'REGULAR', symbolQueue: ['horizontal'] });
  const status = e.statusEffects; status.apply('slow', 2); const record = status.active.get('slow');
  status.apply('slow', 1); assert.equal(status.active.get('slow'), record); assert.equal(record.remaining, 2);
  e.reset(); assert.equal(status.active.size, 0);
  e.init({ type: 'SPEEDSTER', symbolQueue: ['vertical'] }); assert.equal(e.statusEffects, status);
  assert.equal(e.combatSpeedScale, 1);
});

const savedDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
try {
  let rasters = 0; const blits = [];
  const context = canvas => ({ canvas, shadowBlur: 0, save: noop, restore: noop, setTransform: noop, translate: noop, rotate: noop,
    beginPath: noop, arc: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop, fill: noop, stroke: noop,
    drawImage(...args) { blits.push({ args, blur: this.shadowBlur }); } });
  globalThis.document = { createElement() { rasters++; const canvas = {}; canvas.getContext = () => context(canvas); return canvas; } };
  check('shrinking sparks and repeated projectiles share rasters across hundreds of draws, quality and DPR changes', () => {
    const ps = new ParticleSystem(2), p = ps._acquireParticle();
    Object.assign(p, { type: 'magic_spark', size: 4, life: 1, rotation: 0 });
    const ctx = context({ width: 800, clientWidth: 800 });
    for (let i = 0; i < 100; i++) { p.life = 1 - i / 100; ps.renderParticles(ctx); }
    assert.equal(rasters, 1); assert.equal(ps._sprites.size, 1);
    assert(blits[0].args[3] > blits[99].args[3]); assert(blits.every(b => b.blur === 0));
    const projectile = { x: 200, y: 200, radius: 8, color: '#c084fc', glowColor: '#a855f7' };
    for (let i = 0; i < 300; i++) assert(ps.renderProjectileHead(ctx, projectile));
    assert.equal(rasters, 2); assert.equal(ps._sprites.size, 2);
    ps.setGlow(false); ps.renderProjectileHead(ctx, projectile); assert.equal(rasters, 3);
    ctx.canvas.width = 1600; ps.renderProjectileHead(ctx, projectile); assert.equal(ps._sprites.size, 1);
    const raster = blits.at(-1).args[0]; ps.destroy(); assert.equal(raster.width, 0); assert.equal(ps._sprites.size, 0);
  });
  check('projectile head keeps vector fallback visible when raster creation fails', () => {
    document.createElement = () => ({ getContext: () => null });
    const ps = new ParticleSystem(1); let fills = 0;
    const ctx = context({ width: 800, clientWidth: 800 }); ctx.fill = () => fills++;
    const p = new Projectile({ startX: 0, startY: 0, targetEnemy: { x: 100, y: 100 }, particleSystem: ps });
    p.render(ctx); assert.equal(fills, 1); assert.equal(p.isDead, false);
  });
} finally {
  if (savedDocument) Object.defineProperty(globalThis, 'document', savedDocument); else delete globalThis.document;
}
console.log(`Combat Performance Tests: ${passed} Passed, 0 Failed`);
