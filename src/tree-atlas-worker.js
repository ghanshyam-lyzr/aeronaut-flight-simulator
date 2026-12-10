// Paints the trees' atlas (trees.js paintTreeAtlas, about half a second of canvas
// drawing) off the main thread at start-up, and sends back its bled RGBA pixels.
import { treeAtlasPixels } from './trees.js';

self.onmessage = () => {
  const pixels = treeAtlasPixels(new OffscreenCanvas(1, 1));
  self.postMessage(pixels, [pixels.buffer]);
};
