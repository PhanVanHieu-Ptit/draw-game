/**
 * @file SoundSystem.js
 * @description Pure Web Audio API Sound Synthesizer module for Arcane Paws: Spellscribe.
 * Generates all audio procedurally using OscillatorNodes, BiquadFilterNodes, and GainNodes.
 * Zero external audio files required. Completely standalone with automatic AudioContext
 * unlocking on first user interaction in compliance with modern browser autoplay policies.
 * 
 * Audio Programmer Specification:
 * 1. soundDraw(speed): Gentle rushing wind whoosh, frequency dynamically tracking mouse speed.
 * 2. soundSpellSuccess(gesture): Crisp magical explosion transient with shimmering high crystal chime (800Hz - 1600Hz).
 * 3. soundGhostVanish(): Ghost dissipating into void (downward frequency sweep + low-pass filter cutoff sweep).
 * 4. soundDamage(): Heavy concussive sub-bass impact alerting player damage.
 * 5. soundBossCast(): Urgent, ominous siren alarm warning of incoming Boss AoE devastation.
 * 6. Automatic AudioContext resume on first user interaction.
 */

import { ResourceScope } from '../core/ResourceScope.js';
import { REAL_CAT_MEOW_BASE64 } from './catMeowAudioData.js';

/**
 * Authentic Google Doodle Halloween 2016 (Magic Cat Academy) Audio Sprite Map.
 * Extracted directly from official Google Doodle audio sheets (main.mp3, victory.mp3, initial.mp3, end.mp3).
 */
export const AUDIO_SPRITES = {
  // --- BGM Tracks ---
  bgm: { file: 'main', start: 31.308549, duration: 25.263175, loop: true },     // Sb: Main gameplay BGM theme
  bgm_boss_5: { file: 'end', start: 21.909342, duration: 30.000, loop: true },  // vc: Final Boss battle theme

  // --- Player (Momo) Spells & Combos ---
  spell_slash: { file: 'main', start: 70.241565, duration: 0.98356 },            // Kb: Wand spell slash
  combo_1: { file: 'main', start: 72.225125, duration: 1.160 },                  // Wb: Combo 1 chime
  combo_2: { file: 'main', start: 74.385125, duration: 1.248 },                  // Dc: Combo 2 chime
  combo_3: { file: 'main', start: 76.633129, duration: 1.387 },                  // Ec: Combo 3 chime
  combo_4: { file: 'main', start: 79.019796, duration: 1.483 },                  // Fc: Combo 4 chime
  spell_heart: { file: 'main', start: 86.341088, duration: 1.625397 },          // Ic: Heart heal spell chime
  spell_lightning: { file: 'main', start: 88.966485, duration: 2.066576 },        // Jc: Lightning strike spell
  cat_hurt: { file: 'main', start: 18.89415, duration: 1.984014 },               // tc: Momo cat hurt meow

  // --- Monster / Ghost Audio Sprites (Google Doodle Authentic) ---
  ghost_vanish: { file: 'main', start: 60.31322, duration: 1.335147 },          // wc: Ghost defeated / poof dissolve
  ghost_attack: { file: 'main', start: 57.571723, duration: 1.741497 },          // Tb: Ghost aggressive attack lunge / screech
  boss_roar: { file: 'end', start: 8.400, duration: 5.233333 },                  // Pb: Boss apparition / terrifying entrance roar
  boss_intro: { file: 'end', start: 8.400, duration: 5.233333 },                 // Pb: Alias for boss entrance
  boss_defeat_1: { file: 'main', start: 0.000, duration: 3.160816 },             // kc: Level 1 Boss (Librarian) defeat groan
  boss_defeat_2: { file: 'main', start: 4.160816, duration: 3.233333 },          // lc: Level 2 Boss (Chef) defeat scream
  boss_defeat_3: { file: 'main', start: 8.39415, duration: 3.533333 },           // mc: Level 3 Boss (Planetarium) defeat roar
  boss_defeat_4: { file: 'main', start: 12.927483, duration: 4.966667 },         // nc: Level 4 Boss (Coach) defeat roar
  boss_defeat_5: { file: 'main', start: 21.878163, duration: 4.95746 },          // uc: Level 5 Master Boss defeat roar
  boss_cutscene_whoosh: { file: 'end', start: 17.942676, duration: 2.966667 },   // Qb: Ghost flight / whoosh
  boss_cutscene_laugh: { file: 'end', start: 2.933333, duration: 4.466667 },     // qc: Eerie ghost presence

  // --- Story & UI Sprites ---
  level_start: { file: 'main', start: 68.073311, duration: 1.168254 },          // Bc: Level start ready gong
  level_clear: { file: 'main', start: 65.500159, duration: 1.573152 },          // Vb: Wave / Stage clear fanfare
  star_1: { file: 'main', start: 81.502449, duration: 1.271293 },               // Gc: Score star 1
  star_2: { file: 'main', start: 83.773741, duration: 1.567347 },               // Hc: Score star 2
  game_over_jingle: { file: 'main', start: 27.835624, duration: 2.472925 },      // Rb: Game over jingle
  game_over: { file: 'end', start: 0.000, duration: 1.933333 },                  // Ob: Game over chime
  victory: { file: 'victory', start: 0.000, duration: 18.413424 },               // Ib: Grand victory fanfare
  intro: { file: 'initial', start: 0.000, duration: 16.921542 },                 // vb: Spooky intro cutscene
  combo_fizzle: { file: 'main', start: 57.571723, duration: 1.741497 }           // Legacy alias for combo fizzle
};

/**
 * Folders the music files are looked for in, best guess first. The first one that works is remembered and tried first
 * for the remaining tracks, so a host with a different layout costs one miss instead of one per track.
 * Own-origin copies only: never fall back to another site's server (tests/no-hotlinks.test.js).
 */
const AUDIO_PATHS = ['/audio/', './audio/', 'audio/', '/', './assets/audio/', 'assets/audio/', '/assets/audio/'];

// Decoded PCM is native memory: keep at most two sheets, up to 64 MiB.
const MAX_AUDIO_BYTES = 64 * 1024 * 1024;
const TRACK_NAMES = new Set(['initial', 'main', 'victory', 'end']);

/**
 * A track that could not be loaded from anywhere is not asked for again for this long. Without it, every sound effect
 * that maps to a missing file (a host without the mp3s, the file:// standalone) re-ran up to seven failing requests.
 */
const TRACK_RETRY_MS = 60000;

// Spooky gothic bass: D minor -> Bb maj -> Gm -> A7(b9)
const BGM_BASS = [
  73.42, 0, 73.42, 0, 87.31, 0, 55.00, 0,       // Dm (D2, D2, F2, A1)
  58.27, 0, 58.27, 0, 73.42, 0, 87.31, 0,       // Bb (Bb1, Bb1, D2, F2)
  49.00, 0, 49.00, 0, 58.27, 0, 73.42, 0,       // Gm (G1, G1, Bb1, D2)
  55.00, 0, 69.30, 0, 82.41, 0, 58.27, 0        // A7(b9) (A1, C#2, E2, Bb1)
];

// Eerie music-box arpeggios with mystical chromatic tensions
const BGM_ARPEGGIOS = [
  293.66, 349.23, 440.00, 587.33, 440.00, 349.23, 440.00, 554.37, // Dm (D4-F4-A4-D5 with C#5 ghost)
  293.66, 349.23, 466.16, 587.33, 466.16, 349.23, 466.16, 622.25, // Bb (Bb4 with Eb5 passing)
  293.66, 392.00, 466.16, 587.33, 466.16, 392.00, 466.16, 587.33, // Gm
  277.18, 329.63, 440.00, 554.37, 466.16, 349.23, 440.00, 554.37  // A7(b9) haunted finish
];

// Haunting Halloween Lead Melody (Celesta & Ghostly Theremin Chime)
const BGM_MELODY = {
  0: 587.33,   // D5
  2: 440.00,   // A4
  4: 698.46,   // F5
  6: 659.25,   // E5
  8: 587.33,   // D5
  10: 466.16,  // Bb4
  12: 587.33,  // D5
  14: 523.25,  // C5
  16: 466.16,  // Bb4
  18: 392.00,  // G4
  20: 466.16,  // Bb4
  22: 587.33,  // D5
  24: 554.37,  // C#5 (Haunting harmonic minor leading tone)
  26: 659.25,  // E5
  28: 440.00,  // A4
  30: 554.37   // C#5
};

export class SoundSystem {
  /**
   * @param {Object} [options={}]
   * @param {number} [options.masterVolume=0.4] Master volume (0.0 to 1.0)
   * @param {boolean} [options.autoUnlock=true] Whether to listen for window user gestures to resume AudioContext
   */
  constructor(options = {}) {
    this.volume = options.masterVolume !== undefined ? Math.max(0, Math.min(1, options.masterVolume)) : 0.4;
    this.sfxVolume = options.sfxVolume !== undefined ? Math.max(0, Math.min(1, options.sfxVolume)) : 1;
    this.catVolume = options.catVolume !== undefined ? Math.max(0, Math.min(1, options.catVolume)) : 1;
    this.isMuted = false;

    /** @type {AudioContext|null} */
    this.ctx = null;
    /**
     * Sound-effects bus. Every SFX voice connects here, so its gain is the SFX volume.
     * @type {GainNode|null}
     */
    this.masterGain = null;
    /**
     * Final output stage (master volume + mute) shared by the SFX bus and the music bus.
     * @type {GainNode|null}
     */
    this.outputGain = null;
    /**
     * Momo's voice (meow / purr / hiss / hurt cry). Has its own volume and feeds the output stage directly,
     * so it is independent of both the SFX volume and the music volume.
     * @type {GainNode|null}
     */
    this.catGain = null;
    /** @type {DynamicsCompressorNode|null} */
    this.compressor = null;
    /** Capture tap for the best-moment recorder (built on first use, see getRecordingTrack) */
    this._recordDest = null;
    /** Mute gate of that tap: the tap sits before the output stage, so it needs its own mute */
    this._recordGain = null;

    // Active continuous draw voice state
    this._drawVoice = null;
    this._drawFadeTimeout = null;
    this._lastDrawX = null;
    this._lastDrawY = null;
    this._lastDrawTime = null;

    // Background Music (BGM) Procedural Synthesizer & Authentic Audio state
    this.bgmGain = null;
    this.bgmVolume = options.bgmVolume !== undefined ? Math.max(0, Math.min(1, options.bgmVolume)) : 0.35;
    this.isBGMPlaying = false;
    this.isBGMPaused = false;
    this._bgmInterval = null;
    this._bgmNextNoteTime = 0;
    this._bgmStep = 0;

    // Authentic Google Doodle Halloween 2016 Audio Tracks (Buffer & Source tracking)
    this._audioBuffers = {};
    this._currentBGMSource = null;
    /** Playback speed of the music (1 = normal). Raised while the player is on their last heart. */
    this._bgmRate = 1;
    this._loadingTracks = {};
    /** name -> Date.now() of the last load that failed everywhere (see TRACK_RETRY_MS) */
    this._trackFailedAt = {};
    /** Folder that served the last track successfully (see AUDIO_PATHS) */
    this._audioPathHint = null;
    /** Latest scene preload; file requests themselves are deduplicated by _loadingTracks. */
    this._preloadChain = null;
    /** True while the audio thread is stopped because the page is hidden */
    this._suspendedForHidden = false;
    this._currentOneShots = [];
    // AudioScheduledSourceNodes are single-use; share decoded buffers and buses, bound live sources.
    this._voices = new Set();
    this.maxVoices = 48;
    this._voiceStats = { created: 0, stolen: 0, peak: 0 };
    this._cueGeneration = 0;

    // Real domestic cat recording buffer
    this._realCatBuffer = null;
    this._loadingRealCat = false;

    // Browser policy unlock state
    this._unlocked = false;
    this._unlockHandler = null;

    if (options.autoUnlock !== false) {
      this._setupAutoUnlock();
    }
  }

