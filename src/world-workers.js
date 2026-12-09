// The world's workers. They import world.js themselves, so they are started from
// here (main.js hands these to createWorld) and never from world.js.
export const worldWorkers = {
  forest: () => new Worker(new URL('./forest-worker.js', import.meta.url), { type: 'module' }),
  tiles: () => new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' }),
};
