// Run with browser_run_code_unsafe's filename argument and Vite on :5173.
// Save the compared base's src/vela-cockpit.js to src/.vela-baseline.js first;
// remove that temporary module afterwards. No WebGL or full-scene FPS claim.
async (page) => {
  const p = await page.context().newPage();
  try {
    await p.setViewportSize({ width: 1600, height: 900 });
    await p.route('**/hidden-cockpit-benchmark', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Vela cockpit display check</title>' }));
    await p.goto('http://localhost:5173/hidden-cockpit-benchmark');
    const result = await p.evaluate(async () => {
      // Match the app's actual 500-weight canvas fonts, not fallback sans-serif.
      for (const [family, file] of [['DM Sans', 'dm-sans'], ['Barlow Condensed', 'barlow-condensed']]) {
        const face = new FontFace(family, `url(/node_modules/@fontsource/${file}/files/${file}-latin-500-normal.woff2)`, { weight: '500' });
        document.fonts.add(await face.load());
      }
      const { createVelaCockpit: baseline } = await import('/src/.vela-baseline.js');
      const { createVelaCockpit: candidate } = await import('/src/vela-cockpit.js');
      const { FlightController } = await import('/src/flight.js');
      const { groundHeight } = await import('/src/terrain.js');
      const { disposeObject } = await import('/src/helicopter.js');
      const states = {}, frames = 1200, dt = 1 / 60;
      for (const mode of ['cruise', 'manual']) {
        const flight = new FlightController(groundHeight, 'jet', { engine: 'javascript' });
        if (mode === 'cruise') flight.toggleAutopilot();
        states[mode] = [];
        for (let i = 0; i < frames; i++) {
          flight.update(dt, mode === 'cruise' ? {} : { pitch: .06 * Math.sin(i / 120), roll: .12 * Math.sin(i / 180), yaw: .03 * Math.sin(i / 240), throttle: .08 * Math.sin(i / 300) });
          states[mode].push({ ...flight.state, position: { ...flight.state.position } });
        }
        if (states[mode].some(s => s.crashed || s.grounded)) throw new Error(`${mode}: workload left normal flight`);
      }
      const before = JSON.stringify(states), checks = [];
      const a = baseline(), b = candidate();
      const compare = label => {
        const visible = Object.keys(a.userData.panels).filter(k => a.userData.panels[k].group.visible);
        if (visible.join() !== Object.keys(b.userData.panels).filter(k => b.userData.panels[k].group.visible).join()) throw new Error('Panel layout differs');
        for (const key of visible) {
          const x = a.userData.panels[key].ctx, y = b.userData.panels[key].ctx;
          const p = x.getImageData(0, 0, x.canvas.width, x.canvas.height).data;
          const q = y.getImageData(0, 0, y.canvas.width, y.canvas.height).data;
          if (p.length !== q.length || !p.every((v, i) => v === q[i])) throw new Error(`${label}: ${key} pixels differ`);
          checks.push({ label, panel: key, equalBytes: p.length });
        }
      };
      for (const aspect of [1600 / 830, 390 / 786]) {
        a.userData.fit(aspect); b.userData.fit(aspect);
        for (const index of [0, 300, 600, 1199]) {
          a.userData.update(states.manual[index]); b.userData.update(states.manual[index]); compare(`visible frame ${index}`);
        }
        a.visible = b.visible = false;
        const versions = Object.values(b.userData.panels).map(p => p.texture.version);
        for (const s of states.manual) { a.userData.update(s); b.userData.update(s); }
        if (versions.some((v, i) => v !== Object.values(b.userData.panels)[i].texture.version)) throw new Error('Hidden deck uploaded a texture');
        a.visible = b.visible = true;
        a.userData.update(states.manual.at(-1)); b.userData.update(states.manual.at(-1)); compare('first visible frame after hidden flight');
        // Configuration/reset changes and layout switches at an unchanged clock.
        const frozen = { ...states.manual[0], throttle: .9, spool: .2, gearDown: true, flaps: 2, autopilot: true };
        a.visible = b.visible = false;
        a.userData.update(frozen); b.userData.update(frozen);
        a.userData.fit(aspect < 1 ? 16 / 9 : .5); b.userData.fit(aspect < 1 ? 16 / 9 : .5);
        a.visible = b.visible = true;
        a.userData.update(frozen); b.userData.update(frozen); compare('paused reveal after hidden selectors and resize');
        a.userData.update(states.manual[0]); b.userData.update(states.manual[0]); compare('restart at frozen clock');
      }
      // Display actual validated panels in the harness for a visual check.
      document.body.style.cssText = 'margin:24px;background:#171d20;color:white;font:16px sans-serif';
      for (const panel of Object.values(b.userData.panels)) {
        const canvas = panel.ctx.canvas; canvas.style.cssText = 'display:block;max-width:100%;margin-bottom:24px'; document.body.append(canvas);
      }
      const warmupPairs = 3, trials = 21, samples = [];
      for (const mode of ['cruise', 'manual']) {
        const decks = { baseline: baseline(), candidate: candidate() };
        for (const d of Object.values(decks)) d.visible = false;
        function sample(label) {
          const deck = decks[label], versions = Object.values(deck.userData.panels).map(p => p.texture.version);
          const start = performance.now();
          for (const state of states[mode]) deck.userData.update(state);
          const ms = performance.now() - start;
          const uploads = Object.values(deck.userData.panels).reduce((sum, p, i) => sum + p.texture.version - versions[i], 0);
          return { ms, uploads };
        }
        for (let trial = -warmupPairs; trial < trials; trial++) {
          const pair = { mode, trial };
          for (const label of trial % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) pair[label] = sample(label);
          if (pair.candidate.uploads !== 0) throw new Error('Candidate submitted hidden texture updates');
          if (trial >= 0) samples.push(pair);
        }
        Object.values(decks).forEach(disposeObject);
      }
      if (JSON.stringify(states) !== before) throw new Error('Display hook mutated flight state');
      disposeObject(a); disposeObject(b);
      const distribution = values => {
        const s = [...values].sort((a, b) => a - b), q = p => s[Math.ceil((s.length - 1) * p)];
        return { min: s[0], p50: q(.5), p95: q(.95), p99: q(.99), max: s.at(-1) };
      };
      const summary = {};
      for (const mode of ['cruise', 'manual']) {
        const rows = samples.filter(s => s.mode === mode);
        summary[mode] = { baselineMs: distribution(rows.map(s => s.baseline.ms)), candidateMs: distribution(rows.map(s => s.candidate.ms)), pairedReductionMs: distribution(rows.map(s => s.baseline.ms - s.candidate.ms)), fasterPairs: rows.filter(s => s.baseline.ms > s.candidate.ms).length };
      }
      return { userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, frames, dt, warmupPairs, trialsPerMode: trials, checks, summary, samples,
        scope: 'Vela J8 cockpit hook CPU, hidden in chase/orbit. Real Canvas2D and app fonts; warm code/fonts. Precomputed JavaScript flight-controller states over groundHeight. No renderer, aircraft geometry update, WebGL, rAF pauses or texture GPU upload in timing. No FPS, full-frame, total-app CPU or memory/GC-size claim.' };
    });
    await p.screenshot({ path: '/tmp/forge-browser/hidden-cockpit-panels.png' });
    return result;
  } finally { await p.close(); }
}
