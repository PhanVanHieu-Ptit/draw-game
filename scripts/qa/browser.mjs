#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Bench, gestureTemplates, buildStroke, drawStroke } from '../perf-bench.mjs';
import { VIEWPORTS as ALL_VIEWPORTS, GATES, arenaInputReady } from './config.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const selected = option('viewports', '').split(',').filter(Boolean);
if (selected.some(id => !ALL_VIEWPORTS.some(v => v.id === id))) throw new Error('Unknown --viewports; use CSS dimensions from config.mjs');
const VIEWPORTS = selected.length ? ALL_VIEWPORTS.filter(v => selected.includes(v.id)) : ALL_VIEWPORTS;
const journeysOnly = args.includes('--journeys-only');
if (journeysOnly && option('baseline',null)) throw new Error('--journeys-only cannot compare performance baselines');
const out = path.resolve(option('out', 'test-results/qa/browser'));
const root = path.resolve(option('root', 'dist'));
const standaloneFile = path.resolve(option('file', 'arcane-paws-standalone.html'));
const seconds = Number(option('seconds', 5));
const cycles = Number(option('cycles', 12));
const soakSeconds = Number(option('soak', 60));
if (!(seconds >= 2 && cycles >= 6 && soakSeconds >= 10)) throw new Error('Use --seconds >= 2, --cycles >= 6 and --soak >= 10');
fs.mkdirSync(path.join(out, 'screenshots'), { recursive: true });
const report = {
  generatedAt: new Date().toISOString(), viewports: VIEWPORTS, gates: GATES,
  scope: { journeysOnly, selectedViewportSubset: selected.length > 0 },
  sampling: { seconds, cycles, soakSeconds, cpuThrottle: 1, seed: 94721, performanceQuality: 'high', performanceHighlightRecorder: false, fonts: 'system fallback; remote font requests stubbed by existing harness' },
  tests: [], performance: [], memory: [], loading: [], accessibility: [],
  limitations: ['Headless Chromium emulation, not physical devices or Safari/Firefox.',
    'Safe areas are CSS inset simulations. Composited/glass/canvas contrast needs manual review.',
    'Memory checks compare post-GC retained heap, DOM and listeners in bounded repeat scenarios; they cannot prove absence of all leaks.',
    'Screenshots are review artifacts; no approved pixel-diff baseline exists.'],
};
if(journeysOnly)report.limitations.push('Journey-only run: performance, memory and offline standalone were not executed.');
const b = new Bench({});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const settle = page => page.eval('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
async function waitFor(page, expression, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await page.eval(expression)) return true; await sleep(25); }
  throw new Error(`Timed out: ${expression}`);
}
function check(condition, message, details) { if (!condition) throw new Error(`${message}${details ? `: ${JSON.stringify(details)}` : ''}`); }
async function screenshot(page, name) {
  await settle(page);
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = `screenshots/${name}.png`;
  fs.writeFileSync(path.join(out, file), Buffer.from(data, 'base64'));
  return file;
}
async function test(name, page, fn) {
  const started = Date.now(), row = { name, status: 'running' }; report.tests.push(row);
  try { row.details = await fn(); row.status = 'passed'; }
  catch (error) {
    row.status = 'failed'; row.error = error.stack || String(error);
    if (page) try { row.diagnostics=await page.eval(`(() => {const g=window.__ARCANE_GAME__;return {state:g?.stateMachine.getCurrentStateName(),enabled:g?.inputHandler.isEnabled,drawing:g?.inputHandler.isDrawing,points:g?.inputHandler.currentPoints.length,resizeQueued:g?._resizeQueued,qualityTier:g?.quality.tier,qualityPreference:g?.settings.get('quality'),recognized:window.__qaRecognized,inputTrace:window.__qaInputTrace,errors:window.__perf?.errors};})()`); } catch { /* dead tab */ }
    if (page) try { row.screenshot = await screenshot(page, `failure-${report.tests.length}`); } catch { /* dead tab */ }
  }
  row.durationMs = Date.now() - started;
  console.log(`${row.status.toUpperCase()} ${name}${row.error ? `: ${row.error.split('\n')[0]}` : ''}`);
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(report, null, 2) + '\n');
}
async function key(page, key, shift = false, repeat = false) {
  const code = { Enter: 13, Escape: 27, Tab: 9, ' ': 32 }[key] || key.toUpperCase().charCodeAt(0);
  const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined;
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0, autoRepeat: repeat, text });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
}
// Real input dispatch, after scrolling a known control into the visible dialog.
async function click(page, selector, touch = false) {
  // Reveal disclosure-contained controls through the real summary input before clicking them.
  const disclosure = await page.eval(`(() => {const e=document.querySelector(${JSON.stringify(selector)});let outer;for(let n=e?.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS'&&!n.open&&!n.querySelector(':scope > summary')?.contains(e))outer=n;if(outer){outer.dataset.qaDisclosure='pending';return true;}return false;})()`);
  if (disclosure) { await click(page,'details[data-qa-disclosure="pending"] > summary',touch); await page.eval(`document.querySelector('details[data-qa-disclosure="pending"]').removeAttribute('data-qa-disclosure')`); return click(page,selector,touch); }
  const p = await page.eval(`(() => {const e=document.querySelector(${JSON.stringify(selector)}); if(!e) throw new Error('Missing control'); e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})()`);
  check(p.hit, `Control is obscured: ${selector}`, p);
  const point = { x: p.x, y: p.y };
  if (touch) {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 1 }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
  }
  await settle(page);
}
async function viewport(page, v) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: v.dpr, mobile: false,
    screenOrientation: { type: v.height > v.width ? 'portraitPrimary' : 'landscapePrimary', angle: v.height > v.width ? 0 : 90 } });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: v.touch, maxTouchPoints: 5 });
  await sleep(450); // The app has delayed orientation passes as well as ResizeObserver.
  await settle(page);
}
async function newPage(v, url) {
  const page = await b.newPage(v.touch ? 'mobile' : 'desktop');
  page.qaErrors = [];
  page.on('Runtime.exceptionThrown', e => page.qaErrors.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text));
  await page.send('Page.addScriptToEvaluateOnNewDocument', {source: `(() => {let s=94721;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);})()`});
  await viewport(page, v);
  await b.load(page, url);
  await sleep(400); // The card entry animation lasts 350ms.
  return page;
}
async function noErrors(page) {
  const errors = [...page.qaErrors, ...await page.eval('__perf.errors')];
  check(errors.length === 0, 'Unhandled errors', errors);
  return errors;
}
// DOM geometry checks intentionally distinguish a scrollable dialog from clipped content.
const auditDialog = selector => `(() => {
  const card=document.querySelector(${JSON.stringify(selector)}), issues=[];
  if (!card || !card.getClientRects().length) return ['Dialog not visible'];
  const disclosures=[...card.querySelectorAll('details')].map(e=>({e,open:e.open}));
  // Audit the expanded content too; closed details may still expose stale layout rectangles in Chrome.
  for(const d of disclosures)d.e.open=true;
  const c=card.getBoundingClientRect();
  if(c.left < -1 || c.right > innerWidth+1 || c.top < -1 || c.bottom > innerHeight+1) issues.push('card outside viewport');
  if(card.scrollWidth>card.clientWidth+1) issues.push('horizontal overflow');
  const controls=[...card.querySelectorAll('button,input,select,summary,a[href]')].filter(e=>e.getClientRects().length && !e.disabled);
  for(const e of controls) {
    e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(), p=card.getBoundingClientRect();
    if(r.left<p.left-1||r.right>p.right+1||r.top<p.top-1||r.bottom>p.bottom+1) issues.push((e.id||e.tagName)+': unreachable');
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    if(!e.contains(hit) && !hit?.contains(e)) issues.push((e.id||e.tagName)+': obscured');
  }
  for(const d of disclosures)d.e.open=d.open;
  card.scrollTop=0; return issues;
})()`;

