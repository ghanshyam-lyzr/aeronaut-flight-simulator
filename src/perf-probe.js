// The frame-time probe (?probe, or window.aeronaut.probe()): flies three fixed views, times the frame on this
// machine's own GPU and what each part of the world costs in it, and shows the numbers in a panel. GPU time comes
// from EXT_disjoint_timer_query_webgl2 where the browser has it; elsewhere the frame is timed on the clock with a
// one-pixel read to wait for the GPU (which includes the CPU's share).

/** The views: on Alpine Field's runway, cruising up the valley, and approaching Calmeterre. */
export const PROBE_VIEWS = Object.freeze([
  Object.freeze({ id: 'runway', name: 'Alpine Field, runway 36', place: [900, 82, -1300, 0] }),
  Object.freeze({ id: 'valley', name: 'Valley cruise, 2,200 m', place: [0, 2200, 9000, 0] }),
  Object.freeze({ id: 'city', name: 'Calmeterre approach, 900 m', place: [58000, 900, 8500, 0] }),
]);

/** The parts of the world each view is broken into: a name and a test on the scene's top-level objects. */
export const PROBE_PARTS = Object.freeze([
  ['Terrain', (o, terrain) => o.userData?.coarse !== undefined || (terrain && o.material === terrain)],
  ['Water', o => o.name === 'lake' || /waterfall|spray/i.test(o.name)],
  ['Clouds', o => /cloud/i.test(o.name) || o.isSprite],
  ['Forest', o => o.isInstancedMesh && !o.name],
  ['Ground cover', o => o.name === 'ground cover'],
  ['Towns and roads', o => /village|hamlet|farmstead|city|landmark|road|bridge|harbour|resort|lights/i.test(o.name)],
  ['Traffic and life', o => /traffic|boats|herds|birds|wind farms|thermal/i.test(o.name)],
]);

/** The index of the first part whose test `object` passes (-1: none); `terrain` is the terrain tiles' material, which their blocks share. */
export function partOf(object, terrain = null, parts = PROBE_PARTS) {
  return parts.findIndex(([, test]) => test(object, terrain));
}

/** Median of a list of numbers. */
export const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };

/**
 * A timer for `renderer`: `await time(draw, frames)` is the median milliseconds one `draw()` takes on the GPU
 * (or on the clock), and `method` says which.
 */
export function frameTimer(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension?.('EXT_disjoint_timer_query_webgl2');
  const pixel = new Uint8Array(4), nextFrame = () => new Promise(r => requestAnimationFrame(r));
  if (!ext) {
    return {
      method: 'clock',
      async time(draw, frames) {
        const times = [];
        for (let i = 0; i < frames; i++) {
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // the GPU idle first
          const t0 = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          times.push(performance.now() - t0);
          await nextFrame();
        }
        return median(times);
      },
    };
  }
  return {
    method: 'gpu',
    async time(draw, frames) {
      const queries = [];
      for (let i = 0; i < frames + 1; i++) {
        const query = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query); draw(); gl.endQuery(ext.TIME_ELAPSED_EXT);
        if (i) queries.push(query); else gl.deleteQuery(query); // the first draw warms up
        await nextFrame();
      }
      const times = [];
      for (const query of queries) {
        for (let k = 0; k < 120 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE); k++) await nextFrame();
        if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(ext.GPU_DISJOINT_EXT)) times.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(query);
      }
      return median(times);
    },
  };
}

