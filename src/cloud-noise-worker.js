// Synthesises the volumetric clouds' noise (volumetric-clouds.js) off the main thread at start-up.
import { synthesiseCloudNoise } from './volumetric-clouds.js';

self.onmessage = () => {
  const data = synthesiseCloudNoise();
  self.postMessage(data, [data.buffer]);
};