async function responsive(page, v) {
  await test(`${v.id}/menu and dialogs`, page, async () => {
    // A returning player's dynamic Continue label is wider than the fresh-install menu.
    await page.eval(`(() => {const g=__ARCANE_GAME__;g.runSave.save({v:1,mode:'ENDLESS',savedAt:Date.now(),wave:123,score:123456789,hp:3,maxHp:5,difficulty:'NORMAL',upgrades:{},metrics:{}});g.uiManager.meta.updateMenu();})()`);
    check(await page.eval('document.documentElement.scrollWidth <= innerWidth'), 'Page overflow');
    check((await page.eval(auditDialog('#menu-screen .glass-card'))).length === 0, 'Menu clipping', await page.eval(auditDialog('#menu-screen .glass-card')));
    const images = [await screenshot(page, `${v.id}-menu`)];
    for (const [button, screen] of [['btn-open-settings','settings-screen'],['btn-open-companions','companion-screen'],['btn-open-achievements','codex-screen'],['btn-view-story','story-screen']]) {
      await click(page, `#${button}`, v.touch);
      await sleep(350);
      check(await page.eval(`document.getElementById('${screen}').classList.contains('active')`), `${screen} opens`);
      const issues = await page.eval(auditDialog(`#${screen} .glass-card`)); check(!issues.length, `${screen} clipping`, issues);
      if(screen === 'settings-screen') images.push(await screenshot(page, `${v.id}-settings`));
      await key(page, 'Escape'); await settle(page);
    }
    return { screenshots: images };
  });
  await test(`${v.id}/HUD, alternate controls and practice`, page, async () => {
    await page.eval(`__ARCANE_GAME__.settings.set('highlight',false); __bench.play(); __bench.park(5); __ARCANE_GAME__.uiManager.updateCombo(123,3,.7); __ARCANE_GAME__.uiManager.updateScore(123456789); __ARCANE_GAME__.uiManager.updateHearts(6,6);`);
    await settle(page);
    const issues = await page.eval(`(() => {
      const problems=[], a=__ARCANE_GAME__.canvas.getBoundingClientRect();
      if(a.width<100||a.height<100||a.left<0||a.right>innerWidth+1||a.top<0||a.bottom>innerHeight+1) problems.push('arena bounds');
      for(const e of document.querySelectorAll('#hud-playing .icon-btn')) { const r=e.getBoundingClientRect(); if(!r.width||!r.height) continue;
        if(r.width<44||r.height<44||r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1) problems.push(e.id+': target size/bounds'); }
      const boxes=[...document.querySelectorAll('.hud-hearts-panel,.hud-center-panel,.hud-right-panel')].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
      const overlaps=(x,y)=>x.right>y.left+1&&y.right>x.left+1&&x.bottom>y.top+1&&y.bottom>x.top+1;
      boxes.forEach((x,i)=>boxes.slice(i+1).forEach(y=>{if(overlaps(x,y)) problems.push('overlapping HUD controls');}));
      if(document.querySelector('.hud-dock').getBoundingClientRect().bottom>a.top+1) problems.push('HUD overlaps arena');
      if(document.documentElement.scrollWidth>innerWidth) problems.push('page overflow');
      return problems;
    })()`);
    check(!issues.length, 'HUD regressions', issues);
    const images = [await screenshot(page, `${v.id}-playing`)];
    await page.eval(`__ARCANE_GAME__.settings.set('altInput',true)`); await settle(page);
    const runes = await page.eval(`(() => {const a=__ARCANE_GAME__.canvas.getBoundingClientRect(); return [...document.querySelectorAll('#rune-pad button')].map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.rune||e.textContent,ok:r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&(r.top>=a.bottom-1||r.bottom<=a.top+1||r.left>=a.right-1||r.right<=a.left+1)};});})()`);
    check(runes.length===8&&runes.every(r=>r.ok), 'Eight alternate targets clear of arena', runes);
    images.push(await screenshot(page, `${v.id}-alternative-input`));
    await page.eval(`__ARCANE_GAME__.settings.set('altInput',false); __ARCANE_GAME__.startPractice()`); await settle(page);
    check(await page.eval(`(() => {const g=__ARCANE_GAME__,p=g.practice.getLayout(),a=g.canvas.getBoundingClientRect();return p.cy-p.size/2>=0&&p.cy+p.size/2<=g.height&&[...document.querySelectorAll('.practice-rune,.practice-bottom')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&(r.right<=a.left+1||r.left>=a.right-1||r.bottom<=a.top+1||r.top>=a.bottom-1);});})()`), 'Practice controls fit outside drawing area');
    images.push(await screenshot(page, `${v.id}-practice`));
    await page.eval('__ARCANE_GAME__.quitToMenu()');
    await noErrors(page); return { screenshots: images };
  });
}

