import assert from 'node:assert/strict';
import { InputHandler } from '../src/systems/InputHandler.js';
import { GestureRecognition } from '../src/systems/GestureRecognition.js';
import { SettingsStore } from '../src/core/Settings.js';
import { ResourceScope } from '../src/core/ResourceScope.js';
import { Game } from '../src/core/Game.js';
import { VictoryState } from '../src/core/StateMachine.js';
import { Enemy } from '../src/entities/Enemy.js';
import { ParticleSystem } from '../src/systems/ParticleSystem.js';
import { BackgroundRenderer } from '../src/systems/BackgroundRenderer.js';
import * as Quality from '../src/systems/QualityManager.js';
import * as Startup from '../src/core/Startup.js';

let passed = 0, failed = 0;
async function check(name, fn) {
  timers.clear(); intervals.clear();
  try { await fn(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error.stack}`); }
}
const saved = Object.fromEntries(['window', 'document', 'Path2D', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']
  .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
const timers = new Map(), intervals = new Map(); let id = 0;
function target(extra = {}) {
  const listeners = new Map();
  return Object.assign({
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    fire(type, event) { for (const fn of listeners.get(type) || []) fn({ type, ...event }); },
    get listenerCount() { return [...listeners.values()].reduce((n, set) => n + set.size, 0); },
  }, extra);
}
globalThis.window = target({ innerWidth: 800, innerHeight: 600 });
globalThis.document = target({ hidden: false });
globalThis.setTimeout = fn => { timers.set(++id, fn); return id; };
globalThis.clearTimeout = key => timers.delete(key);
globalThis.setInterval = fn => { intervals.set(++id, fn); return id; };
globalThis.clearInterval = key => intervals.delete(key);
const stroke = Array.from({ length: 400 }, (_, i) => ({ x: i * 2, y: 100 + 80 * Math.sin(i / 25), timestamp: i }));
function ink() {
  const canvas = target({ style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) });
  let received;
  const input = new InputHandler(canvas, { recognize(points) { received = points; return {}; } }, null, () => {});
  input.setEnabled(true);
  const event = p => ({ pointerId: 1, button: 0, clientX: p.x, clientY: p.y, timeStamp: p.timestamp });
  canvas.fire('pointerdown', event(stroke[0]));
  for (const p of stroke.slice(1)) canvas.fire('pointermove', event(p));
  return { input, canvas, event, received: () => received };
}
try {
  await check('unchanged active and fading ink reuses geometry; new endpoint invalidates; raw samples stay exact', () => {
    const paths = [];
    globalThis.Path2D = class {
      constructor() { paths.push(this); this.commands = []; }
      moveTo(...args) { this.commands.push(['moveTo', ...args]); }
      lineTo(...args) { this.commands.push(['lineTo', ...args]); }
      quadraticCurveTo(...args) { this.commands.push(['quadraticCurveTo', ...args]); }
    };
    const drawn = [], ctx = { save() {}, restore() {}, stroke(path) { drawn.push(path); },
      beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, fillText() {} };
    const { input, canvas, event, received } = ink();
    const raw = structuredClone(input.currentPoints);
    input.render(ctx); const first = drawn.at(-1);
    assert.ok(first instanceof Path2D, 'cache actual path commands');
    assert.equal(paths.length, 1);
    for (let i = 0; i < 20; i++) input.render(ctx);
    assert.equal(paths.length, 1, 'stationary stylus must not rebuild');
    assert.deepEqual(input.currentPoints, raw);
    // Sub-sampling endpoint still changes the rendered tip.
    const end = { x: stroke.at(-1).x + 0.5, y: stroke.at(-1).y, timestamp: 401 };
    canvas.fire('pointermove', event(end)); input.render(ctx);
    assert.equal(paths.length, 2); assert.notEqual(drawn.at(-1), first);
    assert.deepEqual(drawn.at(-1).commands.at(-1), ['lineTo', end.x, end.y]);
    canvas.fire('pointerup', event(end));
    assert.deepEqual(received(), [...raw, end]);
    input.render(ctx); const fadingPath = drawn.at(-1), built = paths.length;
    input.update(0.05); input.render(ctx);
    assert.equal(paths.length, built); assert.equal(drawn.at(-1), fadingPath);
    input.clear(); assert.equal(input._activeInk, null); input.destroy();
  });
  await check('Path2D-free rendering retains exact corners and endpoints', () => {
    delete globalThis.Path2D;
    const { input } = ink(), commands = [];
    const ctx = new Proxy({}, { get: (_, key) => (...args) => commands.push([key, ...args]), set: () => true });
    input.render(ctx);
    assert.ok(commands.some(([key]) => key === 'stroke'));
    assert.ok(commands.some(([key, x, y]) => key === 'lineTo' && x === stroke.at(-1).x && y === stroke.at(-1).y));
    input.destroy();
  });
  await check('all fallback recognition jobs settle and release timers on destroy, including worker failure', async () => {
    for (const worker of [null, { postMessage() {}, terminate() {} }]) {
      let recognized = 0;
      const service = new GestureRecognition({ templates: [], recognize() { recognized++; return {}; } }, () => worker);
      await service.ready;
      const pending = service.recognize(stroke); await Promise.resolve();
      if (worker) service._failWorker();
      assert.ok(timers.size > 0);
      service.destroy();
      assert.equal(timers.size, 0, 'destroy must cancel fallback callbacks');
      assert.equal(await pending, null); assert.equal(recognized, 0);
    }
  });
  await check('published defaults retain store identity, listeners and explicit player choices without saving defaults', () => {
    let saves = 0;
    const storage = { getItem: () => JSON.stringify({ muted: true }), setItem() { saves++; } };
    const settings = new SettingsStore(storage); const changes = [];
    settings.set('quality', 'high');
    settings.set('compactHud', false); // explicit choice even though it equals the local default
    settings.onChange((...args) => changes.push(args));
    const previousSaves = saves;
    settings.applyDefaults({ quality: 'low', muted: false, reducedEffects: true, compactHud: true, assist: 999 });
    assert.equal(settings.get('quality'), 'high'); assert.equal(settings.get('muted'), true);
    assert.equal(settings.get('compactHud'), false); assert.equal(settings.get('reducedEffects'), true);
    assert.equal(settings.get('assist'), 0); assert.deepEqual(changes, [['reducedEffects', true]]);
    assert.equal(saves, previousSaves);
  });
  await check('startup owns live-ops refresh; destroy removes interval and visibility listener', async () => {
    const resources = new ResourceScope(); let refreshes = 0, started = 0;
    const game = { _resources: resources, remoteConfiguration: { load: async () => false },
      liveOps: { configured: true, configure: () => false, refresh: () => refreshes++ }, start() { started++; } };
    assert.equal(await Startup.startGame(game), true);
    assert.equal(started, 1); assert.equal(refreshes, 1); assert.equal(intervals.size, 1);
    document.fire('visibilitychange'); assert.equal(refreshes, 2);
    resources.dispose(); assert.equal(intervals.size, 0); assert.equal(document.listenerCount, 0);
    document.fire('visibilitychange'); assert.equal(refreshes, 2);
  });
  await check('published startup updates existing game and UI subscribers, then cleans both', async () => {
    const settings = new SettingsStore(null), resources = new ResourceScope(), changes = [];
    resources.add(settings.onChange(key => changes.push('game:' + key)));
    resources.add(settings.onChange(key => changes.push('ui:' + key)));
    const game = { settings, _resources: resources,
      remoteConfiguration: { load: async () => true, published: { values: { visuals: { compactHud: true }, accessibility: {} } } },
      liveOps: { configure: () => false, configured: false }, start() {} };
    assert.equal(await Startup.startGame(game), true); assert.equal(game.settings, settings);
    assert.deepEqual(changes, ['game:compactHud', 'ui:compactHud']);
    settings.set('muted', true); assert.deepEqual(changes.slice(-2), ['game:muted', 'ui:muted']);
    resources.dispose(); const count = changes.length; settings.set('muted', false); assert.equal(changes.length, count);
  });
  await check('destroy during startup never starts a late game', async () => {
    let resolve, started = 0;
    const game = { _resources: new ResourceScope(), remoteConfiguration: { load: () => new Promise(r => { resolve = r; }) },
      start() { started++; } };
    const loading = Startup.startGame(game); game._resources.dispose(); resolve(false);
    assert.equal(await loading, false); assert.equal(started, 0);
  });
  await check('quality changes invalidate an existing same-size background; reduced effects freeze it', () => {
    let rendered = 0, updated = 0;
    const g = Object.create(Game.prototype);
    Object.assign(g, { _bgLastRender: 100, _bgLevel: 1, lastTime: 101,
      quality: { glowScale: 0, lightScale: 0.3, backgroundAnimations: false },
      settings: { get: key => key === 'reducedEffects' }, inputHandler: { setTrailOptions() {}, setGlow() {} },
      particleSystem: { setShakeEnabled() {}, setGlow() {}, setQuality() {} },
      _ensureBackgroundLayer: () => ({}), _bgCtx: { setTransform() {}, clearRect() {} },
      ctx: { drawImage() {} }, backgroundRenderer: { render() { rendered++; }, update() { updated++; } },
      stateMachine: { getCurrentStateName: () => 'MENU', update() {} }, width: 800, height: 600, dpr: 1,
    });
    g._applyQuality(); g._renderLevelBackground(1); assert.equal(rendered, 1);
    g.lastTime += 100; g._renderLevelBackground(1); assert.equal(rendered, 1);
    g.quality.backgroundAnimations = true;
    document.getElementById = () => null;
    g._applySetting('reducedEffects', true);
    g._renderLevelBackground(1); assert.equal(rendered, 2);
    g.lastTime += 100; g._renderLevelBackground(1); assert.equal(rendered, 2);
    g.update(0.016); assert.equal(updated, 0);
    g.settings.get = () => false;
    g.lastTime += 100; g._renderLevelBackground(1); assert.equal(rendered, 3);
    g.update(0.016); assert.equal(updated, 1);
  });
  await check('victory audio is cancelled on exit and destruction', () => {
    const game = { _resources: new ResourceScope(), inputHandler: { setEnabled() {} },
      audioSystem: { playVictory() {}, playCatMeow() { throw Error('stale victory audio'); } },
      finishRun: () => ({}), metrics: {}, uiManager: { showScreen() {}, hideScreen() {} }, pickEndings: () => [] };
    const state = new VictoryState(game);
    state.enter(); assert.equal(timers.size, 1); state.exit(); assert.equal(timers.size, 0);
    state.enter(); game._resources.dispose(); assert.equal(timers.size, 0);
  });
  await check('player preferences do not re-enable screen shake suppressed by the low graphics tier', () => {
    const g = Object.assign(Object.create(Game.prototype), { quality: { screenShake: false },
      settings: { get: key => key === 'screenShake' }, particleSystem: { setShakeEnabled(value) { assert.equal(value, false); } },
      inputHandler: { setTrailOptions() {} } });
    document.getElementById = () => null;
    g._applySetting('screenShake', true); g._applySetting('reducedEffects', false);
  });
  await check('static rooftop scenery cannot cache a lightning flash indefinitely', () => {
    const bg = new BackgroundRenderer(); let flashes = 0;
    const ctx = new Proxy({}, { get: (_, key) => key.startsWith('create')
      ? () => ({ addColorStop() {} }) : () => {},
      set: (_, key, value) => { if (key === 'fillStyle' && value === 'rgba(254, 205, 211, 0.38)') flashes++; return true; } });
    bg.lightningFlash = 1; bg.reducedMotion = true;
    bg.render(ctx, 800, 600, 5, 1); assert.equal(flashes, 0);
    bg.reducedMotion = false; bg.render(ctx, 800, 600, 5, 1); assert.equal(flashes, 1);
  });
  await check('destroy releases owned raster buffers and static enemy callback without removing another owner', () => {
    const canvas = { width: 800, height: 600 };
    const sprite = { width: 128, height: 128 };
    const particles = new ParticleSystem(2, 1);
    particles._sprites.set('spark', { canvas: sprite });
    const handler = () => {};
    const g = Object.assign(Object.create(Game.prototype), { _goldenEscapeHandler: handler,
      lightCanvas: canvas, _bgCanvas: { width: 800, height: 600 },
      _haloCache: new Map([['rune', { width: 130, height: 130 }]]), particleSystem: particles });
    Enemy.onGoldenEscape = handler;
    g.destroy(); g.destroy();
    assert.equal(Enemy.onGoldenEscape, null);
    assert.equal(canvas.width * canvas.height, 0); assert.equal(g.lightCanvas, null); assert.equal(g._bgCanvas, null);
    assert.equal(sprite.width * sprite.height, 0); assert.equal(particles._sprites.size, 0); assert.equal(g._haloCache.size, 0);
    const other = () => {}; Enemy.onGoldenEscape = other;
    Object.assign(Object.create(Game.prototype), { _goldenEscapeHandler: handler }).destroy();
    assert.equal(Enemy.onGoldenEscape, other); Enemy.onGoldenEscape = null;
  });
  await check('destroy unhooks persistent canvas contexts; a new game can install its own graphics policy', () => {
    const { installShadowBlurScaler, uninstallShadowBlurScaler } = Quality;
    class Context {
      get shadowBlur() { return this.nativeBlur || 0; }
      set shadowBlur(value) { this.nativeBlur = value; }
    }
    const ctx = new Context(), bg = new Context();
    assert.equal(installShadowBlurScaler(ctx, () => 0.5), true); installShadowBlurScaler(bg, () => 0);
    ctx.shadowBlur = 20; assert.equal(ctx.nativeBlur, 10);
    Object.assign(Object.create(Game.prototype), { ctx, _bgCtx: bg }).destroy();
    for (const context of [ctx, bg]) {
      assert.equal(Object.hasOwn(context, 'shadowBlur'), false);
      assert.equal(Object.hasOwn(context, '__shadowScalerInstalled'), false);
    }
    assert.equal(installShadowBlurScaler(ctx, () => 1), true);
    ctx.shadowBlur = 20; assert.equal(ctx.nativeBlur, 20);
    assert.equal(uninstallShadowBlurScaler(ctx), true); assert.equal(uninstallShadowBlurScaler(ctx), false);
  });
} finally {
  for (const [key, descriptor] of Object.entries(saved)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
  }
}
console.log(`Performance Follow-up Tests: ${passed} Passed, ${failed} Failed`);
if (failed) process.exitCode = 1;
