// Real pointer input through the recognizer, plus checkpoint/replay and layout checks.
import fs from 'node:fs';
import path from 'node:path';
import { Bench, gestureTemplates, buildStroke, drawStroke } from './perf-bench.mjs';
import { STORAGE_KEYS } from '../src/core/Constants.js';

const out = path.resolve('test-results/tutorial');
fs.mkdirSync(`${out}/screenshots`, { recursive: true });
const b = new Bench({}), checks = [];
const check = (name, pass) => { checks.push({ name, pass: !!pass }); if (!pass) throw Error(name); console.log(`PASS: ${name}`); };
const settle = p => p.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
async function until(p, expression, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await p.eval(expression)) return;
    await new Promise(r => setTimeout(r, 60));
  }
  throw Error(`Timed out: ${expression}`);
}
async function click(p, selector) {
  const point = await p.eval(`(() => {const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();if(!r.width||!r.height)throw Error('Hidden control');return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
  await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
  await settle(p);
}
async function capture(p, name) {
  await settle(p);
  const { data } = await p.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${out}/screenshots/${name}.png`, Buffer.from(data, 'base64'));
}
let page;
try {
  await b.start();
  const url = await b.serveRoot(path.resolve('dist'));
  page = await b.newPage('desktop');
  // Override the performance harness's legacy onboarding skip before the game is constructed.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.removeItem(${JSON.stringify(STORAGE_KEYS.TUTORIAL_COMPLETED)})` });
  await b.load(page, url);
  await page.eval('__ARCANE_GAME__.settings.set("storyLines",false)');
  await click(page, '#btn-start-story');
  check('first play starts a protected challenge immediately', await page.eval(`__ARCANE_GAME__.tutorial.active&&__ARCANE_GAME__.tutorialStep===1&&!document.querySelector('.tutorial-overlay.show')`));

  // The longest hint must wrap in its own reserved rail on small and short screens.
  await click(page, '#btn-hint-coach'); await click(page, '#btn-hint-coach'); await click(page, '#btn-hint-coach');
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [1440, 900]]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await page.eval('new Promise(r=>setTimeout(r,300))'); await settle(page);
    if (await page.eval('__ARCANE_GAME__.stateMachine.getCurrentStateName()==="PAUSE"')) {
      await click(page, '#btn-resume');
      await until(page, '__ARCANE_GAME__.resumeCountdown===0');
    }
    check(`${width}x${height}: guidance and controls fit outside the drawing arena`, await page.eval(`(() => {
      const a=document.getElementById('game-arena').getBoundingClientRect(),c=document.getElementById('drawing-coach').getBoundingClientRect();
      const t=document.getElementById('drawing-coach-text'),r=t.getBoundingClientRect();
      return __ARCANE_GAME__.stateMachine.getCurrentStateName()==='PLAYING'&&c.height>0&&c.top>=a.bottom-1&&c.bottom<=innerHeight+1&&r.bottom<=c.bottom+1&&t.scrollHeight<=t.clientHeight+1&&document.documentElement.scrollWidth<=innerWidth;
    })()`));
    await capture(page, `hint-${width}x${height}`);
  }
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await page.eval('new Promise(r=>setTimeout(r,400))');
  if (await page.eval('__ARCANE_GAME__.stateMachine.getCurrentStateName()==="PAUSE"')) {
    await click(page, '#btn-resume');
    await until(page, '__ARCANE_GAME__.resumeCountdown===0');
  }
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const templates = await gestureTemplates();
  async function draw(gesture, touch = false) {
    const attempts = await page.eval('Object.values(__ARCANE_GAME__.progress.data.tutorial.profiles).reduce((n,p)=>n+p.attempts,0)');
    const r = await page.eval(`(() => {const r=__ARCANE_GAME__.canvas.getBoundingClientRect();return {x:r.x+r.width*.40,y:r.y+r.height*.35,size:Math.min(145,r.width*.42,r.height*.42)};})()`);
    await drawStroke(page, buildStroke(templates[gesture], r.x, r.y, r.size, 7, 192), { touch, intervalMs: 4 });
    await until(page, `Object.values(__ARCANE_GAME__.progress.data.tutorial.profiles).reduce((n,p)=>n+p.attempts,0)>${attempts}`);
    await page.eval('new Promise(r=>setTimeout(r,120))');
  }
  // Wrong rune, then repeated misses, reveal targeted advice without clearing the challenge.
  await page.eval('__ARCANE_GAME__.tutorial.requestedHint=0');
  await draw('vertical');
  check('wrong recognized rune explains the expected symbol', await page.eval(`/Bạn vừa vẽ/.test(document.getElementById('drawing-coach-text').textContent)&&__ARCANE_GAME__.tutorial.index===0`));
  await draw('vertical'); await draw('vertical'); await draw('vertical');
  check('repeated failure adds a trace and more time without penalties', await page.eval(`__ARCANE_GAME__.tutorial.hintLevel===3&&__ARCANE_GAME__.player.hp===__ARCANE_GAME__.player.maxHp&&__ARCANE_GAME__.score===0`));
  await draw('horizontal', true);
  await until(page, '__ARCANE_GAME__.tutorial.index===1');
  check('successful touch drawing reduces hints at the next challenge', await page.eval('__ARCANE_GAME__.tutorial.hintLevel===0'));
  await page.eval('__ARCANE_GAME__.quitToMenu()');
  await b.load(page, url);
  check('checkpoint and per-rune behavior survive a page reload', await page.eval(`__ARCANE_GAME__.progress.data.tutorial.step===1&&__ARCANE_GAME__.progress.data.tutorial.profiles.horizontal.attempts===5`));
  await click(page, '#btn-learn-playing');
  check('continue learning starts at the saved lesson', await page.eval('__ARCANE_GAME__.tutorial.target==="vertical"'));
  await click(page, '#btn-pause');
  const idleAtPause = await page.eval('__ARCANE_GAME__.tutorial.idle');
  await page.eval('new Promise(r=>setTimeout(r,250))');
  check('pause freezes adaptive-hint timing and progression', await page.eval(`__ARCANE_GAME__.tutorial.idle===${idleAtPause}&&__ARCANE_GAME__.tutorial.index===1`));
  await click(page, '#btn-resume'); await until(page, '__ARCANE_GAME__.resumeCountdown===0');
  await draw('vertical'); await until(page, '__ARCANE_GAME__.tutorial.lesson.id==="combo"');
  await draw('horizontal'); await draw('vertical'); await draw('horizontal');
  check('combo requires three correct strokes in the actual target queue', await page.eval('__ARCANE_GAME__.tutorial.hits===3&&__ARCANE_GAME__.comboCount===3'));
  await until(page, '__ARCANE_GAME__.tutorial.lesson.id==="caret"');
  for (const [rune, nextLesson] of [['caret', 'v_shape'], ['v_shape', 'lightning'], ['lightning', 'heal']]) {
    await draw(rune);
    if (rune === 'lightning') check('one lightning drawing hits both targets', await page.eval('__ARCANE_GAME__.enemies.every(e=>e.isDead)'));
    await until(page, `__ARCANE_GAME__.tutorial.lesson.id===${JSON.stringify(nextLesson)}`);
  }
  check('healing is introduced only when a heart is missing', await page.eval('__ARCANE_GAME__.player.hp===__ARCANE_GAME__.player.maxHp-1'));
  await draw('heart');
  check('drawing the heart actually restores health', await page.eval('__ARCANE_GAME__.player.hp===__ARCANE_GAME__.player.maxHp'));
  await until(page, '__ARCANE_GAME__.tutorial.lesson.id==="freeze"');
  await draw('circle');
  check('freeze stops the approaching crowd', await page.eval('__ARCANE_GAME__.enemies.filter(e=>!e.isDead).every(e=>e.isFrozen)'));
  await capture(page, 'freeze-outcome');
  await until(page, '__ARCANE_GAME__.tutorial.lesson.id==="gale"');
  await draw('spiral');
  check('gale pushes the surrounding crowd away', await page.eval('__ARCANE_GAME__.enemies.filter(e=>!e.isDead).every(e=>e.knockbackTimer>0)'));
  await until(page, '__ARCANE_GAME__.tutorial.completed');
  check('completion is saved and the player chooses when to enter combat', await page.eval(`__ARCANE_GAME__.progress.data.tutorial.status==='completed'&&__ARCANE_GAME__.progress.data.tutorial.step===9&&document.getElementById('btn-skip-coach').textContent==='Vào trận'`));
  await capture(page, 'completed');
  await click(page, '#btn-skip-coach');
  check('real run starts fresh with no tutorial score or penalties', await page.eval('!__ARCANE_GAME__.tutorial.active&&__ARCANE_GAME__.score===0&&__ARCANE_GAME__.comboCount===0&&__ARCANE_GAME__.metrics.spellsCast===0&&__ARCANE_GAME__.player.hp===__ARCANE_GAME__.player.maxHp'));
  await page.eval('__ARCANE_GAME__.quitToMenu()');
  await click(page, '#btn-learn-playing');
  check('completed tutorial can be replayed from the first lesson', await page.eval('__ARCANE_GAME__.tutorial.index===0&&__ARCANE_GAME__.tutorial.active'));
  await click(page, '#btn-skip-coach');
  check('skipping a replay preserves completed progress', await page.eval('__ARCANE_GAME__.progress.data.tutorial.status==="completed"&&!__ARCANE_GAME__.tutorial.active'));
  check('no browser runtime errors', await page.eval('__perf.errors.length===0'));
} catch (error) {
  checks.push({ name: error.message, pass: false }); console.error(error);
  if (page) console.error(await page.eval(`({state:__ARCANE_GAME__.stateMachine.getCurrentStateName(),lesson:__ARCANE_GAME__.tutorial.lesson?.id,hints:__ARCANE_GAME__.tutorial.hintLevel,text:document.getElementById('drawing-coach-text').textContent,errors:__perf.errors})`).catch(() => 'Page unavailable'));
  if (page) await capture(page, 'failure').catch(() => {});
} finally {
  fs.writeFileSync(`${out}/results.json`, JSON.stringify({ checks, ok: checks.every(c => c.pass) }, null, 2));
  await b.stop();
}
console.log(`${checks.filter(c => c.pass).length}/${checks.length} tutorial browser checks passed`);
if (checks.some(c => !c.pass)) process.exitCode = 1;
