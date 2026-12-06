#!/usr/bin/env node
// Check rendered text, including descendants clipped by a parent, across the actual dialogs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const output = option('--out', 'test-results/ui-text');
// Optional local font files named <prefix>400.ttf, <prefix>600.ttf, etc.; default tests offline fallbacks.
const fontPrefix = option('--font-prefix', null);
const sizes = [[320, 568], [360, 640], [390, 844], [430, 932], [568, 320],
  [739, 800], [740, 800], [768, 1024], [844, 390], [1024, 768], [1440, 900]];
const screens = [
  ['menu', 'menu-screen', "document.querySelector('.menu-rune-reference').open = true"],
  ...['settings', 'records', 'daily', 'events', 'companion', 'spellbook', 'lore', 'wardrobe'].map(name =>
    [name, `${name}-screen`, `document.getElementById('btn-open-${({ companion: 'companions' })[name] || name}').click()`]),
  ['characters', 'codex-screen', "__ARCANE_GAME__.uiManager.openCodex('all')"],
  ['bestiary', 'codex-screen', "__ARCANE_GAME__.uiManager.openCodex('bestiary')"],
  ['achievements', 'codex-screen', "__ARCANE_GAME__.uiManager.openCodex('achievements')"],
  ['story', 'story-screen', "document.getElementById('btn-view-story').click()"],
  ['wizard', 'wizard-card-modal', "document.getElementById('btn-menu-wizard-card').click()"],
  ['tutorial', 'tutorial-overlay', '__ARCANE_GAME__.uiManager.showTutorial(1, true)'],
  ['tutorial-step', 'tutorial-overlay', '__ARCANE_GAME__.uiManager.showTutorial(1)'],
  ...['PAUSE', 'GAMEOVER', 'VICTORY'].map(state => [state.toLowerCase(), `${state.toLowerCase()}-screen`,
    `__ARCANE_GAME__.uiManager.showScreen('${state}', {score:123456789, highScore:123456789, accuracy:100, wave:99})`]),
];

function inspectText(id) {
  const root = document.getElementById(id);
  if (!root.matches('.active, .show')) return ['screen is not open'];
  if (!root.getClientRects().length || getComputedStyle(root).visibility === 'hidden') return ['screen is hidden'];
  const issues = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while (node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || el.closest('svg,script,style,.sr-only,[aria-hidden="true"]') || !el.getClientRects().length) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    const label = `${el.className || el.tagName}: ${node.textContent.trim()}`;
    for (const word of node.textContent.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      const range = document.createRange();
      range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
      const rects = [...range.getClientRects()].filter(r => r.width > 0);
      if (rects.some(r => Math.abs(r.top - rects[0].top) > 2)) issues.add(`word split (${word[0]}) ${label}`);
    }
    const range = document.createRange(); range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter(r => r.width > 0);
    let scrollX = false, scrollY = false;
    for (let ancestor = el; ancestor && root.contains(ancestor); ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor), box = ancestor.getBoundingClientRect();
      scrollX ||= ['auto', 'scroll'].includes(style.overflowX);
      scrollY ||= ['auto', 'scroll'].includes(style.overflowY);
      // Vertical scrolling is expected. Horizontal clipping can hide a single glyph without scrollWidth growing.
      if (!scrollX && ['hidden', 'clip'].includes(style.overflowX) && rects.some(r => r.left < box.left - 2 || r.right > box.right + 2)) {
        issues.add(`text clipped horizontally by ${ancestor.className}: ${label}`); break;
      }
      if (!scrollY && ['hidden', 'clip'].includes(style.overflowY) && rects.some(r => r.top < box.top - 2 || r.bottom > box.bottom + 2)) {
        issues.add(`text clipped vertically by ${ancestor.className}: ${label}`); break;
      }
    }
  }
  const card = root.querySelector('.glass-card');
  if (card.scrollWidth > card.clientWidth + 1) issues.add('card overflows horizontally');
  return [...issues];
}

const bench = new Bench({});
const report = [];
fs.mkdirSync(output, { recursive: true });
try {
  await bench.start();
  const url = await bench.serveRoot(path.resolve('dist'));
  const page = await bench.newPage('desktop');
  await bench.load(page, url);
  if (fontPrefix) {
    const fonts = [400, 600, 700, 800, 900].map(weight => ({ weight,
      data: fs.readFileSync(`${fontPrefix}${weight}.ttf`).toString('base64') }));
    await page.eval(`Promise.all(${JSON.stringify(fonts)}.map(async ({weight, data}) => {
      const face = new FontFace('Outfit', 'url(data:font/ttf;base64,' + data + ')', {weight:String(weight)});
      document.fonts.add(await face.load());
    })).then(() => document.fonts.ready)`);
  }
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const scale of [1, 1.5, 2]) {
    for (const [width, height] of sizes) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await page.eval(`document.documentElement.style.fontSize = '${scale * 100}%'`);
      for (const [name, id, open] of screens) {
        await page.eval(`__ARCANE_GAME__.quitToMenu(); __ARCANE_GAME__.uiManager.showScreen('MENU');
          document.querySelectorAll('.meta-layer.active, #codex-screen, #wizard-card-modal').forEach(el => el.classList.remove('active'));
          __ARCANE_GAME__.uiManager.hideTutorial(); ${open};
          new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
        const issues = await page.eval(`(${inspectText.toString()})(${JSON.stringify(id)})`);
        report.push({ screen: name, width, height, scale, font: fontPrefix ? 'Outfit' : 'system fallback', issues });
        if (scale === 1 && [320, 390, 1440].includes(width)) {
          await page.eval(`document.querySelector('#${id} .glass-card').scrollTop = 0`);
          const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(output, `${width}-${name}.png`), Buffer.from(data, 'base64'));
        }
      }
      console.log(`${width}x${height} text ${scale * 100}%: ${report.slice(-screens.length).filter(r => r.issues.length).length} screens with issues`);
    }
  }
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2));
  const failures = report.filter(r => r.issues.length);
  console.log(`${report.length} layouts checked; ${failures.length} with issues. Evidence: ${output}`);
  if (!args.includes('--report-only')) assert.equal(failures.length, 0, JSON.stringify(failures.slice(0, 8), null, 2));
} finally {
  await bench.stop();
}