  /* -------------------------------------------------------------------------
   * AudioContext Lifecycle & Browser Autoplay Compliance
   * ------------------------------------------------------------------------- */

  get resources() { return this._resources ||= new ResourceScope(); }

  /** Release this instance permanently; async decoders and delayed sounds may finish after teardown. */
  destroy() {
    if (this._destroyed) return this._destroyPromise;
    this._destroyed = true;
    this._loadAbort?.abort();
    for (const controller of Object.values(this._trackControllers || {})) controller?.abort();
    if (typeof window !== 'undefined' && this._unlockHandler) {
      for (const type of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) {
        window.removeEventListener?.(type, this._unlockHandler, { capture: true });
      }
    }
    this._unlockHandler = null;
    this.stopBGM();
    this.stopOneShots();
    this.stopDraw();
    this.resources.dispose();
    const ctx = this.ctx;
    this.ctx = null;
    this._audioBuffers = {};
    this._loadingTracks = {};
    this._realCatBuffer = null;
    this._loadingRealCat = false;
    this._preloadChain = null;
    for (const track of this._recordDest?.stream?.getTracks?.() || []) track.stop();
    for (const key of ['masterGain', 'catGain', 'bgmGain', 'outputGain', 'compressor', '_recordDest', '_recordGain']) {
      try { this[key]?.disconnect?.(); } catch { /* context may already be closed */ }
      this[key] = null;
    }
    try { this._destroyPromise = Promise.resolve(ctx?.close?.()).catch(() => {}); }
    catch { this._destroyPromise = Promise.resolve(); }
    return this._destroyPromise;
  }

  /**
   * Lazily initialize AudioContext and master signal chain
   * @returns {AudioContext|null}
   */
  init() {
    if (this._destroyed) return null;
    if (this.ctx) {
      if ((this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') && !this._suspendedForHidden) {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      console.warn('[SoundSystem] Web Audio API is not supported in this browser environment.');
      return null;
    }

    try {
      this.ctx = new AudioContextClass({ latencyHint: 'interactive' });

      // Master Dynamics Compressor: prevents digital clipping/distortion when multiple SFX overlap
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-6, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(10, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      // Output stage: master volume + mute for everything the player hears
      this.outputGain = this.ctx.createGain();
      this.outputGain.gain.setValueAtTime(this.isMuted ? 0.0001 : this.volume, this.ctx.currentTime);

      // SFX bus: all sound effects connect to masterGain, so its gain is the SFX volume
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);

      // Cat voice bus: its own volume, straight into the output stage
      this.catGain = this.ctx.createGain();
      this.catGain.gain.setValueAtTime(this.catVolume, this.ctx.currentTime);
      this.catGain.connect(this.outputGain);

      // Connect: SFX bus -> Output -> Compressor -> Destination
      this.masterGain.connect(this.outputGain);
      this.outputGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // BGM Gain Node connected to the output stage (so master volume applies, SFX volume does not)
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.setValueAtTime(this.isMuted ? 0.0001 : this.bgmVolume, this.ctx.currentTime);
      this.bgmGain.connect(this.outputGain);

      // Preload audio immediately without waiting for user gesture
      this.preloadAudio();

      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().then(() => {
          this._didUnlock();
          this.preloadAudio();
          if (this.isBGMPlaying && !this.isBGMPaused) {
            this.resumeBGM();
          }
        }).catch(() => {});
      } else {
        this._didUnlock();
        this.preloadAudio();
      }
    } catch (err) {
      console.warn('[SoundSystem] Failed to initialize AudioContext:', err);
    }

    return this.ctx;
  }

  /**
   * Ensure AudioContext is instantiated and running before generating audio
   * @private
   * @returns {boolean} True if ready to play audio
   */
  _ensureReady() {
    if (this._destroyed || this.isMuted) return false;
    // Page hidden: a late timer (a meow scheduled before the tab was left) must not wake the audio thread again
    if (this._suspendedForHidden) return false;

    if (!this.ctx) {
      this.init();
    }

    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().then(() => {
        this._didUnlock();
      }).catch(() => {});
      // Never queue stale combat cues behind an autoplay prompt.
      return this.ctx.state === 'running';
    }

    return this.ctx.state === 'running';
  }

  _didUnlock() {
    if (this._destroyed || this._suspendedForHidden || this.ctx?.state !== 'running') return;
    this._unlocked = true;
    if (this._unlockHandler && typeof window !== 'undefined') {
      for (const type of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) {
        window.removeEventListener?.(type, this._unlockHandler, { capture: true });
      }
      this._unlockHandler = null;
    }
  }

  /** Bound both sprite and procedural SFX, including scheduled voices. Music/drawing have fixed budgets. */
  _createVoice(kind = 'oscillator') {
    while (this._voices.size >= this.maxVoices) {
      const oldest = this._voices.values().next().value;
      try { oldest.stop(0); } catch { /* already ended */ }
      oldest.onended?.();
      this._releaseVoice(oldest);
      this._voiceStats.stolen++;
    }
    const source = kind === 'buffer' ? this.ctx.createBufferSource() : this.ctx.createOscillator();
    this._voices.add(source);
    this._voiceStats.created++;
    this._voiceStats.peak = Math.max(this._voiceStats.peak, this._voices.size);
    source.addEventListener?.('ended', () => this._releaseVoice(source), { once: true });
    return source;
  }

  _releaseVoice(source) {
    this._voices.delete(source);
    try { source.disconnect(); } catch { /* closed context */ }
  }

  getAudioStats() {
    return { ...this._voiceStats, active: this._voices.size, maxVoices: this.maxVoices,
      contextState: this.ctx?.state || 'uninitialized',
      baseLatencyMs: this.ctx?.baseLatency != null ? this.ctx.baseLatency * 1000 : null,
      outputLatencyMs: this.ctx?.outputLatency != null ? this.ctx.outputLatency * 1000 : null };
  }

  /**
   * Setup global user-gesture listeners to automatically resume AudioContext
   * @private
   */
  _setupAutoUnlock() {
    if (typeof window === 'undefined') return;

    const unlockEvents = ['pointerdown', 'mousedown', 'touchstart', 'keydown'];

    this._unlockHandler = () => {
      if (this._destroyed) return;
      if (!this.ctx) {
        this.init();
      } else if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().then(() => {
          this._didUnlock();
          this.preloadAudio();
          if (this.isBGMPlaying && !this.isBGMPaused) {
            this.resumeBGM();
          }
        }).catch(() => {});
      } else {
        this._didUnlock();
        this.preloadAudio();
      }
    };

