// Run this function with the browser MCP's browser_run_code_unsafe filename.
// Serve a production build on :5174 and copy the baseline build's index.html
// to dist/baseline.html first. Both documents must use identical asset files.
async (page) => {
  const origin = 'http://localhost:5174';
  const network = { offline: false, latency: 80, downloadThroughput: 750000, uploadThroughput: 250000, connectionType: 'cellular4g' };
  const warmupPairs = 3, trials = 21, samples = [];
  let userAgent;
  async function sample(label) {
    const p = await page.context().newPage();
    try {
      const errors = [];
      p.on('pageerror', error => errors.push(error.message));
      await p.setViewportSize({ width: 1600, height: 900 });
      const client = await p.context().newCDPSession(p);
      await client.send('Network.enable');
      // Empty HTTP cache, while retaining normal preload response reuse.
      await client.send('Network.setCacheDisabled', { cacheDisabled: false });
      await client.send('Network.clearBrowserCache');
      await client.send('Network.emulateNetworkConditions', network);
      await p.addInitScript(() => {
        for (const method of ['instantiate', 'instantiateStreaming']) {
          const native = WebAssembly[method].bind(WebAssembly);
          WebAssembly[method] = async (...args) => {
            const result = await native(...args);
            window.__wasmReady = { time: performance.now(), abi: (result.instance ?? result).exports.abi_version() };
            return result;
          };
        }
        // The actual production entrypoint initializes the engine before it
        // creates WebGL. Stop there to exclude scene generation and GPU work.
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
          if (String(kind).startsWith('webgl')) {
            window.__startupStop = performance.now();
            throw new Error('Startup benchmark stops before GPU work');
          }
          return getContext.call(this, kind, ...args);
        };
      });
      await p.goto(`${origin}/${label === 'baseline' ? 'baseline.html' : ''}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await p.waitForFunction(() => window.__wasmReady && window.__startupStop, { timeout: 15000 });
      const result = await p.evaluate(() => ({
        userAgent: navigator.userAgent, dpr: devicePixelRatio,
        ready: window.__wasmReady, startupStop: window.__startupStop,
        resources: performance.getEntriesByType('resource').map(r => ({
          name: r.name, initiatorType: r.initiatorType, startTime: r.startTime,
          responseEnd: r.responseEnd, transferSize: r.transferSize, encodedBodySize: r.encodedBodySize,
        })),
      }));
      userAgent = result.userAgent;
      const wasm = result.resources.filter(r => r.name.endsWith('.wasm'));
      if (result.ready.abi !== 1 || wasm.length !== 1 || wasm[0].encodedBodySize !== 78810) throw new Error(`Engine ABI/download reuse failed: ${JSON.stringify(result)}`);
      if (wasm[0].initiatorType !== (label === 'baseline' ? 'fetch' : 'link')) throw new Error('Preload was not reused by the runtime fetch');
      if (errors.some(error => error !== 'WebGL is unavailable')) throw new Error(`Unexpected entrypoint errors: ${errors}`);
      return { ...result, expectedWebGLStopErrors: errors };
    } finally {
      await p.close();
    }
  }
  for (let trial = -warmupPairs; trial < trials; trial++) {
    const pair = { trial };
    for (const label of trial % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) pair[label] = await sample(label);
    if (trial >= 0) {
      pair.readyReductionMs = pair.baseline.ready.time - pair.candidate.ready.time;
      pair.readyReductionPercent = 100 * pair.readyReductionMs / pair.baseline.ready.time;
      samples.push(pair);
    }
  }
  const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.ceil((values.length - 1) * q)];
  const distribution = values => ({ p50: quantile(values, 0.5), p95: quantile(values, 0.95), p99: quantile(values, 0.99), min: Math.min(...values), max: Math.max(...values) });
  return {
    userAgent, viewport: { width: 1600, height: 900 }, network, warmupPairs, trials,
    cache: 'Cleared HTTP cache before each navigation; normal preload reuse enabled. Browser process, connection and compiled-code caches warmed.',
    scope: 'Real production HTML and JS, until engine instantiation; WebGL intentionally stopped. No time-to-fly or rendered frame-rate claim.',
    baselineReadyMs: distribution(samples.map(s => s.baseline.ready.time)),
    candidateReadyMs: distribution(samples.map(s => s.candidate.ready.time)),
    pairedReadyReductionMs: distribution(samples.map(s => s.readyReductionMs)),
    pairedReadyReductionPercent: distribution(samples.map(s => s.readyReductionPercent)),
    candidateFasterTrials: samples.filter(s => s.readyReductionMs > 0).length,
    samples,
  };
}
