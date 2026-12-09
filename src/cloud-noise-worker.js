// Synthesises the volumetric clouds' noise and the terrain height map they stop at (volumetric-clouds.js) off the
// main thread at start-up. The message is the world's bounds. The noise goes back first, so the clouds can draw.
import { initNumerics } from './wasm/runtime.js';
import { synthesiseCloudNoise, synthesiseCloudGround } from './volumetric-clouds.js';

self.onmessage = async ({ data: bounds }) => {
  const noise = synthesiseCloudNoise();
  self.postMessage({ noise }, [noise.buffer]);
  let ground = null;
  if (bounds) {
    // The WebAssembly terrain when it loads; the JavaScript terrain gives the same heights otherwise.
    await initNumerics().catch(() => {});
    const { groundHeight } = await import('./terrain.js');
    ground = synthesiseCloudGround(groundHeight, bounds);
  }
  self.postMessage({ ground, done: true }, ground ? [ground.buffer] : []);
};
