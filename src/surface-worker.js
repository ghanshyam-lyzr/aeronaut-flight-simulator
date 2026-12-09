// Synthesises the ground textures' pixels (terrain-surfaces.js) off the main thread at start-up.
import { synthesiseSurfaceData } from './terrain-surfaces.js';

self.onmessage = () => {
  const data = synthesiseSurfaceData();
  self.postMessage(data, [data.albedo.buffer, data.normal.buffer]);
};
