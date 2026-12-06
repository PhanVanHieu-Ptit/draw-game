#!/usr/bin/env node
// Real native-control integration checks for the Sakuga interface.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const bench = new Bench({});
const output = path.resolve('test-results/sakuga');
fs.mkdirSync(output, { recursive: true });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function inspectTheme(selector) {
  const card = document.querySelector(selector);
  const rgba = value => value.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0];
  const luminance = color => color.slice(0, 3).reduce((sum, value, i) => {
    const c = value / 255;
    return sum + (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
  }, 0);
  const lowContrast = [...card.querySelectorAll('*')].flatMap(el => {
    if (!(el instanceof HTMLElement) || !el.getClientRects().length
      || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return [];
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden') return [];
    const ancestors = [];
    for (let parent = el; parent; parent = parent.parentElement) ancestors.unshift(parent);
    const background = ancestors.reduce((color, parent) => {
      const next = rgba(getComputedStyle(parent).backgroundColor), alpha = next[3] ?? 1;
      return color.map((channel, i) => next[i] * alpha + channel * (1 - alpha));
    }, [0, 0, 0]);
    const foreground = rgba(style.color);
    const bg = luminance(background), fg = luminance(foreground);
    const contrast = (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05);
    const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);
    return contrast + .01 < (large ? 3 : 4.5)
      ? [{ class: el.className, text: el.textContent.trim().slice(0, 70), contrast: Number(contrast.toFixed(2)) }] : [];
  });
  return {
    noOverflow: card.scrollWidth <= card.clientWidth + 1,
    darkSurface: luminance(rgba(getComputedStyle(card).backgroundColor)) < .05,
    lowContrast,
  };
}
async function click(page, selector) {
  const point = await page.eval(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
}
async function shot(page, name) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(data, 'base64'));
}
const report = { checks: {}, screens: {} };
try {
  await bench.start();
  const url = await bench.serveRoot(path.resolve('dist'));
  const page = await bench.newPage('desktop');
  await page.send('Emulation.setDeviceMetricsOverride', { width:1440, height:1000, deviceScaleFactor:1, mobile:false });
  await bench.load(page, url);
  await sleep(450);
  const menuTheme = await page.eval(`(${inspectTheme.toString()})('.menu-card')`);
  assert.equal(menuTheme.darkSurface, true);
  assert.deepEqual(menuTheme.lowContrast, []);
  report.checks.darkMenuAndTextContrast = true;
  await shot(page, 'menu-desktop');
  await click(page, '.stage-btn[data-stage="2"]');
  assert.equal(await page.eval('document.querySelector(\'.stage-btn[data-stage="2"]\').getAttribute("aria-pressed")'), 'true');
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), false);
  assert.equal(await page.eval('getComputedStyle(document.querySelector(".sakuga-effects")).pointerEvents'), 'none');
  await shot(page, 'selection-effect');
  await sleep(600);
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), true);
  report.checks.selectionAndIdleCleanup = true;

  await click(page, '#btn-open-settings');
  await sleep(450);
  const range = '.settings-group input[data-setting="masterVolume"]';
  await page.eval(`document.querySelector(${JSON.stringify(range)}).focus()`);
  const previous = await page.eval(`Number(document.querySelector(${JSON.stringify(range)}).value)`);
  await page.send('Input.dispatchKeyEvent', { type:'keyDown', key:'ArrowRight', code:'ArrowRight', windowsVirtualKeyCode:39 });
  await page.send('Input.dispatchKeyEvent', { type:'keyUp', key:'ArrowRight', code:'ArrowRight', windowsVirtualKeyCode:39 });
  const volume = await page.eval(`({value:Number(document.querySelector(${JSON.stringify(range)}).value), saved:__ARCANE_GAME__.settings.get('masterVolume'), fill:document.querySelector(${JSON.stringify(range)}).style.getPropertyValue('--sk-value')})`);
  assert.equal(volume.value, Math.min(100, previous + 5));
  assert.equal(volume.saved, volume.value);
  assert.ok(Math.abs(parseFloat(volume.fill) - volume.value) < .01);
  report.checks.nativeRangeKeyboardAndStore = true;
  await shot(page, 'settings-desktop');

  await click(page, 'input[data-setting="reducedEffects"]');
  await sleep(30);
  assert.equal(await page.eval('document.getElementById("game-wrapper").dataset.reducedMotion'), 'true');
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), true);
  await click(page, '#btn-close-settings');
  await click(page, '.stage-btn[data-stage="3"]');
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), true);
  assert.equal(await page.eval('document.querySelector(\'.stage-btn[data-stage="3"]\').getAttribute("aria-pressed")'), 'true');
  report.checks.gameReducedMotionPreservesSelection = true;
  await page.eval('__ARCANE_GAME__.settings.set("reducedEffects", false)');
  await page.send('Emulation.setEmulatedMedia', { features:[{name:'prefers-reduced-motion',value:'reduce'}] });
  await click(page, '.diff-btn[data-diff="HARDCORE"]');
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), true);
  report.checks.systemReducedMotion = true;
  await page.send('Emulation.setEmulatedMedia', { features:[] });

  for (const [name, open, close, screen] of [
    ['companions', '#btn-open-companions', '#btn-close-companions', '#companion-screen'],
    ['spellbook', '#btn-open-spellbook', '#btn-close-spellbook', '#spellbook-screen'],
    ['lore', '#btn-open-lore', '#btn-close-lore', '#lore-screen'],
    ['wardrobe', '#btn-open-wardrobe', '#btn-close-wardrobe', '#wardrobe-screen'],
    ['daily', '#btn-open-daily', '#btn-close-daily', '#daily-screen'],
    ['records', '#btn-open-records', '#btn-close-records', '#records-screen'],
    ['events', '#btn-open-events', '#btn-close-events', '#events-screen'],
    ['codex', '#btn-open-codex', '#btn-close-codex', '#codex-screen'],
  ]) {
    await click(page, open);
    await sleep(470);
    assert.equal(await page.eval(`document.querySelector(${JSON.stringify(screen)}).classList.contains('active')`), true);
    await shot(page, name);
    report.screens[name] = await page.eval(`(${inspectTheme.toString()})(${JSON.stringify(screen + ' .glass-card')})`);
    assert.equal(report.screens[name].noOverflow, true);
    assert.equal(report.screens[name].darkSurface, true);
    assert.deepEqual(report.screens[name].lowContrast, [], `${name}: text should remain readable on dark surfaces`);
    await click(page, close);
    await sleep(100);
  }
  await click(page, '.stage-btn[data-stage="1"]');
  await click(page, '.diff-btn[data-diff="NORMAL"]');
  await click(page, '#btn-start-story');
  assert.equal(await page.eval('__bench.state()'), 'STORY');
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), false);
  await sleep(100);
  await shot(page, 'primary-impact');
  await sleep(650);
  assert.equal(await page.eval('document.querySelector(".sakuga-effects").hidden'), true);
  await shot(page, 'story');
  await click(page, '#btn-skip-story');
  assert.equal(await page.eval('__bench.state()'), 'PLAYING');
  report.checks.primaryActionAndImpact = true;
  await page.eval('__bench.pause()');
  await sleep(450);
  await shot(page, 'pause');
  await page.eval('__ARCANE_GAME__.stateMachine.changeState("GAMEOVER")');
  await sleep(450);
  await shot(page, 'gameover');
  await page.eval('__ARCANE_GAME__.stateMachine.changeState("MENU")');
  await page.send('Emulation.setDeviceMetricsOverride', { width:390, height:844, deviceScaleFactor:1, mobile:true });
  await page.eval('document.querySelector(".menu-card").scrollTop=0');
  await sleep(450);
  await shot(page, 'menu-mobile');
  await click(page, '#btn-open-settings');
  await page.eval('document.querySelector(".settings-card").scrollTop=0');
  await sleep(450);
  await shot(page, 'settings-mobile');
  await page.eval('__ARCANE_GAME__.destroy()');
  assert.equal(await page.eval('document.querySelector(".sakuga-effects")'), null);
  report.checks.gameDestroyReleasesEffects = true;
  assert.deepEqual(await page.eval('__perf.errors'), []);
  report.checks.noRuntimeErrors = true;
  console.log(JSON.stringify(report, null, 2));
} finally {
  await bench.stop();
  fs.writeFileSync(path.join(output, 'style-checks.json'), JSON.stringify(report, null, 2) + '\n');
}
