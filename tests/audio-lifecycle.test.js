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
} finally {
  for (const [k, desc] of Object.entries(saved)) { if (desc) Object.defineProperty(globalThis, k, desc); else delete globalThis[k]; }
}
console.log(`\nAudio Lifecycle Tests: ${count} Passed, 0 Failed`);