async function accessibility(page, v) {
  await test(`${v.id}/keyboard focus, names and motion`, page, async () => {
    await page.eval(`__ARCANE_GAME__.quitToMenu();const e=document.getElementById('btn-open-settings');for(let n=e.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;e.focus()`);
    await key(page,'Enter'); await sleep(350);
    check(await page.eval(`document.getElementById('settings-screen').classList.contains('active') && __bench.state()==='MENU'`), 'Enter opens settings without starting game');
    for(let i=0;i<28;i++) {
      await key(page,'Tab', i>=14);
      check(await page.eval(`document.getElementById('settings-screen').contains(document.activeElement)`), 'Tab/Shift+Tab stays in dialog');
      check(await page.eval(`(() => {const e=document.activeElement,s=getComputedStyle(e);return !e.matches('button,input,select,a')||s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0||s.boxShadow!=='none';})()`), 'Keyboard control has visible focus styling');
    }
    const named = await page.eval(`(() => {const d=document.getElementById('settings-screen');return {role:d.getAttribute('role'),modal:d.getAttribute('aria-modal'),label:document.getElementById(d.getAttribute('aria-labelledby'))?.textContent};})()`);
    check(named.role==='dialog'&&named.modal==='true'&&named.label?.trim(), 'Named modal semantics', named);
    await key(page,'Escape'); check(await page.eval(`document.activeElement.id==='btn-open-settings'`), 'Focus returns to opener');
    await page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await page.eval('__ARCANE_GAME__.settings.reset()');
    check(await page.eval(`matchMedia('(prefers-reduced-motion: reduce)').matches && __ARCANE_GAME__.settings.get('screenShake')===false`), 'Reduced motion disables default shake');
    const durations = await page.eval(`Array.from(document.querySelectorAll('#menu-screen button')).map(e=>parseFloat(getComputedStyle(e).animationDuration))`);
    check(durations.every(x=>x<=.001), 'Reduced-motion CSS animations settle', durations);
    await page.send('Emulation.setEmulatedMedia',{features:[]});
    await noErrors(page); return named;
  });
  // Conservative contrast audit: only opaque, solid ancestor backgrounds are measurable here.
  const contrast = await page.eval(`(() => {
    const rgb=s=>{const v=s.match(/[\\d.]+/g)?.map(Number);return v&&v.length>=3?{v:v.slice(0,3),a:v[3]??1}:null;};
    const lum=v=>v.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
    const measured=[],manual=[];
    for(const e of document.querySelectorAll('#menu-screen button,#menu-screen p,#menu-screen span')) {
      if(!e.getClientRects().length||!e.textContent.trim()||e.children.length) continue;
      const s=getComputedStyle(e),fg=rgb(s.color); let bg=null,complex=false;
      for(let n=e;n;n=n.parentElement){const q=getComputedStyle(n),c=rgb(q.backgroundColor);if(q.backgroundImage!=='none'||Number(q.opacity)<1){complex=true;break;}if(c?.a===1){bg=c;break;}if(c?.a>0){complex=true;break;}}
      const id=e.id||e.textContent.trim().slice(0,60);
      if(complex||!fg||fg.a!==1||!bg){manual.push(id);continue;}
      const l=[lum(fg.v),lum(bg.v)].sort((a,b)=>a-b),ratio=(l[1]+.05)/(l[0]+.05),large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&Number(s.fontWeight)>=700);
      measured.push({id,ratio,required:large?3:4.5,pass:ratio>=(large?3:4.5)});
    }
    return {measured,manual};
  })()`);
  report.accessibility.push({viewport:v.id,contrast});
  await test(`${v.id}/measurable text contrast`,page,async()=>{
    check(contrast.measured.every(r=>r.pass),'Opaque text contrast',contrast.measured.filter(r=>!r.pass));
    return {measured:contrast.measured.length,manual:contrast.manual.length,fullContrastAudit:'manual-required'};
  });
}

