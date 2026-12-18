import { RUNES } from '../core/Constants.js';
const NO_ENEMIES = [];
const ALL_RUNES = Object.keys(RUNES);
const SUPPORT = [
  { id: 'heart', flag: 'isHeartGhost', symbol: '♡', label: '+1 máu' },
  { id: 'circle', flag: 'isFreezeGhost', symbol: '○', label: 'Đóng băng' },
  { id: 'spiral', flag: 'isBlastGhost', symbol: '🌀', label: 'Đẩy lùi' },
];

/** Offer only support runes that can actually affect a visible target right now. */
export function availableSupport(enemies, player, width, height, loadout = ALL_RUNES) {
  return SUPPORT.filter(spell => loadout.includes(spell.id) &&
    (spell.id !== 'heart' || player.hp < player.maxHp) && enemies.some(enemy =>
      !enemy.isDead && !enemy.isRetreating && !enemy.symbolsHidden && enemy[spell.flag] &&
      enemy.symbolQueue?.[0] === spell.id &&
      enemy.x >= 0 && enemy.y >= 0 && enemy.x <= width && enemy.y <= height));
}

/** One message per surface. Lower-priority events are consumed, never queued into stale advice. */
export class FeedbackChannel {
  constructor() { this.clear(); }
  clear() { this.current = null; }
  post(text, { priority = 1, duration = 1.6, kind = 'info', color } = {}) {
    if (this.current && (this.current.priority > priority || this.current.text === text)) return false;
    this.current = { text, priority, remaining: duration, kind, color };
    return true;
  }
  tick(dt) {
    if (this.current) {
      this.current.remaining -= Math.max(0, dt);
      if (this.current.remaining <= 0) this.clear();
    }
  }
}

export function enemyIdentity(enemy) {
  if (enemy.isBoss) return '♛ TRÙM';
  if (enemy.isHeartGhost) return '♥ HỒI MÁU';
  if (enemy.isGolden) return '✦ THƯỞNG';
  if (enemy.type === 'SPEEDSTER' || enemy.eliteModifier === 'swift') return '» TỐC ĐỘ';
  if (enemy.type === 'ARMORED' || enemy.eliteModifier === 'armored') return '⬟ GIÁP';
  if (enemy.isFreezeGhost) return '❄ BĂNG';
  if (enemy.isBlastGhost) return '◎ GIÓ';
  return '◇ U LINH';
}

/** Status text stays beside the body; required rune badges remain dedicated to the next input. */
export function enemyStatus(enemy) {
  if (enemy.isFrozen) return '❄ ĐÓNG BĂNG';
  if (enemy.statusEffects?.active?.has('stun')) return 'ϟ CHOÁNG';
  if (enemy.knockbackTimer > 0) return '» ĐẨY LÙI';
  if (enemy.hitTimer > 0) return '✓ TRÚNG PHÉP';
  if (enemy.slowTimer > 0) return '◷ CHẬM';
  return '';
}

/** Time to collision, rather than spawn order or hue, selects the one urgent target. */
export function selectThreat(enemies, player, width, height, result = {}) {
  let best = null;
  let bestETA = Infinity;
  for (const enemy of enemies) {
    if (enemy.isDead || enemy.isHeartGhost || enemy.isGolden || enemy.isFrozen || enemy.isRetreating || enemy.isMinionRetreating) continue;
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    const gap = Math.max(0, distance - (enemy.radius || 24) - (player.radius || 24));
    const speed = (enemy.speed || 0) * (enemy.combatSpeedScale ?? 1) *
      (enemy.slowTimer > 0 ? (enemy.slowFactor ?? 1) : 1) *
      (enemy.sprintTimer > 0 ? (enemy.gimmick?.speed ?? 1) : 1);
    const eta = speed > 0 ? gap / speed : Infinity;
    if (eta < bestETA) { best = enemy; bestETA = eta; }
  }
  if (!best) { result.enemy = null; return null; }
  const dx = best.x - player.x;
  const dy = best.y - player.y;
  const direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑');
  const outside = best.x < 0 || best.y < 0 || best.x > width || best.y > height;
  result.enemy = best;
  result.eta = bestETA;
  result.urgent = bestETA <= 2.2;
  result.direction = direction;
  result.outside = outside;
  result.rune = best.symbolsHidden ? null : RUNES[best.symbolQueue?.[0]];
  return result;
}

