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
    const generation = ++this.generation;
    this.player.releaseUnusedSprites(manifest.images);
    this.audio.setAssetScene(manifest.audio);
    let completed = 0, failed = 0;
    const total = manifest.images.length + manifest.audio.length;
    const emit = () => {
      if (!this.disposed && generation === this.generation) this.onProgress({ screen, level, completed, failed, total });
    };
    const track = async load => {
      let value;
      try { value = await load(); } catch { value = null; }
      completed++; if (!value) failed++;
      emit();
    };
    emit();
    // Images are tiny relative to PCM sheets. Decode audio sequentially to bound transient memory.
    this.pending = Promise.all([
      ...manifest.images.map(name => track(() => this.player.loadSpriteSheet(name))),
      manifest.audio.reduce((p, name) => p.then(() => {
        if (this.disposed || generation !== this.generation) return;
        return track(() => this.audio._loadAudioTrack(name));
      }), Promise.resolve()),
    ]);
    return this.pending;
  }

  dispose() { this.disposed = true; this.generation++; this.onProgress = () => {}; }
}
