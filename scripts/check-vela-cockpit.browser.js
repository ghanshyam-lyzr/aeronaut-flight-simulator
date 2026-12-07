// Run with the browser MCP browser_run_code_unsafe filename argument, while Vite serves port 5173.
// The controlled clock queues real animation frames; each step renders normally with software WebGL.
async (page) => {
  const capture = await page.evaluate(() => window.__velaCapture !== false);
  await page.goto('about:blank');
  const context = await page.context().browser().newContext({ viewport: { width: 1600, height: 900 } });
  const results = [], errors = [];
  await context.addInitScript(() => {
    localStorage.setItem('aeronaut-settings', JSON.stringify({ version: 2, quality: 'low', camera: 'cockpit', aircraft: 'jet', muted: true }));
    window.__simNow = 1000; window.__frames = []; window.__velaText = {};
    Object.defineProperty(performance, 'now', { value: () => window.__simNow });
    Object.defineProperty(Event.prototype, 'timeStamp', { get: () => window.__simNow });
    window.requestAnimationFrame = cb => window.__frames.push(cb);
    window.__step = () => { window.__simNow += 250; window.__frames.splice(0).forEach(cb => cb(window.__simNow)); };
    const fill = CanvasRenderingContext2D.prototype.fillRect, text = CanvasRenderingContext2D.prototype.fillText;
    const panel = canvas => canvas.width === 1260 && canvas.height === 264 ? 'wide' : canvas.width === 832 && canvas.height === 180 ? 'compact' : null;
    CanvasRenderingContext2D.prototype.fillRect = function(x, y, w, h) {
      const key = panel(this.canvas);
      if (key && x === 0 && y === 0 && w === this.canvas.width && h === this.canvas.height) window.__velaText[key] = [];
      return fill.apply(this, arguments);
    };
    CanvasRenderingContext2D.prototype.fillText = function(value) {
      const key = panel(this.canvas); if (key) (window.__velaText[key] ??= []).push(String(value));
      return text.apply(this, arguments);
    };
  });
  const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const snapshot = () => p.evaluate(() => ({ state: aeronaut.getState(), text: structuredClone(__velaText), engine: aeronaut.getEngine() }));
  try {
    await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForFunction(() => !!window.aeronaut, null, { timeout: 60000, polling: 100 });
    await p.evaluate(() => __step());
    let view = await snapshot();
    check(view.engine.backend === 'webassembly', 'expected the normal WebAssembly backend');
    check(view.text.wide.includes(String(Math.round(view.state.airspeed * 1.94384))), 'airspeed differs from state');
    check(view.text.wide.includes(String(Math.round(view.state.position[1] * 3.28084))), 'altitude differs from state');
    check(view.text.wide.includes('Flight assist'), 'initial assist mode missing');
    results.push({ check: 'initial live flight', ...view });

    await p.evaluate(() => { aeronaut.setPaused(true); __step(); });
    const beforePause = (await snapshot()).state.flightTime;
    await p.keyboard.press('KeyG'); await p.keyboard.press('KeyF');
    await p.evaluate(() => { __step(); __step(); }); view = await snapshot();
    check(view.state.flightTime === beforePause, 'configuration changes advanced paused flight');
    check(view.text.wide.includes('Gear selected: Down') && view.text.wide.includes('Flaps selected: 15°'), 'paused selectors not refreshed');
    results.push({ check: 'paused configuration refresh', ...view });

    await p.locator('[data-dialog="explore"]').first().click();
    await p.locator('[data-aircraft="trainer"]').click();
    await p.locator('[data-aircraft="jet"]').click();
    check(await p.locator('[data-aircraft="jet"]').getAttribute('aria-checked') === 'true', 'Vela not selected in roster');
    await p.keyboard.press('Escape'); await p.evaluate(() => { aeronaut.setPaused(false); __step(); });
    view = await snapshot();
    check(view.state.aircraft === 'jet' && view.text.wide.includes('Vela J8  /  A-VJ08'), 'switch did not restore Vela deck');
    results.push({ check: 'roster switch away and back', ...view });

    await p.keyboard.press('Space');
    await p.keyboard.down('KeyS'); await p.keyboard.down('KeyD'); await p.keyboard.down('ShiftLeft');
    await p.evaluate(() => { for (let i = 0; i < 4; i++) __step(); });
    await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyD'); await p.keyboard.up('KeyS');
    await p.evaluate(() => { __step(); __step(); }); view = await snapshot();
    check(!view.state.crashed && !view.state.autopilot && view.state.pitch > 0 && view.state.bank > 0, 'ordinary flight controls failed');
    check(view.state.throttle > 0.72 && view.state.spool < view.state.throttle, 'expected spool lag after adding power');
    check(view.text.wide.includes('Manual') && view.text.wide.includes(`${Math.round(view.state.throttle * 100)}%`), 'manual power/mode not shown');
    check(view.text.wide.includes(String(Math.round(view.state.spool * 100))), 'spool bars do not match state');
    results.push({ check: 'ordinary manual flight and engine lag', ...view });

    await p.keyboard.press('KeyR'); await p.evaluate(() => __step()); view = await snapshot();
    check(view.text.wide.includes('Gear selected: Up') && view.text.wide.includes('Flaps selected: 0°') && view.text.wide.includes('72%'), 'reset left stale configuration');
    results.push({ check: 'restart refresh', ...view });
    await page.evaluate(value => { window.velaValidation = value; }, { results, errors });
    for (const [width, height] of [[1600, 900], [1280, 800], [390, 844]]) {
      await p.setViewportSize({ width, height }); await p.evaluate(() => __step());
      const layout = width < 500 ? 'compact' : 'wide'; view = await snapshot();
      check(view.text[layout]?.length > 0, `missing ${layout} panel`);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      check(!overflow, `horizontal overflow at ${width}`);
      if (capture) await p.screenshot({ path: `/tmp/forge-browser/vela-cockpit-${width}.png`, fullPage: false });
      results.push({ check: `rendered ${width}x${height}`, ...view });
      await page.evaluate(value => { window.velaValidation = value; }, { results, errors });
    }
    check(errors.length === 0, `page errors: ${errors}`);
    return { results, errors, note: 'Controlled 250 ms frames, normal inputs and normal GPU draws; Performance graphics. No hardware performance claim.' };
  } finally { await context.close(); }
}
