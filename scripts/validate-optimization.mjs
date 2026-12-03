#!/usr/bin/env node
// Focused audit reproductions against production builds; no external services or accounts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { Bench, drawStroke, buildStroke, gestureTemplates } from './perf-bench.mjs';
import { defaults, SCHEMA_VERSION } from '../shared/game-configuration.js';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const mode = option('mode', 'tutorial');
const root = path.resolve(option('root', 'dist'));
const out = option('out', 'test-results/optimization.json');
const expectFixed = args.includes('--assert');
const report = { mode, root, samples: [], limitations: ['Headless Chrome emulation, no physical device or audible-output validation.'] };
const b = new Bench({});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const mime = { '.html': 'text/html', '.png': 'image/png', '.mp3': 'audio/mpeg' };
let server;
try {
  await b.start(); report.meta = b.meta;
  if (mode === 'startup') {
    // Each independent release takes 400 ms. Both releases contain valid local fixtures.
    const delayMs = 400;
    const release = { id: 'startup-fixture', environment: 'staging', schemaVersion: SCHEMA_VERSION, values: defaults };
    const story = { status: 'published', story: JSON.parse(fs.readFileSync('shared/story/seed.json')) };
    server = http.createServer((req, res) => {
      const route = new URL(req.url, 'http://local').pathname;
      if (route.startsWith('/__audit-')) {
        setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(route === '/__audit-config' ? release : story)); }, delayMs);
        return;
      }
      const file = path.resolve(root, '.' + (route === '/' ? '/index.html' : route));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      fs.readFile(file, (error, data) => {
        if (error) res.writeHead(404).end();
        else { res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(data); }
      });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/`;
    for (const profile of ['desktop', 'mobile']) for (let trial = 0; trial < 3; trial++) {
      const page = await b.newPage(profile, { cpu: profile === 'mobile' ? 4 : 1 });
      try {
        await b.load(page, url);
        const sample = await page.eval(`(() => {
          const resources=performance.getEntriesByType('resource').filter(r=>r.name.includes('/__audit-'));
          return {readyMs:__perf.gameReadyAt,releases:resources.map(r=>({name:new URL(r.name).pathname,startMs:r.startTime,endMs:r.responseEnd})),configuration:__ARCANE_GAME__.remoteConfiguration.pin().id,errors:__perf.errors};
        })()`);
        sample.profile = profile; sample.trial = trial; sample.delayMs = delayMs;
        assert.equal(sample.configuration, 'startup-fixture');
        assert.equal(sample.releases.length, 2);
        assert.deepEqual(sample.errors, []);
        sample.startGapMs = Math.abs(sample.releases[0].startMs - sample.releases[1].startMs);
        if (expectFixed) assert.ok(sample.startGapMs < 150, 'release requests must overlap');
        report.samples.push(sample);
        console.log(`${profile} trial ${trial + 1}: ready ${sample.readyMs.toFixed(1)}ms, request gap ${sample.startGapMs.toFixed(1)}ms`);
      } finally { await page.close(); }
    }
  } else if (mode === 'tutorial') {
    const url = await b.serveRoot(root), templates = await gestureTemplates();
    for (const [width, height] of [[320,568], [390,844], [568,320], [844,390], [1440,900]]) {
      const page = await b.newPage('desktop');
      try {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: width < 1024, maxTouchPoints: 5 });
        await b.load(page, url);
        await page.eval("__ARCANE_GAME__.settings.set('highlight',false);__bench.play();__ARCANE_GAME__.uiManager.showTutorial(1)");
        await pause(450);
        const sample = await page.eval(`(() => {
          const arena=document.getElementById('gameCanvas').getBoundingClientRect(),card=document.querySelector('.tutorial-card').getBoundingClientRect();
          const points=[];
          for(const u of [.05,.25,.5,.75,.95]) for(const v of [.1,.5,.9]) {
            const x=arena.x+arena.width*u,y=arena.y+arena.height*v;
            if(x>=card.left && x<=card.right && y>=card.top && y<=card.bottom) continue;
            points.push({x,y,hit:document.elementFromPoint(x,y)?.id});
          }
          const below={x:arena.x+8,y:Math.max(arena.y+8,card.bottom+8),width:arena.width-16,height:arena.bottom-Math.max(arena.y+8,card.bottom+8)-8};
          const beside={x:Math.max(arena.x+8,card.right+8),y:arena.y+8,width:arena.right-Math.max(arena.x+8,card.right+8)-8,height:arena.height-16};
          const lane=below.width*below.height>beside.width*beside.height?below:beside;
          return {width:innerWidth,height:innerHeight,arena:{x:arena.x,y:arena.y,width:arena.width,height:arena.height},lane,points,exposedArenaReceivesInput:points.length>0&&points.every(p=>p.hit==='gameCanvas')};
        })()`);
        // Exercise a real pointer stream wholly below the tutorial card where possible.
        const lane = sample.lane;
        if (lane.width > 70 && lane.height > 30) {
          const points = buildStroke(templates.horizontal, lane.x + lane.width / 2, lane.y + lane.height / 2, lane.width * .7, 5, 91);
          await page.eval('window.__tutorialCasts=[];__ARCANE_GAME__.inputHandler.onGestureRecognized=result=>__tutorialCasts.push(result.gesture)');
          await drawStroke(page, points, { touch: width < 1024, intervalMs: 3 });
          await pause(150);
          sample.casts = await page.eval('__tutorialCasts.length');
          sample.horizontal = await page.eval('__tutorialCasts.at(-1)');
          if (lane.height > 80) {
            await page.eval('__ARCANE_GAME__.uiManager.showTutorial(2)');
            const vertical = buildStroke(templates.vertical, lane.x + lane.width / 2, lane.y + lane.height / 2, Math.min(lane.height * .7, 200), 5, 92);
            await drawStroke(page, vertical, { touch: width < 1024, intervalMs: 3 });
            await pause(150);
            sample.vertical = await page.eval('__tutorialCasts.at(-1)');
            await page.eval('__ARCANE_GAME__.uiManager.showTutorial(1)');
          }
        } else sample.casts = 0;
        report.samples.push(sample);
        const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(path.join(path.dirname(out), `${path.basename(out, '.json')}-${width}x${height}.png`), Buffer.from(data, 'base64'));
        console.log(`${width}x${height}: exposed arena ${sample.exposedArenaReceivesInput}, casts ${sample.casts}`);
        const click = async id => {
          const p = await page.eval(`(() => {const e=document.getElementById(${JSON.stringify(id)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
          await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', buttons: 1, clickCount: 1 });
          await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', buttons: 0, clickCount: 1 });
        };
        await click('tab-btn-tut-spells');
        sample.spellbookOpens = await page.eval("!document.getElementById('tutorial-spells-view').classList.contains('hidden')");
        await click('btn-skip-tutorial');
        sample.closeWorks = await page.eval("!document.getElementById('tutorial-overlay').classList.contains('show')");
        sample.errors = await page.eval('__perf.errors');
        if (expectFixed) {
          assert.ok(sample.exposedArenaReceivesInput);
          assert.ok(lane.width >= 80 && lane.height >= 80, 'tutorial must leave space for horizontal and vertical strokes');
          assert.equal(sample.casts, 1); assert.equal(sample.horizontal, 'horizontal'); assert.equal(sample.vertical, 'vertical');
          assert.ok(sample.spellbookOpens && sample.closeWorks); assert.deepEqual(sample.errors, []);
        }
      } finally { await page.close(); }
    }
  } else throw Error(`Unknown mode: ${mode}`);
  report.ok = true;
} catch (error) { report.ok = false; report.error = error.stack; throw error; }
finally {
  await b.stop();
  if (server) await new Promise(resolve => server.close(resolve));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
}
