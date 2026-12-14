#!/usr/bin/env node
// Real Chromium heap + native-resource census at each stage, after forced GC.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const root = path.resolve(option('root', 'dist'));
const out = option('out', 'test-results/memory-after.json');
const cycles = Number(option('cycles', 10));
const strict = args.includes('--assert');
const bench = new Bench({});
const report = { root, cycles, assertionsEnabled: strict, samples: [], limitations: [
  'Headless Chromium, synthetic bounded combat; forced GC measures retained heap, not peak allocation.',
  'Decoded audio/image and canvas bytes are estimates outside JS heap; browser/GPU caches are not measured.',
  'Growth thresholds detect regressions in this workload; they do not prove absence of every leak.',
] };
const settle = ms => new Promise(resolve => setTimeout(resolve, ms));
let page;
try {
  await bench.start(); report.meta = bench.meta;
  page = await bench.newPage('mobile');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const frames=new Set(), timers=new Set(), intervals=new Set();
    const raf=requestAnimationFrame, caf=cancelAnimationFrame, st=setTimeout, ct=clearTimeout, si=setInterval, ci=clearInterval;
    window.requestAnimationFrame=fn=>{const id=raf(t=>{frames.delete(id);fn(t)});frames.add(id);return id};
    window.cancelAnimationFrame=id=>{frames.delete(id);caf(id)};
    window.setTimeout=(fn,ms,...a)=>{const id=st(()=>{timers.delete(id);fn(...a)},ms);timers.add(id);return id};
    window.clearTimeout=id=>{timers.delete(id);ct(id)};
    window.setInterval=(fn,ms,...a)=>{const id=si(fn,ms,...a);intervals.add(id);return id};
    window.clearInterval=id=>{intervals.delete(id);ci(id)};
    window.__resourceCounts=()=>({frames:frames.size,timers:timers.size,intervals:intervals.size});
  })()` });
  const url = await bench.serveRoot(root);
  await bench.load(page, url);
  const sample = async (cycle, stage) => {
    await page.eval('Promise.resolve(__ARCANE_GAME__._assetLoad).then(()=>null)');
    await settle(100);
    await page.eval(`['longtasks','loaf','events','shifts','net','pend','in2js'].forEach(key=>{__perf[key].length=0})`);
    await page.send('HeapProfiler.collectGarbage');
    await page.send('HeapProfiler.collectGarbage');
    const heap = await page.send('Runtime.getHeapUsage');
    const dom = await page.send('Memory.getDOMCounters');
    const resources = await page.eval(`(() => {
      const g=__ARCANE_GAME__, a=g.audioSystem, p=g.player;
      const audio=Object.values(a._audioBuffers);
      const images=Object.values(p.spriteSheets);
      const canvases=[g.lightCanvas,g._bgCanvas,g.playerLightStamp,g.projectileLightStamp,g.enemyLightStamp,g.strokeLightStamp,g.playerHaloStamp,
        ...Array.from(g._haloCache?.values()||[]),...Array.from(g.particleSystem._sprites.values(),s=>s?.canvas),...g.danger._vignettes.values()];
      return {...__resourceCounts(),enemies:g.enemies.length,projectiles:g.projectiles.length,
        enemyPool:g.enemyPool.size,projectilePool:g.projectilePool.size,particles:g.particleSystem.activeParticleCount,
        audioBuffers:audio.length,audioBytes:audio.reduce((n,b)=>n+b.length*b.numberOfChannels*4,0),
        imageCount:images.length,imageBytes:images.reduce((n,i)=>n+(i.naturalWidth||i.width||0)*(i.naturalHeight||i.height||0)*4,0),
        canvasCount:canvases.filter(Boolean).length,canvasBytes:canvases.reduce((n,c)=>n+(c?.width||0)*(c?.height||0)*4,0),
        oneShots:a._currentOneShots.length,loadingTracks:Object.keys(a._loadingTracks).length,
        recorder:g.highlight.running,native:g.getResourceStats?.(),errors:__perf.errors};
    })()`);
    const listeners = {};
    for (const [name, expression] of Object.entries({window:'window',document:'document',canvas:'__ARCANE_GAME__.canvas',restart:'document.getElementById("btn-restart")'})) {
      const {result} = await page.send('Runtime.evaluate',{expression});
      if (result.objectId) {
        listeners[name]=(await page.send('DOMDebugger.getEventListeners',{objectId:result.objectId})).listeners.length;
        await page.send('Runtime.releaseObject',{objectId:result.objectId});
      }
    }
    report.samples.push({cycle,stage,heapBytes:heap.usedSize,embedderHeapBytes:heap.embedderHeapUsedSize,dom,resources,listeners});
  };
  await sample(-1,'initial-menu');
  for (let cycle=0;cycle<cycles;cycle++) {
    await page.eval(`(() => { const g=__ARCANE_GAME__;g.waveSystem.setMode('ENDLESS');g.stateMachine.changeState('PLAYING',{resetData:true});
      g.player.isInvulnerable=true;g.player.invulnerableTimer=999;
      for(let i=0;i<12;i++){const e=g.enemyPool.acquire();e.init({x:60+i*20,y:80,symbolQueue:['vertical'],canvasWidth:g.width,canvasHeight:g.height});g.enemies.push(e)}
      g.executeSpell({gesture:'vertical',score:1}); })()`);
    await settle(350); await sample(cycle,'gameplay');
    await page.eval("__ARCANE_GAME__.stateMachine.changeState('PAUSE')"); await sample(cycle,'pause');
    await page.eval("__ARCANE_GAME__.stateMachine.changeState('PLAYING')"); await sample(cycle,'resume');
    await page.eval("__ARCANE_GAME__.stateMachine.changeState('GAMEOVER')"); await sample(cycle,'gameover');
    await page.eval(`(() => {const g=__ARCANE_GAME__;g.stateMachine.changeState('PLAYING',{resetData:true});
      for(let i=0;i<12;i++){const e=g.enemyPool.acquire();e.init({x:60+i*20,y:80,symbolQueue:['vertical'],canvasWidth:g.width,canvasHeight:g.height});g.enemies.push(e)}
    })()`); await sample(cycle,'restart');
    await page.eval("__ARCANE_GAME__.stateMachine.changeState('MENU')"); await sample(cycle,'menu');
    console.log(`Memory cycle ${cycle+1}/${cycles} sampled`);
  }
  const menus=report.samples.filter(s=>s.stage==='menu');
  const first=menus[Math.min(2,menus.length-1)], last=menus.at(-1);
  report.retainedGrowth={warmupCycles:3,heapBytes:last.heapBytes-first.heapBytes,
    domNodes:last.dom.nodes-first.dom.nodes,eventListeners:last.dom.jsEventListeners-first.dom.jsEventListeners,
    canvasBytes:last.resources.canvasBytes-first.resources.canvasBytes,audioBytes:last.resources.audioBytes-first.resources.audioBytes};
  report.stageGrowth = Object.fromEntries(['gameplay','pause','resume','gameover','restart','menu'].map(stage => {
    const rows=report.samples.filter(s=>s.stage===stage), a=rows[Math.min(2,rows.length-1)], z=rows.at(-1);
    return [stage,{heapBytes:z.heapBytes-a.heapBytes,domNodes:z.dom.nodes-a.dom.nodes,
      eventListeners:z.dom.jsEventListeners-a.dom.jsEventListeners,
      canvasBytes:z.resources.canvasBytes-a.resources.canvasBytes,audioBytes:z.resources.audioBytes-a.resources.audioBytes}];
  }));
  if (args.includes('--snapshot')) {
    const chunks=[];
    page.on('HeapProfiler.addHeapSnapshotChunk',({chunk})=>chunks.push(chunk));
    await page.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
    fs.mkdirSync(path.dirname(out),{recursive:true});
    fs.writeFileSync(out.replace(/\.json$/,'.heapsnapshot'),chunks.join(''));
  }
  await page.eval('__ARCANE_GAME__.destroy()'); await settle(1800); await sample(cycles,'destroy');
  if(strict){
    assert.ok(report.retainedGrowth.heapBytes<2*1024*1024,'post-warmup retained heap grew by >= 2 MiB');
    assert.ok(report.retainedGrowth.domNodes<=10,'DOM nodes accumulated');
    assert.equal(report.retainedGrowth.eventListeners,0,'event listeners accumulated');
    for(const s of menus){assert.equal(s.resources.enemies,0);assert.equal(s.resources.projectiles,0);assert.equal(s.resources.recorder,false);}
    for(const s of report.samples){
      assert.deepEqual(s.resources.errors,[]);
      assert.ok(s.resources.audioBuffers<=2);assert.ok(s.resources.audioBytes<=64*1024*1024);
      assert.ok(s.resources.imageBytes<=16*1024*1024);
      if(s.stage==='pause')assert.equal(s.resources.frames,0);
    }
    for(const stage of ['menu','pause','gameover','restart']){
      const rows=report.samples.filter(s=>s.stage===stage);
      assert.deepEqual(rows.at(-1).listeners,rows[2]?.listeners||rows[0].listeners,`${stage} listeners accumulated`);
    }
    const d=report.samples.at(-1).resources;
    for(const key of ['frames','timers','intervals','audioBuffers','imageCount','canvasBytes','enemies','projectiles','oneShots']) assert.equal(d[key],0,`destroy retained ${key}`);
    if(d.native){assert.equal(d.native.sharedEnemy.bytes,0);assert.equal(d.native.pendingImages,0);assert.equal(d.native.recorderStreams,0);}
    assert.deepEqual(d.errors,[]);
  }
  report.ok=true;
}catch(error){report.ok=false;report.error=error.stack;process.exitCode=1;}
finally{
  await page?.close();await bench.stop();fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({ok:report.ok,out,growth:report.retainedGrowth,error:report.error},null,2));
}
