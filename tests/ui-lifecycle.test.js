import assert from 'node:assert/strict';
import { UIManager } from '../src/ui/UIManager.js';
import { SettingsStore } from '../src/core/Settings.js';
import { ResourceScope } from '../src/core/ResourceScope.js';
import { StoryCanvasRenderer } from '../src/ui/StoryCanvasRenderer.js';

let count = 0;
const check = (name, fn) => { fn(); count++; console.log(`  ✅ PASS: ${name}`); };
const keys = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'];
const saved = Object.fromEntries(keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
const frames = new Map(), timers = new Map(), intervals = new Map(); let seq = 0;
function target() {
  const listeners = new Map();
  return { listeners, addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); } };
}
try {
  globalThis.requestAnimationFrame = fn => { frames.set(++seq, fn); return seq; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  globalThis.setTimeout = fn => { timers.set(++seq, fn); return seq; };
  globalThis.clearTimeout = id => timers.delete(id);
  globalThis.setInterval = fn => { intervals.set(++seq, fn); return seq; };
  globalThis.clearInterval = id => intervals.delete(id);
  globalThis.window = target();
  const button = target();
  globalThis.document = Object.assign(target(), { hidden: false,
    getElementById: id => id === 'btn-start-endless' ? button : null, querySelectorAll: () => [] });
  check('destroy removes DOM/global handlers, subscriptions, timers and every scene loop', () => {
    const liveListeners = new Set();
    const game = { settings: new SettingsStore(null), liveOps: { onChange(fn) { liveListeners.add(fn); return () => liveListeners.delete(fn); } } };
    const ui = new UIManager(game);
    ui._startStoryAnim(); ui._startVictoryAnim();
    assert.equal(frames.size, 2); assert.equal(intervals.size, 1); assert.equal(game.settings._listeners.length, 1);
    ui.destroy(); ui.destroy();
    assert.equal(frames.size, 0); assert.equal(intervals.size, 0); assert.equal(timers.size, 0);
    assert.equal(game.settings._listeners.length, 0); assert.equal(liveListeners.size, 0);
    for (const t of [window, document, button]) assert.ok([...t.listeners.values()].every(set => set.size === 0));
  });
  check('cancelled and completed scoped timers do not accumulate cleanup records', () => {
    const scope = new ResourceScope();
    for (let i = 0; i < 100; i++) {
      const id = scope.timeout(() => {}, 1); scope.clearTimeout(id);
    }
    const id = scope.timeout(() => {}, 1); timers.get(id)(); timers.delete(id);
    assert.equal(scope.timeouts.size, 0); assert.equal(scope.cleanups.size, 0);
    scope.dispose(); assert.equal(scope.timeout(() => { throw Error('disposed'); }, 1), null);
  });
  check('rebuilding codex cards keeps listener ownership bounded and chapter navigation works', () => {
    const lookup = document.getElementById, create = document.createElement;
    const grid = Object.assign(target(), { appendChild() {} });
    const screen = { classList: { remove() {} } };
    document.getElementById = id => id === 'codex-grid' ? grid : id === 'codex-screen' ? screen : lookup(id);
    document.createElement = () => ({ style: { setProperty() {} }, querySelector: () => target() });
    try {
      const navigations = [];
      const ui = new UIManager({ settings: new SettingsStore(null), stateMachine: { changeState: (...args) => navigations.push(args) } });
      const owned = ui.resources.cleanups.size;
      for (let i = 0; i < 30; i++) ui.renderCodex('all');
      assert.equal(ui.resources.cleanups.size, owned, 'retired cards must not remain owned by the UI');
      const btn = { getAttribute: () => '3' };
      for (const fn of grid.listeners.get('click') || []) fn({ target: { closest: () => btn }, stopPropagation() {} });
      assert.equal(navigations.length, 1); assert.equal(navigations[0][1].startChapter, 3);
      ui.destroy();
    } finally { document.getElementById = lookup; document.createElement = create; }
  });
  check('reduced effects render each scene once and visibility/preference changes preserve one loop', () => {
    const originalSlide = StoryCanvasRenderer.renderSlide, originalVictory = StoryCanvasRenderer.renderVictory;
    let storyPaints = 0, victoryPaints = 0;
    StoryCanvasRenderer.renderSlide = () => storyPaints++;
    StoryCanvasRenderer.renderVictory = () => victoryPaints++;
    try {
      const game = { settings: new SettingsStore(null) };
      const ui = new UIManager(game);
      game.settings.set('reducedEffects', true);
      ui._startStoryAnim();
      assert.equal(storyPaints, 1); assert.equal(frames.size, 0);
      ui._startVictoryAnim();
      assert.equal(victoryPaints, 1); assert.equal(frames.size, 0);
      game.settings.set('reducedEffects', false); assert.equal(frames.size, 2);
      game.settings.set('reducedEffects', false); assert.equal(frames.size, 2);
      document.hidden = true;
      for (const fn of document.listeners.get('visibilitychange') || []) fn();
      assert.equal(frames.size, 0);
      const painted = storyPaints + victoryPaints;
      document.hidden = false;
      for (const fn of document.listeners.get('visibilitychange') || []) fn();
      assert.equal(frames.size, 2); assert.ok(storyPaints + victoryPaints > painted);
      ui._stopStoryAnim(); ui._stopVictoryAnim();
      for (const fn of document.listeners.get('visibilitychange') || []) fn();
      assert.equal(frames.size, 0, 'closed scenes must stay closed');
      ui.destroy();
    } finally {
      StoryCanvasRenderer.renderSlide = originalSlide; StoryCanvasRenderer.renderVictory = originalVictory;
    }
  });
} finally {
  for (const [key, desc] of Object.entries(saved)) { if (desc) Object.defineProperty(globalThis, key, desc); else delete globalThis[key]; }
}
console.log(`\nUI Lifecycle Tests: ${count} Passed, 0 Failed`);
