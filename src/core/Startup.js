import { loadPublishedStory, setStoryLocale } from '../../shared/story/runtime.js';

/** Independent optional releases share one startup wait; loaders keep their validated local fallback. */
export function loadStartupContent(configuration, {
  configurationUrl, environment, storyUrl, fetcher = globalThis.fetch,
} = {}) {
  return Promise.all([
    configuration.load(configurationUrl, environment, fetcher),
    loadPublishedStory(storyUrl, fetcher),
  ]);
}

/** Complete asynchronous startup only while its game is alive; own refresh work with that game. */
export async function startGame(game, options = {}) {
  await loadStartupContent(game.remoteConfiguration, options);
  if (game._destroyed || game._resources.disposed) return false;
  if (game.remoteConfiguration.published) {
    const { visuals, accessibility } = game.remoteConfiguration.published.values;
    game.settings.applyDefaults({ ...visuals, ...accessibility });
  }
  setStoryLocale(options.locale || 'vi');
  if (game.liveOps.configure(options.liveOpsUrl, options.liveOpsEnvironment || options.environment)) {
    game.refreshLiveEffects();
  }
  if (game.liveOps.configured) {
    const refresh = () => { game.liveOps.refresh(); };
    refresh();
    game._resources.interval(refresh, 5 * 60 * 1000);
    game._resources.listen(document, 'visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  game.start();
  return true;
}
