import { ResourceScope } from '../core/ResourceScope.js';
import { storyContent } from '../../shared/story/runtime.js';
/**
 * @file UIManager.js
 * @description Manages HTML5 UI overlays, HUD updates, 5-level stage selection,
 * level transition banners (Ready... Set... Draw!), Story Cutscenes, and Victory screens.
 */

import { GAME_STATES, RUNES, LEVEL_CONFIGS, ACADEMY_CHARACTERS, DIFFICULTY_LEVELS, INTRO_TIMING } from '../core/Constants.js';
import { loreSummary } from '../core/Lore.js';
import { StoryCanvasRenderer } from './StoryCanvasRenderer.js';
import { getCharacterPortraitSvg, CHARACTER_LORE_DATA, getCompanionForLevel } from './CharacterPortraits.js';
import { renderWizardCard, downloadCardImage, copyCardImageToClipboard, getChallengeUrl } from './WizardCardRenderer.js';
import { MetaUI, PAD_ORDER } from './MetaUI.js';
import { describeAsDialog, isInteractiveTarget } from './FocusManager.js';
import { buildDailyChallengeUrl } from '../core/Challenge.js';
import { FeedbackChannel, GameplayHUD } from './GameplayFeedback.js';

/**
 * Set a button's label to `text`, shown as plain text inside one <span>.
 * Never build a label with innerHTML: some labels come from the Story CMS (a slide's `actionPrompt`), and CMS text
 * must not be parsed as markup.
 * @param {HTMLElement} btn
 * @param {string} text
 */
function setButtonLabel(btn, text) {
  const span = document.createElement('span');
  span.textContent = text;
  btn.replaceChildren(span);
}

/** What a screen reader says for the arena: the canvas itself has no text, so it needs a name and the way around it */
const CANVAS_LABEL = 'Sân đấu. Vẽ ấn ký bằng chuột hoặc ngón tay để hạ u linh. Bật “Nút ấn ký thay thế” trong Cài đặt để dùng phím 1 đến 8.';

export class UIManager {
  constructor(game) {
    this.game = game;

    // Cache DOM screens
    this.screens = {
      [GAME_STATES.MENU]: document.getElementById('menu-screen'),
      [GAME_STATES.STORY]: document.getElementById('story-screen'),
      [GAME_STATES.PLAYING]: document.getElementById('hud-playing'),
      [GAME_STATES.PAUSE]: document.getElementById('pause-screen'),
      [GAME_STATES.GAMEOVER]: document.getElementById('gameover-screen'),
      [GAME_STATES.VICTORY]: document.getElementById('victory-screen'),
      [GAME_STATES.PRACTICE]: document.getElementById('practice-screen')
    };

    // HUD Elements
    this.heartsContainer = document.getElementById('hearts-container');
    this.scoreVal = document.getElementById('score-val');
    this.waveBadge = document.getElementById('wave-badge');
    this.levelSubBadge = document.getElementById('level-sub-badge');
    this.comboBadge = document.getElementById('combo-badge');
    this.comboMult = document.getElementById('combo-mult');
    this.comboBar = document.getElementById('combo-bar');
    this.gestureFeedback = document.getElementById('gesture-feedback');
    this.gestureHint = document.getElementById('gesture-hint');
    this.hudTimer = document.getElementById('hud-timer');
    this.gameplayNotice = document.getElementById('gameplay-notice');
    this._gameplayNoticeTimeout = null;

    // Level Transition Banner Elements
    this.levelTransitionBanner = document.getElementById('level-transition-banner');
    this.ltbNumber = document.getElementById('ltb-number');
    this.ltbTitle = document.getElementById('ltb-title');
    this.ltbEn = document.getElementById('ltb-en');
    this.ltbPrompt = document.getElementById('ltb-prompt');
    this._ltbTimeout = null;
    this._ltbDrawTimeout = null;

    // Tutorial Overlay Elements
    this.tutorialOverlay = document.getElementById('tutorial-overlay');
    this.tutorialStep1 = document.getElementById('tutorial-step-1');
    this.tutorialStep2 = document.getElementById('tutorial-step-2');
    this.btnSkipTutorial = document.getElementById('btn-skip-tutorial');
    this.btnTutorialHUD = document.getElementById('btn-tutorial');
    this.tabTutStep = document.getElementById('tab-btn-tut-step');
    this.tabTutSpells = document.getElementById('tab-btn-tut-spells');
    this.tutStepView = document.getElementById('tutorial-step-view');
    this.tutSpellsView = document.getElementById('tutorial-spells-view');

    // Menu Elements
    this.menuHighScore = document.getElementById('menu-high-score');
    this.stageButtons = document.querySelectorAll('.stage-btn');
    this.selectedStage = 1;
    const menuPortrait = document.getElementById('menu-momo-portrait');
    if (menuPortrait) menuPortrait.innerHTML = getCharacterPortraitSvg('momo', 160);

    // Difficulty Selection Elements
    this.diffButtons = document.querySelectorAll('.diff-btn');
    this.pauseDiffButtons = document.querySelectorAll('.pause-diff-btn');
    this.diffDescBox = document.getElementById('diff-desc-box');
    this.hudDiffPill = document.getElementById('hud-diff-pill');

    // Story Cutscene Elements
    this.storyCanvas = document.getElementById('storyCanvas');
    this.storyStepBadge = document.getElementById('story-step-badge');
    this.storySlideTitle = document.getElementById('story-slide-title');
    this.storySlideText = document.getElementById('story-slide-text');
    this.storySlideEn = document.getElementById('story-slide-en');
    this.storyDots = document.getElementById('story-dots');
    this.btnStoryNext = document.getElementById('btn-story-next');
    this.btnStoryPrev = document.getElementById('btn-story-prev');
    this.btnSkipStory = document.getElementById('btn-skip-story');
    this.storyChapterBar = document.getElementById('story-chapter-bar');
    this.storyDialogueCallout = document.getElementById('story-dialogue-callout');
    this.sdcCompIcon = document.getElementById('sdc-comp-icon');
    this.sdcCompName = document.getElementById('sdc-comp-name');
    this.sdcCompQuote = document.getElementById('sdc-comp-quote');
    this.sdcBossIcon = document.getElementById('sdc-boss-icon');
    this.sdcBossName = document.getElementById('sdc-boss-name');
    this.sdcBossQuote = document.getElementById('sdc-boss-quote');
    this.btnStoryPlayLevel = document.getElementById('btn-story-play-level');
    this.storyScreen = this.screens[GAME_STATES.STORY];
    this.storyTruePill = document.getElementById('story-true-pill');
    this.isStoryPreviewMode = false;
    // Endings (victory / true ending) can play as an overlay on top of the Victory screen or the journal
    this._endingOverlay = false;
    this._endingQueue = [];
    this._endingReplay = false;
    this._endingSlide = 0;
    this.currentStoryAct = 'intro'; // 'intro' | 'chapter' | 'victory' | 'trueEnding'
    this.currentChapterIndex = 1;
    this.currentRenderSlideIndex = 0;
    this.currentStoryIndex = 0;
    this.storyAnimTimer = 0;
    this._storyAnimHandle = null;

    // Victory Elements
    this.victoryCanvas = document.getElementById('victoryCanvas');
    this.vicScore = document.getElementById('vic-score');
    this.vicHighScore = document.getElementById('vic-high-score');
    this.vicStages = document.getElementById('vic-stages');
    this.vicAccuracy = document.getElementById('vic-accuracy');
    this._victoryAnimHandle = null;

    // GameOver Elements
    this.goScore = document.getElementById('go-score');
    this.goHighScore = document.getElementById('go-high-score');
    this.goWave = document.getElementById('go-wave');
    this.goAccuracy = document.getElementById('go-accuracy');
    this.goNewRecord = document.getElementById('go-new-record');

    // In-Game Dialogue Toast Elements
    this.dialogueToast = document.getElementById('in-game-dialogue-toast');
    this.diagAvatar = document.getElementById('diag-avatar');
    this.diagAvatarWrap = document.getElementById('diag-avatar-wrap');
    this.diagName = document.getElementById('diag-name');
    this.diagRole = document.getElementById('diag-role');
    this.diagText = document.getElementById('diag-text');
    this.diagClose = document.getElementById('diag-close');
    this._dialogueTimeout = null;

    // Companion Badge Elements (Playing HUD)
    this.hudCompanionBadge = document.getElementById('hud-companion-badge');
    this.companionAvatarWrap = document.getElementById('companion-avatar-wrap');
    this.companionName = document.getElementById('companion-name');
    this.companionDesc = document.getElementById('companion-desc');
    this.currentLevelNum = 1;

    // Codex Screen Elements
    this.codexScreen = document.getElementById('codex-screen');
    this.btnOpenCodex = document.getElementById('btn-open-codex');
    this.btnCloseCodex = document.getElementById('btn-close-codex');
    this.codexTabs = document.getElementById('codex-tabs');
    this.codexGrid = document.getElementById('codex-grid');
    this.currentCodexFilter = 'all';

    // Wizard Cat License / Share Card Elements
    this.wizardCardModal = document.getElementById('wizard-card-modal');
    this.wizardCardCanvas = document.getElementById('wizardCardCanvas');
    this.wizardCardToast = document.getElementById('wizard-card-toast');
    this.btnCloseWizardCard = document.getElementById('btn-close-wizard-card');
    this.btnDownloadCard = document.getElementById('btn-download-card');
    this.btnCopyCardImg = document.getElementById('btn-copy-card-img');
    this.btnCopyChallengeLink = document.getElementById('btn-copy-challenge-link');
    this.btnVicWizardCard = document.getElementById('btn-vic-wizard-card');
    this.btnGoWizardCard = document.getElementById('btn-go-wizard-card');
    this.btnMenuWizardCard = document.getElementById('btn-menu-wizard-card');
    this._lastCardData = null;
    this._toastTimeout = null;
    this.gameplayHUD = new GameplayHUD(game);
    this._noticeChannel = new FeedbackChannel();
    this._castChannel = new FeedbackChannel();

    this._bindButtonEvents();
    this._bindKeyboardEvents();
    this._bindStageSelector();

    // Settings, records, daily challenge, companions, upgrade picker, practice HUD, toasts...
    this.meta = new MetaUI(this);
    this._describeScreens();
    this._syncMuteButton(this.game.settings.get('muted'));
    this.resources.add(this.game.settings.onChange((key, value) => {
      if (key === 'muted') this._syncMuteButton(value);
      if (key === 'altInput') this.meta.applyAltInput();
      if (key === 'assist') this.meta.applyAssistBadge();
      if (key === 'reducedEffects') this._syncSceneMotion();
    }));
    this.resources.listen(document, 'visibilitychange', () => this._syncSceneMotion());
  }

  get resources() { return this._resources ||= new ResourceScope(); }