    unlockEvents.forEach(evt => {
      window.addEventListener(evt, this._unlockHandler, { capture: true, passive: true });
    });
  }

  /**
   * The page was hidden (tab switch, screen lock, app backgrounded): stop the audio thread so a hidden game costs
   * no CPU or battery and cannot make noise. Harmless before audio was ever started.
   */
  suspendForHidden() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || typeof ctx.suspend !== 'function') return;
    this._suspendedForHidden = true;
    try {
      const p = ctx.suspend();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* a context that cannot be suspended just keeps running */ }
  }

  /** The page is visible again: restart the audio thread if (and only if) we were the ones who stopped it */
  resumeFromHidden() {
    if (!this._suspendedForHidden) return;
    this._suspendedForHidden = false;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'suspended' || typeof ctx.resume !== 'function') return;
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* the unlock handlers will restart it on the next gesture */ }
  }

  /**
   * Explicitly resume AudioContext (returns Promise)
   * @returns {Promise<string>}
   */
  async resume() {
    const ctx = this.init();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
      this._didUnlock();
    }
    return ctx ? ctx.state : 'unsupported';
  }

  /**
   * Set Master Volume (0.0 to 1.0)
   * @param {number} val 
   */
  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    const out = this.outputGain || this.masterGain;
    if (out && this.ctx) {
      const now = this.ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.linearRampToValueAtTime(
        this.isMuted ? 0.0001 : this.volume,
        now + 0.05
      );
    }
  }

  /**
   * Set sound-effects volume (0.0 to 1.0), independent of the music volume
   * @param {number} val
   */
  setSfxVolume(val) {
    this.sfxVolume = Math.max(0, Math.min(1, val));
    if (this.outputGain && this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(this.sfxVolume, now + 0.05);
    }
  }

  /**
   * Set the volume of Momo's voice (0.0 to 1.0), independent of SFX and music
   * @param {number} val
   */
  setCatVolume(val) {
    this.catVolume = Math.max(0, Math.min(1, val));
    if (this.catGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.catGain.gain.cancelScheduledValues(now);
      this.catGain.gain.linearRampToValueAtTime(this.catVolume, now + 0.05);
    }
  }

  /**
   * Toggle mute state
   * @returns {boolean} New isMuted state
   */
  toggleMute() {
    return this.setMute(!this.isMuted);
  }

  /**
   * Set mute state explicitly
   * @param {boolean} muted 
   * @returns {boolean}
   */
  setMute(muted) {
    this.isMuted = !!muted;
    const out = this.outputGain || this.masterGain;
    if (out && this.ctx) {
      const now = this.ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.linearRampToValueAtTime(
        this.isMuted ? 0.0001 : this.volume,
        now + 0.05
      );
    }
    if (this.bgmGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.linearRampToValueAtTime(
        this.isMuted ? 0.0001 : this.bgmVolume,
        now + 0.05
      );
    }
    if (this._recordGain && this.ctx) {
      const now = this.ctx.currentTime;
      this._recordGain.gain.cancelScheduledValues(now);
      this._recordGain.gain.linearRampToValueAtTime(this.isMuted ? 0 : 1, now + 0.05);
    }
    if (this.isMuted) {
      this.stopDraw();
    }
    return this.isMuted;
  }

  /**
   * A fresh audio track carrying everything the game plays (music, SFX, Momo), for the best-moment recorder.
   *
   * The tap sits on the three source buses, before the output stage, so the clip's loudness does not follow the
   * Master Volume slider; the mute button still silences it through the tap's own gate (_recordGain). A private
   * compressor keeps overlapping effects from clipping. The caller owns the returned track and may stop() it: it is a clone,
   * so the shared graph keeps working for the next run.
   * @returns {MediaStreamTrack|null} null where MediaStreamAudioDestinationNode is not available
   */
  getRecordingTrack() {
    try {
      const ctx = this.ctx || this.init();
      if (!ctx || typeof ctx.createMediaStreamDestination !== 'function') return null;

      if (!this._recordDest) {
        const dest = ctx.createMediaStreamDestination();
        if (!dest || !dest.stream || typeof dest.stream.getAudioTracks !== 'function') return null;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-6, ctx.currentTime);
        comp.knee.setValueAtTime(10, ctx.currentTime);
        comp.ratio.setValueAtTime(4, ctx.currentTime);
        comp.attack.setValueAtTime(0.003, ctx.currentTime);
        comp.release.setValueAtTime(0.12, ctx.currentTime);
        const rec = ctx.createGain();
        rec.gain.setValueAtTime(this.isMuted ? 0 : 1, ctx.currentTime);
        rec.connect(comp);
        comp.connect(dest);
        for (const bus of [this.masterGain, this.catGain, this.bgmGain]) {
          if (bus) bus.connect(rec);
        }
        this._recordDest = dest;
        this._recordGain = rec;
      }

      const track = this._recordDest.stream.getAudioTracks()[0];
      if (!track) return null;
      return typeof track.clone === 'function' ? track.clone() : null;
    } catch (err) {
      return null;
    }
  }

  /**
   * Cut off the one-shot sounds that are still playing (fanfares, jingles). Music is left to pauseBGM/stopBGM.
   */
  stopOneShots() {
    this._cueGeneration++;
    const playing = this._currentOneShots.slice();
    this._currentOneShots.length = 0;
    for (const src of playing) {
      try { src.stop(0); } catch (e) { /* already finished */ }
      src.onended?.();
    }
    for (const source of this._voices) {
      try { source.stop(0); } catch { /* already finished */ }
      source.onended?.();
      this._releaseVoice(source);
    }
  }

  _scheduleCue(callback, delay) {
    const generation = this._cueGeneration;
    return this.resources.timeout(() => {
      if (generation === this._cueGeneration) callback();
    }, delay);
  }

  /* -------------------------------------------------------------------------
   * 1. soundDraw(speed): Âm gió rít nhẹ, tần số thay đổi theo tốc độ chuột
   * ------------------------------------------------------------------------- */

  /**
   * Plays/modulates continuous rushing wind whoosh tracking gesture drawing speed.
   * Uses dual detuned oscillators (Sine + Triangle) routed through a resonant
   * bandpass filter. Pitch and filter resonance scale dynamically with velocity.
   * 
   * @param {number} [speed=0] Speed in pixels per second or normalized velocity (0 - 2000+)
   */
  soundDraw(speed = 0) {
    if (!this._ensureReady()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Normalize velocity factor between 0.0 and 1.0 (saturates around 1800 px/s)
    const normSpeed = Math.min(1.0, Math.max(0.0, speed / 1800));

    // Dynamic acoustic properties
    // Base frequency: 220Hz (gentle breeze) up to 960Hz (rushing gale whistle)
    const targetFreq = 220 + normSpeed * 740;
    // Resonant bandpass filter center: 380Hz up to 2100Hz
    const targetFilterCutoff = 380 + normSpeed * 1720;
    // Target gain: whisper quiet at standstill up to 0.18 when dashing
    const targetGain = normSpeed > 0.03 ? (0.02 + normSpeed * 0.16) : 0.0001;

    // Lazily create continuous voice if not existing or stopped
    if (!this._drawVoice) {
      try {
        const osc1 = ctx.createOscillator(); // Fundamental whistling wave
        const osc2 = ctx.createOscillator(); // Detuned air turbulence wave
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(targetFreq, now);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(targetFreq * 1.015, now); // +25 cents detune for breathy shimmer

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(targetFilterCutoff, now);
        filter.Q.setValueAtTime(3.2, now); // Resonant airy whistle

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(targetGain, now + 0.04);

        // Routing: [osc1, osc2] -> filter -> gain -> masterGain
        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc1.start(now);
        osc2.start(now);

        this._drawVoice = { osc1, osc2, filter, gain };
      } catch (e) {
        return;
      }
    } else {
      // Modulate running voice with micro-ramps (40ms) to ensure smooth glide without clicks
      const { osc1, osc2, filter, gain } = this._drawVoice;

      osc1.frequency.cancelScheduledValues(now);
      osc1.frequency.linearRampToValueAtTime(targetFreq, now + 0.04);

      osc2.frequency.cancelScheduledValues(now);
      osc2.frequency.linearRampToValueAtTime(targetFreq * 1.015, now + 0.04);

      filter.frequency.cancelScheduledValues(now);
      filter.frequency.linearRampToValueAtTime(targetFilterCutoff, now + 0.04);

      gain.gain.cancelScheduledValues(now);
      gain.gain.linearRampToValueAtTime(targetGain, now + 0.04);
    }

    // Auto-silence voice if no subsequent motion received within 120ms
    if (this._drawFadeTimeout) {
      this.resources.clearTimeout(this._drawFadeTimeout);
    }
    this._drawFadeTimeout = this.resources.timeout(() => {
      this.stopDraw();
    }, 120);
  }

  /**
   * Helper to feed raw coordinate updates into soundDraw, computing speed automatically
   * @param {number} x Current X
   * @param {number} y Current Y
   */
  feedDrawCoord(x, y) {
    const nowTime = performance.now();
    // Phones report pointer moves at 60-120 Hz. Each soundDraw() call schedules 8 AudioParam ramps and resets a
    // timer, while the sound itself glides over 40 ms anyway, so updating at ~40 Hz is audibly identical.
    // Skipping leaves the previous sample in place so the measured speed still spans the whole interval.
    if (this._lastDrawTime !== null && this._lastDrawTime !== undefined && nowTime - this._lastDrawTime < 25) {
      return;
    }
    if (this._lastDrawX !== null && this._lastDrawY !== null && this._lastDrawTime !== null) {
      const dt = Math.max(0.001, (nowTime - this._lastDrawTime) / 1000);
      const dx = x - this._lastDrawX;
      const dy = y - this._lastDrawY;
      const dist = Math.hypot(dx, dy);
      const speed = dist / dt; // pixels per second
      this.soundDraw(speed);
    } else {
      this.soundDraw(100);
    }
    this._lastDrawX = x;
    this._lastDrawY = y;
    this._lastDrawTime = nowTime;
  }

  /**
   * Smoothly fades out and closes active drawing wind voice
   */
  stopDraw() {
    this._lastDrawX = null;
    this._lastDrawY = null;
    this._lastDrawTime = null;

    if (this._drawFadeTimeout) {
      this.resources.clearTimeout(this._drawFadeTimeout);
      this._drawFadeTimeout = null;
    }

    if (!this._drawVoice || !this.ctx) return;

    const { osc1, osc2, gain } = this._drawVoice;
    const now = this.ctx.currentTime;

    gain.gain.cancelScheduledValues(now);
    gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);

    this.resources.timeout(() => {
      try {
        osc1.stop();
        osc2.stop();
        osc1.disconnect();
        osc2.disconnect();
      } catch (e) {}
    }, 90);

    this._drawVoice = null;
  }

  /* -------------------------------------------------------------------------
   * 2. soundSpellSuccess(): Tiếng nổ phép giòn, âm sắc crystal/chime (800Hz - 1600Hz)
   * ------------------------------------------------------------------------- */

  /**
   * Plays a crisp magical burst accompanied by high-register crystalline chiming harmonics.
   * Architecture:
   * Layer A: Crisp snap/percussive click (2400Hz -> 600Hz in 25ms).
   * Layer B: Crystalline chime triad in 800Hz - 1600Hz range with bell-like exponential decay.
   * Layer C: Shimmering highpass sparkle overtone.
   * 
   * @param {string} [gesture='default'] Optional rune ID for subtle melodic variations
   */
  soundSpellSuccess(gesture = 'default') {
    if (!this._ensureReady()) return;

    if (gesture === 'lightning') {
      this.soundLightning();
    }

    // Authentic Google Doodle SFX Sprite
    let spriteKey = 'spell_slash';
    if (gesture === 'heart') spriteKey = 'spell_heart';
    else if (gesture === 'lightning') spriteKey = 'spell_lightning';

    if (this.playAudioSprite(spriteKey, 0.95)) {
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // --- Layer A: Crisp Arcane Snap Transient ("Tiếng nổ phép thuật giòn") ---
    const snapOsc = this._createVoice();
    const snapGain = ctx.createGain();
    const snapFilter = ctx.createBiquadFilter();

    snapOsc.type = 'triangle';
    // Rapid downward sweep for snappy percussive bite
    snapOsc.frequency.setValueAtTime(2600, now);
    snapOsc.frequency.exponentialRampToValueAtTime(450, now + 0.035);

    snapFilter.type = 'highpass';
    snapFilter.frequency.setValueAtTime(600, now);

    snapGain.gain.setValueAtTime(0.32, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    snapOsc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(this.masterGain);

    snapOsc.start(now);
    snapOsc.stop(now + 0.05);

    // --- Layer B: High Crystal Chimes (800Hz - 1600Hz) ---
    // Frequency chords tuned to pure crystalline Pythagorean & Just intonations
    let chimePitches = [880, 1108.73, 1318.51, 1567.98]; // A5, C#6, E6, G6 (Crystal Major 7th)

    if (gesture === 'caret') {
      chimePitches = [987.77, 1244.51, 1479.98, 1661.22]; // High Apex Chime
    } else if (gesture === 'v_shape') {
      chimePitches = [830.61, 1046.50, 1244.51, 1479.98]; // Deep Resonant Chime
    } else if (gesture === 'lightning') {
      chimePitches = [1046.50, 1318.51, 1567.98, 1760.00]; // Electric Brilliant Chime
    } else if (gesture === 'heart') {
      chimePitches = [880, 1174.66, 1396.91, 1567.98]; // Fairy Blessing Chime
    } else if (gesture === 'circle') {
      chimePitches = [1046.50, 1318.51, 1567.98, 2093.00]; // High Icy Crystalline Chime
      this.soundFreeze();
    } else if (gesture === 'spiral') {
      chimePitches = [523.25, 659.25, 783.99, 1046.50]; // Tempest Gale Chime
      this.soundBlast();
    }

    chimePitches.forEach((freq, idx) => {
      const chimeOsc = this._createVoice();
      const chimeGain = ctx.createGain();
      const chimeFilter = ctx.createBiquadFilter();

      // Sine wave with slight triangle overtone for metallic crystal shimmer
      chimeOsc.type = idx % 2 === 0 ? 'sine' : 'triangle';

      // Micro-slide upward at attack (giving glass tension release sensation)
      chimeOsc.frequency.setValueAtTime(freq * 0.98, now + idx * 0.015);
      chimeOsc.frequency.exponentialRampToValueAtTime(freq, now + idx * 0.015 + 0.04);

      // Peaking filter to enhance crystal brilliance around 1400Hz
      chimeFilter.type = 'peaking';
      chimeFilter.frequency.setValueAtTime(1400, now);
      chimeFilter.Q.setValueAtTime(4.5, now);
      chimeFilter.gain.setValueAtTime(6, now);

      const startTime = now + idx * 0.018; // Staggered arpeggiated strike
      const duration = 0.42 + idx * 0.08;

      chimeGain.gain.setValueAtTime(0.0001, startTime);
      chimeGain.gain.linearRampToValueAtTime(0.18 / (1 + idx * 0.25), startTime + 0.012);
      chimeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      chimeOsc.connect(chimeFilter);
      chimeFilter.connect(chimeGain);
      chimeGain.connect(this.masterGain);

      chimeOsc.start(startTime);
      chimeOsc.stop(startTime + duration);
    });
  }

  /* -------------------------------------------------------------------------
   * 3. soundGhostVanish(): Tiếng quái tan biến (hạ tần số sweep down + Low-pass filter)
   * ------------------------------------------------------------------------- */

  /**
   * Plays the spectral dissolution sound of an enemy spirit vanishing into the nether.
   * Features a dual-oscillator pitch sweep downward coupled with a resonant Low-Pass filter
   * closing down dramatically (2200Hz down to 80Hz) to produce an eerie hollow "whooomph" suction.
   */
  soundGhostVanish() {
    if (!this._ensureReady()) return;

    if (this.playAudioSprite('ghost_vanish', 0.9)) {
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 0.45;

    // Rich harmonic oscillator (Sawtooth + Triangle) to provide rich material for Low-Pass filter
    const osc1 = this._createVoice();
    const osc2 = this._createVoice();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    // Pitch sweep down: 560Hz down to sub-bass 55Hz
    osc1.frequency.setValueAtTime(560, now);
    osc1.frequency.exponentialRampToValueAtTime(55, now + duration);

    // Detuned second oscillator (-14 cents) for eerie ethereal beating
    osc2.frequency.setValueAtTime(550, now);
    osc2.frequency.exponentialRampToValueAtTime(50, now + duration);

    // Resonant Low-Pass Filter sweeping down from 2400Hz to 80Hz
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(4.8, now); // Accentuated resonance gives the ghost "whoosh" vocal formant
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + duration);

    // Amplitude envelope: instant swell then smooth dissolution
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Routing
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration);
    osc2.stop(now + duration);
  }

  /* -------------------------------------------------------------------------
   * 3B. Monster Sounds: Ghost Attack, Boss Roar, Boss Defeat & Rune Impact
   * ------------------------------------------------------------------------- */

  /**
   * Plays the aggressive lunging attack screech of a ghost when striking the player.
   * Google Doodle authentic audio sprite Tb (57.571723s - 59.31322s in main.mp3).
   */
  soundGhostAttack() {
    if (!this._ensureReady()) return;

    if (this.playAudioSprite('ghost_attack', 1.0)) {
      return;
    }

    // Realistic procedural ghost screech / attack hiss fallback
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.36;

    const osc1 = this._createVoice();
    const osc2 = this._createVoice();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(860, now);
    osc1.frequency.exponentialRampToValueAtTime(170, now + dur);

    osc2.type = 'square';
    osc2.frequency.setValueAtTime(1216, now); // Tritone dissonant hiss
    osc2.frequency.exponentialRampToValueAtTime(240, now + dur);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + dur);
    filter.Q.setValueAtTime(3.4, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur);
    osc2.stop(now + dur);
  }

  /**
   * Plays the terrifying, echoing Boss apparition / entrance roar.
   * Google Doodle authentic audio sprite Pb (8.400s - 13.633s in end.mp3).
   */
  soundBossRoar() {
    if (!this._ensureReady()) return;

    if (this.playAudioSprite('boss_roar', 1.0) || this.playAudioSprite('boss_intro', 1.0)) {
      return;
    }

    // Procedural Fallback to apocalyptic drone & alarm
    this.soundBossCast();
  }

  /**
   * Alias for backward compatibility
   */
  soundBossIntro() {
    this.soundBossRoar();
  }

  /**
   * Plays the unique Boss defeat death roar corresponding to story level (1..5).
   * Level 1 (Librarian): kc (main.mp3, 0 - 3.16s)
   * Level 2 (Chef): lc (main.mp3, 4.16 - 7.39s)
   * Level 3 (Planetarium): mc (main.mp3, 8.39 - 11.93s)
   * Level 4 (Coach): nc (main.mp3, 12.93 - 17.89s)
   * Level 5 (Master Boss): uc (main.mp3, 21.88 - 26.84s)
   * Also overlays the ghost dissolution pop (wc) matching Google Doodle halloween16.js.
   * 
   * @param {number} [level=1] Level index (1 to 5)
   */
  soundBossDefeat(level = 1) {
    if (!this._ensureReady()) return;

    const clampedLevel = Math.max(1, Math.min(5, Math.floor(level) || 1));
    const spriteKey = `boss_defeat_${clampedLevel}`;

    const playedRoar = this.playAudioSprite(spriteKey, 1.0);
    this.playAudioSprite('ghost_vanish', 0.85);

    if (playedRoar) return;

    // Procedural Cataclysmic Boss Defeat Roar Fallback
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 1.1;

    // Sub-bass quake
    const subOsc = this._createVoice();
    const subGain = ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(115, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + dur);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.55, now + 0.04);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + dur);

    // Resonant monster death howl
    const roarOsc = this._createVoice();
    const roarFilter = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();

    roarOsc.type = 'sawtooth';
    roarOsc.frequency.setValueAtTime(320, now);
    roarOsc.frequency.exponentialRampToValueAtTime(55, now + dur * 0.8);

    roarFilter.type = 'lowpass';
    roarFilter.frequency.setValueAtTime(1100, now);
    roarFilter.frequency.exponentialRampToValueAtTime(80, now + dur * 0.8);
    roarFilter.Q.setValueAtTime(4.2, now);

    roarGain.gain.setValueAtTime(0.38, now);
    roarGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);

    roarOsc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(this.masterGain);

    roarOsc.start(now);
    roarOsc.stop(now + dur * 0.8);
  }

  /**
   * Plays a crisp magical rune impact transient when an enemy takes damage (loses a symbol),
   * distinctly different from full ghost death dissolution.
   * 
   * @param {string} [gesture='default']
   */
  soundEnemyHit(gesture = 'default') {
    if (!this._ensureReady()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = this._createVoice();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.045);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, now);
    filter.Q.setValueAtTime(2.6, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Plays an ethereal spooky formant whoosh when a ghost manifests / spawns.
   */
  soundGhostSpawn() {
    if (!this._ensureReady()) return;
    const time = performance.now();
    if (time - (this._lastSpawnCue ?? -Infinity) < 65) return;
    this._lastSpawnCue = time;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.26;

    const osc = this._createVoice();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.1);
    osc.frequency.exponentialRampToValueAtTime(200, now + dur);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.Q.setValueAtTime(3.6, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + dur);
  }

  /* -------------------------------------------------------------------------
   * 4. soundDamage(): Âm trầm giáng mạnh báo hiệu người chơi bị đánh trúng
   * ------------------------------------------------------------------------- */

  /**
   * Plays a heavy, visceral sub-bass impact alerting that the player has taken damage.
   * Architecture:
   * Layer A: Heavy Sub-bass punch (190Hz dropping to 36Hz in 60ms).
   * Layer B: Saturated crunch body (distorted low saw 85Hz -> 28Hz).
   * Layer C: Snappy slap transient (280Hz -> 60Hz in 25ms).
   */
  soundDamage() {
    if (!this._ensureReady()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 0.42;

    // --- Layer A: Sub-bass Punch (Body Impact) ---
    const subOsc = this._createVoice();
    const subGain = ctx.createGain();

    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(190, now);
    subOsc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    subOsc.frequency.linearRampToValueAtTime(28, now + duration);

    subGain.gain.setValueAtTime(0.48, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);

    subOsc.start(now);
    subOsc.stop(now + duration);

    // --- Layer B: Saturated Low Sawtooth (Visceral Crunch) ---
    const sawOsc = this._createVoice();
    const sawFilter = ctx.createBiquadFilter();
    const sawGain = ctx.createGain();

    sawOsc.type = 'sawtooth';
    sawOsc.frequency.setValueAtTime(95, now);
    sawOsc.frequency.exponentialRampToValueAtTime(32, now + 0.28);

    sawFilter.type = 'lowpass';
    sawFilter.frequency.setValueAtTime(260, now);
    sawFilter.Q.setValueAtTime(2.5, now);

    sawGain.gain.setValueAtTime(0.35, now);
    sawGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    sawOsc.connect(sawFilter);
    sawFilter.connect(sawGain);
    sawGain.connect(this.masterGain);

    sawOsc.start(now);
    sawOsc.stop(now + 0.3);

    // --- Layer C: Sharp Slap Transient ---
    const slapOsc = this._createVoice();
    const slapGain = ctx.createGain();

    slapOsc.type = 'square';
    slapOsc.frequency.setValueAtTime(320, now);
    slapOsc.frequency.exponentialRampToValueAtTime(70, now + 0.028);

    slapGain.gain.setValueAtTime(0.22, now);
    slapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    slapOsc.connect(slapGain);
    slapGain.connect(this.masterGain);

    slapOsc.start(now);
    slapOsc.stop(now + 0.035);

    // Complement impact punch with Momo's startled hurt cry
    if (!this.playAudioSprite('cat_hurt', 1.0, this.catGain)) {
      this.soundCatMeow('hurt');
    }
  }

  /* -------------------------------------------------------------------------
   * Feline SFX: Âm thanh tiếng mèo Momo (Meow, Purr, Hiss)
   * ------------------------------------------------------------------------- */

  /**
   * Authentic procedural cat meow synthesizer for Momo.
   * Emulates feline vocal cord harmonics and formant mouth vowel sweeps ('M-E-O-W').
   * @param {'cheerful'|'cute'|'triumphant'|'hurt'} [variant='cheerful']
   */
  soundCatMeow(variant = 'cheerful') {
    if (!this._ensureReady()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (variant === 'hurt') {
      // Startled hurt cat cry ("Yowww!")
      const duration = 0.38;
      const osc = this._createVoice();
      const osc2 = this._createVoice();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(940, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + duration);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(470, now);
      osc2.frequency.exponentialRampToValueAtTime(180, now + duration);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
      filter.frequency.exponentialRampToValueAtTime(1200, now + duration);
      filter.Q.setValueAtTime(2.5, now);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.55, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.catGain || this.masterGain);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + duration);
      osc2.stop(now + duration);
      return;
    }

    if (variant === 'cute') {
      // Short playful kitten chirp ("Mew! / Nya!")
      const duration = 0.26;
      const osc = this._createVoice();
      const subOsc = this._createVoice();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      // Pitch sweep: 620Hz -> 940Hz -> 760Hz
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(760, now + duration);

      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(620, now);
      subOsc.frequency.exponentialRampToValueAtTime(940, now + 0.09);
      subOsc.frequency.exponentialRampToValueAtTime(760, now + duration);

      // Resonant lowpass to shape feline nasal formant without cutting fundamental
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.1);
      filter.frequency.linearRampToValueAtTime(1800, now + duration);
      filter.Q.setValueAtTime(2.8, now);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.55, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(filter);
      subOsc.connect(filter);
      filter.connect(gain);
      gain.connect(this.catGain || this.masterGain);

      osc.start(now);
      subOsc.start(now);
      osc.stop(now + duration);
      subOsc.stop(now + duration);
      return;
    }

    if (variant === 'triumphant') {
      // Joyous melodic double-meow ("Mew-meoww!") for Victory/Wave clear
      const duration = 0.52;
      const osc = this._createVoice();
      const osc2 = this._createVoice();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      // Two-phase pitch envelope
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(780, now + 0.12);
      osc.frequency.linearRampToValueAtTime(620, now + 0.22);
      osc.frequency.linearRampToValueAtTime(920, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(640, now + duration);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(260, now);
      osc2.frequency.linearRampToValueAtTime(390, now + 0.12);
      osc2.frequency.linearRampToValueAtTime(310, now + 0.22);
      osc2.frequency.linearRampToValueAtTime(460, now + 0.35);
      osc2.frequency.exponentialRampToValueAtTime(320, now + duration);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.linearRampToValueAtTime(3000, now + 0.3);
      filter.frequency.linearRampToValueAtTime(1600, now + duration);
      filter.Q.setValueAtTime(2.6, now);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.54, now + 0.05);
      gain.gain.setValueAtTime(0.54, now + 0.32);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.catGain || this.masterGain);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + duration);
      osc2.stop(now + duration);
      return;
    }

    // Authentic real cat meowing recording for 'cheerful'
    if (variant === 'cheerful') {
      if (this._realCatBuffer && this.ctx && !this.isMuted) {
        try {
          const src = this._createVoice('buffer');
          src.buffer = this._realCatBuffer;
          const gain = this.ctx.createGain();
          gain.gain.setValueAtTime(this.isMuted ? 0.0001 : 0.48, now);
          src.connect(gain);
          gain.connect(this.catGain || this.masterGain);
          src.onended = () => { this._releaseVoice(src); gain.disconnect(); src.buffer = null; src.onended = null; };
          src.start(now);
          return;
        } catch (err) {}
      } else {
        if (this._destroyed) return;
    this._preloadRealCatAudio();
      }
    }

    // Procedural fallback for 'cheerful' / 'nyan' ("M-E-O-W")
    const duration = 0.44;
    const osc = this._createVoice();
    const oscSub = this._createVoice();
    const lfo = this._createVoice();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    // 5.2Hz subtle feline vocal vibrato
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.2, now);
    lfoGain.gain.setValueAtTime(16, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfoGain.connect(oscSub.frequency);

    // Rich glottal sound: Sawtooth (harmonics) + Triangle (round fundamental)
    osc.type = 'sawtooth';
    oscSub.type = 'triangle';

    // Vocal contour: 460Hz (m-) -> 820Hz (-e-o-) -> 540Hz (-w)
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(820, now + 0.15);
    osc.frequency.setValueAtTime(800, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(540, now + duration);

    oscSub.frequency.setValueAtTime(460, now);
    oscSub.frequency.exponentialRampToValueAtTime(820, now + 0.15);
    oscSub.frequency.setValueAtTime(800, now + 0.22);
    oscSub.frequency.exponentialRampToValueAtTime(540, now + duration);

    // Lowpass filter sweeping from 1600Hz to 3200Hz then down to 1400Hz (vowel formant mouth opening/closing)
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.linearRampToValueAtTime(3200, now + 0.16);
    filter.frequency.linearRampToValueAtTime(1400, now + duration);
    filter.Q.setValueAtTime(2.6, now);

    // Ample gain so it sounds loud, distinct, and charming
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.58, now + 0.05);
    gain.gain.setValueAtTime(0.55, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    oscSub.connect(filter);
    filter.connect(gain);
    gain.connect(this.catGain || this.masterGain);

    lfo.start(now);
    osc.start(now);
    oscSub.start(now);
    lfo.stop(now + duration);
    osc.stop(now + duration);
    oscSub.stop(now + duration);
  }

  /**
   * Soothing procedural cat purr synthesizer for Heart ❤️ heal recovery.
   * Emulates low 25Hz amplitude-modulated purring vibration.
   * @param {number} [duration=0.9]
   */
  soundCatPurr(duration = 0.9) {
    if (!this._ensureReady()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const baseOsc = this._createVoice();
    const purrLfo = this._createVoice();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const masterPurrGain = ctx.createGain();

    // 25Hz purr rhythmic rumble
    purrLfo.type = 'sine';
    purrLfo.frequency.setValueAtTime(25, now);

    baseOsc.type = 'sawtooth';
    baseOsc.frequency.setValueAtTime(110, now);
    baseOsc.frequency.linearRampToValueAtTime(95, now + duration);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, now);
    filter.Q.setValueAtTime(2.0, now);

    lfoGain.gain.setValueAtTime(0.65, now);
    purrLfo.connect(lfoGain.gain);

    baseOsc.connect(filter);
    filter.connect(lfoGain);

    masterPurrGain.gain.setValueAtTime(0.01, now);
    masterPurrGain.gain.linearRampToValueAtTime(0.48, now + 0.12);
    masterPurrGain.gain.linearRampToValueAtTime(0.45, now + duration * 0.7);
    masterPurrGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    lfoGain.connect(masterPurrGain);
    masterPurrGain.connect(this.catGain || this.masterGain);

    purrLfo.start(now);
    baseOsc.start(now);
    purrLfo.stop(now + duration);
    baseOsc.stop(now + duration);
  }

  /**
   * Sharp, defensive cat hiss for taking damage ("Khèèè!")
   */
  soundCatHiss() {
    if (!this._ensureReady()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 0.32;

    const noiseOsc = this._createVoice();
    const noiseFilter = ctx.createBiquadFilter();
    const hissGain = ctx.createGain();

    // Resonant sweep creating breathy hiss
    noiseOsc.type = 'sawtooth';
    noiseOsc.frequency.setValueAtTime(820, now);
    noiseOsc.frequency.linearRampToValueAtTime(450, now + duration);

    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(3400, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(5600, now + 0.08);
    noiseFilter.frequency.linearRampToValueAtTime(2800, now + duration);
    noiseFilter.Q.setValueAtTime(3.8, now);

    hissGain.gain.setValueAtTime(0.01, now);
    hissGain.gain.linearRampToValueAtTime(0.22, now + 0.03);
    hissGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noiseOsc.connect(noiseFilter);
    noiseFilter.connect(hissGain);
    hissGain.connect(this.catGain || this.masterGain);

    noiseOsc.start(now);
    noiseOsc.stop(now + duration);
  }

  /* -------------------------------------------------------------------------
   * 5. soundBossCast(): Âm báo động cảnh báo đòn đánh diện rộng của Boss
   * ------------------------------------------------------------------------- */

  /**
   * Soft "lub-dub" heartbeat, played on a loop while Momo has one heart left.
   * @param {number} [intensity=1] 0..1 loudness
   */
  soundHeartbeat(intensity = 1) {
    if (!this._ensureReady()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const level = 0.5 * Math.max(0.2, Math.min(1, intensity));

    const thump = (time, freq, vol, dur) => {
      const osc = this._createVoice();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, time + dur);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    };

    thump(now, 74, level, 0.16);          // "lub"
    thump(now + 0.2, 62, level * 0.75, 0.2); // "dub"
  }

  /**
   * Plays an urgent, ominous klaxon alarm warning of an incoming Boss Area-of-Effect (AoE) attack.
   * Architecture:
   * 1. Three rapid piercing alert chirps (370Hz -> 520Hz, 440Hz -> 660Hz, 550Hz -> 880Hz).
   * 2. Menacing low sub-bass drone (55Hz) swelling underneath to build apocalyptic tension.
   */
  soundBossCast() {
    if (!this._ensureReady()) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // --- 1. Apocalyptic Sub-bass Drone Swell (55Hz / A1) ---
    const droneOsc = this._createVoice();
    const droneFilter = ctx.createBiquadFilter();
    const droneGain = ctx.createGain();

    droneOsc.type = 'sawtooth';
    droneOsc.frequency.setValueAtTime(55, now);
    droneOsc.frequency.linearRampToValueAtTime(45, now + 0.9);

    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(120, now);
    droneFilter.frequency.linearRampToValueAtTime(220, now + 0.6);
    droneFilter.frequency.linearRampToValueAtTime(60, now + 0.95);

    droneGain.gain.setValueAtTime(0.001, now);
    droneGain.gain.linearRampToValueAtTime(0.38, now + 0.55);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    droneOsc.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.masterGain);

    droneOsc.start(now);
    droneOsc.stop(now + 0.95);

    // --- 2. Three Escalating Alarm Pulses (Urgent Siren) ---
    const pulses = [
      { start: 0.00, f1: 370, f2: 540, dur: 0.16 },
      { start: 0.18, f1: 440, f2: 660, dur: 0.16 },
      { start: 0.36, f1: 550, f2: 880, dur: 0.28 }
    ];

    pulses.forEach((p) => {
      const pOsc = this._createVoice();
      const pSub = this._createVoice(); // Triton dissonant interval
      const pFilter = ctx.createBiquadFilter();
      const pGain = ctx.createGain();

      const pTime = now + p.start;

      pOsc.type = 'sawtooth';
      pOsc.frequency.setValueAtTime(p.f1, pTime);
      pOsc.frequency.exponentialRampToValueAtTime(p.f2, pTime + p.dur);

      // Minor second / tritone dissonance for alarm tension
      pSub.type = 'square';
      pSub.frequency.setValueAtTime(p.f1 * 1.414, pTime); // sqrt(2) = Tritone
      pSub.frequency.exponentialRampToValueAtTime(p.f2 * 1.414, pTime + p.dur);

      pFilter.type = 'bandpass';
      pFilter.frequency.setValueAtTime(900, pTime);
      pFilter.Q.setValueAtTime(4.0, pTime);

      pGain.gain.setValueAtTime(0.001, pTime);
      pGain.gain.linearRampToValueAtTime(0.24, pTime + 0.02);
      pGain.gain.exponentialRampToValueAtTime(0.001, pTime + p.dur);

      pOsc.connect(pFilter);
      pSub.connect(pFilter);
      filterConnect: pFilter.connect(pGain);
      pGain.connect(this.masterGain);

      pOsc.start(pTime);
      pSub.start(pTime);
      pOsc.stop(pTime + p.dur);
      pSub.stop(pTime + p.dur);
    });
  }

  /* -------------------------------------------------------------------------
   * Additional Arcade Gameplay SFX & Compatibility Bridge
   * ------------------------------------------------------------------------- */

  /**
   * Dynamic ascending combo chime (Google Doodle authentic combo sound sprites: Wb, Dc, Ec, Fc)
   * @param {number} comboCount 
   */
  soundCombo(comboCount) {
    if (!this._ensureReady()) return;
    const comboTier = comboCount >= 10 ? 4 : comboCount >= 6 ? 3 : comboCount >= 3 ? 2 : 1;
    if (this.playAudioSprite(`combo_${comboTier}`, 0.45 + comboTier * 0.08)) {
      return;
    }

    const baseFreq = 440;
    const semitones = Math.min(22, comboCount);
    const freq = baseFreq * Math.pow(2, semitones / 12);
    this._playTone(freq, 0.14, 'sine', 0.1 + comboTier * 0.015);
  }

  /**
   * Spell fizzle / gesture mismatch sound (Google Doodle authentic combo lost sound sprite Tb)
   */
  soundFizzle() {
    if (!this._ensureReady()) return;
    if (this.playAudioSprite('combo_fizzle', 0.85)) {
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = this._createVoice();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /**
   * Health restore fanfare
   */
  soundHeal() {
    if (!this._ensureReady()) return;
    if (this.playAudioSprite('spell_heart', 0.95)) return;

    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      this._scheduleCue(() => {
        this._playTone(freq, 0.32, 'sine', 0.18);
      }, idx * 60);
    });
  }

  /**
   * Game Over descending motif (plays authentic end.mp3 sprite if available)
   */
  soundGameOver() {
    if (!this._ensureReady()) return;
    if (this.playAudioSprite('game_over', 0.95)) return;
    if (this._playOneShotBuffer('end')) return;

    // Procedural melancholic descending motif fallback
    const sequence = [440, 392, 349.23, 293.66, 220];
    sequence.forEach((freq, idx) => {
      this._scheduleCue(() => {
        this._playTone(freq, 0.45, 'sine', 0.24);
      }, idx * 180);
    });
  }

  /**
   * Game start / story intro fanfare (plays authentic level_start / initial.mp3 if available)
   */
  soundStart() {
    if (!this._ensureReady()) return;
    if (this.playAudioSprite('level_start', 0.95)) return;
    if (this._playOneShotBuffer('initial')) return;

    // Procedural start fanfare fallback
    const sequence = [392, 523.25, 659.25, 783.99];
    sequence.forEach((freq, idx) => {
      this._scheduleCue(() => {
        this._playTone(freq, 0.25, 'triangle', 0.22);
      }, idx * 90);
    });
  }

  /**
   * Stage Victory fanfare (plays authentic victory.mp3 if available)
   */
  soundVictory() {
    if (!this._ensureReady()) return;
    if (this.playAudioSprite('victory', 1.0)) return;
    if (this._playOneShotBuffer('victory')) return;

    // Procedural victory chime fallback
    const sequence = [293.66, 369.99, 440.00, 587.33, 739.99, 880.00];
    sequence.forEach((freq, idx) => {
      this._scheduleCue(() => {
        this._playTone(freq, 0.35, 'triangle', 0.22);
      }, idx * 100);
    });
  }

  /**
   * Stage / Wave Cleared Fanfare (Google Doodle authentic level clear sprite Vb)
   */
  soundWaveComplete() {
    if (!this._ensureReady()) return;
    if (this.playAudioSprite('level_clear', 0.95)) return;

    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      this._scheduleCue(() => {
        this._playTone(freq, 0.3, 'triangle', 0.2);
      }, idx * 70);
    });
  }

  /**
   * Private helper to generate a pure tone with exponential envelope
   * @private
   */
  _playTone(freq, duration, type = 'sine', volume = 0.2) {
    if (!this._ensureReady()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = this._createVoice();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  /**
   * Powerful Thunderous Lightning Strike Sound Effect
   * Synthesizes electric arc zap, massive explosive thunderclap, sub-bass boom, and rolling thunder tail.
   */
  soundLightning() {
    if (!this._ensureReady()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. High-frequency electric zap / static crackle
    const zapOsc = this._createVoice();
    const zapGain = ctx.createGain();
    const zapFilter = ctx.createBiquadFilter();

    zapOsc.type = 'sawtooth';
    zapOsc.frequency.setValueAtTime(3200, now);
    zapOsc.frequency.exponentialRampToValueAtTime(220, now + 0.07);

    zapFilter.type = 'bandpass';
    zapFilter.frequency.setValueAtTime(2400, now);
    zapFilter.Q.setValueAtTime(3.5, now);

    zapGain.gain.setValueAtTime(0.35, now);
    zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    zapOsc.connect(zapFilter);
    zapFilter.connect(zapGain);
    zapGain.connect(this.masterGain);

    zapOsc.start(now);
    zapOsc.stop(now + 0.08);

    // 2. Heavy Thunderclap Pop & Transient
    const clapOsc = this._createVoice();
    const clapGain = ctx.createGain();
    const clapFilter = ctx.createBiquadFilter();

    clapOsc.type = 'square';
    clapOsc.frequency.setValueAtTime(1100, now + 0.01);
    clapOsc.frequency.exponentialRampToValueAtTime(90, now + 0.14);

    clapFilter.type = 'lowpass';
    clapFilter.frequency.setValueAtTime(1400, now + 0.01);
    clapFilter.frequency.exponentialRampToValueAtTime(240, now + 0.18);
    clapFilter.Q.setValueAtTime(4.2, now + 0.01);

    clapGain.gain.setValueAtTime(0.001, now);
    clapGain.gain.setValueAtTime(0.48, now + 0.015);
    clapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    clapOsc.connect(clapFilter);
    clapFilter.connect(clapGain);
    clapGain.connect(this.masterGain);

    clapOsc.start(now + 0.01);
    clapOsc.stop(now + 0.2);

    // 3. Sub-Bass Concussive Shockwave (Heavy chest thump)
    const subOsc = this._createVoice();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(160, now + 0.015);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.55);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.setValueAtTime(0.68, now + 0.025);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now + 0.015);
    subOsc.stop(now + 0.6);

    // 4. Low Rumbling Rolling Thunder Tail (Echoes across the night sky)
    const rumbleOsc = this._createVoice();
    const rumbleFilter = ctx.createBiquadFilter();
    const rumbleGain = ctx.createGain();

    rumbleOsc.type = 'sawtooth';
    rumbleOsc.frequency.setValueAtTime(95, now + 0.06);
    rumbleOsc.frequency.linearRampToValueAtTime(48, now + 0.85);

    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(320, now + 0.06);
    rumbleFilter.frequency.exponentialRampToValueAtTime(80, now + 0.85);
    rumbleFilter.Q.setValueAtTime(3.8, now + 0.06);

    rumbleGain.gain.setValueAtTime(0.001, now + 0.06);
    rumbleGain.gain.linearRampToValueAtTime(0.38, now + 0.16);
    rumbleGain.gain.setValueAtTime(0.34, now + 0.35);
    rumbleGain.gain.linearRampToValueAtTime(0.22, now + 0.55);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    rumbleOsc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.masterGain);

    rumbleOsc.start(now + 0.06);
    rumbleOsc.stop(now + 0.9);

    // If web audio buffer is available in browser, mix in realistic white-noise thunderclap texture
    if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
      try {
        const sampleRate = ctx.sampleRate || 44100;
        const bufLen = Math.floor(sampleRate * 0.4);
        const buffer = ctx.createBuffer(1, bufLen, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.12));
        }
        const noiseSrc = this._createVoice('buffer');
        noiseSrc.buffer = buffer;

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.setValueAtTime(800, now + 0.01);
        noiseFilter.Q.setValueAtTime(1.8, now + 0.01);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.45, now + 0.01);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

        noiseSrc.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.masterGain);

        noiseSrc.start(now + 0.01);
        noiseSrc.stop(now + 0.38);
      } catch (err) {}
    }
  }

  /* -------------------------------------------------------------------------
   * Procedural Background Music (BGM) Sequencer
   * ------------------------------------------------------------------------- */

  /* -------------------------------------------------------------------------
   * Authentic Google Doodle Halloween 2016 Audio & Procedural BGM Sequencer
   * ------------------------------------------------------------------------- */

  /**
   * Preload audio tracks for authentic Google Doodle Halloween 2016 audio
   */
  preloadAudio(names = [...(this._sceneTracks || []), ...(this._nextTracks || [])]) {
    this._preloadRealCatAudio();
    if (this._destroyed || typeof window === 'undefined') return Promise.resolve([]);
    // Each file has a shared in-flight promise, including callers outside this chain.
    const chain = [...new Set(names)].reduce((pending, name) => pending.then(async results => {
      if (this._destroyed || (this._wantedTracks && !this._wantedTracks.has(name))) return results;
      results.push(await this._loadAudioTrack(name)); return results;
    }), Promise.resolve([]));
    this._preloadChain = chain;
    const done = () => { if (this._preloadChain === chain) this._preloadChain = null; };
    chain.then(done, done);
    return chain;
  }

  setAssetScene(names = []) {
    this._sceneTracks = names;
    this._nextTracks = [];
    // Main is reused by spells, result jingles and restarts. Other sheets belong to their scene.
    this._wantedTracks = new Set(['main', ...names]);
    for (const [name, controller] of Object.entries(this._trackControllers || {})) {
      if (!this._wantedTracks.has(name)) {
        controller?.abort();
        delete this._loadingTracks[name];
        delete this._trackControllers[name];
      }
    }
    for (const name of Object.keys(this._audioBuffers)) {
      if (!this._wantedTracks.has(name)) delete this._audioBuffers[name];
    }
  }


  _cacheAudioTrack(name, buffer) {
    const bytes = b => (b.length || 0) * (b.numberOfChannels || 1) * 4;
    if (bytes(buffer) > MAX_AUDIO_BYTES || (this._wantedTracks && !this._wantedTracks.has(name))) return false;
    delete this._audioBuffers[name]; // evict the oldest sheet when the budget is exceeded
    const total = () => Object.values(this._audioBuffers).reduce((n, b) => n + bytes(b), bytes(buffer));
    while (Object.keys(this._audioBuffers).length >= 2 || total() > MAX_AUDIO_BYTES) {
      const oldest = Object.keys(this._audioBuffers)[0];
      if (!oldest) break;
      delete this._audioBuffers[oldest];
    }
    this._audioBuffers[name] = buffer;
    return true;
  }

  /**
   * Decode embedded authentic real cat meow audio from base64
   * @private
   */
  _preloadRealCatAudio() {
    if (this._destroyed || !this.ctx || this._realCatBuffer || this._loadingRealCat) return;
    this._loadingRealCat = true;

    try {
      if (typeof atob === 'function' && typeof Uint8Array !== 'undefined') {
        const binaryStr = atob(REAL_CAT_MEOW_BASE64);
        const len = binaryStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        if (typeof this.ctx.decodeAudioData === 'function') {
          this.ctx.decodeAudioData(bytes.buffer.slice(0), (buf) => {
            if (!this._destroyed) this._realCatBuffer = buf;
            this._loadingRealCat = false;
          }, () => {
            this._loadingRealCat = false;
          });
        } else {
          this._loadingRealCat = false;
        }
      } else {
        this._loadingRealCat = false;
      }
    } catch (e) {
      this._loadingRealCat = false;
    }
  }

  /**
   * Load and decode an audio track into an AudioBuffer with robust fallbacks
   * @param {string} name 'main' | 'initial' | 'victory' | 'end'
   * @returns {Promise<AudioBuffer|null>}
   */
  async _loadAudioTrack(name) {
    if (this._destroyed || !TRACK_NAMES.has(name)) return null;
    if (this._wantedTracks && !this._wantedTracks.has(name)) return null;
    this._loadAbort ||= typeof AbortController === 'function' ? new AbortController() : null;
    if (this._audioBuffers[name]) {
      const buffer = this._audioBuffers[name];
      delete this._audioBuffers[name]; this._audioBuffers[name] = buffer;
      return buffer;
    }
    // Standalone uses the procedural soundtrack. Local fetches are rejected by
    // browser file-origin rules, so avoid both the request and repeated retries.
    if (typeof location !== 'undefined' && location?.protocol === 'file:') return null;
    if (this._loadingTracks[name]) return this._loadingTracks[name];
    // Failed everywhere a moment ago: do not repeat up to seven failing requests for every sound effect that wants it
    const failedAt = this._trackFailedAt[name];
    if (failedAt !== undefined && Date.now() - failedAt < TRACK_RETRY_MS) return null;
    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx) return null;

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    this._trackControllers ||= {};
    this._trackControllers[name] = controller;
    const timeout = this.resources.timeout(() => controller?.abort(), 10000);
    const promise = (async () => {
      // The folder that worked for the previous track goes first. If none loads, this returns null and the
      // synthesized sounds are used instead.
      const paths = this._audioPathHint ? [this._audioPathHint, ...AUDIO_PATHS.filter((p) => p !== this._audioPathHint)] : AUDIO_PATHS;

      for (const base of paths) {
        if (this._destroyed || controller?.signal.aborted) return null;
        const url = `${base}${name}.mp3`;
        try {
          const resp = await fetch(url, { signal: controller?.signal || this._loadAbort?.signal });
          if (resp && resp.ok) {
            const arrayBuf = await resp.arrayBuffer();
            if (this.ctx) {
              const audioBuf = await this.ctx.decodeAudioData(arrayBuf);
              if (this._destroyed || controller?.signal.aborted) return null;
              if (!this._cacheAudioTrack(name, audioBuf)) return null;
              this._audioPathHint = base;
              delete this._trackFailedAt[name];

              // If BGM is playing and we just loaded 'main', switch to buffer
              if (name === 'main' && this._activeBGMTrack !== 'boss' && this.isBGMPlaying && !this.isBGMPaused && !this._currentBGMSource) {
                this._startBufferBGM('main');
              } else if (name === 'end' && this.isBGMPlaying && !this.isBGMPaused && this._activeBGMTrack === 'boss') {
                this._startBufferBGM('boss');
              }
              return audioBuf;
            }
          }
        } catch (e) {
          // Otherwise continue to the next candidate folder
        }
      }
      if (this._destroyed || controller?.signal.aborted) return null;
      this._trackFailedAt[name] = Date.now();
      return null;
    })();

    this._loadingTracks[name] = promise;
    try { return await promise; }
    finally {
      this.resources.clearTimeout(timeout);
      if (this._loadingTracks[name] === promise) delete this._loadingTracks[name];
      if (this._trackControllers[name] === controller) delete this._trackControllers[name];
    }
  }

  /**
   * Play an authentic Google Doodle audio sprite from decoded AudioBuffers
   * @param {string} spriteName Key in AUDIO_SPRITES
   * @param {number} [customVolume=1.0] Relative volume scale
   * @returns {boolean} True if played via authentic buffer sprite
   */
  playAudioSprite(spriteName, customVolume = 1.0, bus = null) {
    if (!this._ensureReady()) return false;
    const sprite = AUDIO_SPRITES[spriteName];
    if (!sprite || !this.ctx || this.isMuted) return false;

    const buf = this._audioBuffers[sprite.file];
    if (!buf) {
      this._loadAudioTrack(sprite.file).catch(() => {});
      return false;
    }

    try {
      const src = this._createVoice('buffer');
      src.buffer = buf;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this.isMuted ? 0.0001 : customVolume, this.ctx.currentTime);

      src.connect(gain);
      gain.connect(bus || this.masterGain);

      src.start(0, sprite.start, sprite.duration);
      this._currentOneShots.push(src);

      src.onended = () => {
        const idx = this._currentOneShots.indexOf(src);
        if (idx !== -1) this._currentOneShots.splice(idx, 1);
        src.disconnect();
        gain.disconnect();
        src.buffer = null;
        src.onended = null;
      };
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Play a one-shot buffer (e.g., initial, victory, end)
   * @private
   * @param {string} name
   * @returns {boolean} True if played via buffer
   */
  _playOneShotBuffer(name) {
    if (!this.ctx || this.isMuted) return false;
    const buf = this._audioBuffers[name];
    if (!buf) {
      // Trigger preload for future calls
      this._loadAudioTrack(name).catch(() => {});
      return false;
    }

    try {
      const src = this._createVoice('buffer');
      src.buffer = buf;
      src.connect(this.masterGain);
      src.start(0);
      this._currentOneShots.push(src);
      src.onended = () => {
        const idx = this._currentOneShots.indexOf(src);
        if (idx !== -1) this._currentOneShots.splice(idx, 1);
        src.disconnect(); src.buffer = null; src.onended = null;
      };
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Start looping background music (Google Doodle OST with eerie procedural fallback)
   * @param {string} [track='main'] 'main' | 'boss'
   */
  startBGM(track = 'main') {
    if (this._destroyed) return;
    this.isBGMPlaying = true;
    this.isBGMPaused = false;
    this._activeBGMTrack = track;

    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx) return;

    if (!this.bgmGain) {
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.setValueAtTime(this.isMuted ? 0.0001 : this.bgmVolume, this.ctx.currentTime);
      this.bgmGain.connect(this.outputGain || this.masterGain);
    }

    const neededBuffer = track === 'boss' ? 'end' : 'main';

    // If authentic Google Halloween audio buffer is ready, play it!
    if (this._audioBuffers[neededBuffer]) {
      this._startBufferBGM(track);
      return;
    }

    // Try loading track asynchronously
    this._loadAudioTrack(neededBuffer).then(buf => {
      if (buf && this._activeBGMTrack === track && this.isBGMPlaying && !this.isBGMPaused && !this._currentBGMSource) {
        this._startBufferBGM(track);
      }
    }).catch(() => {});

    // Meanwhile, run eerie procedural Halloween synth loop as instant fallback
    if (this._bgmInterval) {
      this.resources.clearInterval(this._bgmInterval);
    }

    this._bgmStep = 0;
    this._bgmNextNoteTime = this.ctx.currentTime + 0.05;

    this._bgmInterval = this.resources.interval(() => {
      this._scheduleBGM();
    }, 60);
  }

  /**
   * Play the authentic Google Doodle buffer on seamless loop
   * Google Doodle Halloween 2016 BGM: main theme Sb (31.308549s - 56.571724s)
   * Final Boss BGM: end.mp3 vc (21.909342s - 51.909342s)
   * @private
   * @param {string} [track='main']
   */
  _startBufferBGM(track = 'main') {
    if (!this.ctx || this.isMuted || !this.isBGMPlaying || this.isBGMPaused) return;

    const bufferKey = track === 'boss' ? 'end' : 'main';
    const buf = this._audioBuffers[bufferKey];
    if (!buf) return;

    this._stopBGMSource();

    // Stop procedural interval since authentic music is active
    if (this._bgmInterval) {
      this.resources.clearInterval(this._bgmInterval);
      this._bgmInterval = null;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      if (track === 'boss') {
        src.loopStart = 21.909342;
        src.loopEnd = 21.909342 + 30.000;
        src.start(0, 21.909342);
      } else {
        src.loopStart = 31.308549;
        src.loopEnd = 31.308549 + 25.263175;
        src.start(0, 31.308549);
      }

      if (src.playbackRate) src.playbackRate.value = this._bgmRate;
      src.connect(this.bgmGain);
      this._currentBGMSource = src;
    } catch (err) {
      console.warn('[SoundSystem] Failed to start buffer BGM:', err);
    }
  }

  _stopBGMSource() {
    const source = this._currentBGMSource;
    this._currentBGMSource = null;
    if (!source) return;
    try { source.stop(0); } catch { /* already stopped */ }
    try { source.disconnect(); source.buffer = null; } catch { /* context closed */ }
  }

  /**
   * Pause background music
   */
  pauseBGM() {
    this.isBGMPaused = true;
    this._stopBGMSource();
    if (this._bgmInterval) {
      this.resources.clearInterval(this._bgmInterval);
      this._bgmInterval = null;
    }
  }

  /**
   * Resume background music
   */
  resumeBGM() {
    if (this._destroyed) return;
    if (this.isBGMPlaying && this.isBGMPaused) {
      this.isBGMPaused = false;
      const track = this._activeBGMTrack || 'main';
      const name = track === 'boss' ? 'end' : 'main';
      if (this._audioBuffers[name]) {
        this._startBufferBGM(track);
      } else {
        if (this.ctx) {
          this._bgmNextNoteTime = this.ctx.currentTime + 0.05;
          this._bgmInterval = this.resources.interval(() => {
            this._scheduleBGM();
          }, 60);
        }
        this._loadAudioTrack(name).catch(() => {});
      }
    } else if (!this.isBGMPlaying) {
      this.startBGM();
    }
  }

  /**
   * Stop background music
   */
  stopBGM() {
    this.isBGMPlaying = false;
    this.isBGMPaused = false;
    this._bgmRate = 1; // tension speed-up never carries over into the next track
    this._stopBGMSource();
    if (this._bgmInterval) {
      this.resources.clearInterval(this._bgmInterval);
      this._bgmInterval = null;
    }
  }

  /**
   * Speed the background music up or slow it down (pitch follows speed). Used for the "last heart"
   * tension: the track quickens while Momo is one hit from defeat.
   * @param {number} rate 1 = normal; clamped to 0.8 .. 1.4
   */
  setBGMRate(rate = 1) {
    this._bgmRate = Math.max(0.8, Math.min(1.4, rate));
    const src = this._currentBGMSource;
    if (src && src.playbackRate && this.ctx) {
      try {
        src.playbackRate.setTargetAtTime(this._bgmRate, this.ctx.currentTime, 0.35);
      } catch (e) {
        src.playbackRate.value = this._bgmRate;
      }
    }
  }

  /**
   * Set BGM volume
   * @param {number} volume (0.0 to 1.0)
   */
  setBGMVolume(volume) {
    this.bgmVolume = Math.max(0, Math.min(1, volume));
    if (this.bgmGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.linearRampToValueAtTime(
        this.isMuted ? 0.0001 : this.bgmVolume,
        now + 0.05
      );
    }
  }

  /**
   * Eerie & Haunting ("Ma Mị") procedural Halloween BGM synthesizer
   * D Harmonic Minor progression with gothic music-box celesta, hollow cello bass, and ghostly theremin glides
   * @private
   */
  _scheduleBGM() {
    if (!this.ctx || this.isMuted || !this.isBGMPlaying || this.isBGMPaused) return;
    if (this._currentBGMSource) return; // Buffer is playing authentic music

    const stepDuration = 0.2586; // 116 BPM, 8th note duration
    const lookAhead = 0.25;


    while (this._bgmNextNoteTime < this.ctx.currentTime + lookAhead) {
      const step = this._bgmStep;
      const t = this._bgmNextNoteTime;

      // 1. Plucked Cello / Organ Bass Note
      const bassFreq = BGM_BASS[step];
      if (bassFreq > 0) {
        this._playBGMBass(bassFreq, t, stepDuration * 0.85);
      }

      // 2. Haunted Music-Box Arpeggio Tone
      const arpFreq = BGM_ARPEGGIOS[step];
      if (arpFreq > 0) {
        this._playBGMArp(arpFreq, t, 0.18);
      }

      // 3. Eerie Celesta & Ghostly Theremin Lead Melody
      if (BGM_MELODY[step] !== undefined) {
        this._playBGMMelody(BGM_MELODY[step], t, stepDuration * 0.95);
      }

      // 4. Subtle percussive tick on off-beats
      if (step % 2 === 1) {
        this._playBGMTick(t);
      }

      this._bgmNextNoteTime += stepDuration;
      this._bgmStep = (this._bgmStep + 1) % 32;
    }
  }

  /**
   * Warm hollow plucked bass voice for BGM
   * @private
   */
  _playBGMBass(freq, time, duration) {
    if (!this.ctx || !this.bgmGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, time);
      filter.frequency.exponentialRampToValueAtTime(65, time + duration);

      gain.gain.setValueAtTime(0.26, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmGain);

      osc.start(time);
      osc.stop(time + duration);
    } catch (e) {}
  }

  /**
   * Spooky music-box chime with delicate vibrato for BGM
   * @private
   */
  _playBGMArp(freq, time, duration) {
    if (!this.ctx || !this.bgmGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      // Subtle eerie vibrato
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.linearRampToValueAtTime(freq * 1.006, time + duration * 0.5);
      osc.frequency.linearRampToValueAtTime(freq * 0.995, time + duration);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.2, time);
      filter.Q.setValueAtTime(3.5, time);

      gain.gain.setValueAtTime(0.09, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmGain);

      osc.start(time);
      osc.stop(time + duration);
    } catch (e) {}
  }

  /**
   * Haunting celesta / ghostly theremin lead melody for BGM
   * @private
   */
  _playBGMMelody(freq, time, duration) {
    if (!this.ctx || !this.bgmGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      // Eerie slight portamento/glide
      osc.frequency.exponentialRampToValueAtTime(freq * 1.008, time + duration * 0.6);
      osc.frequency.exponentialRampToValueAtTime(freq, time + duration);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, time);
      filter.frequency.exponentialRampToValueAtTime(600, time + duration);

      gain.gain.setValueAtTime(0.20, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmGain);

      osc.start(time);
      osc.stop(time + duration);
    } catch (e) {}
  }

  /**
   * Delicate wood click / shaker for BGM rhythm
   * @private
   */
  _playBGMTick(time) {
    if (!this.ctx || !this.bgmGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(800, time);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, time);
      filter.Q.setValueAtTime(4, time);

      gain.gain.setValueAtTime(0.035, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmGain);

      osc.start(time);
      osc.stop(time + 0.025);
    } catch (e) {}
  }

  /* -------------------------------------------------------------------------
   * Aliases for seamless drop-in compatibility with legacy AudioSystem calls
   * ------------------------------------------------------------------------- */

  playSpell(gesture) {
    this.soundSpellSuccess(gesture);
  }

  playLightning() {
    this.soundLightning();
  }

  /* -------------------------------------------------------------------------
   * Freeze & Blast Synthesizer Methods
   * ------------------------------------------------------------------------- */

  /**
   * Shimmering crystalline ice freeze sound effect: high glass bell chime + frosty sub-chill sweep
   */
  soundFreeze() {
    if (!this._ensureReady()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Glassy ice-crack click transient
    const crackOsc = this._createVoice();
    const crackGain = ctx.createGain();
    crackOsc.type = 'square';
    crackOsc.frequency.setValueAtTime(3200, now);
    crackOsc.frequency.exponentialRampToValueAtTime(800, now + 0.04);
    crackGain.gain.setValueAtTime(0.24, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    crackOsc.connect(crackGain);
    crackGain.connect(this.masterGain);
    crackOsc.start(now);
    crackOsc.stop(now + 0.05);

    // Frost chimes arpeggio (C6, E6, G6, B6, D7)
    const frostFrequencies = [1046.5, 1318.5, 1567.9, 1975.5, 2349.3];
    frostFrequencies.forEach((freq, i) => {
      const osc = this._createVoice();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, now + i * 0.03);
      filter.Q.setValueAtTime(6.0, now + i * 0.03);

      const tStart = now + i * 0.03;
      gain.gain.setValueAtTime(0.001, tStart);
      gain.gain.linearRampToValueAtTime(0.20 / (1 + i * 0.2), tStart + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, tStart + 0.65);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(tStart);
      osc.stop(tStart + 0.65);
    });
  }

  /**
   * Heavy concussive gale blast / whirlwind shockwave sound effect
   */
  soundBlast() {
    if (!this._ensureReady()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Concussive sub-bass impact (180Hz downward pitch sweep)
    const subOsc = this._createVoice();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(180, now);
    subOsc.frequency.exponentialRampToValueAtTime(38, now + 0.35);

    subGain.gain.setValueAtTime(0.40, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.40);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.40);

    // Rushing gale wind whoosh
    const windOsc = this._createVoice();
    const windGain = ctx.createGain();
    const windFilter = ctx.createBiquadFilter();

    windOsc.type = 'triangle';
    windOsc.frequency.setValueAtTime(420, now);
    windOsc.frequency.exponentialRampToValueAtTime(95, now + 0.45);

    windFilter.type = 'lowpass';
    windFilter.frequency.setValueAtTime(800, now);
    windFilter.frequency.exponentialRampToValueAtTime(150, now + 0.45);

    windGain.gain.setValueAtTime(0.35, now);
    windGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    windOsc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.masterGain);

    windOsc.start(now);
    windOsc.stop(now + 0.45);
  }

  playFreeze() {
    this.soundFreeze();
  }

  playBlast() {
    this.soundBlast();
  }

  playEnemyDeath() {
    this.soundGhostVanish();
  }

  playHit() {
    this.soundGhostVanish();
  }

  playHurt() {
    this.soundDamage();
  }

  playCombo(count) {
    this.soundCombo(count);
  }

  playFizzle() {
    this.soundFizzle();
  }

  playStart() {
    this.soundStart();
  }

  playGameOver() {
    this.soundGameOver();
  }
}

