// CPU tile-generation benchmark, usable in Node or a browser. No timing gates.
// For a paired comparison, save the base navigation.js beside the candidate as
// src/navigation-baseline.js (untracked), then run:
// node scripts/benchmark-map-raster.js --baseline > /tmp/map-raster.json
import { rasterTile, tile } from '../src/navigation.js';
import { surfaceHeight } from '../src/terrain.js';
import { initNumerics } from '../src/wasm/runtime.js';

const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
const distribution = values => ({
  p50: percentile(values, .5), p95: percentile(values, .95), p99: percentile(values, .99),
  min: Math.min(...values), max: Math.max(...values),
});

// Full-world coverage plus the startup valley map and close airport chart.
// The same cold tiles are rasterized on every trial; no NavigationMap tile cache.
export const mapRasterTiles = [
  ...Array.from({ length: 64 }, (_, i) => tile(4, i % 16, Math.floor(i / 16) * 4 + 1)),
  ...Array.from({ length: 16 }, (_, i) => tile(6, 30 + i % 4, 29 + Math.floor(i / 4))),
  ...Array.from({ length: 16 }, (_, i) => tile(7, 62 + i % 4, 60 + Math.floor(i / 4))),
];

export async function benchmarkMapRaster({ baseline, trials = 21, warmups = 960 } = {}) {
  const implementations = baseline ? { baseline, candidate: rasterTile } : { candidate: rasterTile };
  const samples = Object.fromEntries(Object.keys(implementations).map(name => [name, []]));
  let checksum = 0;
  for (const raster of Object.values(implementations)) {
    for (let i = 0; i < warmups; i++) checksum += raster(mapRasterTiles[i % mapRasterTiles.length], surfaceHeight)[0];
  }
  for (let trial = 0; trial < trials; trial++) {
    // Alternate order to limit bias from drift, heat and background work.
    const entries = Object.entries(implementations);
    if (trial % 2) entries.reverse();
    for (const [name, raster] of entries) {
      const times = [];
      for (const t of mapRasterTiles) {
        const start = performance.now(), data = raster(t, surfaceHeight);
        times.push(performance.now() - start);
        checksum += data[0] + data[data.length - 2];
      }
      samples[name].push(times);
    }
    // Let the browser service messages between trials; not part of the timings.
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  const result = {
    workload: '32x32 RGBA map tiles, native surface heights, uncached rasterization',
    trials, warmupsPerImplementation: warmups, tiles: mapRasterTiles,
    samplesMs: samples,
    tileMs: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, distribution(values.flat())])),
    batchMs: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, distribution(values.map(times => times.reduce((a, b) => a + b, 0)))])),
    checksum,
  };
  if (baseline) result.pairedBatchReductionPercent = distribution(samples.baseline.map((times, i) => {
    const before = times.reduce((a, b) => a + b, 0), after = samples.candidate[i].reduce((a, b) => a + b, 0);
    return (before - after) / before * 100;
  }));
  return result;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { readFile } = await import('node:fs/promises');
  const { cpus, platform, arch, release } = await import('node:os');
  await initNumerics(await readFile(new URL('../src/wasm/engine.wasm', import.meta.url)));
  const baseline = process.argv.includes('--baseline') ? (await import('../src/navigation-baseline.js')).rasterTile : undefined;
  console.log(JSON.stringify({
    environment: { node: process.version, v8: process.versions.v8, platform: platform(), arch: arch(), release: release(), cpu: cpus()[0].model, cpus: cpus().length },
    ...await benchmarkMapRaster({ baseline }),
  }, null, 2));
}
