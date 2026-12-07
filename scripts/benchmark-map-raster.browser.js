// Run via browser_run_code_unsafe's filename argument against the Vite server.
// Prepare src/navigation-baseline.js as described in docs/map-raster-performance.md.
async (page) => {
  // Isolate CPU tile work from simulation, WebGL/shader compilation and frame rate.
  await page.route('**/map-raster-harness', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Map raster benchmark</title><canvas id="map" width="256" height="256"></canvas>',
  }));
  await page.goto('http://localhost:5173/map-raster-harness', { waitUntil: 'domcontentloaded' });
  return page.evaluate(async () => {
    const { initNumerics } = await import('/src/wasm/runtime.js');
    await initNumerics();
    const { rasterTile: baseline } = await import('/src/navigation-baseline.js');
    const { rasterTile: candidate } = await import('/src/navigation.js');
    const { surfaceHeight } = await import('/src/terrain.js');
    const { benchmarkMapRaster, mapRasterTiles } = await import('/scripts/benchmark-map-raster.js');
    let equalBytes = 0;
    for (const t of mapRasterTiles) {
      const before = baseline(t, surfaceHeight), after = candidate(t, surfaceHeight);
      for (let i = 0; i < before.length; i++) {
        if (before[i] !== after[i]) throw new Error(`Pixel mismatch on ${t.key}, byte ${i}`);
        equalBytes++;
      }
    }
    const ctx = document.querySelector('#map').getContext('2d');
    for (let i = 0; i < 64; i++) {
      ctx.putImageData(new ImageData(candidate(mapRasterTiles[i], surfaceHeight), 32, 32), (i % 8) * 32, Math.floor(i / 8) * 32);
    }
    // Keep the raw result for browser_evaluate's filename argument.
    return window.__mapRasterBench = {
      environment: {
        userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency,
        viewport: [innerWidth, innerHeight], devicePixelRatio,
      },
      equalBytes,
      ...await benchmarkMapRaster({ baseline }),
    };
  });
}
