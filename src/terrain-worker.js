// Builds full-detail terrain tiles (world.js tileGeometry) off the main thread and
// sends back their vertex positions, normals and relief; world.js assembles the geometry.
import { initNumerics } from './wasm/runtime.js';

// The WebAssembly terrain first, so the world modules' own start-up sampling uses it too;
// the JavaScript terrain gives the same heights if it cannot load.
let world = null;
self.onmessage = async ({ data: { key, tx, tz } }) => {
  world ??= initNumerics().catch(() => {}).then(() => import('./world.js'));
  const { tileGeometry } = await world, tile = tileGeometry(tx, tz, 1);
  const position = tile.attributes.position.array, normal = tile.attributes.normal.array, relief = tile.attributes.relief.array;
  self.postMessage({ key, position, normal, relief }, [position.buffer, normal.buffer, relief.buffer]);
};