/** The GPU's name as the browser reports it. */
export function gpuName(renderer) {
  try {
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch { return 'unknown'; }
}

/**
 * Runs the probe. `place(x, y, z, heading)` puts the aircraft there and pauses; `settle()` resolves once the world
 * around it is built and the camera has followed; `extra` lists more parts as [name, objects] (the airfields, the
 * aircraft). Resolves to `{ gpu, method, quality, size, views: [{ id, name, ms, parts: [{ name, ms }] }] }`.
 */
export async function runProbe({ renderer, scene, camera, place, settle, quality = '', extra = () => [], frames, onProgress = () => {} }) {
  const timer = frameTimer(renderer), count = frames ?? (timer.method === 'gpu' ? 9 : 1);
  const draw = () => renderer.render(scene, camera), views = [];
  for (const view of PROBE_VIEWS) {
    onProgress(`${view.name}…`);
    place(...view.place); await settle();
    const ms = await timer.time(draw, count), parts = [];
    const groups = PROBE_PARTS.map(([name]) => ({ name, objects: [] }));
    const terrain = scene.children.find(o => o.userData?.coarse !== undefined)?.material ?? null;
    for (const object of scene.children) { const k = partOf(object, terrain); if (k >= 0 && object.visible) groups[k].objects.push(object); }
    for (const [name, objects] of extra()) groups.push({ name, objects: objects.filter(o => o?.visible) });
    for (const { name, objects } of groups) {
      if (!objects.length) continue;
      onProgress(`${view.name}: ${name.toLowerCase()}…`);
      for (const o of objects) o.visible = false;
      const without = await timer.time(draw, count);
      for (const o of objects) o.visible = true;
      parts.push({ name, ms: Math.max(0, ms - without) });
    }
    parts.sort((a, b) => b.ms - a.ms);
    views.push({ id: view.id, name: view.name, ms, parts });
  }
  return { gpu: gpuName(renderer), method: timer.method, quality, size: [renderer.domElement.width, renderer.domElement.height], views };
}

const STYLE = `
.probe-panel{position:fixed;z-index:60;top:84px;left:50%;transform:translateX(-50%);width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 120px);overflow:auto;padding:18px 20px;
  background:hsl(210 8% 9% / .94);color:var(--foreground,#f4f4f0);border:1px solid hsl(60 9% 96% / .12);border-radius:16px;font:14px/1.4 'DM Sans',system-ui,sans-serif;box-shadow:0 18px 50px #0008}
.probe-panel header{display:flex;justify-content:space-between;gap:12px;margin-bottom:10px}
.probe-panel header div{display:flex;flex-direction:column;gap:2px}.probe-panel header strong{font-size:18px}
.probe-panel header span,.probe-panel footer span{color:var(--muted,#a9aeb2);font-size:12px}
.probe-panel button{font:inherit;color:inherit;background:hsl(60 9% 96% / .08);border:1px solid hsl(60 9% 96% / .16);border-radius:10px;padding:6px 12px;cursor:pointer}
.probe-panel .probe-close{align-self:flex-start;height:32px;width:32px;padding:0;font-size:18px;line-height:1}
.probe-panel article{padding:10px 0;border-top:1px solid hsl(60 9% 96% / .08)}
.probe-panel h3{display:flex;justify-content:space-between;margin:0 0 6px;font-size:14px;font-weight:600}
.probe-panel h3 b{font-weight:600}.probe-panel h3 small{color:var(--muted,#a9aeb2);font-weight:400}
.probe-panel .probe-total{height:6px;border-radius:3px;background:hsl(60 9% 96% / .06);margin-bottom:8px}
.probe-panel .probe-total i{display:block;height:100%;border-radius:3px;background:var(--accent,#c3ec5b)}
.probe-panel ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.probe-panel li{display:grid;grid-template-columns:120px 1fr 120px;align-items:center;gap:10px;font-size:12px}
.probe-panel li i{display:block;height:8px;border-radius:4px;background:hsl(199 70% 64%);min-width:2px}
.probe-panel li em{font-style:normal;text-align:right;color:var(--muted,#a9aeb2)}
.probe-panel footer{display:flex;align-items:center;gap:12px;margin-top:10px}
.probe-panel .probe-stats li{grid-template-columns:1fr auto}.probe-panel .probe-stats{margin-top:10px}
.probe-status{position:fixed;z-index:60;top:84px;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:12px;background:hsl(210 8% 9% / .9);color:#f4f4f0;font:14px 'DM Sans',system-ui,sans-serif}
`;
/** Adds the probe's styles to the page once. */
export function probeStyles() {
  if (document.getElementById('probe-style')) return;
  const style = document.createElement('style'); style.id = 'probe-style'; style.textContent = STYLE; document.head.append(style);
}

/** A panel showing `result` (from runProbe), with a button to copy it as JSON. Returns the element. */
export function probePanel(result, { onClose = () => {} } = {}) {
  probeStyles();
  const panel = document.createElement('section');
  panel.className = 'probe-panel panel'; panel.setAttribute('aria-label', 'Performance probe');
  const worst = Math.max(...result.views.map(v => v.ms), 1);
  const fps = ms => ms > 0 ? Math.min(999, Math.round(1000 / ms)) : '—';
  const fmt = ms => ms >= 100 ? `${Math.round(ms)}` : ms >= 10 ? ms.toFixed(1) : ms.toFixed(2);
  panel.innerHTML = `<header><div><strong>Performance probe</strong><span>${escape(result.gpu)}</span>
    <span>${result.method === 'gpu' ? 'GPU time per frame' : 'Frame time on the clock (no GPU timer here)'} · ${escape(result.quality)} · ${result.size.join(' × ')} px</span></div>
    <button type="button" class="probe-close" aria-label="Close">×</button></header>
    ${result.views.map(v => `<article><h3>${escape(v.name)}<b>${fmt(v.ms)} ms <small>≈ ${fps(v.ms)} fps</small></b></h3>
      <div class="probe-total"><i style="width:${(v.ms / worst * 100).toFixed(1)}%"></i></div>
      <ul>${v.parts.map(p => `<li><span>${escape(p.name)}</span><i style="width:${(Math.min(1, p.ms / Math.max(v.ms, 1e-6)) * 100).toFixed(1)}%"></i><em>${fmt(p.ms)} ms · ${Math.round(p.ms / Math.max(v.ms, 1e-6) * 100)}%</em></li>`).join('')}</ul>
    </article>`).join('')}
    <footer><button type="button" class="probe-copy">Copy results</button><span>Each part is the frame with it minus the frame without it.</span></footer>`;
  panel.querySelector('.probe-close').onclick = () => { panel.remove(); onClose(); };
  panel.querySelector('.probe-copy').onclick = async () => {
    const text = JSON.stringify(result, null, 2);
    try { await navigator.clipboard.writeText(text); panel.querySelector('.probe-copy').textContent = 'Copied'; } catch { console.log(text); }
  };
  return panel;
}

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The flight probe (?probe=flight, or aeronaut.probeFlight()): flies a fixed route over new ground at 60 frames a
// second of simulated time, calling the world's own per-frame update and timing it, without drawing anything. Each
// frame's world work is main-thread time the frame cannot draw in: over 8 ms it eats half a 60 fps frame, over
// 16.7 ms it is a dropped frame, a stutter.
// It follows the ground at `above` metres, as a pilot cruising up the valley and over the passes would.
// Before timing it holds still at the start for `warmup` seconds, so the world's one-off start-up work (searches,
// planning, the first cells around it) is done, as it would be by the time a player leaves the menu.
export const FLIGHT_ROUTE = Object.freeze({ from: Object.freeze([900, 1500, -3000]), heading: Math.PI / 4, speed: 200, seconds: 60, above: 300, warmup: 10 });

/** The statistics of a list of frame times (ms). */
export function frameStats(times) {
  const sorted = [...times].sort((a, b) => a - b), at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  return { frames: times.length, median: at(.5), p95: at(.95), p99: at(.99), max: sorted.at(-1) ?? 0,
    over8: times.filter(t => t > 8).length, over16: times.filter(t => t > 1000 / 60).length, total: times.reduce((a, b) => a + b, 0) };
}

/**
 * Flies `route` (at least `route.above` over `ground(x, z)`) calling `update(dt, time, position)` once per 1/60 s frame
 * and times each call; between frames it
 * waits `pause` ms of real time so workers deliver as they would. Resolves to `{ route, times, stats }`.
 */
export async function runFlightProbe({ update, ground = () => 0, route = FLIGHT_ROUTE, pause = 16, onProgress = () => {}, Vector3 }) {
  const dt = 1 / 60, frames = Math.round(route.seconds / dt), times = new Array(frames), p = new Vector3();
  const [x0, y0, z0] = route.from, dx = Math.sin(route.heading) * route.speed, dz = -Math.cos(route.heading) * route.speed;
  p.set(x0, 0, z0); p.y = Math.max(y0, ground(x0, z0) + route.above);
  for (let i = 0, n = Math.round((route.warmup ?? 0) / dt); i < n; i++) {
    update(dt, 1000 - (n - i) * dt, p);
    if (i % 60 === 0) onProgress(`settling, ${Math.round((n - i) * dt)} s`);
    await new Promise(r => setTimeout(r, pause));
  }
  for (let i = 0; i < frames; i++) {
    const t = i * dt;
    p.set(x0 + dx * t, 0, z0 + dz * t); p.y = Math.max(y0, ground(p.x, p.z) + route.above);
    const t0 = performance.now(); update(dt, 1000 + t, p); times[i] = performance.now() - t0;
    if (i % 60 === 0) onProgress(`${Math.round(t)} s of ${route.seconds}`);
    await new Promise(r => setTimeout(r, pause));
  }
  return { route, times, stats: frameStats(times) };
}

/** A panel for runFlightProbe's result: the frame strip and its statistics. */
export function flightPanel(result, { label = 'Flight probe', onClose = () => {} } = {}) {
  probeStyles();
  const { stats, times, route } = result, panel = document.createElement('section');
  panel.className = 'probe-panel panel'; panel.setAttribute('aria-label', label);
  const top = Math.max(1000 / 30, ...times), w = 520, h = 90, bar = w / times.length;
  const bars = times.map((t, i) => `<rect x="${(i * bar).toFixed(2)}" y="${(h - t / top * h).toFixed(1)}" width="${Math.max(bar, .6).toFixed(2)}" height="${(t / top * h).toFixed(1)}" fill="${t > 1000 / 60 ? 'hsl(14 90% 69%)' : t > 8 ? 'hsl(40 90% 65%)' : 'hsl(199 70% 64%)'}"/>`).join('');
  const line = ms => `<line x1="0" x2="${w}" y1="${(h - ms / top * h).toFixed(1)}" y2="${(h - ms / top * h).toFixed(1)}" stroke="hsl(60 9% 96% / .35)" stroke-dasharray="3 3"/>`;
  const f = ms => ms >= 10 ? ms.toFixed(0) : ms.toFixed(1);
  panel.innerHTML = `<header><div><strong>${label}</strong><span>${route.seconds} s at ${route.speed} m/s, ${route.above} m over new ground, ${stats.frames} frames: the world's own work per frame (main thread, nothing drawn)</span></div>
    <button type="button" class="probe-close" aria-label="Close">×</button></header>
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" role="img" aria-label="World work per frame">${bars}${line(1000 / 60)}${line(8)}</svg>
    <ul class="probe-stats">${[['Median', f(stats.median) + ' ms'], ['99th percentile', f(stats.p99) + ' ms'], ['Worst frame', f(stats.max) + ' ms'],
      ['Frames over 8 ms', stats.over8], ['Dropped (over 16.7 ms)', stats.over16]].map(([k, v]) => `<li><span>${k}</span><em>${v}</em></li>`).join('')}</ul>
    <footer><span>Dashed lines: 8 ms (half a 60 fps frame) and 16.7 ms (a whole one).</span></footer>`;
  panel.querySelector('.probe-close').onclick = () => { panel.remove(); onClose(); };
  return panel;
}
