import assert from 'node:assert/strict';
import { CanvasCache } from '../src/core/CanvasCache.js';
import { SceneAssets, sceneAssetManifest } from '../src/core/SceneAssets.js';
import { Player } from '../src/entities/Player.js';
import { SoundSystem } from '../src/systems/SoundSystem.js';
import { Game } from '../src/core/Game.js';
import { ResourceScope } from '../src/core/ResourceScope.js';
import { ObjectPool } from '../src/core/ObjectPool.js';
import { MetaUI } from '../src/ui/MetaUI.js';

let checks = 0;
async function check(name, run) { await run(); checks++; console.log(`PASS: ${name}`); }
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

await check('LRU eviction and clear release canvas backing stores, including replacement and byte pressure', () => {
  const cache = new CanvasCache(2, 32);
  const a = {width:2,height:2}, b = {width:2,height:2}, c = {width:2,height:2};
  cache.set('a',a); cache.set('b',b); cache.get('a'); cache.set('c',c);
  assert.equal(b.width,0); assert.equal(a.width,2); assert.equal(cache.bytes,32);
  cache.set('a',{width:3,height:2});
  assert.equal(a.width,0); assert.equal(c.width,0); assert.equal(cache.size,1);
  const last=cache.get('a'); cache.clear(); assert.equal(last.width,0); assert.equal(cache.bytes,0);
});

await check('scene loading reports only completed work and stale results cannot update a new screen', async () => {
  const loads=new Map(), progress=[];
  const player={releaseUnusedSprites() {},loadSpriteSheet(name){const job=deferred();loads.set(name,job);return job.promise;}};
  const audio={setAssetScene() {},_loadAudioTrack:async()=>null};
  const assets=new SceneAssets(player,audio,p=>progress.push(p));
  const old=assets.preload('PRACTICE',1);
  assert.equal(progress.at(-1).completed,0);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(progress.at(-1).completed,1); // unavailable audio settled, images still pending
  assert.equal(progress.at(-1).failed,1);
  const oldJobs=[...loads.values()];
  const next=assets.preload('MENU');
  const before=progress.length;
  for(const job of oldJobs)job.resolve({});
  await old;
  assert.equal(progress.length,before,'stale completion is ignored');
  loads.get('level1-png1-sprite.png').resolve({});await next;
  assert.deepEqual(progress.at(-1),{screen:'MENU',level:undefined,completed:1,failed:0,total:1});
  const pending=assets.preload('PAUSE'); assert.equal(pending,next);
  assets.dispose(); assert.equal(assets.preload('PLAYING'),next);
  for(const level of [1,2,3,4,5])assert.deepEqual(sceneAssetManifest('PLAYING',level).images,sceneAssetManifest('PLAYING',1).images);
});

await check('sprite loads deduplicate, remove callbacks, and cancel work without resurrecting a destroyed player', async () => {
  const saved=globalThis.Image;
  const images=[];
  globalThis.Image=class {
    constructor(){images.push(this);}
    set src(value){this.url=value;}
    removeAttribute(){this.url=null;}
  };
  try {
    const p=new Player(800,600,{lazy:true});
    assert.equal(images.length,0);
    const first=p.loadSpriteSheet('level1-png1-sprite.png');
    assert.equal(p.loadSpriteSheet('level1-png1-sprite.png'),first);
    assert.equal(images.length,1);
    images[0].onload();await first;
    assert.equal(images[0].onload,null);assert.equal(images[0].onerror,null);
    assert.equal(await p.loadSpriteSheet('level1-png1-sprite.png'),images[0]);
    const late=p.loadSpriteSheet('level1-png-sprite.png');const callback=images[1].onload;
    p.destroy();callback();assert.equal(await late,null);
    assert.equal(p._spriteJobs.size,0);assert.equal(p.spriteLoaded,false);
    assert.deepEqual(p.spriteSheets,{});
  }finally{if(saved===undefined)delete globalThis.Image;else globalThis.Image=saved;}
});

