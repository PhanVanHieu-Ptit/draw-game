import assert from 'node:assert/strict';
import { TutorialSession } from '../src/systems/TutorialSession.js';
import { ProgressStore } from '../src/core/ProgressStore.js';
import { tutorialHintLevel, sanitizeTutorial } from '../src/core/TutorialProgress.js';
import { Enemy } from '../src/entities/Enemy.js';
import { Player } from '../src/entities/Player.js';
import { Game } from '../src/core/Game.js';
import { GestureEngine, getGuideStroke } from '../src/GestureEngine.js';
import { STORAGE_KEYS } from '../src/core/Constants.js';

const storage = () => { const data = new Map(); return { getItem: key => data.get(key), setItem: (key, v) => data.set(key, v) }; };
const noop = () => {};
function fixture(store = storage()) {
  const g = Object.create(Game.prototype);
  Object.assign(g, {
    width: 800, height: 600, progress: new ProgressStore(store), player: new Player(800, 600), enemies: [], projectiles: [],
    stateMachine: { getCurrentStateName: () => 'PLAYING' },
    waveSystem: { gameMode: 'STORY', currentLevelIndex: 1 }, metrics: { spellsCast: 0 }, score: 0,
    enemyPool: { acquire: () => new Enemy(), releaseAll: items => { items.length = 0; } },
    projectilePool: { releaseAll: items => { items.length = 0; } },
    inputHandler: { clear: noop, update: noop }, storyDirector: { cancel: noop },
    particleSystem: { clear: noop, update: noop, emitHitBurst: noop, emitMonsterDeathExplosion: noop },
    audioSystem: { playFizzle: noop, playSpell: noop, playCombo: noop },
    uiManager: { resources: { clearTimeout: noop }, meta: { isUpgradeOpen: () => false },
      updateHearts: noop, renderTutorialCoach: view => { g.view = view; }, hideTutorialCoach: noop },
    resetGameData: () => { g.resets = (g.resets || 0) + 1; g.player.reset(); g.score = 0; g.comboCount = 0; },
    settings: { get: () => false }
  });
  g.tutorial = new TutorialSession(g);
  return g;
}
const cast = (g, gesture) => g.executeSpell({ gesture, score: .95 });
const next = g => g.tutorial.update(2.1);

const g = fixture();
assert(g.tutorial.shouldStart());
g.waveSystem.gameMode = 'ENDLESS'; assert(!g.tutorial.shouldStart());
g.waveSystem.gameMode = 'STORY'; g.bossRush = true; assert(!g.tutorial.shouldStart());
g.bossRush = false; g.waveSystem.currentLevelIndex = 3; assert(!g.tutorial.shouldStart());
g.waveSystem.currentLevelIndex = 1;
g.tutorial.start();
assert.equal(g.enemies[0].symbolQueue[0], 'horizontal');
cast(g, 'vertical');
assert.equal(g.tutorial.index, 0); assert.equal(g.tutorial.hintLevel, 1);
assert.match(g.view.text, /\|.*—/);
cast(g, null); assert.equal(g.tutorial.hintLevel, 2);
cast(g, null); cast(g, null); assert.equal(g.tutorial.hintLevel, 3);
assert.equal(g.player.hp, g.player.maxHp); assert.equal(g.score, 0); assert.equal(g.metrics.spellsCast, 0);
assert(g.enemies[0].matchesActiveSymbol('horizontal'));

// Actual recognition feeds the same gameplay adapter, without an accuracy gate beyond the real recognizer.
const engine = new GestureEngine();
const recognized = engine.recognize(getGuideStroke('horizontal').map(p => ({ x: p.x * 2, y: p.y * 2 })));
assert.equal(recognized.gesture, 'horizontal');
g.executeSpell(recognized); assert.equal(g.tutorial.hintLevel, 0);
assert(g.enemies[0].isDead); assert.equal(g.progress.data.tutorial.step, 1);
next(g); assert.equal(g.tutorial.target, 'vertical');