async function gameplay(page, v, templates) {
  // Reload removes the benchmark's disabled spawning/damage overrides from responsive fixtures.
  await b.load(page, page.qaUrl);
  await test(`${v.id}/real spawn and eight gestures`,page,async()=>{
    await page.eval(`__ARCANE_GAME__.settings.set('highlight',false); __ARCANE_GAME__.storyDirector.setEnabled(false)`);
    await click(page,'#btn-start-endless',v.touch);
    check(await page.eval(`__bench.state()==='PLAYING'`),'Endless starts through UI');
    await waitFor(page,'__ARCANE_GAME__.enemies.length>0',12000);
    const spawned = await page.eval('__ARCANE_GAME__.enemies.length');
    // Park natural enemies to keep the subsequent input journey deterministic.
    await page.eval(`(() => {const g=__ARCANE_GAME__;g.waveSystem.update=()=>null;g.combat.damagePlayer=()=>false;for(const e of g.enemies)e.speed=0;
      window.__qaRecognized=[];window.__qaInputTrace=[];
      for(const type of ['pointerdown','pointerup','pointercancel'])g.canvas.addEventListener(type,e=>__qaInputTrace.push({type,time:performance.now(),points:g.inputHandler.currentPoints.length}));
      const cancel=g.inputHandler.cancelStroke.bind(g.inputHandler);g.inputHandler.cancelStroke=()=>{if(g.inputHandler.isDrawing||g.inputHandler._completedStrokes.length)__qaInputTrace.push({type:'cancelStroke',time:performance.now(),points:g.inputHandler.currentPoints.length,pending:g.inputHandler._completedStrokes.length,stack:new Error().stack});return cancel();};
      const fn=g.onGestureRecognized.bind(g);g.onGestureRecognized=(r,p)=>{__qaRecognized.push(r.gesture);return fn(r,p);};})()`);
    const gestures=[];
    for(const [index,[id,template]] of Object.entries(templates).entries()) {
      await settle(page);
      const a=await page.eval(`(() => {const r=__ARCANE_GAME__.canvas.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()`);
      const points=buildStroke(template,a.x+a.w/2,a.y+a.h*.55,Math.min(a.w,a.h)*.43,6,5000+index);
      await drawStroke(page,points,{touch:v.touch,intervalMs:4});
      await waitFor(page,`__qaRecognized.length >= ${index+1}`);
      gestures.push(id);
    }
    const recognized=await page.eval('__qaRecognized'); check(JSON.stringify(gestures)===JSON.stringify(recognized),'All eight gestures recognized once',recognized);
    await noErrors(page);return {spawned,recognized};
  });
  // An input-shape failure must not hide independent shortcut/combo/pause assertions.
  await b.load(page,page.qaUrl);
  await test(`${v.id}/shortcuts, pause and combo`,page,async()=>{
    await page.eval(`(() => {const g=__ARCANE_GAME__;g.settings.set('highlight',false);g.storyDirector.setEnabled(false);g.stateMachine.changeState('PLAYING');g.waveSystem.update=()=>null;g.combat.damagePlayer=()=>false;})()`);
    await page.eval(`__ARCANE_GAME__.settings.set('altInput',true); window.__qaCasts=[]; const fn=__ARCANE_GAME__.castRune.bind(__ARCANE_GAME__); __ARCANE_GAME__.castRune=id=>{__qaCasts.push(id);return fn(id);}`);
    await settle(page); await page.eval('__ARCANE_GAME__.canvas.focus()');
    for(const digit of ['1','2','3','4','5','6','7','8'])await key(page,digit);
    check(await page.eval(`JSON.stringify(__qaCasts)===JSON.stringify(['horizontal','vertical','caret','v_shape','lightning','heart','circle','spiral'])`),'Keyboard rune shortcuts');
    await click(page,'#rune-pad button',v.touch);
    await page.eval(`document.querySelector('#rune-pad button').focus()`); await key(page,'Enter'); await key(page,' ');
    check(await page.eval('__qaCasts.length===11'),'Pointer, Enter and Space cast exactly once');
    // Fixture a matching enemy; verify score/combo through the real combat path.
    const combo=await page.eval(`(() => {const g=__ARCANE_GAME__;g.resetGameData();g.enemies.length=0;__bench.park(1);const e=g.enemies[0];e.symbolQueue=['horizontal'];e.isInvulnerable=false;g.comboCount=0;g.comboTimer=0;const before=g.score;g.castRune('horizontal');return {count:g.comboCount,mult:g.comboMultiplier,score:g.score,before};})()`);
    check(combo.count===1&&combo.mult===1&&combo.score>combo.before,'Matching rune advances combo and score',combo);
    await page.eval('__ARCANE_GAME__.canvas.focus()'); await key(page,'p');
    check(await page.eval(`__bench.state()==='PAUSE'`),'P pauses');
    const paused=await page.eval('[__ARCANE_GAME__.score,__ARCANE_GAME__.player.hp,__ARCANE_GAME__.comboTimer,__ARCANE_GAME__.metrics.activeSeconds]');
    await sleep(250); check(JSON.stringify(paused)===JSON.stringify(await page.eval('[__ARCANE_GAME__.score,__ARCANE_GAME__.player.hp,__ARCANE_GAME__.comboTimer,__ARCANE_GAME__.metrics.activeSeconds]')),'Paused gameplay frozen');
    await key(page,'p',false,true); check(await page.eval(`__bench.state()==='PAUSE'`),'Held pause key ignored');
    await click(page,'#btn-resume',v.touch);
    check(await page.eval(`__bench.state()==='PLAYING'&&__ARCANE_GAME__.resumeCountdown>0&&document.activeElement.id==='gameCanvas'`),'Resume countdown and arena focus');
    await noErrors(page);return {combo};
  });
  await test(`${v.id}/save and restore after reload`,page,async()=>{
    await page.eval(`(() => {const g=__ARCANE_GAME__;g.waveSystem.setMode('ENDLESS');g.waveSystem.initLevel(3);g.score=4321;g.player.hp=3;g.metrics.maxCombo=7;g._saveEndlessProgress(3);g.settings.set('masterVolume',.4);})()`);
    const saved=await page.eval('__ARCANE_GAME__.runSave.load()'); check(saved?.score===4321&&saved.wave===3,'Autosave written');
    await b.load(page,page.qaUrl);
    const persisted=await page.eval('__ARCANE_GAME__.runSave.load()');check(persisted?.score===4321&&persisted.hp===3&&persisted.metrics.maxCombo===7,'Save persisted across document reload',persisted);
    check(await page.eval('__ARCANE_GAME__.resumeEndless()'),'Continue saved run');
    const restored=await page.eval('({score:__ARCANE_GAME__.score,hp:__ARCANE_GAME__.player.hp,wave:__ARCANE_GAME__.waveSystem.currentWave,maxCombo:__ARCANE_GAME__.metrics.maxCombo})');
    check(restored.score===4321&&restored.hp===3&&restored.wave===3&&restored.maxCombo===7,'Restored run matches snapshot',restored);
    await noErrors(page);return restored;
  });
  // Reload restores real collision and wave methods overridden by __bench.play().
  await b.load(page,page.qaUrl);
  await test(`${v.id}/multi-hit, multiplier, support, collision, restart and level transition`,page,async()=>{
    await page.eval(`(() => {
      const g=__ARCANE_GAME__;g.settings.set('highlight',false);g.storyDirector.setEnabled(false);
      g.stateMachine.changeState('PLAYING');g.cancelResumeCountdown();
      // Deterministic enemies; keep the real update, projectile and damage paths.
      g.waveSystem.update=()=>null;
      window.__qaFixture=(rune,n=1)=>{
        g.resetGameData();g.cancelResumeCountdown();g._spellReadyAt={};
        for(let i=0;i<n;i++){
          const e=g.enemyPool.acquire();e.init({type:'REGULAR',x:g.width*.8,y:g.height*(.35+i*.08),canvasWidth:g.width,canvasHeight:g.height,
            targetPlayerPos:g.player,symbolQueue:[rune]});e.speed=0;e.isInvulnerable=false;g.enemies.push(e);
        }
        window.__qaTargets=g.enemies.slice();
      };
      __qaFixture('horizontal',3);g.castRune('horizontal');
    })()`);
    await waitFor(page,'__qaTargets.every(e=>e.isDead)');
    check(await page.eval('__ARCANE_GAME__.metrics.spellsCast===1&&__ARCANE_GAME__.metrics.enemiesDefeated===3'),'One cast defeats three enemies');
    const multiplier=await page.eval(`(() => {const g=__ARCANE_GAME__;__qaFixture('horizontal');g.comboCount=4;g.comboTimer=2;const before=g.score;g.castRune('horizontal');return {count:g.comboCount,mult:g.comboMultiplier,score:g.score-before};})()`);
    const baseScore=await page.eval(`(() => {const g=__ARCANE_GAME__;__qaFixture('horizontal');const before=g.score;g.castRune('horizontal');return g.score-before;})()`);
    check(multiplier.count===5&&multiplier.mult===2&&multiplier.score===baseScore*2,'Combo tier doubles score',multiplier);
    const support=await page.eval(`(() => {const g=__ARCANE_GAME__;
      __qaFixture('heart');g.player.hp=g.player.maxHp-1;g.castRune('heart');const healed=g.player.hp===g.player.maxHp;
      __qaFixture('circle',2);g.castRune('circle');const frozen=__qaTargets.every(e=>e.isFrozen);
      __qaFixture('spiral',2);g.castRune('spiral');const pushed=__qaTargets.every(e=>e.knockbackTimer>0&&Math.hypot(e.knockbackVx,e.knockbackVy)>0);
      return {healed,frozen,pushed};})()`);
    check(support.healed&&support.frozen&&support.pushed,'Actual heal/freeze/knockback state',support);
    const collision=await page.eval(`(() => {const g=__ARCANE_GAME__;__qaFixture('horizontal');g.player.isInvulnerable=false;g.player.invulnerableTimer=0;
      const hp=g.player.hp,e=__qaTargets[0];e.x=g.player.x;e.y=g.player.y;g.updatePlaying(1/60);return {before:hp,after:g.player.hp};})()`);
    check(collision.after===collision.before-1,'Real enemy/player collision removes one HP',collision);
    await page.eval(`(() => {const g=__ARCANE_GAME__;__qaFixture('horizontal');g.player.hp=1;g.player.isInvulnerable=false;g.player.invulnerableTimer=0;
      __qaTargets[0].x=g.player.x;__qaTargets[0].y=g.player.y;g.updatePlaying(1/60);})()`);
    check(await page.eval(`__bench.state()==='GAMEOVER'&&!__ARCANE_GAME__.inputHandler.isEnabled&&document.getElementById('gameover-screen').classList.contains('active')`),'Lethal collision reaches visible game over');
    await click(page,'#btn-play-again',v.touch);
    check(await page.eval(`__bench.state()==='PLAYING'&&__ARCANE_GAME__.score===0&&__ARCANE_GAME__.player.hp===__ARCANE_GAME__.player.maxHp&&__ARCANE_GAME__.comboCount===0`),'Play again resets run');
    await page.eval('__ARCANE_GAME__.score=999;__ARCANE_GAME__.stateMachine.changeState("PAUSE")');
    await click(page,'#btn-restart',v.touch);
    check(await page.eval(`__bench.state()==='PLAYING'&&__ARCANE_GAME__.score===0&&__ARCANE_GAME__.comboCount===0`),'Pause restart resets run');
    // Restore the production WaveSystem.update through a reload, then use its boss-complete entry point.
    await b.load(page,page.qaUrl);
    const stageComplete=await page.eval(`(() => {const g=__ARCANE_GAME__;g.storyDirector.setEnabled(false);g.settings.set('highlight',false);
      g.waveSystem.setMode('STORY');g.stateMachine.changeState('PLAYING',{startLevel:1});g.cancelResumeCountdown();
      g.waveSystem.notifyBossDefeated();return {complete:g.waveSystem.isIntermission,upgradePending:g.upgradePending};})()`);
    check(stageComplete.complete,'Boss completion starts intermission',stageComplete);
    if(stageComplete.upgradePending) {
      await waitFor(page,`!!document.querySelector('#upgrade-screen.active .upgrade-option')`);
      await click(page,'#upgrade-screen.active .upgrade-option',v.touch);
    }
    await waitFor(page,'__ARCANE_GAME__.waveSystem.currentLevelIndex===2',8000);
    const transition=await page.eval(`({level:__ARCANE_GAME__.waveSystem.currentLevelIndex,state:__bench.state()})`);
    check(transition.level===2&&transition.state==='PLAYING','Boss completion advances story level',transition);
    await noErrors(page);return {multiplier,baseScore,support,collision,transition};
  });
}