await check('audio cache respects its PCM byte budget, manifest, and two-sheet limit', async () => {
  const s=new SoundSystem({autoUnlock:false});
  const buffer=bytes=>({length:bytes/4,numberOfChannels:1});
  for(const name of ['initial','main','end','victory'])s._cacheAudioTrack(name,buffer(1024));
  assert.deepEqual(Object.keys(s._audioBuffers),['end','victory']);
  s._cacheAudioTrack('main',buffer(40*1024*1024));
  s._cacheAudioTrack('end',buffer(40*1024*1024));
  assert.deepEqual(Object.keys(s._audioBuffers),['end']);
  assert.equal(s._cacheAudioTrack('main',buffer(65*1024*1024)),false);
  s.setAssetScene([]);assert.deepEqual(s._audioBuffers,{});
  let calls=0;const fetch=globalThis.fetch;globalThis.fetch=()=>{calls++;};
  try{assert.equal(await s._loadAudioTrack('unknown'),null);assert.equal(calls,0);}finally{globalThis.fetch=fetch;}
  await s.destroy();
});

await check('aborted scene audio cannot publish late decoded buffers or poison the retry cache', async () => {
  const fetch=globalThis.fetch;const decode=deferred();const started=deferred();
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  const s=new SoundSystem({autoUnlock:false});
  s.ctx={decodeAudioData(){started.resolve();return decode.promise;}};
  try{
    s.setAssetScene(['initial']);const pending=s._loadAudioTrack('initial');await started.promise;
    s.setAssetScene([]);decode.resolve({length:8,numberOfChannels:1});
    assert.equal(await pending,null);assert.equal(s._audioBuffers.initial,undefined);
    assert.equal(s._trackFailedAt.initial,undefined);assert.equal(s.resources.timeouts.size,0);
  }finally{globalThis.fetch=fetch;await s.destroy();}
});

await check('returning to menu releases entities, pending upgrades and recording; bounded pools stay reusable', () => {
  const g=Object.create(Game.prototype);let fired=false,discarded=0;
  g._resources=new ResourceScope();g._upgradeTimer=g._resources.timeout(()=>{fired=true;},5000);
  g.enemyPool=new ObjectPool(()=>({reset(){}}),()=>{},0,150);
  g.projectilePool=new ObjectPool(()=>({}),()=>{},0,500);
  g.enemies=Array.from({length:80},()=>g.enemyPool.acquire());
  g.projectiles=Array.from({length:100},()=>g.projectilePool.acquire());
  g.highlight={discard(){discarded++;}};g.waveSystem={spawnQueue:[{}]};
  g.releaseRunResources();assert.equal(g.enemies.length,0);assert.equal(g.projectiles.length,0);
  assert.equal(g.enemyPool.size,40);assert.equal(g.projectilePool.size,50);
  assert.equal(g._resources.timeouts.size,0);assert.equal(fired,false);assert.equal(discarded,1);
  assert.equal(g.waveSystem.spawnQueue.length,0);g._resources.dispose();
});

