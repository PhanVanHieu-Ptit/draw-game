/**
 * @file main.js
 * @description Entry point for Arcane Paws: Spellscribe game.
 */

import { RemoteConfiguration } from './src/core/RemoteConfiguration.js';
import { startGame } from './src/core/Startup.js';
import { Game } from './src/core/Game.js';
import { ScreenMode } from './src/ui/ScreenMode.js';
import { SakugaEffects } from './src/ui/SakugaEffects.js';

window.addEventListener('DOMContentLoaded', async () => {
  performance.mark('arcane-startup');
  const status = document.getElementById('startup-status');
  let game;
  try {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) {
      throw new Error('Canvas element #gameCanvas not found!');
    }

    game = new Game(canvas);
    const screenMode = new ScreenMode();
    game._resources.add(() => screenMode.destroy());
    const interfaceEffects = new SakugaEffects(document.getElementById('game-wrapper'));
    game.uiManager.meta.resources.add(() => interfaceEffects.destroy());
    game.remoteConfiguration = new RemoteConfiguration();
    // Opt-in deployment settings; file:// standalone never needs a server.
    const started = await startGame(game, {
      configurationUrl: import.meta.env.VITE_GAME_CONFIG_URL,
      environment: import.meta.env.VITE_GAME_CONFIG_ENV,
      storyUrl: import.meta.env.VITE_STORY_CONTENT_URL,
      locale: import.meta.env.VITE_STORY_LOCALE,
      liveOpsUrl: import.meta.env.VITE_LIVEOPS_URL,
      liveOpsEnvironment: import.meta.env.VITE_LIVEOPS_ENV,
    });

    // Expose to window for debugging if needed
    if (started) {
      window.__ARCANE_GAME__ = game;
      performance.mark('arcane-ready');
      performance.measure('arcane-startup', 'arcane-startup', 'arcane-ready');
      status?.remove();
    }
  } catch (error) {
    console.error('[Arcane Paws] Startup failed:', error);
    game?.destroy();
    if (status) {
      status.setAttribute('aria-busy', 'false');
      status.querySelector('span').textContent = 'Chưa thể mở trò chơi. Hãy thử lại.';
      const retry = status.querySelector('button');
      retry.hidden = false;
      retry.addEventListener('click', () => location.reload(), { once: true });
    }
  }
});
