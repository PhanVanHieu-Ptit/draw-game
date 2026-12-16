#!/usr/bin/env node
// End-to-end validation uses actual game-loop frame times; it never feeds synthetic quality samples.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';
const args = process.argv.slice(2);
const opt = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const root = path.resolve(opt('root', 'dist'));
const out = opt('out', 'test-results/adaptive-quality-browser');
fs.mkdirSync(out, { recursive: true });
const b = new Bench({}); const result = { profiles: [], limitations: ['Synthetic CPU workload, actual rendered cadence; mobile is emulated.'] };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  await b.start(); result.meta = b.meta; const url = await b.serveRoot(root);
  for (const profile of ['desktop', 'mobile']) {
    const page = await b.newPage(profile);
    try {
      await b.load(page, url);
      const row = { profile, tiers: [], passed: false }; result.profiles.push(row);
      await page.eval("document.getElementById('btn-open-settings').click()");
      for (const tier of ['high', 'medium', 'low']) {
        const state = await page.eval(`(() => {
          document.querySelector('[data-setting="quality"] button[data-value="${tier}"]').click();
          const g=__ARCANE_GAME__;
          return {tier:g.quality.tier, mode:g.quality.mode, density:g.particleSystem.particleDensity,
            canvas:[g.canvas.width,g.canvas.height], arena:[g.width,g.height],
            note:document.getElementById('quality-note').textContent,
            pressed:document.querySelector('[data-setting="quality"] button[data-value="${tier}"]').getAttribute('aria-pressed')};
        })()`);
        assert.equal(state.tier, tier); assert.equal(state.mode, tier); assert.equal(state.pressed, 'true');
        assert.equal(state.density, { high: 1, medium: 0.7, low: 0.55 }[tier]); row.tiers.push(state);
      }
      assert.deepEqual(row.tiers[0].arena, row.tiers[2].arena);
      assert.ok(row.tiers[2].canvas[0] < row.tiers[0].canvas[0]);
      await b.load(page, url);
      assert.equal(await page.eval('__ARCANE_GAME__.quality.mode'), 'low', 'manual choice survives reload');
      await page.eval(`(() => {
        const g=__ARCANE_GAME__; g.progress.data.tutorial.status='skipped'; g.settings.set('highlight',false);
        g.settings.set('frameRate',60); g.settings.set('quality','medium'); g.settings.set('quality','auto'); __bench.play(); g.tutorial?.stop(); __bench.park(10);
        window.__qualityChanges=[]; g.quality.onChange(s=>__qualityChanges.push({tier:s.name,at:performance.now()}));
        window.__qualityOriginalRender=g.render;
        g.render=function(){__qualityOriginalRender.call(this);const end=performance.now()+35;while(performance.now()<end){}};
      })()`);
      // Every render adds 35ms of real CPU work, producing sustained slow cadence without manipulating samples.
      await pause(11000);
      row.adaptive = await page.eval('({tier:__ARCANE_GAME__.quality.tier,benchmark:__ARCANE_GAME__.quality.lastBenchmark,changes:__qualityChanges})');
      assert.equal(row.adaptive.tier, 'low'); assert.equal(row.adaptive.changes.length, 1); assert.ok(row.adaptive.benchmark?.meanMs > 22);
      await page.eval("__ARCANE_GAME__.settings.set('quality','high')");
      await pause(9000);
      row.manual = await page.eval('({tier:__ARCANE_GAME__.quality.tier,recommended:__ARCANE_GAME__.quality.recommendedTier,benchmark:__ARCANE_GAME__.quality.lastBenchmark})');
      assert.equal(row.manual.tier, 'high'); assert.equal(row.manual.recommended, 'medium');
      await page.eval(`(() => {
        const g=__ARCANE_GAME__;g.render=__qualityOriginalRender;g.settings.set('quality','auto');
        g.settings.set('frameRate',30);__bench.stopTimers();g.stateMachine.changeState('PAUSE');
        g.uiManager.meta.openSettings();
        const note=document.getElementById('quality-note');note.scrollIntoView({block:'center'});
      })()`);
      await pause(150);
      const screenshot = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(out, `${profile}-settings.png`), Buffer.from(screenshot.data, 'base64'));
      row.errors = await page.eval('__perf.errors'); assert.deepEqual(row.errors, []);
      row.passed = true; console.log(`${profile}: UI, persistence, real slowdown, manual lock and logical geometry passed`);
    } finally { await page.close(); }
  }
} finally {
  await b.stop(); fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(result, null, 2) + '\n');
}