  updateAssetProgress({ completed, failed, total }) {
    if (!document.body?.appendChild) return;
    if (!this._assetProgress) {
      const node = document.createElement('div');
      if (!node?.setAttribute) return;
      node.className = 'asset-progress';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      const label = document.createElement('span');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Thử lại';
      retry.hidden = true;
      node.append(label, retry);
      this.resources.listen(retry, 'click', () => this.game.sceneAssets.retry());
      this._assetLabel = label;
      this._assetRetry = retry;
      document.body.appendChild(node);
      this._assetProgress = node;
      this.resources.add(() => { node.remove(); this._assetProgress = null; });
    }
    const node = this._assetProgress;
    const busy = completed < total;
    node.hidden = !busy && !failed;
    this._assetLabel.textContent = busy ? `Đang tải tài nguyên: ${completed}/${total}`
      : 'Một số hình ảnh hoặc âm thanh chưa tải được. Bạn vẫn có thể chơi.';
    this._assetRetry.hidden = busy || !failed;
    node.setAttribute('aria-busy', String(completed < total));
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._stopStoryAnim();
    this._stopVictoryAnim();
    this.resources.dispose();
    this.meta?.destroy();
    this._noticeChannel?.clear();
    this._castChannel?.clear();
  }

  /** Keep the HUD speaker icon in step with the mute setting (it can also be changed in Settings) */
  _syncMuteButton(muted) {
    const btn = document.getElementById('btn-mute');
    if (!btn) return;
    btn.textContent = muted ? '🔇' : '🔊';
    btn.title = muted ? 'Bật âm thanh' : 'Tắt âm thanh';
    // An emoji alone is read as "speaker high volume": name the action, and say whether sound is currently off
    if (typeof btn.setAttribute === 'function') {
      btn.setAttribute('aria-label', 'Âm thanh');
      btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
  }

  /**
   * Accessibility labels that markup alone cannot carry: dialog semantics for every overlay, and a name for the arena.
   * Guarded because the node tests run the UI against a minimal fake DOM.
   */
  _describeScreens() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    try {
      document.querySelectorAll('.modal-overlay').forEach((el) => describeAsDialog(el));
      const canvas = this.game && this.game.canvas;
      if (canvas && typeof canvas.setAttribute === 'function') {
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', CANVAS_LABEL);
        canvas.setAttribute('tabindex', '-1');
      }
    } catch (e) { /* the game plays fine without the labels */ }
  }

  /**
   * A full-screen state just appeared (pause, game over, victory, story, back at the menu): move keyboard / screen
   * reader focus into it, otherwise it stays on a control that is no longer visible. The very first menu at page load
   * is left alone, and the HUD never takes focus (the player is drawing).
   */
  _focusScreen(stateName, target) {
    if (stateName === GAME_STATES.PLAYING || stateName === GAME_STATES.PRACTICE) {
      this.game.canvas?.focus?.({ preventScroll: true });
      return;
    }
    if (!target || typeof target.focus !== 'function') return;
    if (stateName === GAME_STATES.MENU && !this._menuShownOnce) {
      this._menuShownOnce = true;
      return;
    }
    if (stateName !== GAME_STATES.MENU && stateName !== GAME_STATES.PAUSE && stateName !== GAME_STATES.GAMEOVER
      && stateName !== GAME_STATES.VICTORY && stateName !== GAME_STATES.STORY) return;
    try { target.focus({ preventScroll: true }); } catch (e) { /* not focusable: fine */ }
  }

  _bindButtonEvents() {
    // Menu Buttons
    const btnStartStory = document.getElementById('btn-start-story');
    if (btnStartStory) {
      this.resources.listen(btnStartStory, 'click', () => {
        this.game.audioSystem.init();
        this.game.audioSystem.playStart();
        if (typeof this.game.audioSystem.playCatMeow === 'function') {
          this.resources.timeout(() => this.game.audioSystem.playCatMeow('cheerful'), 180);
        }
        this.startSelectedStage();
      });
    }

    const btnStartEndless = document.getElementById('btn-start-endless');
    if (btnStartEndless) {
      this.resources.listen(btnStartEndless, 'click', () => {
        this.game.audioSystem.init();
        this.game.audioSystem.playStart();
        if (typeof this.game.audioSystem.playCatMeow === 'function') {
          this.resources.timeout(() => this.game.audioSystem.playCatMeow('cheerful'), 180);
        }
        this.game.waveSystem.setMode('ENDLESS');
        this.game.stateMachine.changeState(GAME_STATES.PLAYING, { resetData: true });
      });
    }

    const btnViewStory = document.getElementById('btn-view-story');
    if (btnViewStory) {
      this.resources.listen(btnViewStory, 'click', () => {
        this.game.audioSystem.init();
        this.game.stateMachine.changeState(GAME_STATES.STORY, { previewOnly: true });
      });
    }

    // Story Cutscene Controls
    if (this.btnStoryNext) {
      this.resources.listen(this.btnStoryNext, 'click', () => {
        if (this.currentStoryAct === 'intro') {
          const slides = storyContent.slides.INTRO;
          if (this.currentStoryIndex < slides.length - 1) {
            this.showStorySlide(this.currentStoryIndex + 1);
          } else if (this.isStoryPreviewMode) {
            // In preview mode, advance into Chapter 1
            this.showStoryChapter(1);
          } else {
            // Finished slides -> Launch Game into Level!
            this.game.audioSystem.playStart();
            this.game.waveSystem.setMode('STORY');
            this.game.stateMachine.changeState(GAME_STATES.PLAYING, {
              resetData: true,
              startLevel: this.selectedStage || 1
            });
          }
        } else if (this.currentStoryAct === 'chapter') {
          if (this.currentChapterIndex < 5) {
            this.showStoryChapter(this.currentChapterIndex + 1);
          } else {
            // After chapter 5, show Victory!
            this.showStoryVictorySlide(0);
          }
        } else if (this.currentStoryAct === 'victory') {
          const vicSlides = storyContent.slides.VICTORY;
          if (this.currentStoryIndex < vicSlides.length - 1) {
            this.showStoryVictorySlide(this.currentStoryIndex + 1);
          } else if (this._endingOverlay) {
            this._nextEnding();
          } else {
            this.game.stateMachine.changeState(GAME_STATES.MENU);
          }
        } else if (this.currentStoryAct === 'trueEnding') {
          if (this.currentStoryIndex < storyContent.slides.TRUE_ENDING.length - 1) {
            this.showStoryEndingSlide(this.currentStoryIndex + 1);
          } else if (this._endingOverlay) {
            this._nextEnding();
          } else {
            this.game.stateMachine.changeState(GAME_STATES.MENU);
          }
        }
      });
    }

    if (this.btnStoryPrev) {
      this.resources.listen(this.btnStoryPrev, 'click', () => {
        if (this.currentStoryAct === 'intro') {
          if (this.currentStoryIndex > 0) {
            this.showStorySlide(this.currentStoryIndex - 1);
          }
        } else if (this.currentStoryAct === 'chapter') {
          if (this.currentChapterIndex > 1) {
            this.showStoryChapter(this.currentChapterIndex - 1);
          } else {
            this.showStorySlide(2);
          }
        } else if (this.currentStoryAct === 'victory') {
          if (this.currentStoryIndex > 0) {
            this.showStoryVictorySlide(this.currentStoryIndex - 1);
          } else if (!this._endingOverlay) {
            this.showStoryChapter(5);
          }
        } else if (this.currentStoryAct === 'trueEnding') {
          if (this.currentStoryIndex > 0) {
            this.showStoryEndingSlide(this.currentStoryIndex - 1);
          } else if (!this._endingOverlay) {
            this.showStoryVictorySlide(storyContent.slides.VICTORY.length - 1);
          }
        }
      });
    }

    if (this.btnSkipStory) {
      this.resources.listen(this.btnSkipStory, 'click', () => {
        if (this._endingOverlay) {
          this.closeEnding();
        } else if (this.isStoryPreviewMode) {
          this.game.stateMachine.changeState(GAME_STATES.MENU);
        } else {
          this.game.audioSystem.playStart();
          this.game.waveSystem.setMode('STORY');
          this.game.stateMachine.changeState(GAME_STATES.PLAYING, {
            resetData: true,
            startLevel: this.selectedStage || 1
          });
        }
      });
    }

    // Story Chapter Navigation Bar Pills
    if (this.storyChapterBar) {
      const chapBtns = this.storyChapterBar.querySelectorAll('.story-chap-btn');
      chapBtns.forEach(btn => {
        this.resources.listen(btn, 'click', () => {
          const act = btn.getAttribute('data-act');
          if (act === 'intro') {
            this.showStorySlide(0);
          } else if (act === 'chapter') {
            const chapNum = parseInt(btn.getAttribute('data-chap'), 10) || 1;
            this.showStoryChapter(chapNum);
          } else if (act === 'victory') {
            this.showStoryVictorySlide(0);
          } else if (act === 'trueEnding') {
            this.showStoryEndingSlide(0);
          }
        });
      });
    }

    // Play Level button from story chapter review
    if (this.btnStoryPlayLevel) {
      this.resources.listen(this.btnStoryPlayLevel, 'click', () => {
        this.game.audioSystem.playStart();
        this.game.waveSystem.setMode('STORY');
        this.game.stateMachine.changeState(GAME_STATES.PLAYING, {
          resetData: true,
          startLevel: this.currentChapterIndex || 1
        });
      });
    }

    // Victory Screen Buttons
    const btnVicReplay = document.getElementById('btn-vic-replay-story');
    if (btnVicReplay) {
      this.resources.listen(btnVicReplay, 'click', () => {
        this.game.audioSystem.playStart();
        if (typeof this.game.audioSystem.playCatMeow === 'function') {
          this.resources.timeout(() => this.game.audioSystem.playCatMeow('cheerful'), 180);
        }
        this.game.bossRush = false; // "replay story" after a Boss Rush must be the real Story
        this.game.waveSystem.setMode('STORY');
        this.game.stateMachine.changeState(GAME_STATES.PLAYING, { resetData: true, startLevel: 1 });
      });
    }

    const btnVicEndless = document.getElementById('btn-vic-play-endless');
    if (btnVicEndless) {
      this.resources.listen(btnVicEndless, 'click', () => {
        this.game.audioSystem.playStart();
        if (typeof this.game.audioSystem.playCatMeow === 'function') {
          this.resources.timeout(() => this.game.audioSystem.playCatMeow('cheerful'), 180);
        }
        this.game.bossRush = false;
        this.game.waveSystem.setMode('ENDLESS');
        this.game.stateMachine.changeState(GAME_STATES.PLAYING, { resetData: true });
      });
    }

    // Codex Buttons & Tabs
    this.resources.listen(this.codexGrid, 'click', (e) => {
      const btn = e.target?.closest?.('.codex-story-btn');
      if (!btn) return;
      e.stopPropagation();
      const targetChapter = parseInt(btn.getAttribute('data-chapter'), 10) || 1;
      this.closeCodex();
      this.game.stateMachine.changeState(GAME_STATES.STORY, { previewOnly: true, startChapter: targetChapter });
    });
    if (this.btnOpenCodex) {
      this.resources.listen(this.btnOpenCodex, 'click', () => {
        this.openCodex();
      });
    }

    if (this.btnCloseCodex) {
      this.resources.listen(this.btnCloseCodex, 'click', () => {
        this.closeCodex();
      });
    }

    if (this.codexTabs) {
      const tabBtns = this.codexTabs.querySelectorAll('.codex-tab-btn');
      tabBtns.forEach(btn => {
        this.resources.listen(btn, 'click', () => {
          tabBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const filter = btn.getAttribute('data-filter') || 'all';
          this.renderCodex(filter);
        });
      });
    }

    // Dialogue Toast Click to dismiss
    if (this.dialogueToast) {
      this.resources.listen(this.dialogueToast, 'click', () => {
        this.hideDialogue();
      });
    }

    if (this.diagClose) {
      this.resources.listen(this.diagClose, 'click', (e) => {
        e.stopPropagation();
        this.hideDialogue();
      });
    }

    if (this.hudCompanionBadge) {
      this.resources.listen(this.hudCompanionBadge, 'click', () => {
        this._onCompanionClicked();
      });
    }

    // HUD Pause
    const btnPause = document.getElementById('btn-pause');
    if (btnPause) {
      this.resources.listen(btnPause, 'click', () => {
        if (this.game.stateMachine.getCurrentStateName() === GAME_STATES.PLAYING) {
          this.game.stateMachine.changeState(GAME_STATES.PAUSE);
        }
      });
    }

    // Pause Resume
    const btnResume = document.getElementById('btn-resume');
    if (btnResume) {
      this.resources.listen(btnResume, 'click', () => {
        this.game.stateMachine.changeState(GAME_STATES.PLAYING);
      });
    }

    // Pause Restart
    const btnRestart = document.getElementById('btn-restart');
    if (btnRestart) {
      this.resources.listen(btnRestart, 'click', () => {
        this.game.resetGameData();
        this.game.stateMachine.changeState(GAME_STATES.PLAYING);
      });
    }

    // GameOver Play Again
    const btnPlayAgain = document.getElementById('btn-play-again');
    if (btnPlayAgain) {
      this.resources.listen(btnPlayAgain, 'click', () => {
        this.game.audioSystem.playStart();
        if (typeof this.game.audioSystem.playCatMeow === 'function') {
          this.resources.timeout(() => this.game.audioSystem.playCatMeow('cheerful'), 180);
        }
        this.game.resetGameData();
        this.game.stateMachine.changeState(GAME_STATES.PLAYING);
      });
    }

    // Return to the menu after either run outcome.
    for (const id of ['btn-vic-menu', 'btn-go-menu']) {
      const button = document.getElementById(id);
      if (button) {
        this.resources.listen(button, 'click', () => this.game.quitToMenu());
      }
    }

    // Wizard Card Share Buttons & Controls
    if (this.btnMenuWizardCard) {
      this.resources.listen(this.btnMenuWizardCard, 'click', () => {
        this.showWizardCard({ isHighScorePreview: true });
      });
    }

    if (this.btnVicWizardCard) {
      this.resources.listen(this.btnVicWizardCard, 'click', () => {
        this.showWizardCard(this._lastCardData || { isVictory: true });
      });
    }

    if (this.btnGoWizardCard) {
      this.resources.listen(this.btnGoWizardCard, 'click', () => {
        this.showWizardCard(this._lastCardData || { isVictory: false });
      });
    }

    if (this.btnCloseWizardCard) {
      this.resources.listen(this.btnCloseWizardCard, 'click', () => {
        this.hideWizardCard();
      });
    }

    if (this.btnDownloadCard) {
      this.resources.listen(this.btnDownloadCard, 'click', () => {
        const score = this.wizardCardCanvas?.__cardScore || this.game.score || 0;
        downloadCardImage(this.wizardCardCanvas, `the-phap-su-momo-${score}.png`);
        this.showCardToast('📥 Đang tải ảnh Thẻ Pháp Sư về máy...');
      });
    }

    if (this.btnCopyCardImg) {
      this.resources.listen(this.btnCopyCardImg, 'click', async () => {
        this.showCardToast('⏳ Đang sao chép ảnh thẻ...');
        const ok = await copyCardImageToClipboard(this.wizardCardCanvas);
        if (ok) {
          this.showCardToast('✅ Đã sao chép ảnh thẻ vào bộ nhớ tạm!');
        } else {
          this.showCardToast('⚠️ Đã sao chép thông điệp thách đấu!');
        }
      });
    }

    if (this.btnCopyChallengeLink) {
      this.resources.listen(this.btnCopyChallengeLink, 'click', async () => {
        const score = this.wizardCardCanvas?.__cardScore || this.game.score || 0;
        // A daily-challenge card links to that day's challenge; anything else uses the plain score link
        const dailyKey = this._lastCardData && this._lastCardData.dailyKey;
        const url = dailyKey
          ? buildDailyChallengeUrl(getChallengeUrl(0, 'Momo'), dailyKey, score, 'Momo', this._lastCardData.dailyBoard || '')
          : getChallengeUrl(score, 'Momo');
        try {
          await navigator.clipboard.writeText(url);
          this.showCardToast('⚔️ Đã sao chép link thách đấu vào bộ nhớ tạm!');
        } catch (e) {
          this.showCardToast(`Link: ${url}`);
        }
      });
    }

    // Tutorial Controls
    if (this.btnSkipTutorial) {
      this.resources.listen(this.btnSkipTutorial, 'click', () => {
        this.closeTutorialReference();
      });
    }
    const skipCoach = document.getElementById('btn-skip-coach');
    if (skipCoach) this.resources.listen(skipCoach, 'click', () => this.game.tutorial?.finish());
    const hintCoach = document.getElementById('btn-hint-coach');
    if (hintCoach) this.resources.listen(hintCoach, 'click', () => this.game.tutorial?.requestHint());
    const learnPlaying = document.getElementById('btn-learn-playing');
    if (learnPlaying) this.resources.listen(learnPlaying, 'click', () => this.game.startTutorial());
    const replayTutorial = document.getElementById('btn-replay-tutorial');
    if (replayTutorial) this.resources.listen(replayTutorial, 'click', () => this.game.startTutorial(true));

    if (this.tabTutStep && this.tabTutSpells) {
      this.resources.listen(this.tabTutStep, 'click', () => {
        this.switchTutorialTab('step');
      });
      this.resources.listen(this.tabTutSpells, 'click', () => {
        this.switchTutorialTab('spells');
      });
    }

    if (this.btnTutorialHUD) {
      this.resources.listen(this.btnTutorialHUD, 'click', () => {
        this.showTutorial(1, true);
      });
    }

    // Audio Mute toggle
    const btnMute = document.getElementById('btn-mute');
    if (btnMute) {
      this.resources.listen(btnMute, 'click', () => {
        // The setting is the single source of truth; its listener updates the audio and the icon
        this.game.settings.set('muted', !this.game.settings.get('muted'));
      });
    }

    // Difficulty Buttons (Menu)
    if (this.diffButtons) {
      this.diffButtons.forEach(btn => {
        this.resources.listen(btn, 'click', () => {
          const diff = btn.getAttribute('data-diff') || 'NORMAL';
          this.game.setDifficulty(diff);
          if (this.game.audioSystem && typeof this.game.audioSystem.playSpell === 'function') {
            this.game.audioSystem.playSpell('horizontal');
          }
        });
      });
    }

    // Difficulty Buttons (Pause)
    if (this.pauseDiffButtons) {
      this.pauseDiffButtons.forEach(btn => {
        this.resources.listen(btn, 'click', () => {
          const diff = btn.getAttribute('data-diff') || 'NORMAL';
          this.game.setDifficulty(diff);
          if (this.game.audioSystem && typeof this.game.audioSystem.playSpell === 'function') {
            this.game.audioSystem.playSpell('horizontal');
          }
        });
      });
    }

    this.updateDifficultyUI(this.game.difficulty || 'NORMAL');
  }

