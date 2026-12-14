#!/usr/bin/env node
// Controlled render ablations against the same production combat simulation.
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const out = opt('out', 'test-results/combat-effects-profile.json');
const bench = new Bench({}), result = { rows: [] };
try {
  await bench.start(); result.meta = bench.meta;
  const url = await bench.serveRoot(path.resolve(opt('root', 'dist')));
  for (const variant of ['full', 'projectile-flat', 'particles-off', 'projectiles-off', 'both-off']) {
    const page = await bench.newPage('desktop');
    try {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `Math.random=(()=>{let s=314159;return()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)})();` });
      await bench.load(page, url);
      await page.eval(`(() => {
        const g=__ARCANE_GAME__;g.settings.set('highlight',false);g.settings.set('quality','high');__bench.play();
        g.enemyPool.releaseAll(g.enemies);g.projectilePool.releaseAll(g.projectiles);
        __bench.park(100);__bench.keepFilled(100);
        const pp=Object.getPrototypeOf(g.projectilePool.pool[0]);
        if('${variant}'==='projectile-flat'){const render=pp.render;pp.render=function(ctx){
          const prior=g.quality._customOverrides.glowEffects;g.quality._customOverrides.glowEffects=false;
          try{return render.call(this,ctx);}finally{g.quality._customOverrides.glowEffects=prior;}
        };}
        if(['particles-off','both-off'].includes('${variant}'))g.particleSystem.renderParticles=()=>{};
        if(['projectiles-off','both-off'].includes('${variant}'))pp.render=()=>{};
        window.__burst=setInterval(()=>{for(let i=0;i<3;i++)for(const id of ['horizontal','vertical','caret','v_shape','lightning'])g.castRune(id);},750);
      })()`);
      const row = { variant, ...await bench.sample(page, 4, { warmup: 2 }) };
      result.rows.push(row); console.log(`${variant}: ${row.renderFps} FPS, p95 ${row.frameMs.p95}ms, JS render ${row.jsRenderMs}ms`);
      await page.eval('clearInterval(__burst);__bench.stopTimers()');
    } finally { await page.close(); }
  }
} finally {
  await bench.stop(); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(result, null, 2)+'\n');
}
