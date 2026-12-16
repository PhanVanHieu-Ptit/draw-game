/**
 * Graphics-only profiles and a live gameplay benchmark. Start at MEDIUM on every device;
 * hardware hints never decide the tier. Bounded, time-based windows measure delivered frame
 * cadence (including deferred raster work) and CPU submission cost for upgrade headroom.
 */

export const QUALITY_TIERS = {
  high: {
    name: 'high',
    glowScale: 1,        // multiplier applied to every ctx.shadowBlur assignment
    particleGlow: true,  // per-particle shadow glow
    dprCapMobile: 1.5,
    dprCapDesktop: 2.0,
    lightScale: 0.5,     // lightmap resolution relative to the screen
    particleFactor: 1,   // multiplier on the particle budget
    bgIntervalMs: 0,     // direct rendering wins over an extra full-resolution blit on the high tier
    dynamicLighting: true,
    shadowEffects: true,
    glowEffects: true,
    backgroundDetail: 1,
    backgroundAnimations: true,
    screenShake: true,
    resolutionScale: 1.0
  },
  medium: {
    name: 'medium',
    glowScale: 0.6,
    particleGlow: false,
    dprCapMobile: 1.5,
    dprCapDesktop: 1.5,
    lightScale: 0.4,
    particleFactor: 0.7,
    bgIntervalMs: 33,    // background repainted at ~30 FPS into a cached layer
    dynamicLighting: true,
    shadowEffects: true,
    glowEffects: true,
    backgroundDetail: 0.6,
    backgroundAnimations: true,
    screenShake: true,
    resolutionScale: 1.0
  },
  low: {
    name: 'low',
    glowScale: 0,
    particleGlow: false,
    dprCapMobile: 1,
    dprCapDesktop: 1,
    lightScale: 0.3,
    particleFactor: 0.55,
    bgIntervalMs: 50,    // ~20 FPS
    dynamicLighting: false,
    shadowEffects: false,
    glowEffects: false,
    backgroundDetail: 0,
    backgroundAnimations: false,
    screenShake: false,
    resolutionScale: 0.85
  }
};

const ORDER = ['high', 'medium', 'low'];

export const QUALITY_POLICY = Object.freeze({
  warmupMs: 3000,
  windowMs: 2000,
  minFrames: 30,
  slowMeanMs: 22,
  slowP95Ms: 34,
  slowRatio: 0.2,
  fastMeanMs: 18,
  fastP95Ms: 20,
  upgradeWorkP95Ms: 8,
  downgradeWindows: 2,
  upgradeWindows: 5,
  cooldownMs: 12000,
  upgradeBackoffMs: 60000
});

export class QualityManager {
  constructor(opts = {}) {
    this.isMobile = !!opts.isMobile; // only affects buffer caps, never benchmark results
    this.tier = QUALITY_TIERS[opts.initialTier] ? opts.initialTier : 'medium';
    this.settings = QUALITY_TIERS[this.tier];
    this.listeners = [];
    this.locked = false;
    this.allowStepUp = opts.allowStepUp !== false;
    this._customOverrides = {};
    this._warmupLeft = QUALITY_POLICY.warmupMs;
    this._cooldownLeft = 0;
    this._upgradeBackoffLeft = 0;
    this._slowWindows = 0;
    this._fastWindows = 0;
    this._stableWindows = 0;
    this._samples = [];
    this._workSamples = [];
    this._elapsedMs = 0;
    this.recommendedTier = null;
    this.lastBenchmark = null;
    // One last window per tier, rather than unbounded telemetry during long sessions.
    this.benchmarks = {};
  }

  /** Legacy informational helper. Deliberately not used to choose graphics quality. */
  static detectLowEnd() {
    if (typeof navigator === 'undefined') return false;
    const cores = navigator.hardwareConcurrency || 8;
    const mem = navigator.deviceMemory || 4; // Chromium only; undefined elsewhere -> assume OK
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    return cores <= 3 || mem <= 2 || saveData;
  }

  get glowScale() {
    if (this._customOverrides.glowEffects === false || this._customOverrides.shadowEffects === false) return 0;
    return this.settings.glowScale;
  }
  get particleGlow() {
    if (this._customOverrides.glowEffects === false) return false;
    return this.settings.particleGlow;
  }
  get backgroundDetail() { return this.settings.backgroundDetail; }
  get lightScale() { return this.settings.lightScale; }
  get particleFactor() {
    if (this._customOverrides.particleDensity !== undefined) return this._customOverrides.particleDensity;
    return this.settings.particleFactor;
  }
  get bgIntervalMs() {
    if (this._customOverrides.backgroundAnimations === false) return 999999999;
    return this.settings.bgIntervalMs;
  }

