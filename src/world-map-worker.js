// Paints world-map reliefs off the main thread: samples the ground (lake and sea beds included) over a box and sends
// back RGBA bytes (src/world-map.js paintRelief). One message per relief: { id, bounds, cols, rows, options }.
import { initNumerics } from './wasm/runtime.js';

let modules = null;
self.onmessage = async ({ data: { id, bounds, cols, rows, options } }) => {
  modules ??= initNumerics().catch(() => {}).then(() => Promise.all([import('./terrain.js'), import('./world-map.js')]));
  const [{ groundHeight, heightGrid }, { paintRelief, reliefGrid }] = await modules;
  const g = reliefGrid(bounds, cols, rows), heights = new Float64Array(cols * rows);
  heightGrid(heights, g.x, g.z, g.dx, g.dz, cols, rows, groundHeight);
  const data = paintRelief(heights, cols, rows, g.dx, g.dz, options);
  self.postMessage({ id, data }, [data.buffer]);
};
