// The world's workers. Some import world.js themselves, so all are started from
// here (main.js hands these to createWorld) and never from world.js.
export const worldWorkers = {
  forest: () => new Worker(new URL('./forest-worker.js', import.meta.url), { type: 'module' }),
  tiles: () => new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' }),
  surfaces: () => new Worker(new URL('./surface-worker.js', import.meta.url), { type: 'module' }),
  atlas: () => new Worker(new URL('./tree-atlas-worker.js', import.meta.url), { type: 'module' }),
  stands: () => new Worker(new URL('./stand-worker.js', import.meta.url), { type: 'module' }),
  clouds: () => new Worker(new URL('./cloud-noise-worker.js', import.meta.url), { type: 'module' }),
};
