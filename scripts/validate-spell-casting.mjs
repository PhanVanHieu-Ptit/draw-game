#!/usr/bin/env node
// Reproducible interactive scenarios in Chrome. CDP input is not a human or physical-device playtest.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { Bench, drawStroke } from './perf-bench.mjs';
import { shapes, interpolate } from '../tests/fixtures/gestures.js';

const args = process.argv.slice(2);
const option = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const out = option('out', 'docs/spell-casting');
fs.mkdirSync(out, { recursive: true });
const bench = new Bench({});
const report = { environment: 'Headless Chrome; CDP mouse/touch; event timestamp to ink draw submission, excludes display scanout',
  profiles: [], checks: [], limitations: ['No human participants, listening test, physical touch display or vibration evaluation.'] };
const check = (name, pass) => { report.checks.push({ name, pass: !!pass }); assert(pass, name); };
const distribution = samples => {
  const a = samples.filter(Number.isFinite).sort((x, y) => x - y);
  const at = p => a[Math.min(a.length - 1, Math.ceil(a.length * p) - 1)] ?? null;
  return { samples: a.length, p50: at(.5), p95: at(.95), max: at(1) };
};
async function until(page, expression) {
  await page.eval(`new Promise((resolve,reject)=>{const end=performance.now()+4000;function poll(){if(${expression})resolve();else if(performance.now()>end)reject(new Error('Timed out: '+${JSON.stringify(expression)}));else setTimeout(poll,5)}poll()})`);
}
try {
  await bench.start(); report.chrome = bench.meta;
  const url = await bench.serveRoot(option('root', 'dist'));
  for (const profile of ['desktop', 'mobile']) {
    const page = await bench.newPage(profile);
    try {
      await bench.load(page, url);
      await page.eval(`(async()=>{
        const g=__ARCANE_GAME__;__bench.play();g.cancelResumeCountdown();
        g.settings.set('highlight',false);g.settings.set('storyLines',false);
        await g.inputHandler.recognition.ready;
        window.__casting={events:[],latency:[],latest:[],handler:[],results:[],verdicts:[]};
        for(const type of ['pointerdown','pointermove'])g.canvas.addEventListener(type,e=>{
          if(g.inputHandler.isDrawing)__casting.events.push({stamp:e.timeStamp,received:performance.now()});
        });
        const render=g.inputHandler.render.bind(g.inputHandler);
        g.inputHandler.render=ctx=>{
          const ink=g.inputHandler.isDrawing&&g.inputHandler.currentPoints.length>0;
          render(ctx);
          if(ink&&__casting.events.length){const now=performance.now();
            __casting.latency.push(now-__casting.events[0].stamp);__casting.latest.push(now-__casting.events.at(-1).stamp);
            __casting.handler.push(now-__casting.events[0].received);}
          __casting.events.length=0;
        };
        const recognized=g.onGestureRecognized.bind(g);
        g.onGestureRecognized=(r,p)=>{__casting.results.push(r.gesture);recognized(r,p);
          __casting.verdicts.push(g.inputHandler.fadingStrokes.at(-1)?.state);};
      })()`);
      for (const frameRate of [60, 30]) {
        await page.eval(`__ARCANE_GAME__.settings.set('frameRate',${frameRate});__casting.latency=[];__casting.latest=[];__casting.handler=[]`);
        const points = (shape, box) => {
          const size = Math.min(box.width, box.height) * .3;
          return interpolate(shape, shape.length > 20 ? 1 : 4).map(p => ({ x: box.x + box.width * .15 + p.x * size / 100, y: box.y + box.height * .2 + p.y * size / 100 }));
        };
        const draw = async (shape, expected) => {
          await page.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
          const box = await page.eval(`(()=>{const r=__ARCANE_GAME__.canvas.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
          const n = await page.eval('__casting.results.length');
          await drawStroke(page, points(shape, box), { touch: profile === 'mobile', intervalMs: 8 });
          try { await until(page, `__casting.results.length>${n}`); }
          catch (error) {
            report.inputFailure = await page.eval(`(()=>{const g=__ARCANE_GAME__;return {state:g.stateMachine.getCurrentStateName(),enabled:g.inputHandler.isEnabled,
              drawing:g.inputHandler.isDrawing,points:g.inputHandler.currentPoints.length,results:__casting.results,errors:__perf.errors}})()`);
            throw error;
          }
          assert.equal(await page.eval('__casting.results.at(-1)'), expected);
          assert.equal(await page.eval('__casting.verdicts.at(-1)'), expected ? 'valid' : 'invalid');
        };
        // A real two-stroke enemy queue: success, next required rune, completion, then immediate retry.
        await page.eval(`(()=>{const g=__ARCANE_GAME__;for(const e of g.enemies)g.enemyPool.release(e);g.enemies=[];
          __bench.park(1);const e=g.enemies[0];e.x=g.width*.8;e.y=g.height*.65;e.symbolQueue=['horizontal','vertical'];
          window.__castingTarget=e;g.uiManager.clearGameplayNotice();})()`);
        await draw(shapes.horizontal, 'horizontal');
        await until(page, `__castingTarget.symbolQueue[0]==='vertical'`);
        check(`${profile}/${frameRate}: enemy hit exposes next rune`, await page.eval(`__castingTarget.hitTimer>0&&__castingTarget.symbolQueue.length===1`));
        await draw(shapes.vertical, 'vertical');
        await until(page, `__castingTarget.isDead`);
        check(`${profile}/${frameRate}: sequence completion cue`, await page.eval(`__ARCANE_GAME__.spellFeedback.cues.some(c=>c.kind==='complete')`));
        await draw([{ x: 0, y: 0 }, { x: 100, y: 100 }], null);
        await draw(shapes.horizontal, 'horizontal');
        check(`${profile}/${frameRate}: invalid then immediate valid input`, await page.eval(`!__ARCANE_GAME__.inputHandler.isDrawing&&__ARCANE_GAME__.inputHandler.isEnabled`));
        for (const gesture of ['heart', 'circle', 'spiral']) {
          await page.eval(`(()=>{const g=__ARCANE_GAME__;for(const e of g.enemies)g.enemyPool.release(e);g.enemies=[];
            const e=g.enemyPool.acquire();e.init({type:'REGULAR',x:g.width*.8,y:g.height*.65,
              canvasWidth:g.width,canvasHeight:g.height,targetPlayerPos:g.player,symbolQueue:[${JSON.stringify(gesture)}]});
            e.speed=0;g.enemies.push(e);g.player.hp=Math.max(1,g.player.maxHp-1);g.spellFeedback.clear();})()`);
          await draw(shapes[gesture], gesture);
          const kind = { heart: 'heal', circle: 'freeze', spiral: 'gale' }[gesture];
          check(`${profile}/${frameRate}: drawn ${gesture} has its own effect`, await page.eval(`__ARCANE_GAME__.spellFeedback.cues.some(c=>c.kind===${JSON.stringify(kind)})`));
        }
        report.profiles.push({ profile, frameRate,
          oldestEventToInkMs: distribution(await page.eval('__casting.latency')),
          latestEventToInkMs: distribution(await page.eval('__casting.latest')),
          handlerToInkMs: distribution(await page.eval('__casting.handler')) });
      }
      check(`${profile}: combo tier escalation and support cues`, await page.eval(`(()=>{
        const g=__ARCANE_GAME__;g.spellFeedback.clear();
        for(const count of [1,3,6,10])g._onCombatEvent({type:'combo:advanced',count});
        const tier=g.spellFeedback.cues.find(c=>c.kind==='combo')?.tier;
        g._onCombatEvent({type:'player:healed',amount:1});g.triggerFreezeAll();g.triggerPushbackAll();
        return tier===4&&['heal','freeze','gale'].every(k=>g.spellFeedback.cues.some(c=>c.kind===k));
      })()`));
      // Capture a dense live arena with support, combo and ink, then the reduced-effects variant.
      await page.eval(`(()=>{const g=__ARCANE_GAME__;__bench.park(12);g.comboCount=10;g.comboTimer=4;
        g.spellFeedback.add('complete',g.player.x+70,g.player.y);g.render()})()`);
      let shot = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(`${out}/${profile}-full.png`, Buffer.from(shot.data, 'base64'));
      check(`${profile}: settings apply without losing input or essential verdict`, await page.eval(`(()=>{
        const g=__ARCANE_GAME__;g.settings.set('reducedEffects',true);g.settings.set('haptics',false);
        g.settings.set('screenShake',false);g.settings.set('sfxVolume',25);g.triggerShake(20,.5);
        return g.inputHandler.reducedEffects&&g.spellFeedback.reduced&&!g.hapticSystem.enabled&&
          g.particleSystem.screenShake.timer===0&&g.audioSystem.sfxVolume===.25&&g.inputHandler.isEnabled;
      })()`));
      await page.eval(`(()=>{const g=__ARCANE_GAME__;g._onCombatEvent({type:'support:freeze'});g.render()})()`);
      shot = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(`${out}/${profile}-reduced.png`, Buffer.from(shot.data, 'base64'));
      check(`${profile}: no runtime errors`, (await page.eval('__perf.errors')).length === 0);
      console.log(profile, report.profiles.filter(p => p.profile === profile));
    } finally { await page.close(); }
  }
} catch (error) {
  report.error = error.stack; process.exitCode = 1; console.error(error);
} finally {
  await bench.stop();
  fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2) + '\n');
}
