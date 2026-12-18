const IDLE = 'level1-png1-sprite.png';
const ACTION = 'level1-png-sprite.png';

/** Assets are shared by animation/audio sheets, not duplicated for each level. */
export function sceneAssetManifest(screen, level = 1) {
  if (screen === 'PAUSE') return null; // keep the exact arena for Resume
  if (screen === 'PLAYING') return { images: [IDLE, ACTION], audio: ['main', 'end'], level };
  if (screen === 'PRACTICE') return { images: [IDLE, ACTION], audio: ['main'], level };
  if (screen === 'STORY') return { images: [IDLE, ACTION], audio: ['initial'], level };
  if (screen === 'VICTORY') return { images: [IDLE, ACTION], audio: ['victory'], level };
  if (screen === 'GAMEOVER') return { images: [IDLE, ACTION], audio: ['end'], level };
  return { images: [IDLE], audio: [], level };
}

export class SceneAssets {
  constructor(player, audio, onProgress = () => {}) {
    this.player = player;
    this.audio = audio;
    this.onProgress = onProgress;
    this.generation = 0;
  }

  preload(screen, level) {
    const manifest = sceneAssetManifest(screen, level);
    if (this.disposed || !manifest) return this.pending || Promise.resolve();
    this.cancelPrefetch();
    this.current = { screen, level };
    this.failedJobs = [];
    const generation = ++this.generation;
    this.player.releaseUnusedSprites(manifest.images);
    this.audio.setAssetScene(manifest.audio);
    let completed = 0, failed = 0;
    // file:// intentionally uses vector art and synthesized audio, with no failed local fetches.
    const standalone = typeof location !== 'undefined' && location.protocol === 'file:';
    const images = standalone ? [] : manifest.images;
    const audio = standalone ? [] : manifest.audio;
    const total = images.length + audio.length;
    const emit = () => {
      if (!this.disposed && generation === this.generation) this.onProgress({ screen, level, completed, failed, total });
    };
    const track = async (kind, name, load) => {
      let value;
      try { value = await load(); } catch { value = null; }
      completed++;
      if (!value) {
        failed++;
        if (generation === this.generation) this.failedJobs.push({ kind, name });
      }
      emit();
    };
    emit();
    // Images are tiny relative to PCM sheets. Decode audio sequentially to bound transient memory.
    this.pending = Promise.all([
      ...images.map(name => track('image', name, () => this.player.loadSpriteSheet(name))),
      audio.reduce((p, name) => p.then(() => {
        if (this.disposed || generation !== this.generation) return;
        return track('audio', name, () => this.audio._loadAudioTrack(name));
      }), Promise.resolve()),
    ]);
    return this.pending;
  }

  retry() {
    if (this.disposed || !this.current || this.retrying) return this.pending;
    const { screen, level } = this.current;
    // Explicit retry bypasses only the failed jobs' negative caches.
    for (const { kind, name } of this.failedJobs) {
      if (kind === 'image') this.player._spriteFailures.delete(name);
      else delete this.audio._trackFailedAt[name];
    }
    this.retrying = true;
    return this.preload(screen, level).finally(() => { this.retrying = false; });
  }

  /** Warm the next fight after current assets settle, without changing the active scene or its progress. */
  scheduleNext(screen) {
    if (this.disposed || !['MENU', 'STORY', 'GAMEOVER', 'VICTORY'].includes(screen)) return;
    const generation = this.generation;
    const connection = globalThis.navigator?.connection;
    if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
    this.audio._nextTracks = ['main']; // first trusted gesture can decode it even from the menu
    this._prefetchTimer = setTimeout(() => {
      this._prefetchTimer = null;
      const run = () => {
        this._idle = null;
        if (this.disposed || generation !== this.generation || globalThis.document?.hidden) return;
        this.player.loadSpriteSheet(ACTION);
        if (this.audio.ctx?.state === 'running') this.audio.preloadAudio(['main']);
      };
      if (typeof requestIdleCallback === 'function') this._idle = requestIdleCallback(run, { timeout: 1500 });
      else run();
    }, 750);
    this._prefetchTimer?.unref?.();
  }

  cancelPrefetch() {
    clearTimeout(this._prefetchTimer);
    if (this._idle != null) globalThis.cancelIdleCallback?.(this._idle);
    this._prefetchTimer = this._idle = null;
  }

  dispose() { this.disposed = true; this.generation++; this.cancelPrefetch(); this.onProgress = () => {}; }
}
