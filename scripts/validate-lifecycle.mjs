#!/usr/bin/env node
// Production teardown/motion repro; uses the repository's disposable Chrome profile.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const option = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const root = path.resolve(option('root', 'dist'));
const out = option('out', 'test-results/lifecycle.json');
const strict = args.includes('--assert');
const b = new Bench({});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const report = { root, assertionsEnabled: strict, teardown: [], motion: [], limitations: ['Headless Chrome on this host; bounded lifecycle checks, not proof of leak freedom.'] };
try {
  await b.start(); report.meta = b.meta;
  const url = await b.serveRoot(root);
  const page = await b.newPage('mobile');
  try {
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      const raf=requestAnimationFrame, cancel=cancelAnimationFrame, active=new Set();
      window.requestAnimationFrame=fn=>{const id=raf(t=>{active.delete(id);fn(t)});active.add(id);return id};
      window.cancelAnimationFrame=id=>{active.delete(id);cancel(id)};
      window.__activeFrames=()=>active.size;
    })()` });
    await b.load(page, url);
    for (let cycle = 0; cycle < 3; cycle++) {
      await page.eval(`(() => {
        const g=__ARCANE_GAME__;
        g.uiManager._startStoryAnim();
        window.__audioContext=g.audioSystem.init();
        window.__lateResizes=0;
        const resize=g.resize.bind(g);g.resize=()=>{__lateResizes++;resize()};
        window.dispatchEvent(new Event('orientationchange'));
        g.destroy();window.__lateResizes=0;
        window.__staleSaves=0;g.progress.save=()=>__staleSaves++;
        window.dispatchEvent(new Event('pagehide'));
      })()`);
      await sleep(550);
      const sample = await page.eval(`({cycle:${cycle}, activeFrames:__activeFrames(), lateResizes:__lateResizes, staleSaves:__staleSaves, audioState:__audioContext?.state, errors:__perf.errors})`);
      sample.listeners = {};
      for (const [name, expression] of Object.entries({ window: 'window', document: 'document', start: "document.getElementById('btn-start-endless')" })) {
        const { result } = await page.send('Runtime.evaluate', { expression });
        if (result.objectId) {
          const { listeners } = await page.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
          sample.listeners[name] = listeners.length;
          await page.send('Runtime.releaseObject', { objectId: result.objectId });
        }
      }
      report.teardown.push(sample);
      if (cycle < 2) await page.eval('window.__ARCANE_GAME__=new __ARCANE_GAME__.constructor(document.getElementById("gameCanvas"));__ARCANE_GAME__.start()');
    }
  } finally { await page.close(); }
  for (const reduced of [false, true]) {
    const p = await b.newPage('mobile');
    try {
      await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
      await b.load(p, url);
      await p.eval(`__ARCANE_GAME__.settings.set('reducedEffects',${reduced});__ARCANE_GAME__.uiManager.showScreen('STORY',{previewOnly:true})`);
      await sleep(150);
      const sample = await p.eval(`({reduced:${reduced}, storyAnimated:!!__ARCANE_GAME__.uiManager._storyAnimHandle})`);
      if (reduced) {
        const {data}=await p.send('Page.captureScreenshot',{format:'png'});
        fs.mkdirSync(path.dirname(out),{recursive:true});
        fs.writeFileSync(out.replace(/\.json$/, '')+'-reduced-story.png',Buffer.from(data,'base64'));
      }
      await p.eval("__ARCANE_GAME__.uiManager.showScreen('VICTORY')");
      sample.victoryAnimated = await p.eval('!!__ARCANE_GAME__.uiManager._victoryAnimHandle');
      if (reduced) {
        const {data}=await p.send('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(out.replace(/\.json$/, '')+'-reduced-victory.png',Buffer.from(data,'base64'));
      }
      await p.eval(`Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))`);
      sample.hiddenAnimation = await p.eval('!!(__ARCANE_GAME__.uiManager._storyAnimHandle||__ARCANE_GAME__.uiManager._victoryAnimHandle)');
      await p.eval(`Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))`);
      sample.restoredAnimation = await p.eval('!!__ARCANE_GAME__.uiManager._victoryAnimHandle');
      report.motion.push(sample);
    } finally { await p.close(); }
  }
  if (strict) {
    for (const s of report.teardown) {
      assert.equal(s.activeFrames, 0, 'destroy must stop every animation loop');
      assert.equal(s.lateResizes, 0, 'destroy must cancel queued resize work');
      assert.equal(s.staleSaves, 0, 'destroyed instances must not overwrite progress on pagehide');
      assert.equal(s.audioState, 'closed', 'destroy must close the audio context');
      assert.equal(s.listeners.start, 0, 'destroy must remove DOM button handlers');
      assert.deepEqual(s.errors, []);
    }
    assert.deepEqual(report.teardown.at(-1).listeners, report.teardown[0].listeners, 'recreating the game must not accumulate listeners');
    for (const s of report.motion) {
      assert.equal(s.storyAnimated, !s.reduced); assert.equal(s.victoryAnimated, !s.reduced);
      assert.equal(s.hiddenAnimation, false); assert.equal(s.restoredAnimation, !s.reduced);
    }
  }
  report.ok = true;
} catch (error) { report.ok = false; report.error = error.stack; process.exitCode = 1; }
finally {
  await b.stop(); fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
