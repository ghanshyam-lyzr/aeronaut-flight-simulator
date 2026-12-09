// Plants the forest (world.js plantForest) off the main thread at start-up and
// sends it back as one flat array: [x, y, z, size, tone] per tree, stand after stand.
import { initNumerics } from './wasm/runtime.js';

self.onmessage = async () => {
  // The WebAssembly terrain first, so the world modules' own start-up sampling uses it too;
  // the JavaScript terrain plants exactly the same trees if it cannot load.
  try { await initNumerics(); } catch { /* fall back to the JavaScript terrain */ }
  const { plantForest } = await import('./world.js');
  const stands = plantForest(), lengths = new Int32Array(stands.map(trees => trees.length));
  const values = new Float64Array(lengths.reduce((n, length) => n + length * 5, 0));
  let k = 0;
  for (const trees of stands) for (const tree of trees) for (let i = 0; i < 5; i++) values[k++] = tree[i];
  self.postMessage({ lengths, values }, [lengths.buffer, values.buffer]);
};
