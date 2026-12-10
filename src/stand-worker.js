// Plants the forest's streamed stands (world.js: the outer forest's cells, the
// hedgerows, groves and orchards) off the main thread: asked for a layer's cell,
// it sends back that cell's trees, the same ones the main thread would plant.
import { initNumerics } from './wasm/runtime.js';

let planters = null;
self.onmessage = async ({ data: { key, layer, i, j } }) => {
  // The WebAssembly terrain first, as on the main thread; the JavaScript terrain plants the same trees if it cannot load.
  planters ??= (async () => {
    try { await initNumerics(); } catch { /* fall back to the JavaScript terrain */ }
    const { outerTrees, hedgerowTrees, groveTrees, orchardTrees } = await import('./world.js');
    return [outerTrees, hedgerowTrees, groveTrees, orchardTrees];
  })();
  self.postMessage({ key, trees: (await planters)[layer](i, j) });
};