/** Boss lives are phases, not equal HP: show actual rune depletion within the current phase. */
export function bossProgress(boss, result = {}) {
  const max = Math.max(1, boss.maxBossLives || 1);
  const lives = Math.max(0, boss.bossLives ?? 1);
  const phase = Math.max(0, Math.min(max - 1, max - lives));
  const queue = boss.symbolQueue?.length || 0;
  const total = boss.bossPhases?.[boss.currentPhaseIndex || 0]?.length || Math.max(1, queue);
  const transition = !!boss.isRetreating;
  const fraction = lives === 0 ? 0 : transition && boss.phaseClearedOnRetreat
    ? lives / max : ((lives - 1) + Math.min(1, queue / total)) / max;
  result.max = max;
  result.lives = lives;
  result.phase = phase + 1;
  result.queue = queue;
  result.total = total;
  result.transition = transition;
  result.fraction = Math.max(0, fraction);
  return result;
}

/** Presentation only. Every value comes from the running simulation; this never writes combat state. */
export class GameplayHUD {
  constructor(game) {
    this.game = game;
    this.nodes = new Map();
    this.cache = new Map();
    this.cooldowns = new Map();
    this._threat = {};
    this._bossProgress = {};
  }
  node(id) {
    if (!this.nodes.has(id)) this.nodes.set(id, document.getElementById(id));
    return this.nodes.get(id);
  }
  text(id, text) {
    if (this.cache.get(id) === text) return;
    this.cache.set(id, text);
    const el = this.node(id);
    if (el) el.textContent = text;
  }
  attr(id, key, value) {
    const token = `${id}:${key}`;
    if (this.cache.get(token) === value) return;
    this.cache.set(token, value);
    this.node(id)?.setAttribute?.(key, String(value));
  }
  update() {
    const g = this.game;
    const player = g.player;
    if (!player) return;
    const learning = !!g.tutorial?.active;
    this.text('health-value', `HP ${player.hp}/${player.maxHp}`);
    this.attr('hearts-container', 'data-critical', player.hp === 1);
    this.text('player-protection', learning ? '🛡' : player.isInvulnerable ? `🛡 ${Math.max(0, player.invulnerableTimer).toFixed(1)}s` : '');
    this.attr('player-protection', 'aria-label', learning ? 'Được bảo vệ trong khi học: không mất tim' : player.isInvulnerable ? `Bảo vệ tạm thời: ${Math.ceil(player.invulnerableTimer)} giây` : 'Có thể nhận sát thương');

    const enemies = g.enemies || NO_ENEMIES;
    const ws = g.waveSystem;
    let boss = null, hostile = 0;
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.isDead) continue;
      if (!boss && enemy.isBoss) boss = enemy;
      if (!enemy.isHeartGhost && !enemy.isGolden) hostile++;
    }
    if (ws) {
      const total = Math.max(0, ws.totalEnemiesInWave || 0);
      const unspawned = Math.max(0, total - (ws.enemiesSpawnedInWave || 0));
      this.text('wave-progress', learning ? '✦ SÂN TẬP PHÉP' : boss ? '♛ TRẬN ĐẤU TRÙM' : `ĐỢT ${ws.currentWave || 1} · CÒN ${unspawned + hostile}`);
      this.attr('wave-progress', 'aria-label', learning ? 'Sân tập được bảo vệ' : boss ? 'Mục tiêu: hạ trùm' : `Mục tiêu: hạ ${unspawned + hostile} u linh còn lại`);
    }
    this.attr('boss-status', 'data-visible', !!boss);
    if (boss) {
      const b = bossProgress(boss, this._bossProgress);
      this.text('boss-label', `♛ ${b.transition ? 'CHUYỂN PHA' : `PHA ${b.phase}/${b.max}`} · ${b.queue} ấn ký`);
      this.attr('boss-meter', 'aria-valuenow', Math.round(b.fraction * 100));
      this.attr('boss-meter', 'aria-valuetext', `${b.lives} mạng, ${b.queue} ấn ký còn lại${b.transition ? ', đang lùi lại' : ''}`);
      const pct = Math.round(b.fraction * 100);
      if (this.cache.get('boss-width') !== pct) {
        this.cache.set('boss-width', pct);
        const fill = this.node('boss-fill');
        if (fill) fill.style.transform = `scaleX(${pct / 100})`;
      }
    }

    const threat = learning ? null : selectThreat(enemies, player, g.width, g.height, this._threat);
    // Only the selected threat gets an additional warning marker in the arena.
    for (const enemy of enemies) {
      enemy.feedbackUrgent = enemy === threat?.enemy && threat.urgent;
      enemy.feedbackCompact = enemies.length >= 8 || (g.displayWidth || g.width) < 500;
    }
    const urgent = !!threat?.urgent;
    this.attr('combat-readout', 'data-urgent', urgent);
    this.attr('game-notices', 'data-urgent', urgent);
    this.attr('threat-cue', 'data-urgent', urgent);
    const cue = urgent ? `! SẮP ĐÁNH ${threat.direction} ${threat.rune?.symbol || '?'}${threat.enemy.symbolsHidden ? ' · Bị che' : ''}` : '';
    this.text('threat-cue', cue);
    this.attr('drawing-coach', 'data-visible', !!g.isTutorialActive);
    // Announce threat identity changes only; never a per-frame timer in a live region.
    this.text('combat-alert', urgent ? `Sắp bị tấn công ${threat.direction}. ${threat.rune ? `Vẽ ${threat.rune.symbol}, ${threat.rune.name}` : 'Ấn ký đang bị che'}.` : '');

    const cooldown = learning ? 0 : g.runConfiguration?.values.spells.cooldownSeconds || 0;
    const loadout = !learning && g.combat?.rules.flags.spellLoadout ? g.combat.rules.loadout : ALL_RUNES;
    // The coach already teaches the current support rune; avoid shifting the arena at a lesson change.
    const support = learning ? [] : availableSupport(enemies, player, g.width, g.height, loadout)
      .filter(spell => !cooldown || (g._spellReadyAt?.[spell.id] || 0) <= (g._configurationTime || 0));
    this.attr('support-spells', 'data-visible', support.length > 0);
    const supportKey = support.map(s => s.id).join(',');
    if (this.cache.get('support') !== supportKey) {
      this.cache.set('support', supportKey);
      const row = this.node('support-spells');
      if (row) {
        row.textContent = '';
        for (const spell of support) {
          const chip = document.createElement('span');
          chip.className = 'support-chip';
          chip.setAttribute('data-spell', spell.id);
          chip.textContent = `${spell.symbol} ${spell.label}`;
          chip.setAttribute('aria-label', `Vẽ ${spell.symbol}: ${spell.label}`);
          row.appendChild(chip);
        }
      }
    }
    const enabled = cooldown > 0;
    this.attr('spell-cooldowns', 'data-visible', enabled && loadout.some(id => (g._spellReadyAt?.[id] || 0) > (g._configurationTime || 0)));
    if (enabled) {
      const key = loadout.join(',');
      if (this.cache.get('loadout') !== key) {
        this.cache.set('loadout', key);
        this.cooldowns.clear();
        const row = this.node('spell-cooldowns');
        if (row) {
          row.textContent = '';
          for (const id of loadout) {
            if (!RUNES[id]) continue;
            const chip = document.createElement('span');
            chip.className = 'cooldown-chip';
            row.appendChild(chip);
            this.cooldowns.set(id, chip);
          }
        }
      }
      for (const [id, chip] of this.cooldowns) {
        const left = Math.max(0, (g._spellReadyAt?.[id] || 0) - (g._configurationTime || 0));
        const text = `${RUNES[id].symbol} ${left > 0 ? `${left.toFixed(1)}s` : '✓'}`;
        if (chip.textContent !== text) {
          chip.textContent = text;
          chip.setAttribute('data-ready', String(left <= 0));
          chip.setAttribute('aria-label', `${RUNES[id].name}: ${left > 0 ? `hồi chiêu ${left.toFixed(1)} giây` : 'sẵn sàng'}`);
        }
      }
    }
  }
}