  // --- Configurable individual graphics options ---
  get particleDensity() {
    return this._customOverrides.particleDensity !== undefined ? this._customOverrides.particleDensity : this.settings.particleFactor;
  }
  get glowEffects() {
    return this._customOverrides.glowEffects !== undefined ? this._customOverrides.glowEffects : (this.settings.glowEffects !== false && this.settings.glowScale > 0);
  }
  get shadowEffects() {
    return this._customOverrides.shadowEffects !== undefined ? this._customOverrides.shadowEffects : (this.settings.shadowEffects !== false && this.settings.glowScale > 0);
  }
  get backgroundAnimations() {
    return this._customOverrides.backgroundAnimations !== undefined ? this._customOverrides.backgroundAnimations : (this.settings.backgroundAnimations !== false);
  }
  get screenShake() {
    return this._customOverrides.screenShake !== undefined ? this._customOverrides.screenShake : (this.settings.screenShake !== false);
  }
  get dynamicLighting() {
    return this._customOverrides.dynamicLighting !== undefined ? this._customOverrides.dynamicLighting : (this.settings.dynamicLighting !== false);
  }
  get resolutionScale() {
    return this._customOverrides.resolutionScale !== undefined ? this._customOverrides.resolutionScale : (this.settings.resolutionScale || 1.0);
  }

  /**
   * Set an individual graphics option override
   * @param {'particleDensity'|'glowEffects'|'shadowEffects'|'backgroundAnimations'|'screenShake'|'dynamicLighting'|'resolutionScale'} option
   * @param {*} value
   */
  setOption(option, value) {
    if (option === 'particleDensity' || option === 'resolutionScale') {
      const num = Number(value);
      if (!Number.isFinite(num)) return;
      this._customOverrides[option] = Math.max(0.2, Math.min(2.0, num));
    } else {
      this._customOverrides[option] = !!value;
    }
    this._notifyChange(this.settings, this.settings);
  }

  /** Reset all individual option overrides to match active tier */
  resetOptions() {
    this._customOverrides = {};
    this._notifyChange(this.settings, this.settings);
  }

  /** Device-pixel-ratio cap for the main canvas at the current tier. */
  getDprCap() {
    return this.isMobile ? this.settings.dprCapMobile : this.settings.dprCapDesktop;
  }