  /**
   * Synchronize difficulty selector buttons, description, and HUD badge
   * @param {string} difficulty 
   */
  updateDifficultyUI(difficulty = 'NORMAL') {
    const diffInfo = DIFFICULTY_LEVELS[difficulty] || DIFFICULTY_LEVELS.NORMAL;
    this._updateMenuRunSummary(difficulty);

    if (this.diffButtons) {
      this.diffButtons.forEach(btn => {
        const d = btn.getAttribute('data-diff');
        btn.setAttribute?.('aria-pressed', String(d === difficulty));
        if (d === difficulty) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    }

    if (this.pauseDiffButtons) {
      this.pauseDiffButtons.forEach(btn => {
        const d = btn.getAttribute('data-diff');
        btn.setAttribute?.('aria-pressed', String(d === difficulty));
        if (d === difficulty) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    }

    if (this.diffDescBox) {
      this.diffDescBox.textContent = diffInfo.description;
    }

    if (this.hudDiffPill) {
      this.hudDiffPill.textContent = diffInfo.badge;
      this.hudDiffPill.className = `hud-diff-pill diff-${difficulty.toLowerCase()}`;
    }
  }

  _bindStageSelector() {
    this.stageButtons.forEach((btn) => {
      this.resources.listen(btn, 'click', () => {
        const stage = parseInt(btn.getAttribute('data-stage'), 10) || 1;
        this.selectedStage = stage;
        this.stageButtons.forEach(b => {
          b.classList.remove('active');
          b.setAttribute?.('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute?.('aria-pressed', 'true');
        this._updateMenuRunSummary();
      });
    });
  }

  _updateMenuRunSummary(difficulty = this.game.difficulty || 'NORMAL') {
    const summary = document.getElementById('menu-run-summary');
    if (!summary) return;
    const stage = LEVEL_CONFIGS.find(level => level.level === this.selectedStage) || LEVEL_CONFIGS[0];
    const mode = DIFFICULTY_LEVELS[difficulty] || DIFFICULTY_LEVELS.NORMAL;
    summary.textContent = `${stage.name} · ${mode.name}`;
  }

  _bindKeyboardEvents() {
    this.resources.listen(window, 'keydown', (e) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      // Close wizard card popup if open
      if (e.key === 'Escape' && this.wizardCardModal && this.wizardCardModal.classList.contains('active')) {
        this.hideWizardCard();
        return;
      }

      // An ending playing over the Victory screen / journal: Enter goes on, Esc closes it
      if (this._endingOverlay) {
        if (e.key === 'Escape') this.closeEnding();
        else if (e.key === 'Enter' && this.btnStoryNext) this.btnStoryNext.click();
        return;
      }

      // Upgrade picker: keys 1-3 choose a card
      if (this.meta.isUpgradeOpen()) {
        const idx = ['1', '2', '3'].indexOf(e.key);
        if (idx >= 0) this.meta.chooseUpgradeByIndex(idx);
        return;
      }

      // Settings / records / daily / companions / codex: Esc closes the top one, other keys are not for the game
      if (this.tutorialOverlay?.classList.contains('show')) {
        if (e.key === 'Escape') this.closeTutorialReference();
        return;
      }
      if (e.key === 'Escape' && this.meta.closeTopOverlay()) return;
      if (this.meta.hasOpenOverlay()) return;

      const stateNow = this.game.stateMachine.getCurrentStateName();
      if (e.key !== 'Escape' && isInteractiveTarget(e.target)) return;

      // Practice Mode: Esc leaves
      if (stateNow === GAME_STATES.PRACTICE) {
        if (e.key.toLowerCase() === 'r') this.game.inputHandler.replayLastStroke();
        if (e.key === 'Escape') this.game.quitToMenu();
        return;
      }

      // Alternative input: keys 1-8 cast a rune for players who cannot draw
      if (stateNow === GAME_STATES.PLAYING && this.game.settings.get('altInput')) {
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= PAD_ORDER.length) {
          this.game.castRune(PAD_ORDER[n - 1]);
          return;
        }
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        const currentState = this.game.stateMachine.getCurrentStateName();
        if (currentState === GAME_STATES.PLAYING) {
          this.game.stateMachine.changeState(GAME_STATES.PAUSE);
        } else if (currentState === GAME_STATES.PAUSE) {
          this.game.stateMachine.changeState(GAME_STATES.PLAYING);
        }
      }

      // Enter on a focused button / link / switch belongs to that control (it activates it). Treating it as "start the
      // game" as well made keyboard navigation of the menu impossible: Tab to Settings + Enter started a run.
      if (e.key === 'Enter' && !isInteractiveTarget(e.target)) {
        const currentState = this.game.stateMachine.getCurrentStateName();
        if (currentState === GAME_STATES.MENU || currentState === GAME_STATES.GAMEOVER) {
          this.game.audioSystem.init();
          this.game.audioSystem.playStart();
          // Enter on the main menu starts the primary mode (Story); after a game over it retries the same mode.
          if (currentState === GAME_STATES.MENU) {
            this.startSelectedStage();
          } else {
            this.game.stateMachine.changeState(GAME_STATES.PLAYING, { resetData: true });
          }
        } else if (currentState === GAME_STATES.STORY) {
          if (this.btnStoryNext) this.btnStoryNext.click();
        }
      }
    });
  }

  startSelectedStage() {
    this.game.waveSystem.setMode('STORY');
    this.game.stateMachine.changeState(GAME_STATES.PLAYING, { resetData: true, startLevel: this.selectedStage || 1 });
  }

  showScreen(stateName, payload = {}) {
    if (stateName === GAME_STATES.MENU) this.updateTutorialMenu();
    if (stateName !== GAME_STATES.PAUSE && this.tutorialOverlay?.classList.contains('show')) {
      this.closeTutorialReference();
    }
    // Every visit starts with the primary actions in view.
    const screenDetails = stateName === GAME_STATES.PAUSE ? '.pause-options' : stateName === GAME_STATES.GAMEOVER ? '.result-details' : null;
    if (screenDetails) document.querySelector?.(screenDetails)?.removeAttribute('open');
    if (stateName !== GAME_STATES.PLAYING) this.clearGameplayNotice();
    if (stateName !== GAME_STATES.PLAYING) {
      this._castChannel?.clear();
      this.resources.clearTimeout(this._feedbackTimeout);
      this.gestureFeedback?.classList.remove('show');
      this._showHint(null);
    }
    if (stateName === GAME_STATES.MENU || stateName === GAME_STATES.PRACTICE || stateName === GAME_STATES.STORY) {
      this.resources.clearTimeout(this._ltbTimeout);
      this.resources.clearTimeout(this._ltbDrawTimeout);
      this.levelTransitionBanner?.classList.remove('show');
    }
    // A layer that was closed behind the focus manager's back must not leave the arena or a screen inert
    if (this.meta && this.meta.focus) this.meta.focus.sync();

    Object.values(this.screens).forEach(screen => {
      if (screen) screen.classList.remove('active');
    });

    const target = this.screens[stateName];
    if (target) {
      target.classList.add('active');
      this._focusScreen(stateName, target);
    }

    if (stateName === GAME_STATES.MENU) {
      this.meta.updateMenu();
      this._stopStoryAnim();
      this._stopVictoryAnim();
    } else if (stateName === GAME_STATES.STORY) {
      this.isStoryPreviewMode = !!payload.previewOnly;
      if (this.storyTruePill && this.storyTruePill.classList) {
        if (loreSummary(this.game.progress).ready) this.storyTruePill.classList.remove('hidden');
        else this.storyTruePill.classList.add('hidden');
      }
      if (this.btnSkipStory) {
        this.btnSkipStory.textContent = this.isStoryPreviewMode ? 'Về Menu ✕' : 'Bỏ qua ➔';
      }
      if (payload.startChapter) {
        this.showStoryChapter(payload.startChapter);
      } else {
        this.currentStoryIndex = 0;
        this.showStorySlide(0);
      }
      this._startStoryAnim();
    } else if (stateName === GAME_STATES.VICTORY) {
      this._stopStoryAnim();
      this._startVictoryAnim();

      this._lastCardData = {
        score: payload.score || this.game.score || 0,
        highScore: payload.highScore || this.game.highScore || 0,
        accuracy: payload.accuracy !== undefined ? payload.accuracy : 100,
        spellsCast: payload.spellsCast || this.game.metrics.spellsCast,
        spellsHit: payload.spellsHit || this.game.metrics.spellsHit,
        damageTaken: payload.damageTaken !== undefined ? payload.damageTaken : this.game.metrics.damageTaken,
        enemiesDefeated: payload.enemiesDefeated || this.game.metrics.enemiesDefeated,
        maxCombo: payload.maxCombo || this.game.metrics.maxCombo || this.game.comboCount || 1,
        elapsedSeconds: payload.elapsedSeconds || 180,
        levelReached: 5,
        isVictory: true,
        difficulty: payload.difficulty || this.game.difficulty || 'NORMAL',
        // Only a daily challenge has a shareable date key (a weekly one is keyed by week, which a link cannot carry)
        dailyKey: payload.summary && payload.summary.daily && payload.summary.daily.kind !== 'weekly' ? payload.summary.daily.key : undefined,
        dailyBoard: payload.summary && payload.summary.daily && payload.summary.daily.kind !== 'weekly' ? payload.summary.daily.boardId || '' : ''
      };

      if (this.vicScore) this.vicScore.textContent = (payload.score || 0).toLocaleString();
      if (this.vicHighScore) this.vicHighScore.textContent = (payload.highScore || 0).toLocaleString();
      if (this.vicStages) this.vicStages.textContent = '5/5 (100%)';
      if (this.vicAccuracy) this.vicAccuracy.textContent = `${payload.accuracy || 100}%`;
      if (payload.summary) {
        this.meta.setLastRun(payload.summary);
        this.meta.renderRunSummary('vic-summary', payload.summary);
      }
      this.meta.renderVictoryLore(payload.summary);
    } else if (stateName === GAME_STATES.GAMEOVER) {
      this._stopStoryAnim();
      this._stopVictoryAnim();

      this._lastCardData = {
        score: payload.score || this.game.score || 0,
        highScore: payload.highScore || this.game.highScore || 0,
        accuracy: payload.accuracy !== undefined ? payload.accuracy : 100,
        spellsCast: payload.spellsCast || this.game.metrics.spellsCast,
        spellsHit: payload.spellsHit || this.game.metrics.spellsHit,
        damageTaken: payload.damageTaken !== undefined ? payload.damageTaken : this.game.metrics.damageTaken,
        enemiesDefeated: payload.enemiesDefeated || this.game.metrics.enemiesDefeated,
        maxCombo: payload.maxCombo || this.game.metrics.maxCombo || this.game.comboCount || 1,
        elapsedSeconds: payload.elapsedSeconds || 60,
        levelReached: payload.wave || this.game.waveSystem.currentLevel || 1,
        isVictory: false,
        difficulty: payload.difficulty || this.game.difficulty || 'NORMAL',
        // Only a daily challenge has a shareable date key (a weekly one is keyed by week, which a link cannot carry)
        dailyKey: payload.summary && payload.summary.daily && payload.summary.daily.kind !== 'weekly' ? payload.summary.daily.key : undefined,
        dailyBoard: payload.summary && payload.summary.daily && payload.summary.daily.kind !== 'weekly' ? payload.summary.daily.boardId || '' : ''
      };

      if (this.goScore) this.goScore.textContent = (payload.score || 0).toLocaleString();
      if (this.goHighScore) this.goHighScore.textContent = (payload.highScore || 0).toLocaleString();
      if (this.goWave) this.goWave.textContent = payload.wave || 1;
      if (this.goAccuracy) this.goAccuracy.textContent = `${payload.accuracy || 100}%`;
      if (this.goNewRecord) {
        this.goNewRecord.style.display = payload.isNewHighScore ? 'inline-block' : 'none';
      }
      if (payload.summary) {
        this.meta.setLastRun(payload.summary);
        this.meta.renderRunSummary('go-summary', payload.summary);
      }
    } else if (stateName === GAME_STATES.PLAYING) {
      this._stopStoryAnim();
      this._stopVictoryAnim();
      this.meta.applyAltInput();
      this.meta.applyAssistBadge();
      this.meta.renderBuffs(this.game.upgrades);
    } else if (stateName === GAME_STATES.PAUSE) {
      // Endless runs are saved automatically at every wave: tell the player they can leave safely
      const ws = this.game.waveSystem;
      this.meta._hidden('pause-save-note', !(ws.gameMode === 'ENDLESS' && !this.game.challenge));
      const context = document.getElementById('pause-run-context');
      const seconds = Math.floor(this.game.metrics.activeSeconds || 0);
      if (context) context.textContent = `${ws.levelData?.name || `Đợt ${ws.currentWave}`} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · ${Math.round(this.game.score).toLocaleString()} điểm`;
    } else if (stateName === GAME_STATES.PRACTICE) {
      this._stopStoryAnim();
      this._stopVictoryAnim();
      this.meta.refreshPractice();
    }
  }

  hideScreen(stateName) {
    if (stateName === GAME_STATES.VICTORY) this.closeEnding();
    const target = this.screens[stateName];
    if (target) {
      target.classList.remove('active');
    }
    this.hideDialogue();
    if (stateName === GAME_STATES.STORY) {
      this._stopStoryAnim();
    } else if (stateName === GAME_STATES.VICTORY) {
      this._stopVictoryAnim();
    }
  }

  /** Show the latest gameplay announcement in the HUD, outside the monster arena. */
  showGameplayNotice(text, color = '#fef08a', priority = 1, duration = priority >= 3 ? 2.4 : 1.8) {
    const notice = this.gameplayNotice;
    if (!notice?.classList) return false;

    const message = String(text);
    this._noticeChannel ||= new FeedbackChannel();
    if (!this._noticeChannel.post(message, { color, priority, duration })) return true;
    if (notice.textContent !== message) notice.textContent = message;
    notice.style?.setProperty?.('--notice-color', color);
    notice.classList.add('show');
    return true;
  }

  clearGameplayNotice() {
    this._noticeChannel?.clear();
    this.resources.clearTimeout(this._gameplayNoticeTimeout);
    this._gameplayNoticeTimeout = null;
    if (!this.gameplayNotice) return;
    this.gameplayNotice.classList?.remove('show');
    this.gameplayNotice.textContent = '';
  }

  /** Feedback lifetimes use simulation time, so a paused run never loses a countdown or cooldown. */
  updateGameplayFeedback(dt) {
    this._noticeChannel?.tick(dt);
    this._castChannel?.tick(dt);
    if (!this._noticeChannel?.current) this.gameplayNotice?.classList.remove('show');
    if (!this._castChannel?.current) this.gestureFeedback?.classList.remove('show');
    this._comboBreakTime = Math.max(0, (this._comboBreakTime || 0) - dt);
  }

  /** Present only the final state of a frame, even when simulation needed multiple steps. */
  renderGameplayFeedback() {
    const g = this.game;
    this.updateRunTime(g.metrics.activeSeconds || 0);
    this.updateScore(g.displayedScore);
    this.updateCombo(g.comboCount, g.comboMultiplier, g.comboCount > 0 ? g.comboTimer / g.comboDecayTime : 0);
    this.gameplayHUD?.update();
  }

  showCombatFeedback(text, kind = 'info', priority = 1, duration = 1.6) {
    if (!this.gestureFeedback) return;
    this._castChannel ||= new FeedbackChannel();
    if (!this._castChannel.post(text, { kind, priority, duration })) return;
    this.gestureFeedback.textContent = text;
    this.gestureFeedback.className = `gesture-pill feedback-${kind} show`;
    this.gestureFeedback.setAttribute?.('data-feedback-kind', kind);
  }

  showComboBreak(reason = 'ĐÃ NGẮT') {
    this._comboBreakTime = 1.8;
    this._comboBreakReason = reason;
    // A separate persistent surface keeps an incorrect-gesture explanation visible.
    this.updateCombo(0, 1, 0);
  }

  // =========================================================================
  // STORY CUTSCENE SLIDES & CHAPTER REVIEW
  // =========================================================================
  showStorySlide(index) {
    const slides = storyContent.slides.INTRO;
    if (index < 0 || index >= slides.length) return;
    this.currentStoryAct = 'intro';
    this.currentStoryIndex = index;
    this.currentRenderSlideIndex = index;
    const slide = slides[index];

    if (this.storyStepBadge) this.storyStepBadge.textContent = `KHỞI ĐẦU • ${index + 1}/${slides.length}`;
    if (this.storySlideTitle) this.storySlideTitle.textContent = slide.title;
    if (this.storySlideText) this.storySlideText.textContent = slide.text;
    if (this.storySlideEn) this.storySlideEn.textContent = slide.enText;

    if (this.storyDialogueCallout) this.storyDialogueCallout.classList.add('hidden');
    if (this.btnStoryPlayLevel) this.btnStoryPlayLevel.classList.add('hidden');

    if (this.btnStoryNext) {
      if (this.isStoryPreviewMode && index === slides.length - 1) {
        setButtonLabel(this.btnStoryNext, 'Xem Màn 1 ➜');
      } else {
        setButtonLabel(this.btnStoryNext, slide.actionPrompt || 'Tiếp Tục ➜');
      }
    }
    if (this.btnStoryPrev) {
      this.btnStoryPrev.style.visibility = index === 0 ? 'hidden' : 'visible';
    }

    this._updateStoryPills('intro');

    // Update dots
    if (this.storyDots) {
      const dots = this.storyDots.querySelectorAll('.story-dot');
      dots.forEach((d, i) => {
        if (i === index) d.classList.add('active');
        else d.classList.remove('active');
      });
    }

    StoryCanvasRenderer.renderSlide(this.storyCanvas, index, (this.game.motionReduced ?? this.game.settings.get('reducedEffects')) ? 0 : performance.now() / 1000);
  }

  showStoryChapter(chapNum) {
    const chapter = storyContent.chapters.find(c => c.chapter === chapNum) || storyContent.chapters[0];
    if (!chapter) return;
    this.currentStoryAct = 'chapter';
    this.currentChapterIndex = chapNum;
    this.currentRenderSlideIndex = chapter.slideIndex;

    if (this.storyStepBadge) this.storyStepBadge.textContent = chapter.badge;
    if (this.storySlideTitle) this.storySlideTitle.textContent = chapter.title;
    if (this.storySlideText) this.storySlideText.textContent = chapter.text;
    if (this.storySlideEn) this.storySlideEn.textContent = chapter.enText;

    // Show dialogue quotes callout
    if (this.storyDialogueCallout) {
      this.storyDialogueCallout.classList.remove('hidden');
      if (this.sdcCompIcon) this.sdcCompIcon.textContent = chapter.companion.icon;
      if (this.sdcCompName) this.sdcCompName.textContent = `${chapter.companion.name}:`;
      if (this.sdcCompQuote) this.sdcCompQuote.textContent = `“${chapter.quotes.intro}”`;
      if (this.sdcBossIcon) this.sdcBossIcon.textContent = chapter.bossIcon;
      if (this.sdcBossName) this.sdcBossName.textContent = `${chapter.bossName}:`;
      if (this.sdcBossQuote) this.sdcBossQuote.textContent = `“${chapter.quotes.boss}”`;
    }

    if (this.btnStoryPlayLevel) {
      this.btnStoryPlayLevel.classList.remove('hidden');
      this.btnStoryPlayLevel.textContent = `CHƠI MÀN ${chapNum} ⚔️`;
    }

    if (this.btnStoryNext) {
      setButtonLabel(this.btnStoryNext, chapNum < 5 ? `Chương ${chapNum + 1} ➜` : 'Hồi Kết ➜');
    }
    if (this.btnStoryPrev) {
      this.btnStoryPrev.style.visibility = 'visible';
    }

    this._updateStoryPills('chapter', chapNum);

    StoryCanvasRenderer.renderSlide(this.storyCanvas, chapter.slideIndex, (this.game.motionReduced ?? this.game.settings.get('reducedEffects')) ? 0 : performance.now() / 1000);
  }

  showStoryVictorySlide(index) {
    const slides = storyContent.slides.VICTORY;
    if (index < 0 || index >= slides.length) return;
    this.currentStoryAct = 'victory';
    this.currentStoryIndex = index;
    this.currentRenderSlideIndex = 'victory';
    const slide = slides[index];

    if (this.storyStepBadge) this.storyStepBadge.textContent = `HỒI KẾT CHIẾN THẮNG • ${index + 1}/${slides.length}`;
    if (this.storySlideTitle) this.storySlideTitle.textContent = slide.title;
    if (this.storySlideText) this.storySlideText.textContent = slide.text;
    if (this.storySlideEn) this.storySlideEn.textContent = slide.enText;

    if (this.storyDialogueCallout) this.storyDialogueCallout.classList.add('hidden');
    if (this.btnStoryPlayLevel) this.btnStoryPlayLevel.classList.add('hidden');

    if (this.btnStoryNext) {
      const last = index >= slides.length - 1;
      setButtonLabel(this.btnStoryNext, last ? this._endingLastLabel('Về Menu 🏠') : 'Tiếp Tục ➜');
    }
    if (this.btnStoryPrev) {
      this.btnStoryPrev.style.visibility = this._endingOverlay && index === 0 ? 'hidden' : 'visible';
    }
    this._setStoryDots(index);

    this._updateStoryPills('victory');

    StoryCanvasRenderer.renderVictory(this.storyCanvas, (this.game.motionReduced ?? this.game.settings.get('reducedEffects')) ? 0 : performance.now() / 1000);
  }

  /** The true ending: three slides, unlocked by keeping every pledge */
  showStoryEndingSlide(index) {
    const slides = storyContent.slides.TRUE_ENDING;
    if (index < 0 || index >= slides.length) return;
    this.currentStoryAct = 'trueEnding';
    this.currentStoryIndex = index;
    this.currentRenderSlideIndex = 'ending';
    this._endingSlide = index;
    const slide = slides[index];

    if (this.storyStepBadge) this.storyStepBadge.textContent = `HỒI KẾT THẬT • ${index + 1}/${slides.length}`;
    if (this.storySlideTitle) this.storySlideTitle.textContent = slide.title;
    if (this.storySlideText) this.storySlideText.textContent = slide.text;
    if (this.storySlideEn) this.storySlideEn.textContent = slide.enText;

    if (this.storyDialogueCallout) this.storyDialogueCallout.classList.add('hidden');
    if (this.btnStoryPlayLevel) this.btnStoryPlayLevel.classList.add('hidden');

    if (this.btnStoryNext) {
      const last = index >= slides.length - 1;
      setButtonLabel(this.btnStoryNext, last ? this._endingLastLabel('Về Menu 🏠') : 'Tiếp Tục ➜');
    }
    if (this.btnStoryPrev) {
      this.btnStoryPrev.style.visibility = this._endingOverlay && index === 0 ? 'hidden' : 'visible';
    }
    this._setStoryDots(index);

    this._updateStoryPills('trueEnding');

    StoryCanvasRenderer.renderEnding(this.storyCanvas, index, (this.game.motionReduced ?? this.game.settings.get('reducedEffects')) ? 0 : performance.now() / 1000);
  }

  _setStoryDots(index) {
    if (!this.storyDots) return;
    this.storyDots.querySelectorAll('.story-dot').forEach((d, i) => {
      if (i === index) d.classList.add('active');
      else d.classList.remove('active');
    });
  }

  // =========================================================================
  // ENDINGS PLAYED OVER ANOTHER SCREEN
  // =========================================================================

  /** Label of the button on an ending's last slide: depends on what comes next */
  _endingLastLabel(fallback) {
    if (!this._endingOverlay) return fallback;
    if (this._endingQueue.length > 0) return 'Tiếp Tục ➜';
    return this._endingReplay ? 'Đóng ✕' : 'Xem Kết Quả 🏆';
  }

  /**
   * Play one or more endings over whatever screen is showing: the Victory screen right after a win, or the
   * journal / Victory screen when the player asks to see one again.
   * @param {Array<'normal'|'true'>} queue played in order
   * @param {{replay?: boolean}} [opts] replay: watching again, so it is not counted as seen
   */
  playEnding(queue, opts = {}) {
    if (!this.storyScreen || !Array.isArray(queue) || queue.length === 0) return;
    this._endingQueue = queue.slice();
    this._endingReplay = !!opts.replay;
    this._endingOverlay = true;
    if (this.btnSkipStory) this.btnSkipStory.textContent = this._endingReplay ? 'Đóng ✕' : 'Bỏ qua ➔';
    this.storyScreen.classList.add('active');
    this.storyScreen.classList.add('ending-overlay');
    this._startStoryAnim();
    this._beginEnding(this._endingQueue.shift());
  }

  _beginEnding(kind) {
    if (!this._endingReplay) this.game.markEndingSeen(kind);
    if (kind === 'true') this.showStoryEndingSlide(0);
    else this.showStoryVictorySlide(0);
  }

  _nextEnding() {
    const next = this._endingQueue.shift();
    if (next) this._beginEnding(next);
    else this.closeEnding();
  }

  /** Remove the ending overlay (finished, skipped, or the screen under it is going away) */
  closeEnding() {
    if (!this._endingOverlay) return;
    this._endingOverlay = false;
    this._endingQueue = [];
    this._endingReplay = false;
    if (this.storyScreen) {
      this.storyScreen.classList.remove('active');
      this.storyScreen.classList.remove('ending-overlay');
    }
    this._stopStoryAnim();
    if (this.btnSkipStory) this.btnSkipStory.textContent = this.isStoryPreviewMode ? 'Về Menu ✕' : 'Bỏ qua ➔';
  }

  _updateStoryPills(act, chapNum = 1) {
    if (!this.storyChapterBar) return;
    const btns = this.storyChapterBar.querySelectorAll('.story-chap-btn');
    btns.forEach(btn => {
      const bAct = btn.getAttribute('data-act');
      const bChap = parseInt(btn.getAttribute('data-chap'), 10);
      if (bAct === act && (act !== 'chapter' || bChap === chapNum)) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  _startStoryAnim() {
    this._stopStoryAnim();
    if (this._destroyed) return;
    this._storySceneActive = true;
    const tick = () => {
      this._storyAnimHandle = null;
      if (this._destroyed || !this._storySceneActive || document.hidden) return;
      const reduced = (this.game.motionReduced ?? this.game.settings.get('reducedEffects'));
      const time = reduced ? 0 : performance.now() / 1000;
      if (this.currentRenderSlideIndex === 'victory') {
        StoryCanvasRenderer.renderVictory(this.storyCanvas, time);
      } else if (this.currentRenderSlideIndex === 'ending') {
        StoryCanvasRenderer.renderEnding(this.storyCanvas, this._endingSlide, time);
      } else {
        StoryCanvasRenderer.renderSlide(this.storyCanvas, this.currentRenderSlideIndex, time);
      }
      if (!reduced) this._storyAnimHandle = requestAnimationFrame(tick);
    };
    tick();
  }

  _stopStoryAnim() {
    this._storySceneActive = false;
    if (this._storyAnimHandle) {
      cancelAnimationFrame(this._storyAnimHandle);
      this._storyAnimHandle = null;
    }
  }

  // =========================================================================
  // VICTORY CUTSCENE
  // =========================================================================
  _startVictoryAnim() {
    this._stopVictoryAnim();
    if (this._destroyed) return;
    this._victorySceneActive = true;
    const tick = () => {
      this._victoryAnimHandle = null;
      if (this._destroyed || !this._victorySceneActive || document.hidden) return;
      const reduced = (this.game.motionReduced ?? this.game.settings.get('reducedEffects'));
      const time = reduced ? 0 : performance.now() / 1000;
      StoryCanvasRenderer.renderVictory(this.victoryCanvas, time);
      if (!reduced) this._victoryAnimHandle = requestAnimationFrame(tick);
    };
    tick();
  }

  _stopVictoryAnim() {
    this._victorySceneActive = false;
    if (this._victoryAnimHandle) {
      cancelAnimationFrame(this._victoryAnimHandle);
      this._victoryAnimHandle = null;
    }
  }

  _syncSceneMotion() {
    if (this._destroyed) return;
    if (this._storySceneActive) this._startStoryAnim();
    if (this._victorySceneActive) this._startVictoryAnim();
  }

  // =========================================================================
  // LEVEL TRANSITION BANNER (CHUẨN BỊ SẴN SÀNG... VẼ!)
  // =========================================================================
  showLevelTransition(levelNum, levelData) {
    if (!this.levelTransitionBanner) return;

    this.resources.clearTimeout(this._ltbTimeout);
    this.resources.clearTimeout(this._ltbDrawTimeout);
    this.hideDialogue(); // the banner takes the dialogue's place at the top of the arena

    if (this.ltbNumber) this.ltbNumber.textContent = `CẤP ĐỘ ${levelNum}`;
    if (this.ltbTitle) this.ltbTitle.textContent = levelData ? levelData.name.toUpperCase() : `ĐỢT ${levelNum}`;
    if (this.ltbEn) this.ltbEn.textContent = levelData ? levelData.enName.toUpperCase() : 'ENDLESS WAVE';

    // Phase 1: Chuẩn bị sẵn sàng! (Get Ready!)
    if (this.ltbPrompt) this.ltbPrompt.textContent = '⚡ CHUẨN BỊ SẴN SÀNG! ⚡';
    this.levelTransitionBanner.className = 'level-transition-banner show phase-ready';

    if (this.game && this.game.player) {
      this.game.player.setDrawing(true);
    }
    if (this.game && this.game.audioSystem) {
      if (typeof this.game.audioSystem.playStart === 'function') {
        this.game.audioSystem.playStart();
      }
    }

    // Phase 2: VẼ! (DRAW!) - explosive action trigger once READY is over
    this._ltbDrawTimeout = this.resources.timeout(() => {
      if (!this.levelTransitionBanner) return;
      this.levelTransitionBanner.className = 'level-transition-banner show phase-draw';
      if (this.ltbPrompt) this.ltbPrompt.textContent = '🔥 VẼ! 🔥';

      if (this.game) {
        this.game.triggerShake(12, 0.4);
        if (this.game.particleSystem) {
          this.game.particleSystem.emitHitBurst(this.game.width / 2, this.game.height * 0.4, '#fbbf24', 28);
        }
        if (this.game.audioSystem) {
          if (typeof this.game.audioSystem.playSpell === 'function') {
            this.game.audioSystem.playSpell('horizontal');
          }
        }
        if (this.game.player) {
          this.game.player.setDrawing(false);
        }
      }
    }, INTRO_TIMING.READY_MS);

    // Phase 3: Banner fades out, game actions intensify! (the first ghost spawns after this, see WaveSystem)
    this._ltbTimeout = this.resources.timeout(() => {
      if (this.levelTransitionBanner) {
        this.levelTransitionBanner.className = 'level-transition-banner';
      }
    }, INTRO_TIMING.READY_MS + INTRO_TIMING.DRAW_MS);
  }

  /**
   * "Stage complete" banner.
   * @param {number} levelNum
   * @param {object} [levelData]
   * @param {boolean} [isFinal=false] last Story level: nothing comes after it but the Victory screen
   */
  showLevelComplete(levelNum, levelData, isFinal = false) {
    if (!this.levelTransitionBanner) return;

    this.resources.clearTimeout(this._ltbTimeout);
    this.resources.clearTimeout(this._ltbDrawTimeout);
    this.hideDialogue();

    this.levelTransitionBanner.className = 'level-transition-banner show phase-clear';
    if (this.ltbNumber) {
      this.ltbNumber.textContent = isFinal ? `🏆 HOÀN THÀNH CẤP ĐỘ ${levelNum}! 🏆` : `🎉 HOÀN THÀNH CẤP ĐỘ ${levelNum}! 🎉`;
    }
    if (this.ltbTitle) this.ltbTitle.textContent = levelData ? levelData.name.toUpperCase() : 'KHU VỰC ĐÃ GIẢI CỨU';
    if (this.ltbEn) this.ltbEn.textContent = isFinal ? 'ALL STAGES COMPLETED!' : 'STAGE COMPLETED!';
    if (this.ltbPrompt) {
      this.ltbPrompt.textContent = isFinal
        ? '🎊 HỌC VIỆN ĐÃ ĐƯỢC GIẢI CỨU! 🎊'
        : '✨ CHUẨN BỊ TIẾN VÀO KHU VỰC MỚI... ✨';
    }

    this._ltbTimeout = this.resources.timeout(() => {
      if (this.levelTransitionBanner) {
        this.levelTransitionBanner.className = 'level-transition-banner';
      }
    }, 2400);
  }

  showBossWarning(bossName, enName = 'BOSS APPROACHING') {
    if (!this.levelTransitionBanner) return;

    this.resources.clearTimeout(this._ltbTimeout);
    this.resources.clearTimeout(this._ltbDrawTimeout);
    this.hideDialogue();

    this.levelTransitionBanner.className = 'level-transition-banner show phase-boss-warning';
    if (this.ltbNumber) this.ltbNumber.textContent = '⚠️ CẢNH BÁO NGUY HIỂM ⚠️';
    if (this.ltbTitle) this.ltbTitle.textContent = bossName ? bossName.toUpperCase() : 'TRÙM ĐANG ĐẾN';
    if (this.ltbEn) this.ltbEn.textContent = enName ? enName.toUpperCase() : 'BOSS APPROACHING';
    if (this.ltbPrompt) this.ltbPrompt.textContent = '💀 TÀ KHÍ DÂNG TRÀO... HÃY CHUẨN BỊ! 💀';

    this._ltbTimeout = this.resources.timeout(() => {
      if (this.levelTransitionBanner) {
        this.levelTransitionBanner.className = 'level-transition-banner';
      }
    }, INTRO_TIMING.BOSS_WARNING_MS); // clears before INTRO_TIMING.BOSS_ENTRANCE_S elapses
  }

  // =========================================================================
  // LEVEL 1 TUTORIAL GUIDE MANAGEMENT
  // =========================================================================
  switchTutorialTab(tab = 'step') {
    this.tutorialOverlay?.setAttribute?.('data-view', tab === 'step' ? 'step' : 'spells');
    if (tab === 'step') {
      if (this.tabTutStep) this.tabTutStep.classList.add('active');
      if (this.tabTutSpells) this.tabTutSpells.classList.remove('active');
      if (this.tutStepView) this.tutStepView.classList.remove('hidden');
      if (this.tutSpellsView) this.tutSpellsView.classList.add('hidden');
    } else {
      if (this.tabTutStep) this.tabTutStep.classList.remove('active');
      if (this.tabTutSpells) this.tabTutSpells.classList.add('active');
      if (this.tutStepView) this.tutStepView.classList.add('hidden');
      if (this.tutSpellsView) this.tutSpellsView.classList.remove('hidden');
    }
  }

  showTutorial(step = 1, forceSpellsTab = false) {
    if (!this.tutorialOverlay) return;
    if (!forceSpellsTab) {
      this.game.tutorial?.start();
      return;
    }
    this.tutorialOverlay.classList.add('show');
    this.meta?.focus?.opened(this.tutorialOverlay);

    this.switchTutorialTab('spells');
  }

  closeTutorialReference() {
    if (this.tutorialOverlay) {
      this.tutorialOverlay.classList.remove('show');
      this.meta?.focus?.closed(this.tutorialOverlay);
    }
  }

  hideTutorial() {
    this.closeTutorialReference();
    this.game.tutorial?.stop();
    this.hideTutorialCoach();
  }

  hideTutorialCoach() {
    document.getElementById('drawing-coach')?.setAttribute?.('data-visible', 'false');
  }

  renderTutorialCoach({ step, total, text, hintLevel, completed, detail }) {
    const coach = document.getElementById('drawing-coach');
    coach?.setAttribute?.('data-visible', 'true');
    coach?.setAttribute?.('data-hint-level', String(hintLevel));
    const label = document.getElementById('drawing-coach-text');
    if (label) label.textContent = text;
    const counter = document.getElementById('drawing-coach-progress');
    if (counter) counter.textContent = completed ? '✓ Đã học xong' : `HỌC QUA CHƠI · ${step}/${total}`;
    const safety = document.getElementById('drawing-coach-safety');
    if (safety) safety.textContent = detail;
    const progress = document.getElementById('tutorial-progress');
    if (progress) { progress.max = total; progress.value = completed ? total : step - 1; }
    const skip = document.getElementById('btn-skip-coach');
    if (skip) skip.textContent = completed ? 'Vào trận' : 'Bỏ qua';
    const hint = document.getElementById('btn-hint-coach');
    if (hint) hint.hidden = completed;
  }

  updateTutorialMenu() {
    const t = this.game.progress?.data.tutorial;
    if (!t) return;
    const status = document.getElementById('tutorial-menu-progress');
    if (status) status.textContent = t.status === 'completed' ? '✓ Đã hoàn thành 9/9 thử thách' : `${t.step}/9 thử thách · Tiến trình tự lưu`;
    const learn = document.getElementById('btn-learn-playing');
    if (learn) learn.textContent = t.status === 'completed' ? 'Chơi lại bài học' : t.step > 0 ? 'Tiếp tục học' : 'Học qua chơi';
    const replay = document.getElementById('btn-replay-tutorial');
    if (replay) replay.hidden = t.step === 0 || t.status === 'completed';
  }

  // =========================================================================
  // HUD UPDATES
  // =========================================================================
  updateLevel(levelNum, levelData) {
    this.currentLevelNum = levelNum;
    if (this.waveBadge) {
      this.waveBadge.textContent = levelData ? `CẤP ${levelNum}: ${levelData.name.toUpperCase()}` : `ĐỢT ${levelNum}`;
    }
    if (this.levelSubBadge) {
      this.levelSubBadge.textContent = levelData ? levelData.enName : 'Vô Tận (Endless)';
    }
    this.updateCompanion(levelNum, levelData);
  }

  updateCompanion(levelNum, levelData) {
    const comp = getCompanionForLevel(levelNum);
    if (!comp || !this.hudCompanionBadge) return;

    if (this.companionAvatarWrap) {
      this.companionAvatarWrap.innerHTML = comp.svg;
      this.companionAvatarWrap.style.setProperty('--companion-color', comp.color);
    }
    if (this.companionName) {
      this.companionName.textContent = comp.name;
      this.companionName.style.color = comp.color;
    }
    if (this.companionDesc) {
      this.companionDesc.textContent = comp.actionHint;
    }
    this.hudCompanionBadge.style.setProperty('--companion-color', comp.color);
  }

  _onCompanionClicked() {
    if (this.game.audioSystem && typeof this.game.audioSystem.playCatMeow === 'function') {
      this.game.audioSystem.playCatMeow('cute');
    }
    const comp = getCompanionForLevel(this.currentLevelNum);
    const quotes = {
      1: 'Momo! Madame Libraria đang bị sương mù u linh làm mờ mắt. Hãy dùng nét vẽ [—] và [|] giải trừ tà khí!',
      2: 'Momo ơi! Tớ đem bánh quy và nồi súp hồi máu [❤️] tiếp tế đây! Hãy cẩn thận các nét [∧] và [∨]!',
      3: 'Các chòm sao đang hỗn loạn! Hãy vẽ Ấn Ký Sét [⚡] để đập tan lớp giáp ma của các hành tinh lạc lối!',
      4: 'Xem ai nhanh hơn nào Momo! Lũ ma siêu tốc lượn lách ghê lắm, vung đũa thật dứt khoát vào nhé!',
      5: 'Oliver, Luna, Nyx và Viện Trưởng Barnaby cùng truyền sức mạnh! Đỉnh tháp trăng máu - trận chiến định mệnh!'
    };
    if (this.game.stateMachine.getCurrentStateName() === GAME_STATES.PAUSE) {
      const quote = document.getElementById('pause-companion-quote');
      if (quote) quote.textContent = quotes[this.currentLevelNum] || comp.actionHint;
      return;
    }
    this.showDialogue({
      name: comp.name,
      role: comp.role,
      characterId: comp.id,
      color: comp.color,
      text: quotes[this.currentLevelNum] || comp.actionHint,
      duration: 4500
    });
  }

  updateWave(waveNum) {
    if (this.waveBadge && !this.game.waveSystem.levelData) {
      this.waveBadge.textContent = `WAVE ${waveNum}`;
    }
  }

  updateHearts(currentHp, maxHp) {
    if (!this.heartsContainer) return;
    this.heartsContainer.setAttribute?.('aria-label', `Máu: ${currentHp}/${maxHp}`);
    this.heartsContainer.setAttribute?.('role', 'status');
    this.heartsContainer.setAttribute?.('aria-live', 'polite');
    this.heartsContainer.innerHTML = '';

    for (let i = 0; i < maxHp; i++) {
      const heartEl = document.createElement('span');
      heartEl.className = 'heart-icon';
      heartEl.setAttribute?.('aria-hidden', 'true');
      if (i < currentHp) {
        heartEl.classList.add('filled');
        heartEl.textContent = '❤️';
      } else {
        heartEl.classList.add('empty');
        heartEl.textContent = '🖤';
      }
      this.heartsContainer.appendChild(heartEl);
    }
    const health = document.createElement('span');
    health.id = 'health-value';
    health.className = 'health-value';
    health.textContent = `HP ${currentHp}/${maxHp}`;
    health.setAttribute?.('aria-hidden', 'true');
    this.heartsContainer.appendChild(health);
    // Keep the fast-changing shield timer outside the health live region.
    let shield = document.getElementById('player-protection');
    if (!shield) {
      shield = document.createElement('span');
      shield.id = 'player-protection';
      shield.className = 'player-protection';
      this.heartsContainer.parentElement?.appendChild(shield);
    }
    this.gameplayHUD?.nodes.delete('health-value');
    this.gameplayHUD?.cache.delete('health-value');
  }

  updateScore(score) {
    if (!this.scoreVal) return;
    // Called every frame while the score counter animates: skip the DOM write when the shown number is unchanged
    const rounded = Math.round(score);
    if (rounded === this._lastScoreShown) return;
    this._lastScoreShown = rounded;
    this.scoreVal.textContent = rounded.toLocaleString();
  }

  updateRunTime(elapsedSeconds) {
    const seconds = Math.max(0, Math.floor(elapsedSeconds));
    if (seconds === this._lastRunSecond) return;
    this._lastRunSecond = seconds;
    const timer = this.hudTimer || document.getElementById('hud-timer');
    if (timer) timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  updateCombo(count, multiplier, decayProgress) {
    if (!this.comboBadge) return;
    const tier = count >= 10 ? 4 : count >= 6 ? 3 : count >= 3 ? 2 : count > 0 ? 1 : 0;
    if (tier !== this._comboTier) {
      this._comboTier = tier;
      this.comboBadge.setAttribute?.('data-tier', String(tier));
    }
    const seconds = Math.max(0, this.game.comboTimer || 0);
    const urgent = count > 0 && decayProgress <= (this.game.combat?.rules.combo.warningFraction ?? 0.25);
    const status = count > 0 ? `${urgent ? '! ' : ''}${seconds.toFixed(1)}s${urgent ? ' · SẮP HẾT' : ''}`
      : this._comboBreakTime > 0 ? this._comboBreakReason : 'SẴN SÀNG';
    const time = document.getElementById('combo-time');
    if (time && time.textContent !== status) time.textContent = status;
    if (urgent !== this._comboUrgent) {
      this.comboBadge.setAttribute?.('data-urgent', String(urgent));
      this._comboUrgent = urgent;
    }

    // Called every frame: only touch the DOM (and trigger style recalc) when something visible changed.
    if (count > 0) {
      if (!this._comboActive) {
        this.comboBadge.classList.add('active');
        this._comboActive = true;
      }
      const label = `×${multiplier} · ${count} COMBO`;
      if (this.comboMult && label !== this._comboLabel) {
        this.comboMult.textContent = label;
        this._comboLabel = label;
      }
      if (this.comboBar) {
        // Fixed box + scale keeps this per-frame meter out of layout.
        const pct = Math.max(0, Math.round(decayProgress * 100));
        if (pct !== this._comboPct) {
          this.comboBar.style.transform = `scaleX(${pct / 100})`;
          this.comboBar.style.backgroundColor = pct <= 25 ? '#f59e0b' : '';
          this.comboBadge.setAttribute('aria-label', `${count} combo, ${pct}% thời gian còn lại`);
          this._comboPct = pct;
        }
      }
    } else if (this._comboActive || this._comboPct !== 0) {
      this.comboBadge.classList.remove('active');
      this._comboActive = false;
      this._comboLabel = '';
      if (this.comboBar) {
        this.comboBar.style.transform = 'scaleX(0)';
      }
      this._comboPct = 0;
      if (this.comboMult) this.comboMult.textContent = '×1 · 0 COMBO';
      this.comboBadge.setAttribute?.('aria-label', this._comboBreakTime > 0 ? `Combo ${this._comboBreakReason}` : 'Chưa có combo, hệ số điểm 1');
    }
  }

  /**
   * @param {string|null} gesture recognised gesture id, or null for a miss
   * @param {number} score 0..1
   * @param {boolean} isSuccess
   * @param {string|null} [hint] explains how to fix a missed stroke (shown under the pill)
   */
  showGestureFeedback(gesture, score, isSuccess, hint = null, result = null, context = {}) {
    if (!this.gestureFeedback) return;
    this._showHint(hint);

    let text;
    let kind;
    if (gesture && RUNES[gesture]) {
      const rune = RUNES[gesture];
      text = `${isSuccess ? context.perfect ? '✦ PERFECT CAST' : '✓ THI TRIỂN' : '○ CHƯA TRÚNG'} · ${rune.symbol}${context.targets > 1 ? ` · ${context.targets} MỤC TIÊU` : ''}${context.healed ? ' · +1 HP' : ''}${!isSuccess ? ' · Vẽ ấn ký đầu của đối thủ' : ''}`;
      kind = isSuccess ? context.perfect ? 'perfect' : 'success' : 'miss';
    } else {
      const ambiguous = result?.reason === 'ambiguous';
      const candidate = result?.candidate && RUNES[result.candidate];
      const match = candidate && score >= 0.35 ? ` · ${candidate.symbol} Khớp ${Math.round(score * 100)}%` : '';
      text = `${ambiguous ? '? CHƯA RÕ ẤN KÝ' : '× KHÔNG KHỚP'}${match}`;
      kind = 'fizzle';
    }

    this.gestureFeedback.setAttribute?.('data-verdict', gesture ? 'valid' : result?.reason === 'ambiguous' ? 'ambiguous' : 'rejected');
    this.resources.clearTimeout(this._feedbackTimeout);
    this.showCombatFeedback(text, kind, 1, hint ? 2.3 : 1.6);
  }

  _showHint(hint) {
    if (!this.gestureHint) return;
    this.resources.clearTimeout(this._hintTimeout);
    if (!hint || !this.game.settings.get('missHints')) {
      this.gestureHint.textContent = '';
      this.gestureHint.classList.remove('show');
      return;
    }
    this.gestureHint.textContent = hint;
    this.gestureHint.classList.add('show');
    this._hintTimeout = this.resources.timeout(() => this.gestureHint.classList.remove('show'), 2300);
  }

  // =========================================================================
  // IN-GAME CHARACTER DIALOGUE & SPEECH TOAST
  // =========================================================================
  showStoryChoices(line, choose) {
    this._storyChoiceElement?.remove();
    const overlay = document.createElement('div');
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-label','Story choice');
    Object.assign(overlay.style,{position:'fixed',inset:'0',zIndex:'10000',background:'#100c22ee',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:'16px',padding:'24px',color:'white'});
    const question = document.createElement('p');
    question.textContent = line.text;
    overlay.append(question);
    const paused = this.game.stateMachine.getCurrentStateName() === GAME_STATES.PLAYING;
    if (paused) this.game.stateMachine.changeState(GAME_STATES.PAUSE);
    line.choices.forEach((choice,index)=>{
      const button = document.createElement('button');
      button.textContent = choice.text;
      Object.assign(button.style,{padding:'14px 24px',color:'white',background:'#594080',border:'1px solid #c5a1ff',borderRadius:'10px',cursor:'pointer',fontSize:'18px'});
      button.onclick = () => {
        overlay.remove();
        if (paused && this.game.stateMachine.getCurrentStateName() === GAME_STATES.PAUSE) this.game.stateMachine.changeState(GAME_STATES.PLAYING);
        choose(index);
      };
      overlay.append(button);
    });
    document.body.append(overlay);
    this._storyChoiceElement = overlay;
    overlay.querySelector('button')?.focus();
  }

  showDialogue({ name, role, text, expression, avatar = '🐱', characterId = null, color = '#c084fc', duration = 3800 } = {}) {
    if (!this.dialogueToast) return;
    this.resources.clearTimeout(this._dialogueTimeout);

    // Resolve characterId if not explicitly provided
    if (!characterId && name) {
      const lower = name.toLowerCase();
      if (lower.includes('momo')) characterId = 'momo';
      else if (lower.includes('oliver') || lower.includes('cam cam')) characterId = 'oliver';
      else if (lower.includes('luna') || lower.includes('bạch miêu')) characterId = 'luna';
      else if (lower.includes('nyx') || lower.includes('tam thể')) characterId = 'nyx';
      else if (lower.includes('barnaby') || lower.includes('cú')) characterId = 'barnaby';
      else if (lower.includes('libraria') || lower.includes('thủ thư')) characterId = 'boss_librarian';
      else if (lower.includes('bouillon') || lower.includes('đầu bếp')) characterId = 'boss_chef';
      else if (lower.includes('stella') || lower.includes('thiên văn')) characterId = 'boss_planetarium';
      else if (lower.includes('striker') || lower.includes('huấn luyện viên')) characterId = 'boss_coach';
      else if (lower.includes('umbra') || lower.includes('chúa tể')) characterId = 'boss_master';
    }

    if (this.diagName) this.diagName.textContent = name || 'Momo';
    if (this.diagRole) {
      const expressions = {neutral:'',happy:'😊',sad:'😢',angry:'😠',surprised:'😮',afraid:'😨',determined:'✊'};
      this.diagRole.textContent = `${role || 'Đồng Hành'}${expression ? ` ${expressions[expression] || ''}` : ''}`;
      this.diagRole.style.color = color;
      this.diagRole.style.background = `${color}25`;
    }

    if (this.diagAvatarWrap) {
      this.diagAvatarWrap.style.setProperty('--dialogue-accent', color);
      if (characterId) {
        this.diagAvatarWrap.innerHTML = getCharacterPortraitSvg(characterId, 44);
      } else {
        this.diagAvatarWrap.innerHTML = `<span class="dialogue-avatar" id="diag-avatar">${avatar}</span>`;
      }
    }
    if (this.diagText) this.diagText.textContent = text || '';

    this.dialogueToast.style.borderColor = `${color}66`;
    this.dialogueToast.classList.add('show');

    this._dialogueTimeout = this.resources.timeout(() => {
      this.hideDialogue();
    }, duration);
  }

  hideDialogue() {
    this.resources.clearTimeout(this._dialogueTimeout);
    if (this.dialogueToast) {
      this.dialogueToast.classList.remove('show');
    }
  }

  // =========================================================================
  // ACADEMY CHARACTER CODEX & LORE
  // =========================================================================
  /**
   * @param {string} [filter] 'all' | 'ally' | 'spirit' | 'bestiary' | 'achievements'
   */
  openCodex(filter) {
    if (!this.codexScreen) return;
    const active = filter || this.currentCodexFilter || 'all';
    if (this.codexTabs && this.codexTabs.querySelectorAll) {
      this.codexTabs.querySelectorAll('.codex-tab-btn').forEach((b) => {
        if (b.getAttribute('data-filter') === active) b.classList.add('active');
        else b.classList.remove('active');
      });
    }
    this.meta.updateCodexTabLabels();
    this.renderCodex(active);
    this.codexScreen.classList.add('active');
  }

  closeCodex() {
    if (!this.codexScreen) return;
    this.codexScreen.classList.remove('active');
  }

  renderCodex(filter = 'all') {
    if (!this.codexGrid) return;
    this.currentCodexFilter = filter;
    if (filter === 'bestiary' || filter === 'achievements') {
      this.meta.updateCodexTabLabels();
      this.meta.renderCodexExtra(filter, this.codexGrid);
      return;
    }
    this.codexGrid.innerHTML = '';

    const list = ACADEMY_CHARACTERS.filter(char => {
      if (filter === 'all') return true;
      return char.faction === filter;
    });

    list.forEach(char => {
      const lore = CHARACTER_LORE_DATA[char.id] || {};
      const card = document.createElement('div');
      card.className = 'codex-char-card';
      card.style.setProperty('--card-accent', char.themeColor || '#c084fc');

      const isAlly = char.faction === 'ally';
      const factionLabel = isAlly ? '🐾 ĐỒNG MINH HỌC VIỆN' : '👻 LINH HỒN CỔ XƯA';
      const factionClass = isAlly ? 'faction-ally' : 'faction-spirit';
      const avatarSvg = getCharacterPortraitSvg(char.id, 62);
      const runesList = (lore.runes || []).map(r => `<span class="codex-rune-pill">${r}</span>`).join(' ');

      card.innerHTML = `
        <div class="codex-card-header">
          <div class="codex-card-avatar" style="box-shadow: 0 0 16px ${char.themeColor}35; border-color: ${char.themeColor};">
            ${avatarSvg}
          </div>
          <div class="codex-card-meta">
            <span class="codex-faction-tag ${factionClass}">${factionLabel}</span>
            <div class="codex-card-name">${char.name}</div>
            <div class="codex-card-title">${char.title}</div>
            <div class="codex-card-elem" style="color: ${char.themeColor};">✨ ${char.element}</div>
          </div>
        </div>

        <div class="codex-card-specs">
          <div class="codex-spec-item">
            <span class="codex-spec-label">📍 Xuất Hiện:</span>
            <span class="codex-spec-val">${lore.location || 'Học Viện Arcane'}</span>
          </div>
          <div class="codex-spec-item">
            <span class="codex-spec-label">⚔️ Pháp Bảo:</span>
            <span class="codex-spec-val">${lore.equipment || 'Đũa Phép Thuật'}</span>
          </div>
          ${runesList ? `
          <div class="codex-spec-item">
            <span class="codex-spec-label">🪄 Ấn Ký:</span>
            <div class="codex-runes-wrap">${runesList}</div>
          </div>` : ''}
        </div>

        <div class="codex-card-quote">“${char.quote}”</div>
        <p class="codex-card-bio">${char.bio}</p>

        <button class="codex-story-btn" data-chapter="${lore.chapterIndex || 1}" title="Xem chương cốt truyện của ${char.name}">
          <span>📖 Xem Cốt Truyện</span>
          <span>➔</span>
        </button>
      `;

      this.codexGrid.appendChild(card);
    });
  }

  // =========================================================================
  // WIZARD CAT LICENSE / SHARE CARD METHODS
  // =========================================================================

  /**
   * Render and display the shareable Wizard Cat License modal
   * @param {Object} [customData={}]
   */
  showWizardCard(customData = {}) {
    if (!this.wizardCardModal || !this.wizardCardCanvas) return;

    const game = this.game;
    const isHighScorePreview = !!customData.isHighScorePreview;

    const baseData = isHighScorePreview ? {
      score: game.highScore || 0,
      highScore: game.highScore || 0,
      accuracy: 100,
      spellsCast: 40,
      spellsHit: 40,
      damageTaken: 0,
      enemiesDefeated: 32,
      maxCombo: 8,
      elapsedSeconds: 90,
      levelReached: 5,
      isVictory: true,
      difficulty: game.difficulty || 'NORMAL'
    } : (this._lastCardData || {
      score: game.score || 0,
      highScore: game.highScore || 0,
      accuracy: game.metrics.spellsCast > 0 ? Math.round((game.metrics.spellsHit / game.metrics.spellsCast) * 100) : 100,
      spellsCast: game.metrics.spellsCast,
      spellsHit: game.metrics.spellsHit,
      damageTaken: game.metrics.damageTaken,
      enemiesDefeated: game.metrics.enemiesDefeated,
      maxCombo: game.metrics.maxCombo || game.comboCount || 1,
      elapsedSeconds: game.metrics.startTime ? Math.round((Date.now() - game.metrics.startTime) / 1000) : 60,
      levelReached: game.waveSystem.currentLevel || 1,
      isVictory: false,
      difficulty: game.difficulty || 'NORMAL'
    });

    const fullData = { ...baseData, ...customData };
    this.wizardCardCanvas.__cardScore = fullData.score;

    renderWizardCard(this.wizardCardCanvas, fullData);

    this.wizardCardModal.classList.add('active');

    if (this.game.hapticSystem) {
      this.game.hapticSystem.pulse(20);
    }
  }

  /**
   * Hide the shareable Wizard Cat License modal
   */
  hideWizardCard() {
    if (this.wizardCardModal) {
      this.wizardCardModal.classList.remove('active');
    }
  }

  /**
   * Display toast notification feedback (e.g. copied to clipboard)
   * @param {string} message 
   * @param {number} [duration=2800] 
   */
  showCardToast(message, duration = 2800) {
    if (!this.wizardCardToast) return;
    this.wizardCardToast.textContent = message;
    this.wizardCardToast.classList.remove('hidden');

    if (this._toastTimeout) {
      this.resources.clearTimeout(this._toastTimeout);
    }
    this._toastTimeout = this.resources.timeout(() => {
      if (this.wizardCardToast) {
        this.wizardCardToast.classList.add('hidden');
      }
    }, duration);
  }
}