await check('late ImageBitmap creation is closed after scene cancellation', async () => {
  const savedImage=globalThis.Image, savedBitmap=globalThis.createImageBitmap;
  let image,closed=0;const decode=deferred();
  globalThis.Image=class {constructor(){image=this;}set src(value){this.url=value;}};
  globalThis.createImageBitmap=()=>decode.promise;
  try{
    const p=new Player(800,600,{lazy:true});const loading=p.loadSpriteSheet('level1-png-sprite.png');
    image.onload();p.releaseUnusedSprites();assert.equal(await loading,null);
    decode.resolve({width:100,height:100,close(){closed++;}});
    await Promise.resolve();assert.equal(closed,1);assert.deepEqual(p.spriteSheets,{});p.destroy();
  }finally{
    if(savedImage===undefined)delete globalThis.Image;else globalThis.Image=savedImage;
    if(savedBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=savedBitmap;
  }
});

await check('pausing disconnects a BGM source and resuming preserves the boss track', async () => {
  const s=new SoundSystem({autoUnlock:false});let stopped=0,disconnected=0,track;
  const source={buffer:{},stop(){stopped++;},disconnect(){disconnected++;}};
  s._currentBGMSource=source;s.isBGMPlaying=true;s._activeBGMTrack='boss';
  s._audioBuffers.end={};s._startBufferBGM=name=>{track=name;};
  s.pauseBGM();assert.equal(stopped,1);assert.equal(disconnected,1);assert.equal(source.buffer,null);
  s.resumeBGM();assert.equal(track,'boss');await s.destroy();
});

await check('a late clip cannot reattach its Blob after menu, restart or destroy', async () => {
  for(const transition of ['menu','restart','destroy']){
    const g=Object.create(Game.prototype),job=deferred();let published=0;
    g._highlightAllowed=()=>false;
    g.highlight={supported:true,end:()=>job.promise,discard(){}};
    g.uiManager={meta:{setClip(clip){if(clip)published++;}}};
    g._collectHighlight();
    if(transition==='menu')g.releaseRunResources();
    if(transition==='restart')g._beginHighlight();
    if(transition==='destroy')g._destroyed=true;
    job.resolve({blob:new Blob(['clip'])});await Promise.resolve();
    assert.equal(published,0);assert.ok(!g.clipResult);
  }
});

await check('closing the clip releases its media decoder and revokes the Blob URL', () => {
  let paused=0,unloaded=0,revoked=0,src='blob:clip';
  const video={getAttribute:()=>src,pause(){paused++;},removeAttribute(){src=null;},load(){unloaded++;}};
  const ui=Object.create(MetaUI.prototype);ui.$=()=>video;ui._clipUrl='blob:clip';
  const revoke=URL.revokeObjectURL;URL.revokeObjectURL=()=>revoked++;
  try{ui._releaseClipMedia();ui._releaseClipMedia();assert.equal(paused,1);assert.equal(unloaded,1);assert.equal(revoked,1);}
  finally{URL.revokeObjectURL=revoke;}
});
await check('explicit retry bypasses failed image/audio caches and never repeats successful downloads', async () => {
  const progress = [], downloaded = [], cached = new Map(); let offline = true;
  const player = { _spriteFailures: new Map(), releaseUnusedSprites() {},
    async loadSpriteSheet(name) {
      if (cached.has(name)) return cached.get(name);
      if (this._spriteFailures.has(name)) return null;
      downloaded.push(name);
      if (offline && name.includes('png1')) { this._spriteFailures.set(name, Date.now()); return null; }
      cached.set(name, {}); return cached.get(name);
    } };
  const audio = { _trackFailedAt: {}, setAssetScene() {}, async _loadAudioTrack(name) {
    if (this._trackFailedAt[name]) return null;
    downloaded.push(name);
    if (offline) { this._trackFailedAt[name] = Date.now(); return null; }
    return {};
  } };
  const assets = new SceneAssets(player, audio, p => progress.push(p));
  await assets.preload('PRACTICE', 1);
  assert.equal(progress.at(-1).failed, 2);
  offline = false; await assets.retry();
  assert.equal(progress.at(-1).failed, 0);
  assert.equal(progress.at(-1).completed, 3);
  assert.equal(downloaded.filter(n => n === 'level1-png-sprite.png').length, 1);
  assert.equal(downloaded.filter(n => n === 'main').length, 2);
  assets.dispose();
});

await check('speculative loading is idle, silent, and cancelled when its scene is left', async () => {
  const saved = Object.fromEntries(['setTimeout', 'clearTimeout', 'requestIdleCallback', 'cancelIdleCallback', 'document', 'navigator']
    .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const timers = new Map(), idle = new Map(), images = [], audioLoads = []; let id = 0;
  try {
    globalThis.setTimeout = fn => { timers.set(++id, fn); return id; };
    globalThis.clearTimeout = key => timers.delete(key);
    globalThis.requestIdleCallback = fn => { idle.set(++id, fn); return id; };
    globalThis.cancelIdleCallback = key => idle.delete(key);
    globalThis.document = { hidden: false };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { connection: { saveData: false } } });
    const player = { releaseUnusedSprites() {}, loadSpriteSheet: async name => { images.push(name); return {}; } };
    const audio = { ctx: { state: 'running' }, setAssetScene() {}, preloadAudio: names => audioLoads.push(...names) };
    const assets = new SceneAssets(player, audio);
    await assets.preload('MENU'); images.length = 0;
    assets.scheduleNext('MENU');
    assert.equal(images.length, 0); assert.equal(audioLoads.length, 0);
    const timer = [...timers.values()][0]; timers.clear(); timer();
    const stale = [...idle.values()][0];
    await assets.preload('MENU'); images.length = 0;
    assert.equal(idle.size, 0); stale();
    assert.equal(images.length, 0); assert.equal(audioLoads.length, 0);
    assets.scheduleNext('MENU'); [...timers.values()][0](); [...idle.values()][0]();
    assert.deepEqual(images, ['level1-png-sprite.png']); assert.deepEqual(audioLoads, ['main']);
    assets.cancelPrefetch();
    navigator.connection.saveData = true;
    const count = timers.size; assets.scheduleNext('MENU'); assert.equal(timers.size, count);
    assets.dispose();
  } finally {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  }
});
console.log(`Asset Lifecycle Tests: ${checks} Passed, 0 Failed`);
