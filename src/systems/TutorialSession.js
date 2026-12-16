import { RUNES, STORAGE_KEYS } from '../core/Constants.js';
import { TUTORIAL_LESSONS, tutorialHintLevel } from '../core/TutorialProgress.js';
import { getGuideStroke, getMissHint, GESTURE_TIPS } from '../GestureEngine.js';

/** A protected, playable prelude. Uses real enemy rune queues, without run rewards or penalties. */
export class TutorialSession {
  constructor(game) {
    this.game = game;
    this.active = false;
  }

  get save() { return this.game.progress.data.tutorial; }
  get lesson() { return TUTORIAL_LESSONS[this.index]; }
  get target() { return this.lesson?.runes[this.hits] || this.lesson?.runes[0]; }
  get hintLevel() {
    return Math.max(this.requestedHint || 0, tutorialHintLevel(this.save.profiles[this.target], this.idle));
  }

  shouldStart() {
    const g = this.game;
    return g.waveSystem.gameMode === 'STORY' && g.waveSystem.currentLevelIndex === 1 && !g.bossRush
      && !g.challenge && ['new', 'in_progress'].includes(this.save.status);
  }

  start({ replay = false } = {}) {
    const g = this.game;
    this.active = true;
    this.completed = false;
    this.lastView = null;
    this.wasCompleted = this.save.status === 'completed';
    this.index = replay || this.save.step >= TUTORIAL_LESSONS.length ? 0 : this.save.step;
    if (!this.wasCompleted) this.save.status = 'in_progress';
    g.progress.save();
    g.isTutorialActive = true;
    g.storyDirector.cancel();
    if (g.highlight) g.highlight.discard();
    g.uiManager.resources.clearTimeout(g.uiManager._ltbTimeout);
    g.uiManager.resources.clearTimeout(g.uiManager._ltbDrawTimeout);
    g.uiManager.levelTransitionBanner?.classList.remove('show');
    g.particleSystem.clear();
    this.setup();
  }

  clearActors() {
    const g = this.game;
    g.enemyPool.releaseAll(g.enemies);
    g.projectilePool.releaseAll(g.projectiles);
    g.inputHandler.clear();
  }

  spawn(runes, x, y, type = 'REGULAR') {
    const g = this.game, enemy = g.enemyPool.acquire();
    enemy.init({ type, x: g.width * x, y: g.height * y, canvasWidth: g.width, canvasHeight: g.height,
      symbolQueue: [...runes], isHeartGhost: type === 'HEART', isFreezeGhost: type === 'FREEZE',
      isBlastGhost: type === 'BLAST', speedMultiplier: this.index < 3 ? 0.12 : 0.3,
      targetPlayerPos: g.player, levelIndex: 1, levelId: 'library' });
    g.enemies.push(enemy);
    return enemy;
  }

  setup() {
    this.clearActors();
    const g = this.game, lesson = this.lesson;
    this.hits = 0;
    this.idle = 0;
    this.elapsed = 0;
    this.requestedHint = 0;
    this.lastReason = null;
    this.confusedAs = null;
    this.outcome = null;
    this.delay = 0;
    this.comboWindow = 0;
    this.comboDuration = 8;
    this.retryingCombo = false;
    g.tutorialStep = this.index + 1;
    g.comboCount = 0;
    g.comboTimer = 0;
    g.comboMultiplier = 1;
    g.player.hp = g.player.maxHp;
    if (lesson.id === 'heal') {
      g.player.hp = Math.max(1, g.player.maxHp - 1);
      this.spawn(lesson.runes, .72, .30, 'HEART');
    } else if (lesson.id === 'freeze' || lesson.id === 'gale') {
      // A real crowd creates a reason to use support; the ward prevents damage.
      this.spawn(['horizontal'], .20, .40);
      this.spawn(['vertical'], .80, .65);
      this.spawn(lesson.runes, .72, .25, lesson.id === 'freeze' ? 'FREEZE' : 'BLAST');
    } else {
      this.spawn(lesson.runes, .70, .28);
      if (lesson.id === 'lightning') this.spawn(lesson.runes, .28, .32);
    }
    g.uiManager.updateHearts(g.player.hp, g.player.maxHp);
    this.notify();
  }

  requestHint() {
    if (!this.active || this.outcome || this.completed) return;
    this.requestedHint = Math.min(3, Math.max(this.requestedHint, this.hintLevel) + 1);
    this.notify();
  }

