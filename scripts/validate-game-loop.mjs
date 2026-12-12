#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const option = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const out = option('out', 'test-results/game-loop-browser.json');
const bench = new Bench({});
const report = { rows: [], visibilityTest: 'Synthetic visibilitychange/pagehide/pageshow events in a real browser; hidden is overridden for this test.' };
const settle = page => page.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
try {
  await bench.start(); report.meta = bench.meta;
  const url = await bench.serveRoot(path.resolve(option('root', 'dist')));
  for (const [profile, target] of [['desktop', url], ['mobile', url], ['mobile-small', url], ['desktop', pathToFileURL(path.resolve('arcane-paws-standalone.html')).href]]) {
    const page = await bench.newPage(profile);
    try {
      // Track game callback ownership separately from story/effects/measurement rAF callbacks.
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
        const raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window),pending=new Map();
        window.requestAnimationFrame=fn=>{const id=raf(t=>{pending.delete(id);fn(t)});pending.set(id,fn);return id};
        window.cancelAnimationFrame=id=>{pending.delete(id);cancel(id)};
        window.__gamePending=()=>[...pending.values()].filter(fn=>fn===window.__ARCANE_GAME__?._boundLoop).length;
      })()` });
      await bench.load(page, target);
      await page.eval(`(() => {
        const g=__ARCANE_GAME__;g.settings.set('highlight',false);g.settings.set('frameRate',30);
        __bench.play();__bench.park(10);
        const p=window.__loopValidation={updates:0,renders:0,hud:0,maxPending:0,dt:[]};
        const update=g.update,render=g.render,hud=g.uiManager.gameplayHUD.update;
        g.update=function(dt){p.updates++;p.dt.push(dt);p.maxPending=Math.max(p.maxPending,__gamePending());return update.call(this,dt)};
        g.render=function(){p.renders++;p.maxPending=Math.max(p.maxPending,__gamePending());return render.call(this)};
        g.uiManager.gameplayHUD.update=function(){p.hud++;return hud.call(this)};
        for(let i=0;i<10;i++){g.start();g._resumeFrameLoop()}
      })()`);
      const pacing = await page.eval(`new Promise(resolve=>setTimeout(()=>resolve({...__loopValidation,pending:__gamePending()}),1200))`);
      assert.equal(pacing.hud, pacing.renders);
      assert.ok(pacing.renders >= 28 && pacing.renders <= 40, `expected 30FPS rendering, got ${pacing.renders}/1.2s`);
      assert.ok(Math.abs(pacing.updates - 2 * pacing.renders) <= 4);
      assert.ok(pacing.dt.every(dt => dt === 1 / 60));
      assert.equal(pacing.pending, 1); assert.ok(pacing.maxPending <= 1);
      const scene = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(path.join(path.dirname(out), `playing-${target.startsWith('file:') ? 'file' : profile}.png`), Buffer.from(scene.data, 'base64'));
      await page.eval("__ARCANE_GAME__.stateMachine.changeState('PAUSE')"); await settle(page);
      const pause = await page.eval(`new Promise(resolve=>{
        const g=__ARCANE_GAME__,before={updates:__loopValidation.updates,renders:__loopValidation.renders,time:g._configurationTime};
        setTimeout(()=>resolve({before,after:{updates:__loopValidation.updates,renders:__loopValidation.renders,time:g._configurationTime},pending:__gamePending()}),150);
      })`);
      assert.deepEqual(pause.before, pause.after); assert.equal(pause.pending, 0);
      await page.eval("__ARCANE_GAME__.settings.set('frameRate',60)"); await settle(page);
      assert.equal(await page.eval('__gamePending()'), 0, 'settings repaint returns to sleep');
      await page.eval(`(() => {
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>!!window.__hiddenForTest});
        window.__hiddenForTest=true;document.dispatchEvent(new Event('visibilitychange'));
      })()`);
      assert.equal(await page.eval('__gamePending()'), 0);
      await page.eval(`window.__hiddenForTest=false;for(let i=0;i<4;i++)window.dispatchEvent(new Event('pageshow'))`);
      assert.ok((await page.eval('__gamePending()')) <= 1); await settle(page);
      assert.equal(await page.eval('__bench.state()'), 'PAUSE');
      await page.eval("__ARCANE_GAME__.stateMachine.changeState('PLAYING');__ARCANE_GAME__.cancelResumeCountdown()");
      await settle(page);
      assert.equal(await page.eval('__gamePending()'), 1);
      await page.eval("window.dispatchEvent(new Event('pagehide'))"); assert.equal(await page.eval('__gamePending()'), 0);
      await page.eval("window.dispatchEvent(new Event('pageshow'))"); await settle(page);
      assert.equal(await page.eval('__bench.state()'), 'PAUSE');
      // Exercise the native settings control (the same delegated listener used for other preferences).
      await page.eval("__ARCANE_GAME__.uiManager.meta.openSettings()");
      const box = await page.eval(`(() => {const e=document.querySelector('[data-setting="frameRate"] [data-value="30"]');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...box, button: 'left', buttons: 1, clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...box, button: 'left', buttons: 0, clickCount: 1 });
      assert.equal(await page.eval("__ARCANE_GAME__.settings.get('frameRate')"), 30);
      const settings = await page.eval(`(() => {const e=document.querySelector('#settings-screen .glass-card');return {fits:e.scrollWidth<=e.clientWidth+1,pressed:document.querySelector('[data-setting="frameRate"] [data-value="30"]').getAttribute('aria-pressed')}})()`);
      assert.ok(settings.fits); assert.equal(settings.pressed, 'true');
      await settle(page);
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(path.join(path.dirname(out), `settings-${target.startsWith('file:') ? 'file' : profile}.png`), Buffer.from(data, 'base64'));
      await page.eval('__bench.stopTimers();__ARCANE_GAME__.destroy();__ARCANE_GAME__.start();window.dispatchEvent(new Event("pageshow"))');
      assert.equal(await page.eval('__gamePending()'), 0);
      const errors = await page.eval('__perf.errors'); assert.deepEqual(errors, []);
      report.rows.push({ profile, protocol: target.startsWith('file:') ? 'file' : 'http', pacing, pause, settings, errors, passed: true });
      console.log(`${profile} ${target.startsWith('file:') ? 'file' : 'http'}: pacing, single loop, pause, visibility, settings, destroy passed`);
    } finally { await page.close(); }
  }
  report.ok = true;
} finally {
  await bench.stop();fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
}
