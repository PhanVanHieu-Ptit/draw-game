// Shared by the browser runner, report and CI. Dimensions are CSS pixels.
export const VIEWPORTS = [
  [320, 568], [360, 800], [375, 812], [390, 844], [430, 932],
  [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080],
].map(([width, height]) => ({ id: `${width}x${height}`, width, height, touch: width <= 1024, dpr: width <= 430 ? 3 : 1 }));

export const GATES = {
  frameP95Ms: 50, // Broad headless smoke budget, not a claim of 60 FPS on phones.
  framesOver50Pct: 10,
  loadReadyMs: 5000,
  heapGrowthBytes: 5 * 1024 * 1024,
  nodeGrowth: 30,
  listenerGrowth: 5,
  baselineRegressionRatio: 1.25,
};

// Logical arena coordinates intentionally expand on compact screens. Validate the actual
// CSS-to-world mapping rather than requiring logical and display pixels to be identical.
export function arenaInputReady(ready) {
  const zoom = ready.zoom ?? 1;
  return ready.enabled && !ready.queued && ready.hit === 'gameCanvas' && Number.isFinite(zoom) && zoom > 0 &&
    Math.abs(ready.logical.width * zoom - ready.display.width) <= 1 &&
    Math.abs(ready.logical.height * zoom - ready.display.height) <= 1 &&
    ready.display.width > 0 && ready.display.height > 0 &&
    ready.centerError?.x <= 1e-6 && ready.centerError?.y <= 1e-6;
}