  notify() {
    const g = this.game;
    let text = this.outcome || this.lesson?.prompt || '';
    if (!this.outcome && this.hintLevel > 0) {
      text = this.confusedAs && RUNES[this.confusedAs]
        ? `Bạn vừa vẽ ${RUNES[this.confusedAs].symbol}; u linh đang cần ${RUNES[this.target].symbol}.`
        : getMissHint(this.lastReason, this.target) || GESTURE_TIPS[this.target];
      if (this.hintLevel >= 2) text = `Vẽ theo nét mẫu ${RUNES[this.target].symbol}. ${this.hintLevel >= 3 ? 'U linh đã chậm lại. ' : ''}${text}`;
    }
    if (this.retryingCombo && !this.outcome) text = `Combo hết nhịp, thử lại nhé. ${text}`;
    const view = { step: Math.min(this.index + 1, TUTORIAL_LESSONS.length), total: TUTORIAL_LESSONS.length,
      text, hintLevel: this.hintLevel, completed: !!this.completed,
      detail: this.lesson?.id === 'combo' && !this.outcome ? `Combo ${this.hits}/3 · Không mất tim` : 'Được bảo vệ · Không mất điểm' };
    // DOM writes only when the guidance changes, not every frame.
    const key = JSON.stringify(view);
    if (key !== this.lastView) { g.uiManager.renderTutorialCoach(view); this.lastView = key; }
  }

  handleStroke(result) {
    if (!this.active || this.delay > 0 || this.completed) return;
    const g = this.game, target = this.target, gesture = result.gesture;
    const matched = gesture === target && g.enemies.some(e => e.matchesActiveSymbol(target));
    const p = this.save.profiles[target] ||= { attempts: 0, successes: 0, failStreak: 0, responseSeconds: 0 };
    p.attempts++;
    p.responseSeconds = p.responseSeconds ? p.responseSeconds * .7 + Math.min(60, this.idle) * .3 : Math.min(60, this.idle);
    this.idle = 0;
    if (!matched) {
      p.failStreak++;
      this.lastReason = result.reason;
      this.confusedAs = gesture && gesture !== target ? gesture : null;
      g.audioSystem.playFizzle();
      // No score loss, combo reset or life lost for a learning attempt.
      g.progress.save();
      this.notify();
      return;
    }
    p.successes++;
    this.retryingCombo = false;
    p.failStreak = 0;
    this.requestedHint = 0;
    this.lastReason = null;
    this.confusedAs = null;
    g.player.castSpell(target, g.enemies.find(e => e.matchesActiveSymbol(target)));
    g.audioSystem.playSpell(target);
    for (const enemy of g.enemies) {
      if (!enemy.matchesActiveSymbol(target)) continue;
      const hit = enemy.takeHit(target);
      g.particleSystem.emitHitBurst(enemy.x, enemy.y, RUNES[target].color, 16);
      if (hit.destroyed) g.particleSystem.emitMonsterDeathExplosion(enemy.x, enemy.y, enemy.type, 16);
    }
    this.hits++;
    g.comboCount = this.hits;
    g.comboMultiplier = g._calculateComboMultiplier(this.hits);
    g.audioSystem.playCombo(this.hits);
    if (this.lesson.id === 'combo') {
      // More time after repeated misses; mistakes still let the player finish their chain.
      this.comboWindow = p.attempts - p.successes >= 2 ? 14 : 8;
      this.comboDuration = this.comboWindow;
      g.comboTimer = this.comboWindow;
    }
    if (this.hits < this.lesson.runes.length) {
      g.progress.save();
      this.notify();
      return;
    }
    if (target === 'heart') {
      g.player.heal(1);
      g.uiManager.updateHearts(g.player.hp, g.player.maxHp);
    }
    if (target === 'circle') {
      for (const enemy of g.enemies) if (!enemy.isDead) enemy.freeze(4.5);
      g.spellFeedback?.add('freeze', g.player.x, g.player.y);
    }
    if (target === 'spiral') {
      for (const enemy of g.enemies) {
        const dx = enemy.x - g.player.x, dy = enemy.y - g.player.y, len = Math.hypot(dx, dy) || 1;
        if (!enemy.isDead) enemy.knockback(dx / len, dy / len, 180);
      }
      g.spellFeedback?.add('gale', g.player.x, g.player.y);
    }
    this.outcome = ({ combo: 'Đúng nhịp! Ba phép liên tiếp đã tạo combo.', heal: 'Tim đã hồi phục! Dùng ♥ khi Momo bị thương.',
      freeze: 'Chúng đã đóng băng! Bạn có thêm thời gian để vẽ.', gale: 'U linh đã bị đẩy lùi. Momo có khoảng trống rồi!' })[this.lesson.id] || 'Trúng rồi! Bạn đã dùng đúng ấn ký.';
    this.delay = ['freeze', 'gale'].includes(this.lesson.id) ? 2 : 1.1;
    this.save.step = Math.max(this.save.step, this.index + 1);
    if (this.index === TUTORIAL_LESSONS.length - 1) {
      this.save.status = 'completed';
      try { g.progress._storage?.setItem(STORAGE_KEYS.TUTORIAL_COMPLETED, 'true'); } catch { /* session still works */ }
    }
    g.progress.save();
    this.notify();
  }