// Resume at a checkpoint in a fresh process/store, including per-rune failure behavior.
const reload = fixture(g.progress._storage); reload.tutorial.start();
assert.equal(reload.tutorial.target, 'vertical');
assert.equal(reload.progress.data.tutorial.profiles.horizontal.attempts, 5);
reload.tutorial.finish(); assert.equal(reload.progress.data.tutorial.status, 'skipped');
assert.equal(reload.progress._storage.getItem(STORAGE_KEYS.TUTORIAL_COMPLETED), undefined);
assert.equal(reload.resets, 1); assert(!reload.tutorial.shouldStart());
reload.tutorial.start(); assert.equal(reload.tutorial.target, 'vertical');
reload.tutorial.stop(); reload.tutorial.start({ replay: true }); assert.equal(reload.tutorial.target, 'horizontal');

cast(g, 'vertical'); next(g);
assert.equal(g.tutorial.lesson.id, 'combo');
cast(g, 'horizontal'); cast(g, 'caret');
assert.equal(g.tutorial.hits, 1, 'a mistake does not erase the combo exercise');
g.tutorial.update(g.tutorial.comboWindow + .1);
assert.equal(g.tutorial.hits, 0); assert.match(g.view.text, /Combo hết nhịp/);
assert.equal(g.progress.data.tutorial.step, 2); assert.equal(g.player.hp, g.player.maxHp);
cast(g, 'horizontal'); cast(g, 'vertical'); cast(g, 'horizontal');
assert.equal(g.comboCount, 3); assert.match(g.view.text, /tạo combo/); next(g);
for (const rune of ['caret', 'v_shape', 'lightning']) {
  cast(g, rune); assert(g.enemies.every(e => e.isDead)); next(g);
}
assert.equal(g.tutorial.lesson.id, 'heal'); assert.equal(g.player.hp, g.player.maxHp - 1);
for (let i = 0; i < 800; i++) g.tutorial.update(.05);
assert(!g.enemies[0].isDead, 'support remains available while thinking');
cast(g, 'heart'); assert.equal(g.player.hp, g.player.maxHp); next(g);
cast(g, 'circle'); assert(g.enemies.filter(e => !e.isDead).every(e => e.isFrozen)); next(g);
cast(g, 'spiral'); assert(g.enemies.filter(e => !e.isDead).every(e => e.knockbackTimer > 0));
assert.equal(g.progress.data.tutorial.status, 'completed');
assert.equal(g.progress._storage.getItem(STORAGE_KEYS.TUTORIAL_COMPLETED), 'true');
next(g); assert(g.tutorial.completed); assert.equal(g.metrics.spellsCast, 0);
g.tutorial.finish(); assert.equal(g.resets, 1); assert.equal(g.progress.data.tutorial.step, 9);
g.tutorial.start({ replay: true }); g.tutorial.finish();
assert.equal(g.progress.data.tutorial.status, 'completed', 'skipping a replay preserves completion');

const idle = fixture(); idle.tutorial.start(); idle.tutorial.update(17);
assert.equal(idle.tutorial.hintLevel, 2); assert.equal(idle.progress.data.tutorial.step, 0);
assert.equal(tutorialHintLevel({ responseSeconds: 10 }, 17), 0, 'slower learners get thinking time');
idle.tutorial.requestHint(); assert.equal(idle.tutorial.hintLevel, 3);
assert.deepEqual(sanitizeTutorial({ status: 'completed', step: -1, profiles: { horizontal: { attempts: -3, successes: 90, responseSeconds: Infinity } } }), {
  version: 1, status: 'in_progress', step: 0,
  profiles: { horizontal: { attempts: 0, successes: 0, failStreak: 0, responseSeconds: 0 } }
});
const oldStore = storage(); oldStore.setItem(STORAGE_KEYS.TUTORIAL_COMPLETED, 'true');
const old = fixture(oldStore); assert.equal(old.progress.data.tutorial.status, 'skipped');
assert.equal(old.progress.data.tutorial.step, 2); assert(!old.tutorial.shouldStart());
const unavailable = fixture({ getItem() { throw Error('denied'); }, setItem() { throw Error('quota'); } });
unavailable.tutorial.start(); cast(unavailable, 'horizontal'); assert.equal(unavailable.progress.data.tutorial.step, 1);
console.log('Tutorial: progression, actual recognition, adaptive guidance, combo retry, contextual support, persistence and isolation passed.');
