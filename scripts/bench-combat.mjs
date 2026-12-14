#!/usr/bin/env node
// Real browser combat load. Timing and instrumented collision/stage profiling run separately.
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const opt = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const seconds = Number(opt('seconds', 5)), trials = Number(opt('trials', 2));
const profiles = opt('profiles', 'desktop,mobile').split(',');
const scenarios = opt('scenarios', '10,30,50,100,spells100').split(',');
const out = opt('out', 'test-results/combat-performance.json');
const bench = new Bench({});
const result = { label: opt('label', 'after'), seconds, trials, rows: [], limitations: [
  'Headless Chrome on one host. Mobile uses viewport/touch/DPR and 4x CPU emulation, not a physical phone.',
  'Enemy counts use controlled moving fixtures; spells100 fires 15 casts in one task every 750ms and refills killed targets every 150ms.',
  'Fixed quality and 60 FPS target. No recording. Production enemy movement, animation, combat, particle update and drawing remain enabled.',
  'Frame intervals are actual game render intervals. JS timings exclude deferred GPU/raster work; heap excludes textures and audio buffers.',
  'Collision/stage counters run in a separate one-second pass. Player narrow checks count circle-distance tests after AABB rejection; projectile distance checks count actual Math.hypot calls during homing updates.',
  'Retained heap uses forced GC outside the timing window; short samples do not establish absence of long-term memory leaks.'
] };
const distribution = values => {
  values.sort((a, b) => a - b);
  const n = values.length;
  return { n, mean: values.reduce((a, b) => a + b, 0) / (n || 1), p95: values[Math.max(0, Math.ceil(n * .95) - 1)] || 0,
    p99: values[Math.max(0, Math.ceil(n * .99) - 1)] || 0 };
};
try {
  await bench.start(); result.meta = bench.meta;
  const targets = [{ variant: result.label, url: await bench.serveRoot(path.resolve(opt('root', 'dist'))) }];
  if (opt('baseline-root', null)) targets.unshift({ variant: 'before', url: await bench.serveRoot(path.resolve(opt('baseline-root', null))) });
  for (const profile of profiles) for (const scenario of scenarios) for (let trial = 1; trial <= trials; trial++) for (const target of trial % 2 ? targets : targets.toReversed()) {
    const page = await bench.newPage(profile, { cpu: profile === 'mobile' ? 4 : 1 });
    try {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `Math.random=(()=>{let s=314159;return()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)})();` });
      await bench.load(page, target.url);
      await page.eval(`(() => {
        const g=__ARCANE_GAME__, n=${Number(scenario.replace('spells', ''))};
        g.settings.set('highlight', false); g.settings.set('quality', '${profile === 'mobile' ? 'medium' : 'high'}');
        g.settings.set('frameRate', 60); __bench.play();
        g.enemyPool.releaseAll(g.enemies); g.projectilePool.releaseAll(g.projectiles);
        const park=__bench.park; __bench.park=count=>{park(count);for(const e of g.enemies)e.speed=6;};
        __bench.park(n); __bench.keepFilled(n);
        if(${scenario.startsWith('spells')}) window.__combatBurst=setInterval(()=>{
          for(let repeat=0;repeat<3;repeat++)for(const id of ['horizontal','vertical','caret','v_shape','lightning'])g.castRune(id);
        },750);
        const probe=window.__combatProbe={on:false,frames:[],last:null,steps:0,projectilesCreated:0,enemiesCreated:0,peakParticles:0,peakProjectiles:0,minEnemies:n,maxEnemies:n};
        for(const [pool,key] of [[g.projectilePool,'projectilesCreated'],[g.enemyPool,'enemiesCreated']]){
          const factory=pool.factory;pool.factory=()=>{if(probe.on)probe[key]++;return factory();};
        }
        const step=g.updatePlaying;g.updatePlaying=function(dt){if(probe.on)probe.steps++;return step.call(this,dt);};
        const render=g.render;
        g.render=function(){const t=performance.now();render.call(this);if(!probe.on)return;
          if(probe.last!==null)probe.frames.push(t-probe.last);probe.last=t;
          probe.peakParticles=Math.max(probe.peakParticles,g.particleSystem.activeParticleCount);
          probe.peakProjectiles=Math.max(probe.peakProjectiles,g.projectiles.length);
          probe.minEnemies=Math.min(probe.minEnemies,g.enemies.length);probe.maxEnemies=Math.max(probe.maxEnemies,g.enemies.length);
        };
        const begin=__bench.begin;__bench.begin=()=>{probe.frames.length=0;probe.last=null;probe.on=true;begin();};
      })()`);
      await page.send('HeapProfiler.collectGarbage');
      const heapBefore = (await bench.perfMetrics(page)).JSHeapUsedSize;
      const summary = await bench.sample(page, seconds, { warmup: 2 });
      const probe = await page.eval(`(() => {__combatProbe.on=false;return {...__combatProbe,errors:__perf.errors,
        freeProjectiles:__ARCANE_GAME__.projectilePool.size,particleLimit:__ARCANE_GAME__.particleSystem.activeLimit};})()`);
      await page.send('HeapProfiler.collectGarbage');
      const heapAfter = (await bench.perfMetrics(page)).JSHeapUsedSize;
      // Per-stage instrumentation is deliberately excluded from the frame/heap measurements above.
      const diagnostics = await page.eval(`(() => {
        const g=__ARCANE_GAME__, stats={steps:0,playerCandidates:0,playerNarrow:0,projectileUpdates:0,projectileStaleUpdates:0,projectileDistanceChecks:0,stages:{}};
        function wrap(owner,key,label){const original=owner[key];owner[key]=function(...args){const t=performance.now();try{return original.apply(this,args);}finally{const s=stats.stages[label]||={calls:0,ms:0};s.calls++;s.ms+=performance.now()-t;}};}
        const ep=Object.getPrototypeOf(g.enemyPool.pool[0]||g.enemies[0]);
        const pp=Object.getPrototypeOf(g.projectilePool.pool[0]||g.projectiles[0]);
        const collision=ep.collidesWith;ep.collidesWith=function(other){stats.playerCandidates++;
          if(!this.isDead&&!this.isGolden&&!this.isRetreating&&!this.isMinionRetreating){const r=this.radius*(this.isFinalBoss?1.15:1)+(other.radius||0);
            if(Math.abs(other.x-this.x)<=r&&Math.abs(other.y-this.y)<=r)stats.playerNarrow++;}
          return collision.call(this,other);};
        let inProjectile=false;const hypot=Math.hypot;Math.hypot=function(...args){if(inProjectile)stats.projectileDistanceChecks++;return hypot(...args);};
        const update=pp.update;pp.update=function(dt){const e=this.targetEnemy;stats.projectileUpdates++;
          if(!e||e.isDead||e.inPool||e.combatGeneration!==this.targetGeneration)stats.projectileStaleUpdates++;
          inProjectile=true;try{return update.call(this,dt);}finally{inProjectile=false;}};
        wrap(ep,'update','enemyUpdate');wrap(ep,'collidesWith','playerCollision');wrap(pp,'update','projectileUpdate');
        wrap(ep,'render','enemyRender');wrap(pp,'render','projectileRender');
        wrap(g.particleSystem,'update','particleUpdate');wrap(g.particleSystem,'renderParticles','particleRender');
        wrap(g.particleSystem,'emitMonsterDeathExplosion','deathEmission');wrap(g.particleSystem,'emitHitBurst','hitEmission');
        const step=g.updatePlaying;g.updatePlaying=function(dt){stats.steps++;return step.call(this,dt);};
        return new Promise(resolve=>setTimeout(()=>{clearInterval(window.__combatBurst);__bench.stopTimers();resolve(stats);},1000));
      })()`);
      const row = { variant: target.variant, profile, scenario, trial, ...summary, gameFrameMs: distribution(probe.frames),
        retainedHeapBeforeMB: heapBefore / 2 ** 20, retainedHeapAfterMB: heapAfter / 2 ** 20,
        peakParticles: probe.peakParticles, peakProjectiles: probe.peakProjectiles, minEnemies: probe.minEnemies, maxEnemies: probe.maxEnemies,
        simulationStepsPerSecond: probe.steps / summary.seconds, projectilesCreated: probe.projectilesCreated, enemiesCreated: probe.enemiesCreated,
        freeProjectiles: probe.freeProjectiles, particleLimit: probe.particleLimit,
        diagnostics, errors: probe.errors };
      result.rows.push(row);
      if (opt('screenshots', '0') === '1' && trial === 1 && scenario.startsWith('spells')) {
        const shot = await page.send('Page.captureScreenshot', { format: 'png' });
        const directory = path.join(path.dirname(out), 'screenshots'); fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(path.join(directory, `${target.variant}-${profile}-${scenario}.png`), Buffer.from(shot.data, 'base64'));
      }
      console.log(`${row.variant} ${profile} ${scenario} #${trial}: ${row.renderFps} FPS, frame p95 ${row.gameFrameMs.p95.toFixed(2)}ms, update ${row.jsUpdateMs}ms, heap ${row.heapMB}MB, particles ${row.peakParticles}`);
      if (probe.errors.length || summary.enemiesAfter === 0 && !scenario.startsWith('spells')) throw Error('Invalid benchmark scene or browser errors');
    } finally { await page.close(); }
  }
} finally {
  await bench.stop(); fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
}