async function rotationAndSafeArea(page, v) {
  await test(`${v.id}/rotation, interrupted input and safe area`,page,async()=>{
    await page.eval(`__ARCANE_GAME__.quitToMenu();__bench.play();__bench.park(2);__ARCANE_GAME__.score=678`);
    // The HUD/rune pad changes arena geometry. Let ResizeObserver and the queued
    // resize frame finish before capturing a stroke intended for the rotation.
    await settle(page);
    const ready=await page.eval(`(() => {const g=__ARCANE_GAME__,r=g.canvas.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,p=g.inputHandler._getCanvasPoint({clientX:x,clientY:y,timeStamp:0});return {x,y,zoom:g.arenaZoom,enabled:g.inputHandler.isEnabled,queued:!!g._resizeQueued,logical:{width:g.width,height:g.height},display:{width:r.width,height:r.height},centerError:{x:Math.abs(p.x-g.width/2),y:Math.abs(p.y-g.height/2)},hit:document.elementFromPoint(x,y)?.id};})()`);
    check(arenaInputReady(ready),'Arena ready before rotation stroke',ready);
    const p={x:ready.x,y:ready.y};
    await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',buttons:1,clickCount:1});
    check(await page.eval('__ARCANE_GAME__.inputHandler.isDrawing'),'Stroke started before resize');
    await viewport(page,{...v,width:v.height,height:v.width});
    const rotated=await page.eval(`({state:__bench.state(),score:__ARCANE_GAME__.score,drawing:__ARCANE_GAME__.inputHandler.isDrawing,points:__ARCANE_GAME__.inputHandler.currentPoints.length})`);
    // Chrome desktop metrics changes do not consistently emit the mobile orientation event.
    // Desktop window resizing must preserve the run and cancel input; phone rotation also pauses.
    check((v.touch?rotated.state==='PAUSE':['PLAYING','PAUSE'].includes(rotated.state))&&rotated.score===678&&!rotated.drawing&&rotated.points===0,'Rotation/resize cancels stroke and preserves run; touch rotation pauses',rotated);
    await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',buttons:0});
    if(rotated.state==='PLAYING') {await page.eval('__ARCANE_GAME__.canvas.focus()');await key(page,'p');}
    const issues=await page.eval(auditDialog('#pause-screen .glass-card'));check(!issues.length,'Rotated pause dialog fits',issues);
    const image=await screenshot(page,`${v.id}-rotated-pause`);
    await viewport(page,v);await page.eval(`__bench.play();__ARCANE_GAME__.tickResumeCountdown(10);for(const [k,v]of Object.entries({'--sat':'24px','--sab':'34px','--sal':'20px','--sar':'20px'}))document.documentElement.style.setProperty(k,v)`);await settle(page);
    const safe=await page.eval(`(() => {const a=__ARCANE_GAME__.canvas.getBoundingClientRect(),h=document.querySelector('.hud-dock').getBoundingClientRect();return {top:h.top,left:h.left,right:a.right,bottom:a.bottom};})()`);
    check(safe.top>=24&&safe.left>=20&&safe.right<=v.width-20+1&&safe.bottom<=v.height-34+1,'Simulated safe area protects arena and HUD',safe);
    await page.eval(`for(const k of ['--sat','--sab','--sal','--sar'])document.documentElement.style.removeProperty(k)`);await noErrors(page);return {rotated,safe,screenshot:image};
  });
}

