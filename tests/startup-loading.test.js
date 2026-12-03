import assert from 'node:assert/strict';
import { loadStartupContent } from '../src/core/Startup.js';
import { RemoteConfiguration } from '../src/core/RemoteConfiguration.js';
import { defaults, SCHEMA_VERSION } from '../shared/game-configuration.js';

let checks = 0;
async function check(name, run) { await run(); checks++; console.log(`PASS ${name}`); }
await check('local/offline defaults issue no optional requests', async () => {
  let calls = 0;
  const configuration = new RemoteConfiguration();
  assert.deepEqual(await loadStartupContent(configuration, { fetcher() { calls++; throw Error('offline'); } }), [false, false]);
  assert.equal(calls, 0);
  assert.equal(configuration.pin().id, 'local');
});
await check('both requests start before either resolves; startup waits for both', async () => {
  const releases = new Map(); let done = false;
  const loading = loadStartupContent(new RemoteConfiguration(), {
    configurationUrl: '/config', environment: 'staging', storyUrl: '/story',
    fetcher: (url, options) => {
      assert.equal(options.credentials, 'omit');
      assert.ok(options.signal instanceof AbortSignal);
      return new Promise(resolve => releases.set(url, resolve));
    },
  }).then(value => { done = true; return value; });
  assert.deepEqual([...releases.keys()], ['/config', '/story']);
  releases.get('/story')({ ok: false });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(done, false);
  releases.get('/config')({ ok: false });
  assert.deepEqual(await loading, [false, false]);
});
await check('one failed release preserves the other validated release', async () => {
  const configuration = new RemoteConfiguration();
  const release = { id: 'release-1', schemaVersion: SCHEMA_VERSION, environment: 'staging', values: structuredClone(defaults) };
  const results = await loadStartupContent(configuration, {
    configurationUrl: '/config', environment: 'staging', storyUrl: '/story',
    fetcher: async url => {
      if (url === '/story') throw Error('unavailable');
      return { ok: true, json: async () => release };
    },
  });
  assert.deepEqual(results, [true, false]);
  assert.equal(configuration.pin().id, 'release-1');
  release.values.global.maxWaves = 1;
  assert.equal(configuration.pin().values.global.maxWaves, defaults.global.maxWaves);
});
await check('timeouts and malformed responses retain playable local configuration', async () => {
  for (const fetcher of [
    async () => { throw new DOMException('timeout', 'TimeoutError'); },
    async () => ({ ok: true, json: async () => { throw Error('invalid JSON'); } }),
  ]) {
    const configuration = new RemoteConfiguration();
    assert.deepEqual(await loadStartupContent(configuration, {
      configurationUrl: '/config', environment: 'staging', storyUrl: '/story', fetcher,
    }), [false, false]);
    assert.equal(configuration.pin().id, 'local');
  }
});
console.log(`Startup Loading Tests: ${checks} Passed, 0 Failed`);
