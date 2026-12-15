/** Bounded, local cast cues. Render before enemies so their required runes always win. */
export class SpellCastingFeedback {
  constructor() { this.cues = []; this.reduced = false; }
  clear() { this.cues.length = 0; }
  add(kind, x, y, tier = 1) {
    // Replace a cue at the same anchor instead of accumulating overlapping bursts.
    this.cues = this.cues.filter(c => c.kind !== kind || Math.hypot(c.x - x, c.y - y) > 12);
    this.cues.push({ kind, x, y, tier: Math.max(1, Math.min(4, tier)), age: 0,
      life: this.reduced ? 0.12 : kind === 'complete' ? 0.34 : 0.28 });
    if (this.cues.length > 20) this.cues.shift();
  }
  update(dt) {
    for (const cue of this.cues) cue.age += dt;
    this.cues = this.cues.filter(c => c.age < c.life);
  }
  render(ctx, drawing = false) {
    for (const c of this.cues) {
      const t = c.age / c.life;
      const expansion = this.reduced ? 0 : 12 * (1 - (1 - t) ** 2);
      const radius = 24 + expansion + c.tier * 3;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.globalAlpha = (1 - t) * (drawing ? 0.25 : 0.85);
      ctx.strokeStyle = ctx.fillStyle = c.kind === 'heal' ? '#fda4af'
        : c.kind === 'freeze' ? '#7dd3fc' : c.kind === 'gale' ? '#6ee7b7'
        : c.kind === 'complete' ? '#fde68a' : ['#c4b5fd', '#7dd3fc', '#f9a8d4', '#fde68a'][c.tier - 1];
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (c.kind === 'heal') {
        // Heart silhouette, rather than an arena-wide colour wash.
        ctx.moveTo(0, 16);
        ctx.bezierCurveTo(-36, -7, -18, -33, 0, -16);
        ctx.bezierCurveTo(18, -33, 36, -7, 0, 16);
      } else if (c.kind === 'freeze') {
        for (let i = 0; i <= 6; i++) {
          const a = i * Math.PI / 3;
          const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
      } else if (c.kind === 'gale') {
        for (let i = 0; i < 3; i++) {
          const a = i * Math.PI * 2 / 3 + (this.reduced ? 0 : t);
          ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
          ctx.arc(0, 0, radius, a, a + 1.2);
        }
      } else {
        const count = c.kind === 'complete' ? 8 : c.tier * 2;
        for (let i = 0; i < count; i++) {
          const a = i * Math.PI * 2 / count;
          ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
          ctx.lineTo(Math.cos(a) * (radius + 5 + c.tier), Math.sin(a) * (radius + 5 + c.tier));
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}
