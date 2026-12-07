// Run with the browser MCP's browser_run_code_unsafe filename, with Vite on :5173.
// First save the compared base's src/world.js to src/.terrain-baseline.js and
// append `export { buildTile };` when that function is private in the base.
// Remove that temporary module after the run. See docs/terrain-streaming-performance.md.
async (page) => {
  const p = await page.context().newPage();
  try {
    await p.setViewportSize({ width: 1600, height: 900 });
    await p.route('**/terrain-benchmark', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Terrain CPU benchmark</title>' }));
    await p.goto('http://localhost:5173/terrain-benchmark');
    return await p.evaluate(async () => {
      const baseline = await import('/src/.terrain-baseline.js');
      const candidate = await import('/src/world.js');
      const { WORLD } = await import('/src/regions.js');
      const { initNumerics } = await import('/src/wasm/runtime.js');
      const engine = await initNumerics();
      if (!engine) throw new Error('The terrain benchmark requires the native engine');
      const budgetMs = 4, warmupPairs = 3, trials = 15;
      const tiles = [];
      for (let tz = 0; tz < WORLD.tiles; tz += 2) for (let tx = 0; tx < WORLD.tiles; tx += 2) tiles.push([tx, tz]);
      const dispose = geometry => { geometry.setIndex(null); geometry.dispose(); };
      const same = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
      // Compare the actual public, synchronous tile output over the whole world,
      // not just the subset used for timed streaming. Include skirts and bounds.
      let compared = 0;
      for (const step of [1, candidate.COARSE_STEP]) for (let tz = 0; tz < WORLD.tiles; tz++) for (let tx = 0; tx < WORLD.tiles; tx++) {
        const a = baseline.tileGeometry(tx, tz, step), b = candidate.tileGeometry(tx, tz, step);
        try {
          for (const name of ['position', 'normal']) {
            const x = a.attributes[name], y = b.attributes[name];
            if (x.itemSize !== y.itemSize || !same(new Uint8Array(x.array.buffer), new Uint8Array(y.array.buffer))) throw new Error(`${tx},${tz},${step}: ${name} differs`);
          }
          if (!same(a.index.array, b.index.array) || !a.boundingSphere.equals(b.boundingSphere)) throw new Error(`${tx},${tz},${step}: topology/bounds differ`);
          compared++;
        } finally { dispose(a); dispose(b); }
      }
      function sample(module) {
        // Same non-urgent scheduler boundary as grow()/sharpenTile(): process
        // generator steps until the 4 ms deadline, retaining an unfinished tile.
        const slices = [], chunks = [];
        let tile = 0, builder, totalStart = performance.now(), checksum = 0;
        while (tile < tiles.length) {
          const start = performance.now(), until = start + budgetMs;
          while (tile < tiles.length) {
            builder ??= module.buildTile(...tiles[tile], 1);
            const before = performance.now(), next = builder.next();
            chunks.push(performance.now() - before);
            if (next.done) {
              checksum += next.value.boundingSphere.radius;
              dispose(next.value); builder = null; tile++;
              // grow() checks between tiles via the next generator yield too.
            } else if (performance.now() > until) break;
          }
          slices.push(performance.now() - start);
        }
        const streamMs = performance.now() - totalStart;
        const coarseStart = performance.now();
        for (let tz = 0; tz < WORLD.tiles; tz++) for (let tx = 0; tx < WORLD.tiles; tx++) {
          const g = module.tileGeometry(tx, tz, module.COARSE_STEP); checksum += g.boundingSphere.radius; dispose(g);
        }
        return { streamMs, coarseMs: performance.now() - coarseStart, slices, chunks, checksum };
      }
      const samples = [];
      for (let trial = -warmupPairs; trial < trials; trial++) {
        const pair = { trial };
        for (const label of trial % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) pair[label] = sample(label === 'baseline' ? baseline : candidate);
        if (pair.baseline.checksum !== pair.candidate.checksum) throw new Error('Timed workload output changed');
        if (trial >= 0) samples.push(pair);
      }
      const distribution = values => {
        const sorted = [...values].sort((a, b) => a - b), q = p => sorted[Math.ceil((sorted.length - 1) * p)];
        return { min: sorted[0], p50: q(.5), p95: q(.95), p99: q(.99), max: sorted.at(-1) };
      };
      const summary = {};
      for (const label of ['baseline', 'candidate']) summary[label] = {
        streamMs: distribution(samples.map(s => s[label].streamMs)),
        coarseMs: distribution(samples.map(s => s[label].coarseMs)),
        sliceMs: distribution(samples.flatMap(s => s[label].slices)),
        chunkMs: distribution(samples.flatMap(s => s[label].chunks)),
        sliceOvershootMs: distribution(samples.flatMap(s => s[label].slices.slice(0, -1).map(ms => Math.max(0, ms - budgetMs)))),
      };
      return {
        userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency,
        viewport: { width: innerWidth, height: innerHeight }, dpr: devicePixelRatio,
        budgetMs, warmupPairs, trials, tiles, compared, summary,
        scope: 'Native-engine terrain CPU only; no aircraft, scene, WebGL, rendering, requestAnimationFrame pauses or network in the timed region. Warm modules/code/data; no CPU throttling. Slices mimic the non-urgent 4 ms generator deadline, with per-chunk timing overhead in both variants. Not rendered frame times or FPS.',
        samples,
      };
    });
  } finally { await p.close(); }
}