async function performanceTests(v,url) {
  const page=await newPage(v,url);
  try {
    await test(`${v.id}/load and assets`,page,async()=>{
      const data=await page.eval(`({readyMs:__perf.gameReadyAt,firstFrameMs:__perf.firstFrameAt,paints:__perf.paints,resources:performance.getEntriesByType('resource').map(e=>({name:e.name,duration:e.duration,transferSize:e.transferSize})),fetches:__perf.net,brokenImages:[...document.images].filter(e=>e.complete&&e.naturalWidth===0).map(e=>e.src),spriteLoaded:__ARCANE_GAME__.player.spriteLoaded})`);
      report.loading.push({viewport:v.id,...data});check(data.readyMs>0&&data.readyMs<=GATES.loadReadyMs,'Initial game ready budget',data.readyMs);
      check(!data.brokenImages.length&&data.spriteLoaded,'Game image assets decoded',data.brokenImages);
      check(!data.fetches.some(r=>r.ok===false),'Failed fetch assets',data.fetches.filter(r=>r.ok===false));return {readyMs:data.readyMs};
    });
    for(const count of [10,30])await test(`${v.id}/performance ${count} enemies`,page,async()=>{
      await page.eval(`__ARCANE_GAME__.quitToMenu();__ARCANE_GAME__.settings.set('highlight',false);__bench.play();__bench.setTier('high');__bench.park(${count});`);
      if(count===30)await page.eval('__bench.particles(14,28)');
      const metrics=await b.sample(page,seconds,{warmup:1});await page.eval('__bench.stopTimers()');
      report.performance.push({viewport:v.id,enemies:count,...metrics});
      check(metrics.frames>=seconds*10,'Frame sampler produced enough data',metrics.frames);
      check(metrics.frameMs.p95<=GATES.frameP95Ms&&metrics.pctOver50ms<=GATES.framesOver50Pct,'Frame budget',metrics.frameMs);
      check(metrics.enemiesAfter>=count,'Heavy scenario remains populated',metrics.enemiesAfter);
      await noErrors(page);return metrics;
    });
  }finally{await page.close();}
}

