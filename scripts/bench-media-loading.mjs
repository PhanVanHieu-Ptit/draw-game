#!/usr/bin/env node
// Uses the project's CDP harness, with the real user-activation autoplay policy.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const option = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const out = option('out', 'test-results/media-loading.json');
const trials = Number(option('trials', 3));
const bench = new Bench({ autoplayPolicy: 'document-user-activation-required' });
const report = { ok: false, samples: [], checks: [], limitations: [
  'Headless Chrome on one host. Mobile uses touch/viewport/DPR and 4x CPU throttling, not a physical phone.',
  'Cold cache; 40ms network latency, 1,000,000 bytes/s download; Google Fonts is stubbed by the harness.',
  'Audio latency is JS call to first source.start(), plus separately reported browser base/output latency. No microphone or physical speaker measurement.',
  'Startup is navigation to game exposed and running. Asset-ready includes transfer and decode; warm transition excludes earlier speculative downloads.',
  'This Chrome CDP media override changes matches without emitting a change event. Live OS-change handling is checked by dispatching change on the actual MediaQueryList after the override.',
] };
const probe = `(() => {
  const p = window.__media = { starts: [], capture: false };
  for (const [kind, proto] of [['buffer', AudioBufferSourceNode.prototype], ['oscillator', OscillatorNode.prototype]]) {
    const start = proto.start;
    proto.start = function(...args) {
      if (p.capture) p.starts.push({ kind, at: performance.now(), when: args[0] || 0 });
      return start.apply(this, args);
    };
  }
})()`;
const click = async (page, x = 5, y = 5) => {
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
};
const fonts = [{ urlPattern: '*fonts.googleapis.com*' }, { urlPattern: '*fonts.gstatic.com*' }];
const screenshot = async (page, name) => {
  const directory = option('screenshots', null);
  if (!directory) return;
  fs.mkdirSync(directory, { recursive: true });
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(directory, `${name}.png`), Buffer.from(data, 'base64'));
};
try {
  await bench.start(); report.meta = bench.meta;
  const variants = [{ label: 'after', url: await bench.serveRoot(path.resolve(option('root', 'dist'))) }];
  if (option('baseline-root', null)) variants.unshift({ label: 'before', url: await bench.serveRoot(path.resolve(option('baseline-root', 'dist'))) });
  for (const profile of ['desktop', 'mobile']) for (let trial = 1; trial <= trials; trial++) {
    for (const variant of trial % 2 ? variants : variants.toReversed()) {
      const page = await bench.newPage(profile, { cpu: profile === 'mobile' ? 4 : 1,
        network: { latency: 40, downloadThroughput: 1000000, uploadThroughput: 250000 } });
      try {
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: probe });
        await bench.load(page, variant.url);
        const startup = await page.eval(`(async () => {
          const g=__ARCANE_GAME__;
          const readyMs=__perf.gameReadyAt;
          await g._assetLoad;
          const assetReadyMs=performance.now();
          const firstPaint=performance.getEntriesByType('paint').find(e=>e.name==='first-contentful-paint')?.startTime;
          const assets=performance.getEntriesByType('resource').filter(e=>/\\.(png|mp3)(?:$|\\?)/.test(e.name)).map(e=>({name:new URL(e.name).pathname,durationMs:e.duration,bytes:e.transferSize}));
          g.settings.set('highlight',false);
          return {readyMs,assetReadyMs,firstPaint,assets};
        })()`);
        await click(page);
        // A menu interaction unlocks audio. Give the next-scene prefetch the same window in both builds.
        await page.eval('new Promise(resolve=>setTimeout(resolve,1600))');
        const transition = await page.eval(`(async () => {
          const g=__ARCANE_GAME__,a=g.audioSystem;
          const prefetched={main:!!a._audioBuffers.main,action:!!g.player.spritesLoaded['level1-png-sprite.png']};
          const start=performance.now(); __bench.play(); __bench.park(30);
          const firstCastAt=performance.now(); __media.capture=true; a.playSpell('horizontal'); __media.capture=false;
          const coldCast={scheduleMs:__media.starts.length ? __media.starts[0].at-firstCastAt : null,kinds:__media.starts.map(s=>s.kind)};
          __media.starts.length=0;
          await g._assetLoad;
          const assetReadyMs=performance.now()-start;
          const samples=[];
          for(let i=0;i<20;i++) {
            const t=performance.now(); __media.capture=true; a.playSpell('horizontal'); __media.capture=false;
            if(__media.starts.length) samples.push(__media.starts[0].at-t);
            __media.starts.length=0;
            await new Promise(resolve=>setTimeout(resolve,25));
          }
          samples.sort((a,b)=>a-b);
          a.stopOneShots();
          for(let i=0;i<100;i++) a.playSpell('horizontal');
          const burst=a.getAudioStats?.() || {active:a._currentOneShots.length};
          a.stopOneShots();
          return {prefetched,assetReadyMs,coldCast,unlocked:a.ctx.state,
            warmCast:{n:samples.length,p50:samples[Math.floor(samples.length*.5)],p95:samples[Math.ceil(samples.length*.95)-1]},
            baseLatencyMs:a.ctx.baseLatency*1000,outputLatencyMs:a.ctx.outputLatency*1000,burst,
            errors:__perf.errors,resources:performance.getEntriesByType('resource').filter(e=>/\\.(png|mp3)(?:$|\\?)/.test(e.name)).map(e=>({name:new URL(e.name).pathname,durationMs:e.duration,bytes:e.transferSize}))};
        })()`);
        assert.equal(transition.unlocked, 'running');
        assert.deepEqual(transition.errors, []);
        if (variant.label === 'after') {
          assert.ok(transition.burst.active <= 48);
          assert.ok(transition.prefetched.main && transition.prefetched.action);
        }
        report.samples.push({ variant: variant.label, profile, trial, startup, transition });
        console.log(`${variant.label} ${profile} #${trial}: startup ${startup.readyMs.toFixed(1)}ms, fight assets ${transition.assetReadyMs.toFixed(1)}ms, warm cast p95 ${transition.warmCast.p95.toFixed(3)}ms, burst ${transition.burst.active}`);
      } finally { await page.close(); }
    }
  }

  // Keep autoplay probes out of timed loading samples: a spell probe would itself preload main.mp3.
  const autoplay = [];
  for (const variant of variants) {
    const page = await bench.newPage('desktop');
    try {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: probe });
      await bench.load(page, variant.url);
      const blocked = await page.eval(`(()=>{const a=__ARCANE_GAME__.audioSystem;a.init();__media.capture=true;a.playSpell('horizontal');__media.capture=false;return {state:a.ctx.state,queuedStarts:__media.starts.length};})()`);
      assert.equal(blocked.state, 'suspended');
      if (variant.label === 'after') assert.equal(blocked.queuedStarts, 0);
      autoplay.push({ variant: variant.label, ...blocked });
    } finally { await page.close(); }
  }
  report.checks.push({ name: 'blocked autoplay never queues combat SFX', autoplay });

  // Actual broken image requests, visible failure, and a trusted click that retries immediately.
  const url = variants.find(v => v.label === 'after').url;
  const page = await bench.newPage('desktop');
  try {
    await page.send('Fetch.enable', { patterns: [...fonts, { urlPattern: '*.png*' }] });
    await bench.load(page, url);
    const failure = await page.eval(`(async()=>{await __ARCANE_GAME__._assetLoad;const n=document.querySelector('.asset-progress');return {visible:!n.hidden,retry:!n.querySelector('button').hidden,failed:__ARCANE_GAME__.sceneAssets.failedJobs.length};})()`);
    assert.ok(failure.visible && failure.retry && failure.failed === 1);
    await screenshot(page, 'asset-retry');
    await page.send('Fetch.enable', { patterns: fonts });
    const rect = await page.eval(`(()=>{const r=document.querySelector('.asset-progress button').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await click(page, rect.x, rect.y);
    const recovered = await page.eval(`(async()=>{const g=__ARCANE_GAME__;await g.sceneAssets.pending;return {failed:g.sceneAssets.failedJobs.length,hidden:document.querySelector('.asset-progress').hidden,sprite:g.player.spriteLoaded};})()`);
    assert.equal(recovered.failed, 0); assert.equal(recovered.hidden, true); assert.equal(recovered.sprite, true);
    report.checks.push({ name: 'broken image can be retried without waiting for the negative cache', failure, recovered });

    // User preferences survive a reload through the real settings store.
    await page.eval(`__ARCANE_GAME__.settings.set('muted',true);__ARCANE_GAME__.settings.set('masterVolume',23)`);
    await bench.load(page, url);
    const settings = await page.eval(`({muted:__ARCANE_GAME__.audioSystem.isMuted,volume:__ARCANE_GAME__.audioSystem.volume})`);
    assert.equal(settings.muted, true); assert.ok(Math.abs(settings.volume - .184) < .00001);
    report.checks.push({ name: 'mute and master volume survive reload', settings });

    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'local_storage' });
    await bench.load(page, url);
    const motion = await page.eval(`({reduced:__ARCANE_GAME__.settings.get('reducedEffects'),css:document.querySelector('#game-wrapper').dataset.reducedMotion})`);
    assert.equal(motion.reduced, true); assert.equal(motion.css, 'true');
    report.checks.push({ name: 'OS reduced motion reaches canvas and CSS', motion });
    await page.eval(`__ARCANE_GAME__.settings.set('reducedEffects',false)`);
    assert.equal(await page.eval(`__ARCANE_GAME__.motionReduced`), true);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    // CDP updates matches/CSS here but does not emit the OS event in this headless build.
    await page.eval(`__ARCANE_GAME__._motionQuery.dispatchEvent(new Event('change'))`);
    const liveMotion = await page.eval(`({reduced:__ARCANE_GAME__.motionReduced,css:document.querySelector('#game-wrapper').dataset.reducedMotion,errors:__perf.errors})`);
    assert.equal(liveMotion.reduced, false); assert.equal(liveMotion.css, 'false');
    assert.deepEqual(liveMotion.errors, []);
    report.checks.push({ name: 'live OS changes update canvas without overwriting saved preferences', liveMotion });
  } finally { await page.close(); }

  const audioPage = await bench.newPage('desktop');
  try {
    await audioPage.send('Fetch.enable', { patterns: [...fonts, { urlPattern: '*.mp3*' }] });
    await bench.load(audioPage, url);
    const failure = await audioPage.eval(`(async()=>{__ARCANE_GAME__.settings.set('highlight',false);__bench.play();await __ARCANE_GAME__._assetLoad;return {failed:__ARCANE_GAME__.sceneAssets.failedJobs.length,retry:!document.querySelector('.asset-progress button').hidden};})()`);
    assert.equal(failure.failed, 2); assert.equal(failure.retry, true);
    await audioPage.send('Fetch.enable', { patterns: fonts });
    const rect = await audioPage.eval(`(()=>{const r=document.querySelector('.asset-progress button').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await click(audioPage, rect.x, rect.y);
    const recovered = await audioPage.eval(`(async()=>{const g=__ARCANE_GAME__;await g.sceneAssets.pending;return {failed:g.sceneAssets.failedJobs.length,main:!!g.audioSystem._audioBuffers.main,end:!!g.audioSystem._audioBuffers.end};})()`);
    assert.equal(recovered.failed, 0); assert.ok(recovered.main && recovered.end);
    report.checks.push({ name: 'failed audio sheets can be retried immediately', failure, recovered });
  } finally { await audioPage.close(); }

  const standalone = path.join(path.resolve(option('root', 'dist')), 'arcane-paws-standalone.html');
  const offlinePage = await bench.newPage('desktop');
  try {
    await bench.load(offlinePage, pathToFileURL(standalone).href);
    await click(offlinePage);
    const offline = await offlinePage.eval(`(async()=>{const g=__ARCANE_GAME__;g.settings.set('highlight',false);__bench.play();__bench.park(30);await g._assetLoad;g.audioSystem.playSpell('horizontal');return {failed:g.sceneAssets.failedJobs.length,voices:g.audioSystem.getAudioStats().active,state:g.audioSystem.ctx.state,localFetches:__perf.net.filter(r=>/\\.(mp3|png)(?:$|\\?)/.test(r.url)).length,errors:__perf.errors};})()`);
    assert.equal(offline.failed, 0); assert.equal(offline.localFetches, 0);
    assert.equal(offline.state, 'running'); assert.ok(offline.voices > 0); assert.deepEqual(offline.errors, []);
    await screenshot(offlinePage, 'offline-crowd');
    report.checks.push({ name: 'file standalone renders and plays procedural audio without local asset fetches', offline });
  } finally { await offlinePage.close(); }
  report.ok = true;
} catch (error) {
  report.error = error.stack;
  throw error;
} finally {
  await bench.stop();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
}
