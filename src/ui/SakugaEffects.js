/**
 * Sakuga-inspired feedback for existing native controls.
 * One transparent canvas, bounded bursts, and no animation loop while idle.
 * Never changes a control's value, click behavior, focus, or game input.
 */
export class SakugaEffects {
  constructor(root) {
    this.root = root;
    this.bursts = [];
    this.animations = new Map();
    this.frame = 0;
    this.controller = new AbortController();
    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const options = { signal: this.controller.signal };
    root.addEventListener('click', event => this.click(event), { ...options, capture: true });
    root.addEventListener('change', event => this.change(event), options);
    root.addEventListener('input', event => {
      if (event.target.matches('input[type="range"]')) this.range(event.target);
    }, options);
    root.addEventListener('focusin', event => {
      if (event.target.matches('input[type="range"]')) this.range(event.target);
    }, options);
    root.addEventListener('click', () => this.syncRanges(), options);
    window.addEventListener('resize', () => this.clear(), options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear();
    }, options);
    this.motion.addEventListener('change', () => this.clear(), options);
    this.observer = new MutationObserver(() => {
      if (this.reduced) this.clear();
    });
    this.observer.observe(root, { attributes: true, attributeFilter: ['data-reduced-motion'] });
    this.syncRanges();
  }

  get reduced() {
    return this.motion.matches || this.root.dataset.reducedMotion === 'true';
  }

  range(input) {
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const value = max > min ? (Number(input.value) - min) / (max - min) : 0;
    input.style.setProperty('--sk-value', `${Math.max(0, Math.min(100, value * 100))}%`);
  }

  syncRanges() {
    this.root.querySelectorAll('input[type="range"]').forEach(input => this.range(input));
  }

  click(event) {
    if (this.reduced || !(event.target instanceof Element)) return;
    const button = event.target.closest('button, summary');
    if (!button || button.matches(':disabled, [aria-disabled="true"], .locked')) return;
    // Drawing-pad feedback belongs to combat; interface effects stay outside the arena.
    if (button.closest('.rune-pad, .practice-runes')) return;
    const rect = button.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const primary = button.matches('.btn-primary, .btn-gold');
    this.spring(button, primary ? 1 : .55);
    this.burst(rect, primary ? 'impact' : 'spark');
  }

  change(event) {
    if (this.reduced || !(event.target instanceof HTMLInputElement)) return;
    const input = event.target;
    if (!input.matches('input[type="checkbox"], input[type="range"]')) return;
    this.spring(input, .4);
    const rect = input.getBoundingClientRect();
    if (input.type === 'range') {
      const fraction = Math.max(0, Math.min(1, (Number(input.value) - Number(input.min || 0)) / (Number(input.max || 100) - Number(input.min || 0) || 1)));
      this.burst({ x: rect.x + 12 + fraction * Math.max(0, rect.width - 24), y: rect.y, width: 0, height: rect.height }, 'spark');
    } else {
      this.burst(rect, 'splash');
    }
  }

  spring(element, strength) {
    if (!element.animate) return;
    this.animations.get(element)?.cancel();
    const animation = element.animate([
      { transform: `scale(${1 + .08 * strength}, ${1 - .2 * strength}) rotate(${-2 * strength}deg)`, offset: 0 },
      { transform: `scale(${1 - .05 * strength}, ${1 + .13 * strength}) rotate(${1.4 * strength}deg)`, offset: .28 },
      { transform: `scale(${1 + .025 * strength}, ${1 - .04 * strength})`, offset: .56 },
      { transform: 'scale(.995, 1.01)', offset: .78 },
      { transform: 'none', offset: 1 },
    ], { duration: 430, easing: 'ease-out' });
    this.animations.set(element, animation);
    animation.finished.catch(() => {}).finally(() => {
      if (this.animations.get(element) === animation) this.animations.delete(element);
    });
  }

  burst(rect, kind) {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'sakuga-effects';
      this.canvas.setAttribute('aria-hidden', 'true');
      document.body.append(this.canvas);
      this.ctx = this.canvas.getContext('2d');
    }
    if (!this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(innerWidth * dpr) || this.canvas.height !== Math.round(innerHeight * dpr)) {
      this.canvas.width = Math.round(innerWidth * dpr);
      this.canvas.height = Math.round(innerHeight * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.canvas.hidden = false;
    const impact = kind === 'impact';
    this.bursts.push({
      x: Math.max(16, Math.min(innerWidth - 16, rect.x + rect.width / 2)),
      y: Math.max(16, Math.min(innerHeight - 16, rect.y + rect.height / 2)),
      radius: Math.min(rect.width / 2 + 8, impact ? 110 : 32),
      kind, born: performance.now(), duration: impact ? 650 : 440,
    });
    if (this.bursts.length > 8) this.bursts.shift();
    if (!this.frame) this.frame = requestAnimationFrame(time => this.draw(time));
  }

  draw(time) {
    this.frame = 0;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (this.reduced || document.hidden) { this.clear(); return; }
    this.bursts = this.bursts.filter(burst => time - burst.born < burst.duration);
    for (const burst of this.bursts) {
      const t = Math.max(0, (time - burst.born) / burst.duration);
      const out = 1 - (1 - t) ** 3;
      ctx.save();
      ctx.translate(burst.x, burst.y);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      const impact = burst.kind === 'impact';
      const count = impact ? 12 : 6;
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count - Math.PI / 2;
        const r = burst.radius + out * (impact ? 35 : 20);
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * (impact ? 23 + out * 27 : r);
        ctx.strokeStyle = i % 2 ? '#ff5fa8' : '#7162d0';
        ctx.fillStyle = i % 2 ? '#ffe3f0' : '#d7d1ff';
        ctx.beginPath();
        if (burst.kind === 'splash') {
          ctx.ellipse(x, y, 3 + (1 - t) * 3, 2 + (1 - t) * 5, angle, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          const size = (impact ? 10 : 6) * (1 - t);
          ctx.moveTo(x, y - size);
          ctx.lineTo(x + size * .4, y);
          ctx.lineTo(x, y + size);
          ctx.lineTo(x - size * .4, y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      if (impact) {
        ctx.translate(Math.min(burst.radius * .6, innerWidth - burst.x - 46), -28 - out * 30);
        ctx.rotate(-.13);
        ctx.font = 'italic 900 23px "Outfit", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fff';
        ctx.strokeText('PON!', 0, 0);
        ctx.fillStyle = '#1d1a4a';
        ctx.fillText('PON!', 0, 0);
      }
      ctx.restore();
    }
    if (this.bursts.length) this.frame = requestAnimationFrame(next => this.draw(next));
    else this.canvas.hidden = true;
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.bursts.length = 0;
    for (const animation of this.animations.values()) animation.cancel();
    this.animations.clear();
    if (this.canvas) this.canvas.hidden = true;
  }

  destroy() {
    this.clear();
    this.controller.abort();
    this.observer.disconnect();
    this.canvas?.remove();
  }
}