async function memoryTest(v,url) {
  const page=await newPage(v,url);
  try {await test(`${v.id}/retained memory over ${cycles} gameplay cycles`,page,async()=>{
    const points=[];
    for(let i=0;i<cycles+3;i++) {
      await page.eval(`__ARCANE_GAME__.settings.set('highlight',false);__bench.play();__bench.park(30);__bench.particles(14,28)`);await sleep(300);
      await page.eval(`__bench.stopTimers();__bench.pause();__ARCANE_GAME__.startPractice();__ARCANE_GAME__.quitToMenu()`);await settle(page);
      await page.send('HeapProfiler.collectGarbage');const m=await b.perfMetrics(page);
      points.push({cycle:i-2,heapBytes:m.JSHeapUsedSize,nodes:m.Nodes,listeners:m.JSEventListeners});
    }
    const samples=points.slice(3),first=samples[0],last=samples.at(-1);
    const growth={heapBytes:last.heapBytes-first.heapBytes,nodes:last.nodes-first.nodes,listeners:last.listeners-first.listeners};
    const row={viewport:v.id,warmupCycles:3,samples,growth};report.memory.push(row);
    check(samples.every(p=>p.heapBytes>0&&p.nodes>0&&p.listeners>0),'Memory instrumentation available');
    check(growth.heapBytes<=GATES.heapGrowthBytes&&growth.nodes<=GATES.nodeGrowth&&growth.listeners<=GATES.listenerGrowth,'Retained memory/DOM/listener budget',growth);
    await noErrors(page);return row;
  });}finally{await page.close();}
}

async function standalone() {
  const v=VIEWPORTS[0],page=await b.newPage('mobile-small');
  try{await test('standalone/offline gameplay and worker',page,async()=>{
    const requests=[];page.on('Network.requestWillBeSent',e=>requests.push(e.request.url));
    await page.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await b.load(page,pathToFileURL(standaloneFile).href);
    await page.eval(`__ARCANE_GAME__.settings.set('highlight',false);__bench.play();__ARCANE_GAME__.settings.set('altInput',true)`);await settle(page);
    await click(page,'#rune-pad button',true);
    const state=await page.eval(`({running:__ARCANE_GAME__.isRunning,worker:!!__ARCANE_GAME__.inputHandler.recognition.worker,casts:__ARCANE_GAME__.metrics.spellsCast,errors:__perf.errors})`);
    check(state.running&&state.worker&&state.casts>0&&!state.errors.length,'Standalone game, worker and input',state);
    check(requests.every(u=>u.startsWith('file:')||u.startsWith('blob:')||u.startsWith('data:')),'No remote requests offline',requests);
    return {...state,requests,screenshot:await screenshot(page,'standalone-offline')};
  });}finally{await page.close();}
}

