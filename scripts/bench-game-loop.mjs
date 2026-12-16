#!/usr/bin/env node
// Real rendered-frame pacing, not just display rAF pacing. Uses the existing CDP harness.
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const opt = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const root = path.resolve(opt('root', 'dist'));
const out = opt('out', 'test-results/game-loop.json');
const seconds = Number(opt('seconds', 5));
const trials = Number(opt('trials', 3));
const rates = opt('rates', '60').split(',').map(Number);
const profiles = opt('profiles', 'desktop,mobile').split(',');
const tiers = opt('tiers', 'default').split(',');
const scenarios = opt('scenarios', 'play30,particles,pause').split(',');
const distribution = values => {
  values.sort((a, b) => a - b);
  const at = p => values[Math.max(0, Math.ceil(values.length * p) - 1)] || 0;
  return { n: values.length, mean: values.reduce((a, b) => a + b, 0) / (values.length || 1), p95: at(.95), p99: at(.99) };
};
const bench = new Bench({});
const result = { label: opt('label', 'run'), root, seconds, trials, rows: [], limitations: [
  'Headless Chrome on one host; mobile is viewport/touch/DPR plus 4x CPU emulation, not a physical phone.',
  'CPU percentages are renderer process CPU time / wall time (100% = one core); main thread uses CDP TaskDuration.',
  'Update/render are JS submission times; frame pacing also captures deferred raster/compositor cost.',
  'Canvas calls are counted in a separate pass after timing, including main/background/light contexts.'
] };
try {
  await bench.start(); result.meta = bench.meta;
  const url = await bench.serveRoot(root);
  const targets = [{ variant: result.label, url }];
  if (opt('baseline-root', null)) targets.unshift({ variant: 'before', url: await bench.serveRoot(path.resolve(opt('baseline-root', null))) });
  for (const profile of profiles) for (const tier of tiers) for (const rate of rates) for (const scenario of scenarios) for (let trial = 1; trial <= trials; trial++) for (const target of (trial % 2 ? targets : targets.toReversed())) {
    const page = await bench.newPage(profile, { cpu: profile === 'mobile' ? 4 : 1 });
    try {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `Math.random=(()=>{let s=314159;return()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)})();` });
      await bench.load(page, target.url);
      await page.eval(`(() => {
        const g = __ARCANE_GAME__;
        g.settings.set('highlight', false);
        g.settings.set('quality', '${tier === 'default' ? (profile === 'mobile' ? 'medium' : 'high') : tier}');
        g.settings.set('frameRate', ${rate});
        if (${rate} !== (g.settings.get('frameRate') || 60)) throw Error('frameRate setting unavailable');
        if (${opt('background-interval', 'null')} !== null) g.quality.settings = {...g.quality.settings, bgIntervalMs: ${opt('background-interval', 'null')}};
        __bench.play(); __bench.park(${scenario === 'play30' ? 30 : 10});
        if ('${scenario}' === 'particles') __bench.particles(14, 28);
        if ('${scenario}' === 'pause') __bench.pause();
        const probe = window.__loopProbe = { frames: [], updates: [], renders: [], last: null, on: false };
        const update = g.update, render = g.render;
        g.update = function(dt) { const t = performance.now(); update.call(this, dt); if(probe.on) probe.updates.push(performance.now()-t); };
        g.render = function() { const t = performance.now(); render.call(this); if(probe.on) {
          probe.renders.push(performance.now()-t);
          if(probe.last !== null) probe.frames.push(t-probe.last);
          probe.last=t;
        }};
      })()`);
      await page.eval('__loopProbe.on = true');
      // Reset after warmup inside begin(), so our samples match the harness CPU window.
      await page.eval(`(() => { const begin=__bench.begin; __bench.begin=()=>{__loopProbe.frames.length=__loopProbe.updates.length=__loopProbe.renders.length=0;__loopProbe.last=null;begin();}; })()`);
      const summary = await bench.sample(page, seconds, { warmup: 2 });
      const probe = await page.eval(`(() => {__loopProbe.on=false;return {frames:__loopProbe.frames,updates:__loopProbe.updates,renders:__loopProbe.renders,errors:__perf.errors,quality:__ARCANE_GAME__.quality.lastBenchmark,particleDensity:__ARCANE_GAME__.particleSystem.particleDensity,rate:__ARCANE_GAME__.settings.get('frameRate')||60};})()`);
      // Count draw submissions/state changes separately to avoid perturbing the CPU timings above.
      const calls = await page.eval(`(() => {
        const g=__ARCANE_GAME__, counts={draw:0,state:0};
        const draws=['fill','stroke','fillRect','strokeRect','clearRect','drawImage','fillText','strokeText'];
        const states=['save','restore','setTransform','transform','translate','scale','rotate','setLineDash'];
        for(const ctx of [g.ctx,g._bgCtx,g.lightCtx]) if(ctx) for(const key of [...draws,...states]) {
          const original=ctx[key]; if(typeof original!=='function') continue;
          const kind=draws.includes(key)?'draw':'state';
          ctx[key]=function(...args){counts[kind]++;return original.apply(this,args);};
        }
        let n=0;const render=g.render;g.render=function(){n++;return render.call(this);};
        return new Promise(resolve=>setTimeout(()=>resolve({...counts,frames:n}),600));
      })()`);
      const row = { variant: target.variant, tier, profile, cpu: profile === 'mobile' ? 4 : 1, rate, scenario, trial, ...summary,
        gameFrameMs: distribution(probe.frames), updateMs: distribution(probe.updates), renderMs: distribution(probe.renders),
        updatesPerSecond: probe.updates.length / summary.seconds, actualRate: probe.rate, qualityBenchmark: probe.quality, particleDensity: probe.particleDensity,
        canvasCallsPerRender: { draw: calls.frames ? calls.draw / calls.frames : 0, state: calls.frames ? calls.state / calls.frames : 0 }, errors: probe.errors };
      result.rows.push(row);
      console.log(`${target.variant} ${profile} ${tier} ${rate}fps ${scenario} #${trial}: game ${row.renderFps}fps p95/p99 ${row.gameFrameMs.p95.toFixed(2)}/${row.gameFrameMs.p99.toFixed(2)}ms CPU ${row.rendererCpuPct}% update/render ${row.updateMs.mean.toFixed(3)}/${row.renderMs.mean.toFixed(3)}ms`);
      if (probe.errors.length) throw Error(probe.errors.join('\n'));
    } finally { await page.close(); }
  }
} finally {
  await bench.stop();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
}
