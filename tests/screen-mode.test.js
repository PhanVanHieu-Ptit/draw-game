import assert from 'node:assert/strict';
import { ScreenMode } from '../src/ui/ScreenMode.js';

function fixture({ fullscreen = true, lock = true } = {}) {
  const calls = [];
  const listeners = new Map();
  const target = () => ({
    addEventListener(name, fn) { listeners.set(`${name}:${listeners.size}`, fn); },
    removeEventListener(name, fn) {
      for (const [key, value] of listeners) if (key.startsWith(`${name}:`) && value === fn) listeners.delete(key);
    }
  });
  const buttons = [target(), target()];
  const hints = [{}, {}];
  const doc = Object.assign(target(), {
    documentElement: {}, fullscreenElement: null,
    querySelectorAll: selector => selector === '[data-screen-mode]' ? buttons : hints
  });
  if (fullscreen) {
    doc.documentElement.requestFullscreen = async () => { calls.push('enter'); doc.fullscreenElement = doc.documentElement; };
    doc.exitFullscreen = async () => { calls.push('exit'); doc.fullscreenElement = null; };
  }
  const win = Object.assign(target(), { innerWidth: 390, innerHeight: 844, screen: {} });
  if (lock) win.screen.orientation = {
    lock: async value => { calls.push(value); win.innerWidth = 844; win.innerHeight = 390; },
    unlock: () => calls.push('unlock')
  };
  return { calls, listeners, buttons, hints, doc, win, mode: new ScreenMode(doc, win) };
}

let checks = 0;
async function check(name, fn) { await fn(); checks++; console.log(`  ✅ PASS: ${name}`); }

await check('opening the game never enters fullscreen or locks the device', () => {
  const f = fixture();
  assert.deepEqual(f.calls, []);
  assert.ok(f.buttons.every(b => b.textContent === '↻ Chơi ngang' && !b.disabled));
});
await check('explicit activation enters fullscreen before locking landscape and updates both controls', async () => {
  const f = fixture(); await f.mode.toggle();
  assert.deepEqual(f.calls, ['enter', 'landscape']);
  assert.ok(f.buttons.every(b => b.textContent.includes('Thoát') && !b.disabled));
  assert.ok(f.hints.every(h => h.textContent === ''));
  await f.mode.toggle();
  assert.deepEqual(f.calls, ['enter', 'landscape', 'unlock', 'exit']);
  assert.ok(f.buttons.every(b => b.textContent === '⛶ Toàn màn hình'));
});
await check('missing fullscreen and orientation APIs leave manual rotation available', async () => {
  const f = fixture({ fullscreen: false, lock: false }); await f.mode.toggle();
  assert.ok(f.hints.every(h => h.textContent.includes('xoay ngang điện thoại')));
  f.win.innerWidth = 844; f.win.innerHeight = 390; f.mode.onChange();
  assert.ok(f.hints.every(h => h.textContent === ''));
  assert.equal(f.buttons[0].textContent, '⛶ Toàn màn hình');
});
await check('API rejections show a manual rotation hint and allow retry', async () => {
  const f = fixture();
  f.doc.documentElement.requestFullscreen = async () => { throw new Error('denied'); };
  f.win.screen.orientation.lock = async () => { throw new Error('unsupported'); };
  await f.mode.toggle(); await f.mode.toggle();
  assert.ok(f.hints.every(h => h.textContent.includes('tự động xoay')));
  assert.ok(f.buttons.every(b => !b.disabled));
});
await check('unsupported orientation locking does not prevent fullscreen exit', async () => {
  const f = fixture({ lock: false }); await f.mode.toggle();
  assert.ok(f.mode.isFullscreen());
  assert.ok(f.hints[0].textContent.includes('xoay ngang'));
  await f.mode.toggle(); assert.equal(f.mode.isFullscreen(), false);
});
await check('rapid activation creates only one pending fullscreen request', async () => {
  const f = fixture(); let finish;
  f.doc.documentElement.requestFullscreen = () => new Promise(resolve => { finish = resolve; f.calls.push('enter'); });
  const pending = f.mode.toggle(); await f.mode.toggle();
  assert.deepEqual(f.calls, ['enter']); assert.ok(f.buttons.every(b => b.disabled));
  finish(); await pending; assert.ok(f.buttons.every(b => !b.disabled));
});
await check('browser initiated fullscreen exit resynchronizes the controls', async () => {
  const f = fixture(); await f.mode.toggle();
  f.doc.fullscreenElement = null; f.mode.onChange();
  assert.ok(f.buttons.every(b => b.textContent === '⛶ Toàn màn hình'));
  f.mode.destroy(); assert.equal(f.listeners.size, 0);
});
await check('prefixed fullscreen APIs work when the standard APIs are absent', async () => {
  const f = fixture({ fullscreen: false, lock: false });
  f.doc.documentElement.webkitRequestFullscreen = async () => { f.doc.webkitFullscreenElement = f.doc.documentElement; };
  f.doc.webkitExitFullscreen = async () => { f.doc.webkitFullscreenElement = null; };
  await f.mode.toggle(); assert.equal(f.mode.isFullscreen(), true);
  await f.mode.toggle(); assert.equal(f.mode.isFullscreen(), false);
});
console.log(`\nScreen Mode Tests: ${checks} Passed, 0 Failed`);