async function sustainedMemory(url) {
  const v=ALL_VIEWPORTS[8],page=await newPage(v,url);
  try {await test(`desktop/sustained ${soakSeconds}s casting with recorder enabled`,page,async()=>{
    await page.eval(`__ARCANE_GAME__.settings.set('highlight',true);__bench.play();__bench.park(12);__bench.keepFilled(12);__bench.autoCast(4);__bench.particles(6,24)`);
    await sleep(6000); // JIT, sprite caches and music decode settle before retained-heap sampling.
    const samples=[],start=Date.now();
    do {
      await page.send('HeapProfiler.collectGarbage');const m=await b.perfMetrics(page);
      samples.push({seconds:(Date.now()-start)/1000,heapBytes:m.JSHeapUsedSize,nodes:m.Nodes,listeners:m.JSEventListeners});
      if(Date.now()-start>=soakSeconds*1000)break;
      await sleep(Math.min(5000,soakSeconds*1000-(Date.now()-start)));
    } while(true);
    const first=samples[0],last=samples.at(-1),growth={heapBytes:last.heapBytes-first.heapBytes,nodes:last.nodes-first.nodes,listeners:last.listeners-first.listeners};
    const activity=await page.eval(`({casts:__ARCANE_GAME__.metrics.spellsCast,kills:__ARCANE_GAME__.metrics.enemiesDefeated,recorderEnabled:__ARCANE_GAME__.settings.get('highlight')})`);
    await page.eval('__bench.stopTimers()');
    const row={scenario:'sustained-casting-recorder-on',viewport:v.id,seconds:soakSeconds,samples,growth,activity};report.memory.push(row);
    check(samples.length>=3&&samples.every(s=>s.heapBytes>0),'Sustained memory instrumentation available');
    check(activity.casts>=soakSeconds*2&&activity.recorderEnabled,'Sustained scenario stayed active',activity);
    check(growth.heapBytes<=GATES.heapGrowthBytes&&growth.nodes<=GATES.nodeGrowth&&growth.listeners<=GATES.listenerGrowth,'Sustained retention budget',growth);
    await noErrors(page);return row;
  });}finally{await page.eval('__bench.stopTimers()').catch(()=>{});await page.close();}
}

function xml(s){return String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));}
try {
  await b.start();report.environment=b.meta;
  report.bundleSha256=createHash('sha256').update(fs.readFileSync(path.join(root,'index.html'))).digest('hex');
  const url=await b.serveRoot(root),templates=await gestureTemplates();
  for(const v of VIEWPORTS) {
    const page=await newPage(v,url);page.qaUrl=url;
    try{await responsive(page,v);await accessibility(page,v);await gameplay(page,v,templates);await rotationAndSafeArea(page,v);await test(`${v.id}/all journey errors`,page,()=>noErrors(page));}finally{await page.close();}
  }
  const primaryIds=new Set(VIEWPORTS.map(v=>v.id));
  for(const original of VIEWPORTS) {
    const v={...original,id:`${original.height}x${original.width}`,width:original.height,height:original.width};
    if(primaryIds.has(v.id))continue;
    const page=await newPage(v,url);
    try{await responsive(page,v);}finally{await page.close();}
  }
  if(!journeysOnly) {
    // Performance runs are sequential and separated from input tests and screenshot capture.
    for(const v of VIEWPORTS)await performanceTests(v,url);
    for(const v of [...new Set([VIEWPORTS[0],VIEWPORTS.find(v=>v.width>=1280)].filter(Boolean))])await memoryTest(v,url);
    await sustainedMemory(url);
    await standalone();
  }
  const baseline=option('baseline',null);
  if(baseline)await test('performance/baseline comparison',null,async()=>{
    const before=JSON.parse(fs.readFileSync(baseline,'utf8'));
    const comparable=r=>({chrome:r.environment.chrome,os:r.environment.os,cpu:r.environment.cpu,gpu:r.environment.gpu,sampling:r.sampling,gates:r.gates});
    check(before.ok&&JSON.stringify(comparable(before))===JSON.stringify(comparable(report)),'Baseline must be green with identical browser, host, GPU, sampling and budgets');
    const comparisons=report.performance.map(now=>{
      const old=before.performance.find(p=>p.viewport===now.viewport&&p.enemies===now.enemies);
      check(!!old,'Missing baseline scenario',now.viewport+'/'+now.enemies);
      return {viewport:now.viewport,enemies:now.enemies,before:old.frameMs.p95,after:now.frameMs.p95,pass:now.frameMs.p95<=old.frameMs.p95*GATES.baselineRegressionRatio};
    });
    check(comparisons.length===VIEWPORTS.length*2,'Complete performance comparison');
    check(comparisons.every(c=>c.pass),'P95 regression exceeds 25%',comparisons.filter(c=>!c.pass));
    report.baselineComparison=comparisons;return comparisons;
  });
} catch(error) {
  report.tests.push({name:'browser infrastructure',status:'failed',error:error.stack||String(error),durationMs:0});
  console.error(error);
} finally {
  await b.stop();
  report.summary={passed:report.tests.filter(t=>t.status==='passed').length,failed:report.tests.filter(t=>t.status==='failed').length,manualReviewRequired:true};
  report.ok=report.summary.failed===0&&report.tests.length>0;
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(out,'failures.json'),JSON.stringify(report.tests.filter(t=>t.status==='failed'),null,2)+'\n');
  fs.writeFileSync(path.join(out,'junit.xml'),`<?xml version="1.0"?><testsuite name="Arcane Paws browser regression" tests="${report.tests.length}" failures="${report.summary.failed}">${report.tests.map(t=>`<testcase name="${xml(t.name)}" time="${(t.durationMs||0)/1000}">${t.status==='failed'?`<failure message="${xml(t.error)}"/>`:''}</testcase>`).join('')}</testsuite>\n`);
}
console.log(JSON.stringify(report.summary));
process.exitCode=report.ok?0:1;
