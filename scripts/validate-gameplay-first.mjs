#!/usr/bin/env node
// Real Chrome interaction checks for the short play path, contextual HUD and optional reference.
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const out = path.resolve('test-results/gameplay-first');
fs.mkdirSync(`${out}/screenshots`, { recursive: true });
const b = new Bench({});
const checks = [];
const check = (name, pass) => { checks.push({ name, pass: !!pass }); if (!pass) console.error(`FAIL: ${name}`); };
const settle = p => p.eval('new Promise(r => {let n=8;const next=()=>--n?requestAnimationFrame(next):r();requestAnimationFrame(next)})');
async function click(p, selector) {
  const point = await p.eval(`(() => {
    const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing control');
    e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();
    if(!r.width||!r.height)throw Error('Hidden control: '+${JSON.stringify(selector)});
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
  await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
  await settle(p);
}
async function capture(p, name) {
  await settle(p);
  const { data } = await p.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${out}/screenshots/${name}.png`, Buffer.from(data, 'base64'));
}
const clearRails = `(() => {
  const a=document.getElementById('game-arena').getBoundingClientRect();
  const r=document.getElementById('game-notices').getBoundingClientRect();
  const f=document.querySelector('.hud-bottom-bar').getBoundingClientRect();
  return r.bottom<=a.top+1&&f.top>=a.bottom-1&&document.documentElement.scrollWidth<=innerWidth;
})()`;
let page;
try {
  await b.start();
  const url = await b.serveRoot(path.resolve('dist'));
  page = await b.newPage('desktop');
  await b.load(page, url);
  // The shared performance harness skips onboarding; this workflow explicitly exercises a new player.
  await page.eval(`localStorage.removeItem('arcane_paws_tutorial_completed_v1');__ARCANE_GAME__.progress.data.tutorial={version:1,status:'new',step:0,profiles:{}}`);
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await settle(page);
  check('menu starts with optional content collapsed', await page.eval(`['.menu-run-options','.menu-explore-panel','.menu-rune-reference'].every(s=>!document.querySelector(s).open)`));
  check('play action is visible without scrolling on mobile', await page.eval(`(() => {const r=document.getElementById('btn-start-story').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})()`));
  await capture(page, 'mobile-menu');
  await click(page, '#btn-start-story');
  check('one tap enters Story gameplay without cutscenes', await page.eval(`__ARCANE_GAME__.stateMachine.getCurrentStateName()==='PLAYING'&&__ARCANE_GAME__.waveSystem.gameMode==='STORY'`));
  check('starting does not mark an unseen tutorial complete', await page.eval(`localStorage.getItem('arcane_paws_tutorial_completed_v1')!=='true'`));
  await page.eval('new Promise(r=>setTimeout(r,1850))');
  check('first play teaches a single stroke without a popup', await page.eval(`__ARCANE_GAME__.isTutorialActive&&__ARCANE_GAME__.tutorialStep===1&&!document.getElementById('tutorial-overlay').classList.contains('show')&&document.getElementById('drawing-coach').dataset.visible==='true'`));
  check('onboarding stays outside the drawing arena', await page.eval(clearRails));
  await capture(page, 'mobile-onboarding');
  await click(page, '#btn-pause');
  check('pause shows three primary actions and collapses options', await page.eval(`__ARCANE_GAME__.stateMachine.getCurrentStateName()==='PAUSE'&&!document.querySelector('.pause-options').open&&['btn-resume','btn-restart','btn-pause-menu'].every(id=>document.getElementById(id).getClientRects().length)`));
  await capture(page, 'mobile-pause');
  await click(page, '.pause-options > summary');
  await click(page, '#btn-tutorial');
  check('manual reference freezes the world and traps focus', await page.eval(`__ARCANE_GAME__.stateMachine.getCurrentStateName()==='PAUSE'&&document.getElementById('tutorial-overlay').classList.contains('show')&&document.getElementById('pause-screen').inert&&document.activeElement.closest('#tutorial-overlay')!==null`));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  check('Escape closes only the reference and preserves learning', await page.eval(`__ARCANE_GAME__.stateMachine.getCurrentStateName()==='PAUSE'&&!document.getElementById('tutorial-overlay').classList.contains('show')&&!document.getElementById('pause-screen').inert&&__ARCANE_GAME__.tutorialStep===1`));
  await click(page, '#btn-resume');
  check('resume gives the player time to prepare', await page.eval(`__ARCANE_GAME__.resumeCountdown>0&&!__ARCANE_GAME__.inputHandler.isEnabled`));
  await page.eval(`__ARCANE_GAME__.cancelResumeCountdown();__ARCANE_GAME__.inputHandler.setEnabled(true)`);
  await click(page, '#btn-skip-coach');
  check('skip is saved separately from completion', await page.eval(`!__ARCANE_GAME__.isTutorialActive&&__ARCANE_GAME__.progress.data.tutorial.status==='skipped'&&localStorage.getItem('arcane_paws_tutorial_completed_v1')!=='true'`));

  // Stop the simulation and arrange a reproducible combat presentation without changing its rules.
  await page.eval(`(() => {const g=__ARCANE_GAME__;g.isRunning=false;cancelAnimationFrame(g._rafId);g.settings.set('storyLines',false);g.uiManager.clearGameplayNotice();g.uiManager.levelTransitionBanner.classList.remove('show');__bench.park(4);g.render();})()`);
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [1440, 900]]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await settle(page);
    await page.eval(`(() => {const g=__ARCANE_GAME__;if(g.stateMachine.getCurrentStateName()!=='PLAYING')g.stateMachine.changeState('PLAYING');g.cancelResumeCountdown();g.inputHandler.setEnabled(true);g.uiManager.renderGameplayFeedback();g.render();})()`);
    await settle(page);
    check(`${width}x${height}: HUD and feedback clear of enemies`, await page.eval(clearRails));
    check(`${width}x${height}: only pause remains in combat controls`, await page.eval(`document.querySelectorAll('#hud-playing .hud-right-panel button').length===1`));
    check(`${width}x${height}: secondary labels stay out of combat`, await page.eval(`[...document.querySelectorAll('#hud-playing .hud-timer,#hud-playing .wave-badge-row,#hud-playing .hud-diff-pill')].every(e=>!e.getClientRects().length)`));
    check(`${width}x${height}: empty combo does not compete with combat`, await page.eval(`!document.getElementById('combo-badge').getClientRects().length`));
    await capture(page, `play-${width}x${height}`);
  }

  await page.eval(`(() => {const g=__ARCANE_GAME__;g.player.hp=2;const e=g.enemyPool.acquire();e.init({type:'HEART',x:g.width*.8,y:g.height*.3,canvasWidth:g.width,canvasHeight:g.height,isHeartGhost:true,symbolQueue:['heart']});g.enemies.push(e);g.uiManager.renderGameplayFeedback();g.render();})()`);
  check('healing affordance appears only while useful', await page.eval(`document.getElementById('support-spells').dataset.visible==='true'&&document.querySelector('[data-spell="heart"]')!==null`));
  check('support hints reserve their own space', await page.eval(clearRails));
  await page.eval('__ARCANE_GAME__.player.hp=__ARCANE_GAME__.player.maxHp;__ARCANE_GAME__.uiManager.renderGameplayFeedback()');
  check('healing hint disappears at full health', await page.eval(`!document.querySelector('#support-spells [data-spell="heart"]')`));

  await page.eval(`__ARCANE_GAME__.stateMachine.changeState('GAMEOVER')`);
  await capture(page, 'game-over');
  check('game over puts retry ahead of optional sharing and stats', await page.eval(`!document.querySelector('.result-details').open&&document.getElementById('btn-play-again').getBoundingClientRect().top<document.querySelector('.result-details').getBoundingClientRect().top`));
  await click(page, '#btn-play-again');
  check('one tap retries the current mode', await page.eval(`__ARCANE_GAME__.stateMachine.getCurrentStateName()==='PLAYING'`));
  await page.eval(`__ARCANE_GAME__.quitToMenu()`);
  await click(page, '.menu-run-options > summary');
  await click(page, '[data-stage="3"]');
  await click(page, '#btn-start-story');
  check('custom stage selection still starts directly', await page.eval(`__ARCANE_GAME__.stateMachine.getCurrentStateName()==='PLAYING'&&__ARCANE_GAME__.waveSystem.currentLevelIndex===3`));
  check('no browser runtime errors', await page.eval('__perf.errors.length===0'));
} catch (error) {
  checks.push({ name: 'browser workflow', pass: false, error: error.stack });
  console.error(error);
} finally {
  if (page) await page.close();
  await b.stop();
}
fs.writeFileSync(`${out}/flow-results.json`, JSON.stringify({ checks, limitation: 'Chrome emulation, not physical device testing.' }, null, 2));
console.log(`${checks.filter(c => c.pass).length}/${checks.length} gameplay-first checks passed`);
if (checks.some(c => !c.pass)) process.exitCode = 1;
