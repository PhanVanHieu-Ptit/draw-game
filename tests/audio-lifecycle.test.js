import assert from 'node:assert/strict';
import { SoundSystem } from '../src/systems/SoundSystem.js';

let count = 0;
const saved = Object.fromEntries(['window', 'fetch'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
async function check(name, fn) { await fn(); count++; console.log(`  ✅ PASS: ${name}`); }
try {
  await check('destroy removes unlock listeners, closes context once and prevents reinitialization', async () => {
    const listeners = new Set(); let closed = 0;
    globalThis.window = { addEventListener: (type, fn) => listeners.add(type), removeEventListener: type => listeners.delete(type), AudioContext: class { constructor() { throw Error('must not create a replacement'); } } };
    const audio = new SoundSystem();
    assert.equal(listeners.size, 4);
    audio.ctx = { close() { closed++; return Promise.resolve(); } };
    await audio.destroy(); await audio.destroy();
    assert.equal(closed, 1); assert.equal(listeners.size, 0);
    assert.equal(audio.init(), null); assert.equal(audio._ensureReady(), false);
  });
  await check('an in-flight track decode cannot refill buffers or restart music after destroy', async () => {
    let decode, signal, fetches = 0;
    globalThis.fetch = async (url, options) => { fetches++; signal = options?.signal; return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }; };
    const audio = new SoundSystem({ autoUnlock: false });
    audio.ctx = { decodeAudioData: () => new Promise(resolve => { decode = resolve; }), close: async () => {} };
    const load = audio._loadAudioTrack('main');
    while (!decode) await Promise.resolve();
    await audio.destroy();
    decode({ retainedAudio: true });
    assert.equal(await load, null);
    assert.equal(signal?.aborted, true); assert.deepEqual(audio._audioBuffers, {});
    assert.equal(await audio._loadAudioTrack('end'), null); assert.equal(fetches, 1);
  });
  await check('late embedded-cat decoder callbacks cannot restore a destroyed buffer', async () => {
    let decoded;
    const audio = new SoundSystem({ autoUnlock: false });
    audio.ctx = { decodeAudioData(bytes, success) { decoded = success; }, close: async () => {} };
    audio._preloadRealCatAudio(); assert.equal(typeof decoded, 'function');
    await audio.destroy(); decoded({ retainedCat: true });
    assert.equal(audio._realCatBuffer, null);
  });
  await check('mixed procedural and buffer bursts stay bounded and ended voices release slots', async () => {
    const sources = [];
    const makeSource = () => {
      const source = { stopped: false, disconnected: false,
        addEventListener(type, fn) { this.ended = fn; },
        stop() { this.stopped = true; }, disconnect() { this.disconnected = true; } };
      sources.push(source); return source;
    };
    const audio = new SoundSystem({ autoUnlock: false });
    audio.ctx = { createOscillator: makeSource, createBufferSource: makeSource };
    for (let i = 0; i < 200; i++) audio._createVoice(i % 2 ? 'buffer' : 'oscillator');
    assert.equal(audio._voices.size, 48);
    assert.equal(audio.getAudioStats().peak, 48);
    assert.equal(audio.getAudioStats().stolen, 152);
    assert.ok(sources.slice(0, 152).every(s => s.stopped && s.disconnected));
    sources.at(-1).ended();
    assert.equal(audio._voices.size, 47);
    audio.stopOneShots();
    assert.equal(audio._voices.size, 0);
    assert.ok(sources.every(s => s.disconnected));
    await audio.destroy();
  });
  await check('blocked autoplay creates no queued voices; a successful gesture removes all unlock listeners', async () => {
    const listeners = new Map(); let unlock;
    globalThis.window = { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) };
    const audio = new SoundSystem();
    audio.ctx = { state: 'suspended', resume: () => new Promise(resolve => { unlock = resolve; }), close: async () => {} };
    audio.soundSpellSuccess('horizontal');
    assert.equal(audio.getAudioStats().created, 0);
    assert.equal(listeners.size, 4);
    audio.ctx.state = 'running'; unlock(); await Promise.resolve();
    assert.equal(audio._ensureReady(), true);
    assert.equal(listeners.size, 0);
    await audio.destroy();
  });
  await check('stopping one-shots invalidates delayed fanfare cues', async () => {
    const audio = new SoundSystem({ autoUnlock: false });
    const callbacks = []; let played = 0;
    audio.resources.timeout = fn => callbacks.push(fn);
    audio._scheduleCue(() => played++, 100);
    audio.stopOneShots(); callbacks.shift()();
    assert.equal(played, 0);
    audio._scheduleCue(() => played++, 100); callbacks.shift()();
    assert.equal(played, 1);
    await audio.destroy();
  });
} finally {
  for (const [k, desc] of Object.entries(saved)) { if (desc) Object.defineProperty(globalThis, k, desc); else delete globalThis[k]; }
}
console.log(`\nAudio Lifecycle Tests: ${count} Passed, 0 Failed`);
