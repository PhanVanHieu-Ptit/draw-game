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
  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    console.error('Canvas element #gameCanvas not found!');
    return;
  }

  const game = new Game(canvas);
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
  if (started) window.__ARCANE_GAME__ = game;
});