  /** Subscribe to tier changes. Callback receives (settings, previousSettings). */
  onChange(fn) {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(listener => listener !== fn); };
  }

  _notifyChange(current, prev) {
    for (const fn of this.listeners) {
      try { fn(current, prev); } catch (e) { /* a bad listener must not break the loop */ }
    }
  }

  setTier(name) {
    if (!QUALITY_TIERS[name] || name === this.tier) return false;
    const prev = this.settings;
    this.tier = name;
    this.settings = QUALITY_TIERS[name];
    this.resetSampling(1500);
    this._notifyChange(this.settings, prev);
    return true;
  }

  forceTier(name) {
    return this.setTier(name);
  }

  recordFrame(frameMs, options) { this.sampleFrame(frameMs, options); }
  get mode() { return this.locked ? this.tier : 'auto'; }
  setMode(mode) { this.setPreference(mode); }

  /** SettingsStore persists only the player's choice; measured Auto tiers stay session-local. */
  setPreference(pref) {
    if (pref !== 'auto' && !QUALITY_TIERS[pref]) return;
    this.locked = pref !== 'auto';
    this.resetSampling(1500);
    if (this.locked) this.setTier(pref);
  }

  stepDown() {
    const idx = ORDER.indexOf(this.tier);
    if (idx < 0 || idx >= ORDER.length - 1) return false;
    this._cooldownLeft = QUALITY_POLICY.cooldownMs;
    this._upgradeBackoffLeft = QUALITY_POLICY.upgradeBackoffMs;
    return this.setTier(ORDER[idx + 1]);
  }

  stepUp() {
    const idx = ORDER.indexOf(this.tier);
    if (idx <= 0) return false;
    this._cooldownLeft = QUALITY_POLICY.cooldownMs;
    return this.setTier(ORDER[idx - 1]);
  }

  /**
   * Called only during visible gameplay. frameMs is cadence normalized to the selected FPS
   * budget; elapsedMs is actual time, so 30 FPS still uses two-second windows/cooldowns.
   * workMs covers update + render submission, not deferred GPU work; it only gates upgrades.
   * Manual modes still benchmark and recommend, but cannot change the selected tier.
   */
  sampleFrame(frameMs, { elapsedMs = frameMs, workMs, targetFps = 60 } = {}) {
    if (!Number.isFinite(frameMs) || !Number.isFinite(elapsedMs) || frameMs <= 0 || elapsedMs <= 0) return;
    if (elapsedMs > 250) { this.resetSampling(1500); return; }
    this._cooldownLeft = Math.max(0, this._cooldownLeft - elapsedMs);
    this._upgradeBackoffLeft = Math.max(0, this._upgradeBackoffLeft - elapsedMs);
    if (this._warmupLeft > 0) { this._warmupLeft -= elapsedMs; return; }

    this._samples.push(frameMs);
    if (Number.isFinite(workMs) && workMs >= 0) this._workSamples.push(workMs);
    this._elapsedMs += elapsedMs;
    if (this._elapsedMs < QUALITY_POLICY.windowMs || this._samples.length < QUALITY_POLICY.minFrames) return;

    const sorted = this._samples.sort((a, b) => a - b);
    const work = this._workSamples.sort((a, b) => a - b);
    const p95 = values => values[Math.ceil(values.length * 0.95) - 1] ?? null;
    const meanMs = sorted.reduce((sum, ms) => sum + ms, 0) / sorted.length;
    const p95Ms = p95(sorted);
    const slowRatio = sorted.filter(ms => ms > QUALITY_POLICY.slowMeanMs).length / sorted.length;
    const workP95Ms = p95(work);
    const benchmark = { tier: this.tier, targetFps, samples: sorted.length, durationMs: this._elapsedMs,
      meanMs, p95Ms, slowRatio, workP95Ms };
    this.lastBenchmark = benchmark;
    this.benchmarks[this.tier] = benchmark;
    this._clearWindow();

    const slow = meanMs > QUALITY_POLICY.slowMeanMs
      || (p95Ms > QUALITY_POLICY.slowP95Ms && slowRatio >= QUALITY_POLICY.slowRatio);
    const fast = targetFps === 60 && meanMs < QUALITY_POLICY.fastMeanMs && p95Ms < QUALITY_POLICY.fastP95Ms
      && work.length >= sorted.length * 0.9 && workP95Ms < QUALITY_POLICY.upgradeWorkP95Ms;
    this._slowWindows = slow ? this._slowWindows + 1 : 0;
    this._fastWindows = fast ? this._fastWindows + 1 : 0;
    this._stableWindows++;
    const idx = ORDER.indexOf(this.tier);
    if (this._slowWindows >= QUALITY_POLICY.downgradeWindows) {
      this.recommendedTier = ORDER[Math.min(ORDER.length - 1, idx + 1)];
      if (!this.locked && this._cooldownLeft <= 0) this.stepDown();
    } else if (this._fastWindows >= QUALITY_POLICY.upgradeWindows && this._upgradeBackoffLeft <= 0) {
      this.recommendedTier = ORDER[Math.max(0, idx - 1)];
      if (!this.locked && this.allowStepUp && this._cooldownLeft <= 0) this.stepUp();
    } else if (this._stableWindows >= 3) {
      this.recommendedTier = this.tier;
    }
  }

  _clearWindow() {
    this._samples = [];
    this._workSamples = [];
    this._elapsedMs = 0;
  }

  /** Discard partial windows and streaks across pauses, state changes and tier reallocations. */
  resetSampling(extraWarmupMs = 1000) {
    this._clearWindow();
    this._slowWindows = 0;
    this._fastWindows = 0;
    this._stableWindows = 0;
    this._warmupLeft = Math.max(this._warmupLeft, extraWarmupMs);
  }

}

/**
 * Route every `ctx.shadowBlur = x` through the quality tier without touching the ~90 call sites.
 * The accessor is installed on the context *instance*, so it survives canvas resizes
 * (which reset context state but not own properties).
 *
 * `getBlur` is called on every assignment so tier changes take effect immediately.
 * Reading `ctx.shadowBlur` returns the value the game code last wrote, not the scaled one.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {() => number} getBlur returns the current glow multiplier
 * @returns {boolean} true if the hook was installed
 */
export function installShadowBlurScaler(ctx, getBlur) {
  try {
    if (!ctx || ctx.__shadowScalerInstalled) return false;
    const proto = Object.getPrototypeOf(ctx);
    const desc = proto && Object.getOwnPropertyDescriptor(proto, 'shadowBlur');
    if (!desc || typeof desc.set !== 'function' || typeof desc.get !== 'function') return false;

    let raw = 0;
    Object.defineProperty(ctx, 'shadowBlur', {
      configurable: true,
      enumerable: true,
      get() { return raw; },
      set(v) {
        raw = v;
        desc.set.call(this, v * getBlur());
      }
    });
    Object.defineProperty(ctx, '__shadowScalerInstalled', { value: true, configurable: true });
    return true;
  } catch (e) {
    return false;
  }
}

/** Release the quality callback held by a context that can outlive its Game (e.g. a reused DOM canvas). */
export function uninstallShadowBlurScaler(ctx) {
  if (!ctx?.__shadowScalerInstalled) return false;
  delete ctx.shadowBlur;
  delete ctx.__shadowScalerInstalled;
  return true;
}
