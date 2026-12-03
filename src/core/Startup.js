import { loadPublishedStory } from '../../shared/story/runtime.js';

/** Independent optional releases share one startup wait; loaders keep their validated local fallback. */
export function loadStartupContent(configuration, {
  configurationUrl, environment, storyUrl, fetcher = globalThis.fetch,
} = {}) {
  return Promise.all([
    configuration.load(configurationUrl, environment, fetcher),
    loadPublishedStory(storyUrl, fetcher),
  ]);
}
