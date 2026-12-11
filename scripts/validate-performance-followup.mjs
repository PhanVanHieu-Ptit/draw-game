#!/usr/bin/env node
// Production-browser reproductions plus an isolated ink-command benchmark (not an FPS measurement).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const option = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const root = path.resolve(option('root', 'dist'));
const out = path.resolve(option('out', 'test-results/performance-followup.json'));
const strict = args.includes('--assert');
const report = { root, strict, profiles: [], limitations: [
  'Headless Chrome device/CPU emulation, not physical devices.',
  'Ink timing measures JS canvas-command submission only, excluding raster/GPU/display latency. Use perf-bench.mjs for frame intervals.',
  'Readback occurs only for a separate one-shot raster parity assertion, outside all timed regions.',
] };
const b = new Bench({});
try {
  await b.start(); report.environment = b.meta;
  const url = await b.serveRoot(root);
  for (const [profile, cpu] of [['desktop', 1], ['tablet', 4], ['mobile', 4]]) {
    const page = await b.newPage(profile, { cpu });
    try {
      await b.load(page, url);
      const sample = await page.eval(`(async () => {
        const g=__ARCANE_GAME__, input=g.inputHandler;
        g.settings.set('highlight',false); g.quality.setPreference('high');
        g._suspendFrameLoop(); input.setEnabled(true); input.setTrailOptions('simple',false);
        const r=g.canvas.getBoundingClientRect();
        const raw=Array.from({length:1200},(_,i)=>{
          const a=i/1199*Math.PI*8, radius=(.1+.3*i/1199)*Math.min(g.width,g.height);
          return {x:g.width/2+Math.cos(a)*radius,y:g.height/2+Math.sin(a)*radius,timestamp:i};
        });
        const send=(type,p)=>g.canvas.dispatchEvent(new PointerEvent(type,{pointerId:91,pointerType:'pen',button:0,
          isPrimary:true,clientX:r.left+p.x*r.width/g.width,clientY:r.top+p.y*r.height/g.height}));
        send('pointerdown',raw[0]); for(const p of raw.slice(1)) send('pointermove',p);
        let builds=0; if(input._prepareInk){const prepare=input._prepareInk.bind(input);input._prepareInk=p=>{builds++;return prepare(p)}}
        const before=JSON.stringify(input.currentPoints);
        // Warm the exact unchanged active stroke, then five independent batches.
        for(let i=0;i<30;i++) input.render(g.ctx);
        const batches=[];
        for(let k=0;k<5;k++){
          await new Promise(requestAnimationFrame);
          const t=performance.now(); for(let i=0;i<120;i++) input.render(g.ctx);
          batches.push((performance.now()-t)/120);
        }
        const unchanged=before===JSON.stringify(input.currentPoints),activeBuilds=builds;
        // One-shot pixel parity: cached native Path2D and the fallback immediate path must rasterize identically.
        const nativePath=window.Path2D, off=document.createElement('canvas'); off.width=g.canvas.width;off.height=g.canvas.height;
        const ctx=off.getContext('2d',{willReadFrequently:true});
        ctx.scale(g.effectiveDpr*g.arenaZoom,g.effectiveDpr*g.arenaZoom); input.render(ctx);
        const cached=ctx.getImageData(0,0,off.width,off.height).data;
        ctx.clearRect(0,0,g.width,g.height);window.Path2D=undefined;input._activeInk=null;input.render(ctx);window.Path2D=nativePath;
        const fallback=ctx.getImageData(0,0,off.width,off.height).data;
        let different=0;for(let i=0;i<cached.length;i++)if(cached[i]!==fallback[i])different++;
        input._activeInk=null;send('pointercancel',raw.at(-1));
        // A same-size background options change must redraw once; reduced effects must remain static.
        g.settings.set('reducedEffects',false);g.quality.setOption('backgroundAnimations',false);
        let backgroundRenders=0,backgroundUpdates=0;
        const paint=g.backgroundRenderer.render.bind(g.backgroundRenderer),update=g.backgroundRenderer.update.bind(g.backgroundRenderer);
        g.backgroundRenderer.render=(...a)=>{backgroundRenders++;return paint(...a)};
        g.backgroundRenderer.update=(...a)=>{backgroundUpdates++;return update(...a)};
        g.lastTime=performance.now();g.render();
        const beforeOption=backgroundRenders;g.quality.setOption('glowEffects',false);g.lastTime+=16;g.render();
        const optionRepaint=backgroundRenders-beforeOption;
        g.quality.setOption('backgroundAnimations',true);g.settings.set('reducedEffects',true);
        g.lastTime+=16;g.render();const beforeReduced=backgroundRenders;
        for(let i=0;i<20;i++){g.lastTime+=16;g.update(.016);g.render()}
        const reducedRepaints=backgroundRenders-beforeReduced,reducedUpdates=backgroundUpdates;
        const liveMotionReduced=g.liveEffects.reducedMotion;
        const owned=[g.lightCanvas,g._bgCanvas,...g.particleSystem._sprites.values()].map(s=>s?.canvas||s).filter(Boolean);
        const ownedPixelsBefore=owned.reduce((n,c)=>n+c.width*c.height,0);
        g.destroy();
        return {batchesMsPerRender:batches,medianMsPerRender:batches.toSorted((a,b)=>a-b)[2],activeBuilds,rawSamples:JSON.parse(before).length,
          rawUnchanged:unchanged,pixelChannelDifferences:different,optionRepaint,reducedRepaints,reducedUpdates,liveMotionReduced,
          ownedPixelsBefore,ownedPixelsAfter:owned.reduce((n,c)=>n+c.width*c.height,0),errors:__perf.errors};
      })()`);
      sample.profile = profile; sample.cpu = cpu; report.profiles.push(sample);
      console.log(`${profile}: ink ${sample.medianMsPerRender.toFixed(4)} ms/render, builds ${sample.activeBuilds}, static repaints ${sample.reducedRepaints}, buffers ${sample.ownedPixelsAfter} retained pixels`);
      if (strict) {
        assert.equal(sample.rawUnchanged, true); assert.equal(sample.rawSamples, 1200);
        assert.equal(sample.activeBuilds, 1); assert.equal(sample.pixelChannelDifferences, 0);
        assert.equal(sample.optionRepaint, 1); assert.equal(sample.reducedRepaints, 0); assert.equal(sample.reducedUpdates, 0);
        assert.equal(sample.liveMotionReduced, true); assert.ok(sample.ownedPixelsBefore > 0); assert.equal(sample.ownedPixelsAfter, 0);
        assert.deepEqual(sample.errors, []);
      }
    } finally { await page.close(); }
  }
  report.ok = true;
} catch (error) { report.ok = false; report.error = error.stack; process.exitCode = 1; }
finally {
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  await b.stop();
}
if (report.error) console.error(report.error);
