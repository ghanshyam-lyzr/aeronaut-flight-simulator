# Flight-engine preload

The flight engine used to be discovered by `initNumerics()` after downloading,
parsing and evaluating the main module. The production entry is 1,063,552 bytes
(315,250 bytes with this server's compression). An initial browser resource
profile showed its response ending at 751.2 ms and the engine request starting
at 840.1 ms. The 78,810-byte WASM response then added another network round trip.

The HTML now preloads the same engine asset as a CORS fetch. Vite rewrites the
source URL to the runtime's existing hashed URL. The runtime reuses that
response; its initialization, error handling and JavaScript fallback are unchanged.
All other build outputs, including JavaScript, CSS, fonts and WASM, are byte-identical.

## Measurement

Baseline: `405edaa293f411528eb2bf39633d09b42a810c37`.
Candidate source: `eefc143487fa72b782d39fafd3841bb380e5ac53`.
The later evidence commit adds only this report and raw data.

[Raw samples, environment, artifact hashes and fallback results](measurements/wasm-startup.json)
come from the real production HTML and application bundle, served by Vite preview.
Chromium 152 ran on the same 2-CPU Linux VM, at 1600 × 900 and device pixel ratio 1.
CDP applied 80 ms latency, 750,000 bytes/s download and 250,000 bytes/s upload.
HTTP cache was cleared before each navigation, with normal preload reuse enabled.
The browser process, connection and compiled-code caches were warmed; this is
not a completely cold browser launch. The initial diagnostic profile disabled
HTTP caching; the paired measurements used the cleared-cache protocol above.

There were three warmup pairs and 21 measured pairs, alternating order. Each
navigation used a fresh page and identical assets. The baseline document was the
original production `index.html`, served as `baseline.html` beside the candidate.
Instrumentation recorded successful engine instantiation and checked ABI version 1,
then deliberately stopped at WebGL context creation to avoid mixing scene and GPU
work into this loading measurement. The resulting `WebGL is unavailable` page error
is an expected harness stop, not a product failure observed during ordinary use.

| Engine instantiated, milliseconds from navigation | p50 | p95 | p99 |
| --- | ---: | ---: | ---: |
| Baseline | 1012.0 | 1028.0 | 1041.1 |
| Preload | 915.8 | 930.3 | 940.1 |

The median paired reduction was 90.4 ms (8.90%). The candidate was faster in all
21 pairs; individual paired reductions ranged from 52.1 to 114.6 ms (5.25–11.15%).
Every measured navigation transferred one engine response, with the candidate's
request initiated by the preload and reused by the later runtime fetch.

These are **engine-startup distributions**, not rendered frame-time distributions
or time until the aircraft can be flown. No overall FPS, GPU or full-scene startup
gain is claimed. HTTP cache hits, other browsers, constrained bandwidth and
different request scheduling may give different results. The hint also requests
the engine when JavaScript is disabled or startup is abandoned early; browsers
that ignore it retain the runtime fetch.

## Validation

- `npm run build`: passes, with the existing large-chunk advisory.
- `node --test --test-concurrency=1 tests/wasm.test.js`: all 27 tests pass.
- Production build comparison: only HTML differs; emitted asset sets and hashes match.
- Browser checks: development and production each instantiate ABI 1 with one engine request.
- Wrong MIME type: the existing array-buffer instantiation fallback succeeds.
- Missing engine (intentional HTTP 404): the entrypoint logs the existing JavaScript
  fallback warning and proceeds to renderer creation.

## Reproduce

Use the lockfile dependencies already installed in this checkout. Build the
baseline in a clean worktree so no working files need to be discarded:

```sh
git worktree add /tmp/aeronaut-startup-baseline 405edaa293f411528eb2bf39633d09b42a810c37
ln -s "$PWD/node_modules" /tmp/aeronaut-startup-baseline/node_modules
npm run build --prefix /tmp/aeronaut-startup-baseline
npm run build
cp /tmp/aeronaut-startup-baseline/dist/index.html dist/baseline.html
forge serve status
forge serve start aeronaut-startup-bench --port 5174 -- npm run preview -- --port 5174
```

If that server already exists, use the existing instance. Verify the baseline and
candidate assets are identical before comparing HTML documents. Invoke the browser
MCP's `browser_run_code_unsafe` with `filename` pointing to
`scripts/benchmark-startup.browser.js` in the candidate checkout. The function
returns all raw samples and quantiles and rejects duplicate engine requests or an
incorrect ABI. It expects the measured 78,810-byte engine asset at this source commit.