  update(dt) {
    const g = this.game;
    this.elapsed += dt;
    if (this.delay > 0) {
      this.delay -= dt;
      if (this.delay <= 0) {
        if (this.index + 1 === TUTORIAL_LESSONS.length) {
          this.completed = true;
          this.outcome = 'Sẵn sàng rồi! Vào trận khi bạn muốn.';
        } else { this.index++; this.setup(); }
      }
    } else if (!this.completed) {
      this.idle += dt;
      if (this.lesson.id === 'combo' && this.hits > 0) {
        this.comboWindow -= dt;
        g.comboTimer = Math.max(0, this.comboWindow);
        if (this.comboWindow <= 0) {
          // Retry just this challenge, preserving all other lessons and lives.
          const p = this.save.profiles[this.target] ||= { attempts: 0, successes: 0, failStreak: 0, responseSeconds: 0 };
          p.attempts++; p.failStreak++;
          g.progress.save();
          this.setup();
          this.requestedHint = 2;
          this.retryingCombo = true;
          this.lastReason = null;
        }
      }
    }
    g.player.setDrawing(g.inputHandler.isDrawing, g.inputHandler.lastPoint);
    g.player.update(dt, g.enemies);
    for (const enemy of g.enemies) {
      if (enemy.isDead) continue;
      enemy.heartLifetime = 14; // Support never expires while the player is learning.
      enemy.combatSpeedScale = this.hintLevel >= 3 ? .25 : 1;
      enemy.update(dt, g.player);
      // A visible safety ward keeps the challenge alive, even after a long pause to think.
      const dx = enemy.x - g.player.x, dy = enemy.y - g.player.y, dist = Math.hypot(dx, dy) || 1;
      const radius = Math.min(g.width, g.height) * .23;
      if (dist < radius) { enemy.x = g.player.x + (dx / dist) * radius; enemy.y = g.player.y + (dy / dist) * radius; }
      enemy.x = Math.max(45, Math.min(g.width - 45, enemy.x));
      enemy.y = Math.max(70, Math.min(g.height - 45, enemy.y));
    }
    g.particleSystem.update(dt);
    g.inputHandler.update(dt);
    g.uiManager.updateGameplayFeedback?.(dt);
    this.notify();
  }

  render(ctx) {
    if (!this.active) return;
    const g = this.game, radius = Math.min(g.width, g.height) * .18;
    ctx.save();
    ctx.strokeStyle = '#a7f3d066';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.beginPath(); ctx.arc(g.player.x, g.player.y, radius, 0, Math.PI * 2); ctx.stroke();
    if (this.hintLevel >= 2 && !this.outcome && !g.inputHandler.isDrawing) {
      const stroke = getGuideStroke(this.target), size = Math.min(140, g.width * .28, g.height * .32);
      const minX = Math.min(...stroke.map(p => p.x)), maxX = Math.max(...stroke.map(p => p.x));
      const minY = Math.min(...stroke.map(p => p.y)), maxY = Math.max(...stroke.map(p => p.y));
      const scale = size / Math.max(maxX - minX, maxY - minY, 1);
      const points = stroke.map(p => ({ x: g.width * .32 + (p.x - (minX + maxX) / 2) * scale,
        y: g.height * .30 + (p.y - (minY + maxY) / 2) * scale }));
      if (points.length) {
        ctx.strokeStyle = RUNES[this.target].color;
        ctx.lineWidth = 4;
        ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
        const progress = g.settings.get('reducedEffects') ? 0 : (this.elapsed % 2.4) / 2.4;
        const tip = points[Math.min(points.length - 1, Math.floor(progress * points.length))];
        ctx.setLineDash([]); ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(tip.x, tip.y, 7, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  stop() {
    this.active = false;
    this.completed = false;
    this.lastView = null;
    this.game.isTutorialActive = false;
    this.game.tutorialStep = 0;
    this.game.uiManager?.hideTutorialCoach();
  }

  finish() {
    const g = this.game;
    if (!this.active) return;
    if (this.save.status !== 'completed') this.save.status = 'skipped';
    g.progress.save();
    this.stop();
    // A fresh real run starts with full health, no tutorial combo, score, cooldowns or rewards.
    g.resetGameData();
  }
}
