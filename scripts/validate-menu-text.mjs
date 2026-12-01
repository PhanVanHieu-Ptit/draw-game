#!/usr/bin/env node
// Run after npm run build. Real text ranges catch broken words even when the card has no overflow.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const sizes = [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932],
  [739, 800], [740, 800], [768, 1024], [844, 390], [1024, 768], [1440, 900]];
const labels = ['.stage-name', '.diff-name', '.diff-tag', '.meta-tile-label',
  '.lore-strip-title', '.lore-strip-name', '.lore-strip-hint', '.game-title', '.menu-eyebrow',
  '.guide-name', '.menu-section-heading', '.menu-primary-actions button'];
const outputIndex = process.argv.indexOf('--screenshots');
const output = outputIndex >= 0 ? process.argv[outputIndex + 1] : null;
if (outputIndex >= 0 && !output) throw new Error('--screenshots requires a directory');
if (output) fs.mkdirSync(output, { recursive: true });

const bench = new Bench({});
try {
  await bench.start();
  const url = await bench.serveRoot(path.resolve('dist'));
  const page = await bench.newPage('desktop');
  await bench.load(page, url);
  await page.eval("document.querySelector('.menu-rune-reference').open = true");
  for (const scale of [1, 1.5, 2]) {
    for (const [width, height] of sizes) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await page.eval(`document.documentElement.style.fontSize = '${scale * 100}%';
        new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
      const issues = await page.eval(`(() => {
        const issues = [];
        const card = document.querySelector('#menu-screen .menu-card');
        if (card.scrollWidth > card.clientWidth + 1) issues.push('menu overflows horizontally');
        for (const el of card.querySelectorAll(${JSON.stringify(labels.join(','))})) {
          if (!el.getClientRects().length) continue;
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let node;
          while (node = walker.nextNode()) {
            for (const word of node.textContent.matchAll(/[\\p{L}\\p{M}\\p{N}]+/gu)) {
              const first = document.createRange(), last = document.createRange();
              first.setStart(node, word.index); first.setEnd(node, word.index + 1);
              last.setStart(node, word.index + word[0].length - 1); last.setEnd(node, word.index + word[0].length);
              if (Math.abs(first.getBoundingClientRect().top - last.getBoundingClientRect().top) > 2)
                issues.push('word split: ' + word[0] + ' in ' + el.textContent.trim());
            }
          }
          const style = getComputedStyle(el);
          const clips = value => value !== 'visible';
          if ((el.clientWidth && clips(style.overflowX) && el.scrollWidth > el.clientWidth + 1)
            || (el.clientHeight && clips(style.overflowY) && el.scrollHeight > el.clientHeight + 1))
            issues.push('text clipped: ' + el.textContent.trim());
        }
        return issues;
      })()`);
      assert.deepEqual(issues, [], `${width}x${height} at ${scale * 100}% text size`);
      if (output && scale === 1 && [320, 390, 1440].includes(width)) {
        for (const [name, selector] of [['stages', '.stage-selector-container'], ['explore', '.menu-explore-panel']]) {
          await page.eval(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'start'});
            Promise.all(document.getAnimations().filter(a => a.animationName === 'cardFadeIn').map(a => a.finished.catch(() => {})))`);
          const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(output, `${width}-${name}.png`), Buffer.from(data, 'base64'));
        }
      }
      console.log(`PASS ${width}x${height}, text ${scale * 100}%`);
    }
  }
  console.log(`Menu text: ${sizes.length * 3} layouts passed (system font fallback).`);
} finally {
  await bench.stop();
}
