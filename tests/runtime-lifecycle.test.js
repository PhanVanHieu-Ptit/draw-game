import assert from 'node:assert/strict';
import { Game } from '../src/core/Game.js';
import { InputHandler } from '../src/systems/InputHandler.js';
import { GAME_STATES } from '../src/core/Constants.js';
import { StateMachine } from '../src/core/StateMachine.js';
import { Enemy } from '../src/entities/Enemy.js';
import { PracticeSession } from '../src/systems/PracticeSession.js';
import { chooseGameplayLayout } from '../src/ui/GameplayLayout.js';

let checks = 0;
function check(name, fn) { fn(); checks++; console.log(`  ✅ PASS: ${name}`); }
const saved = Object.fromEntries(['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
let seq = 0;
const requests = new Map();
globalThis.requestAnimationFrame = fn => { requests.set(++seq, fn); return seq; };
globalThis.cancelAnimationFrame = id => requests.delete(id);
globalThis.document = { hidden: false };
globalThis.window = { innerWidth: 800, innerHeight: 600 };
function arena() {
  const g = Object.create(Game.prototype);
  Object.assign(g, { isRunning: false, _rafId: 0, lastTime: 0, updates: 0, renders: 0,
    update() { this.updates++; }, render() { this.renders++; },
    quality: { sampleFrame() {}, resetSampling() {} }
  });
  g.stateMachine = new StateMachine(g);
  for (const state of g.stateMachine.states.values()) { state.enter = () => {}; state.exit = () => {}; }
  g._boundLoop = t => g.loop(t);
  return g;
}
function frame(g, t) { const cb = requests.get(g._rafId); requests.delete(g._rafId); cb(t); }
try {
  check('HUD follows both safe dimensions and content budget regardless of input device', () => {
    assert.equal(chooseGameplayLayout(382, 844).layout, 'compact');
    assert.equal(chooseGameplayLayout(760, 1024).layout, 'comfortable');
    assert.equal(chooseGameplayLayout(1016, 768).layout, 'roomy');
    assert.equal(chooseGameplayLayout(1440, 480).layout, 'compact');
    assert.equal(chooseGameplayLayout(760, 1024, 800).layout, 'compact');
    assert.equal(chooseGameplayLayout(1440, 900, 800, true).layout, 'compact');
    assert.equal(chooseGameplayLayout(560, 320).sideRunes, true);
    assert.equal(chooseGameplayLayout(480, 262).sideRunes, true);
    assert.equal(chooseGameplayLayout(560, 240).sideRunes, false);
    assert.equal(chooseGameplayLayout(382, 844).sideRunes, false);
  });
  check('destroy cancels queued resize/orientation work and removes browser listeners', () => {
    const oldWindow = globalThis.window, oldDocument = globalThis.document;
    const oldSet = globalThis.setTimeout, oldClear = globalThis.clearTimeout;
    const timers = new Map(); let timerId = 0, resized = 0, layoutDestroyed = 0;
    function target() {
      const listeners = new Map();
      return { listeners,
        addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
        removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
        dispatch(type) { for (const fn of listeners.get(type) || []) fn(); }
      };
    }
    try {
      globalThis.window = target(); globalThis.document = target();
      globalThis.setTimeout = fn => { timers.set(++timerId, fn); return timerId; };
      globalThis.clearTimeout = id => timers.delete(id);
      requests.clear();
      const g = arena(); g.resize = () => resized++;
      g.gameplayLayout = { destroy() { layoutDestroyed++; } };
      g._bindResize(); window.dispatch('resize'); window.dispatch('orientationchange');
      assert.ok(requests.size && timers.size, 'reproduction must queue both kinds of work');
      g.destroy(); g.destroy();
      for (const fn of [...requests.values(), ...timers.values()]) fn();
      assert.equal(resized, 0, 'no queued callback may resize a destroyed game');
      assert.equal(layoutDestroyed, 1, 'layout observers and their queued frame are disposed once');
      assert.equal(requests.size, 0); assert.equal(timers.size, 0);
      assert.ok([...window.listeners.values(), ...document.listeners.values()].every(set => set.size === 0));
    } finally {
      globalThis.window = oldWindow; globalThis.document = oldDocument;
      globalThis.setTimeout = oldSet; globalThis.clearTimeout = oldClear; requests.clear();
    }
  });
  check('starting twice creates one frame chain and preserves an active run', () => {
    requests.clear(); const g = arena(); g.start(); g.stateMachine.changeState(GAME_STATES.PLAYING); const id = g._rafId; g.start();
    assert.equal(g._rafId, id); assert.equal(requests.size, 1); assert.equal(g.stateMachine.getCurrentStateName(), GAME_STATES.PLAYING);
  });
  check('a paused arena is painted once and repaints after invalidation', () => {
    requests.clear(); const g = arena(); g.start(); g.stateMachine.changeState(GAME_STATES.PAUSE);
    frame(g, 100); assert.equal(g.renders, 1); assert.equal(requests.size, 0, 'pause parks the rAF chain');
    g._invalidateFrame(); frame(g, 148); assert.equal(g.renders, 2); assert.equal(requests.size, 0);
    g.stateMachine.changeState(GAME_STATES.PLAYING); frame(g, 164); frame(g, 181); assert.equal(g.renders, 4);
  });
  check('hiding cancels work; repeated visible notifications resume one loop with manual pause intact', () => {
    requests.clear(); const g = arena(); g.start(); g.stateMachine.changeState(GAME_STATES.PLAYING);
    document.hidden = true; g._onVisibilityChange(); assert.equal(requests.size, 0); assert.equal(g._rafId, 0);
    assert.equal(g.stateMachine.getCurrentStateName(), GAME_STATES.PAUSE);
    document.hidden = false; g._onVisibilityChange(); g._onVisibilityChange(); assert.equal(requests.size, 1);
    frame(g, g.lastTime + 16); assert.equal(g.renders, 1); assert.equal(g.stateMachine.getCurrentStateName(), GAME_STATES.PAUSE);
  });
  check('a frame already queued at hide time does not update or schedule another', () => {
    requests.clear(); const g = arena(); g.start(); document.hidden = true; frame(g, 100);
    assert.equal(g.renders, 0); assert.equal(g.updates, 0); assert.equal(requests.size, 0); document.hidden = false;
  });
  check('changing render density preserves a stroke; changing logical arena size cancels it', () => {
    let cancelled = 0; let cap = 2;
    const g = Object.create(Game.prototype);
    const parent = { clientWidth: 800, clientHeight: 600 };
    Object.assign(g, { width: 800, height: 600, lightScale: 0.5, _sizeKey: '800x600@2/0.5',
      canvas: { parentElement: parent, style: {} }, player: { resize() {} }, enemies: [],
      quality: { getDprCap: () => cap }, inputHandler: { cancelStroke() { cancelled++; } }
    });
    window.devicePixelRatio = 2;
    cap = 1; g.resize(); assert.equal(cancelled, 0);
    parent.clientWidth = 600; g.resize(); assert.equal(cancelled, 1);
  });
  check('interrupting a captured stroke releases it without recognizing or leaking points into the next stroke', () => {
    const listeners = new Map(); let capture = null; let casts = 0; let stopped = 0;
    const canvas = {
      addEventListener: (name, fn) => listeners.set(name, fn),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      setPointerCapture: id => { capture = id; }, hasPointerCapture: id => capture === id,
      releasePointerCapture: () => { capture = null; }
    };
    const input = new InputHandler(canvas, { recognize: () => { casts++; return {}; } }, null, null, { stopDraw: () => stopped++ });
    input.setEnabled(true);
    const ev = (type, x, id = 1) => ({ type, pointerId: id, button: 0, clientX: x, clientY: 100, timeStamp: x });
    listeners.get('pointerdown')(ev('pointerdown', 100)); listeners.get('pointermove')(ev('pointermove', 200));
    input.setEnabled(false);
    assert.equal(capture, null); assert.equal(input.activePointerId, null); assert.equal(input.currentPoints.length, 0); assert.equal(casts, 0); assert.equal(stopped, 1);
    input.setEnabled(true); listeners.get('pointerdown')(ev('pointerdown', 300, 2));
    listeners.get('lostpointercapture')(ev('lostpointercapture', 200, 1));
    assert.equal(input.isDrawing, true); assert.equal(input.currentPoints[0].x, 300);
    listeners.get('pointerup')(ev('pointerup', 400, 2)); assert.equal(casts, 1);
  });
  check('offset arena maps client points to logical pixels independently of backing density', () => {
    let rect = { left: 160, top: 116, width: 800, height: 400 };
    let dims = { width: 800, height: 400 };
    const input = new InputHandler({ addEventListener() {}, getBoundingClientRect: () => rect }, {}, null, null, null, () => dims);
    assert.deepEqual(input._getCanvasPoint({ clientX: 560, clientY: 316, timeStamp: 1 }), { x: 400, y: 200, timestamp: 1 });
    rect = { left: 10, top: 148, width: 300, height: 200 };
    dims = { width: 600, height: 400 };
    assert.deepEqual(input._getCanvasPoint({ clientX: 160, clientY: 248, timeStamp: 2 }), { x: 300, y: 200, timestamp: 2 });
  });
  check('container resizing preserves entity positions and does not mistake HUD changes for rotation', () => {
    let cancelled = 0, paused = 0;
    const g = Object.create(Game.prototype);
    const parent = { clientWidth: 300, clientHeight: 230 };
    window.innerWidth = 320; window.innerHeight = 568;
    const enemy = { x: 150, y: 160, radius: 24, updateCanvasDimensions(w, h) { this.canvasWidth = w; this.canvasHeight = h; } };
    Object.assign(g, { width: 300, height: 320, lightScale: 0.5, _wasPortrait: true,
      canvas: { parentElement: parent, style: {}, getBoundingClientRect: () => ({ left: 10, top: 148 }) },
      player: { resize() {} }, enemies: [enemy], projectiles: [{ x: 30, y: 80, history: [{ x: 20, y: 40 }] }],
      inputHandler: { cancelStroke() { cancelled++; } }, _pauseIfPlaying() { paused++; }, quality: { getDprCap: () => 2 }
    });
    g.resize();
    assert.equal(cancelled, 1); assert.equal(paused, 0); assert.equal(enemy.radius, 24);
    assert.ok(Math.abs(enemy.y / g.height - 0.5) < 0.001);
    assert.ok(Math.abs(g.projectiles[0].y / g.height - 0.25) < 0.001);
    assert.equal(enemy.canvasHeight, g.height);
    g.canvas.getBoundingClientRect = () => ({ left: 20, top: 148 }); g.resize();
    assert.equal(cancelled, 2, 'moving the arena invalidates a captured mapping even at the same size');
  });
  check('practice guide and final boss fit a short landscape arena', () => {
    const practice = Object.create(PracticeSession.prototype);
    practice.game = { width: 640, height: 170 };
    const layout = practice.getLayout();
    assert.ok(layout.cy - layout.size / 2 >= 0 && layout.cy + layout.size / 2 <= 170);
    const boss = new Enemy({ type: 'BOSS_MASTER', canvasWidth: 640, canvasHeight: 170 });
    assert.ok(boss.bossHeight <= 170 * 0.88 + 0.01);
    assert.ok(Math.abs(boss.bossHeight / boss.radius - 3.1) < 0.001);
  });
  check('phone rotation pauses once per flip and preserves progress and entity coordinates on a round trip', () => {
    let pauses = 0, cancelled = 0;
    window.ontouchstart = null;
    window.innerWidth = 390; window.innerHeight = 844;
    const parent = { clientWidth: 368, clientHeight: 400 };
    const enemy = { x: 92, y: 100, radius: 24 };
    const projectile = { x: 184, y: 200, history: [{ x: 46, y: 50 }] };
    const g = Object.create(Game.prototype);
    Object.assign(g, { width: 368 / 0.72, height: 400 / 0.72, lightScale: 0.5, _wasPortrait: true, score: 1200,
      canvas: { parentElement: parent, style: {} }, player: { hp: 3, resize() {} },
      enemies: [enemy], projectiles: [projectile], inputHandler: { cancelStroke() { cancelled++; } },
      _pauseIfPlaying() { pauses++; }, quality: { getDprCap: () => 1 }
    });
    window.innerWidth = 844; window.innerHeight = 390;
    parent.clientWidth = 818; parent.clientHeight = 220;
    g.resize(); g.resize();
    assert.equal(pauses, 1); assert.equal(cancelled, 1);
    window.innerWidth = 390; window.innerHeight = 844;
    parent.clientWidth = 368; parent.clientHeight = 400; g.resize();
    assert.equal(pauses, 2); assert.equal(cancelled, 2);
    assert.equal(g.score, 1200); assert.equal(g.player.hp, 3);
    assert.ok(Math.abs(enemy.x - 92) < 0.001 && Math.abs(enemy.y - 100) < 0.001);
    assert.equal(enemy.radius, 24);
    assert.ok(Math.abs(projectile.history[0].x - 46) < 0.001 && Math.abs(projectile.history[0].y - 50) < 0.001);
  });
} finally {
  for (const [key, desc] of Object.entries(saved)) { if (desc) Object.defineProperty(globalThis, key, desc); else delete globalThis[key]; }
}
console.log(`\nRuntime Lifecycle Tests: ${checks} Passed, 0 Failed`);
