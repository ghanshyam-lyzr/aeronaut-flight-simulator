// Run with browser MCP browser_run_code_unsafe({ filename: '/workspace/repo/scripts/check-ultralight.browser.js' }).
// Vite must serve 5173. Leaves the page open for screenshots; controlled 250 ms frames render normally.
async (page) => {
  await page.context().addInitScript(() => {
    if (window.__sovaClockInstalled) return;
    window.__sovaClockInstalled = true;
    localStorage.setItem('aeronaut-settings', JSON.stringify({ version: 2, quality: 'low', camera: 'chase', aircraft: 'jet', muted: true }));
    window.__simNow = 1000; window.__frames = []; window.__sovaText = {}; window.__sovaErrors = [];
    addEventListener('error', event => __sovaErrors.push(event.message));
    Object.defineProperty(performance, 'now', { value: () => __simNow });
    Object.defineProperty(Event.prototype, 'timeStamp', { get: () => __simNow });
    requestAnimationFrame = cb => __frames.push(cb);
    window.__step = () => { __simNow += 250; __frames.splice(0).forEach(cb => cb(__simNow)); };
    const fill = CanvasRenderingContext2D.prototype.fillRect, text = CanvasRenderingContext2D.prototype.fillText;
    const panel = canvas => canvas.width === 1170 && canvas.height === 174 ? 'wide' : canvas.width === 720 && canvas.height === 144 ? 'compact' : null;
    CanvasRenderingContext2D.prototype.fillRect = function(x, y, w, h) {
      const key = panel(this.canvas);
      if (key && x === 0 && y === 0 && w === this.canvas.width && h === this.canvas.height) __sovaText[key] = [];
      return fill.apply(this, arguments);
    };
    CanvasRenderingContext2D.prototype.fillText = function(value) {
      const key = panel(this.canvas); if (key) (__sovaText[key] ??= []).push(String(value));
      return text.apply(this, arguments);
    };
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !!window.aeronaut, null, { polling: 100, timeout: 60000 });
  await page.evaluate(() => __step());
  await page.locator('[data-dialog="explore"]').first().click();
  await page.locator('[data-aircraft="ultralight"]').click();
  const selected = await page.locator('[data-aircraft="ultralight"]').getAttribute('aria-checked');
  if (selected !== 'true') throw new Error('Sova not selected in the actual roster');
  await page.keyboard.press('Escape'); await page.evaluate(() => __step());
  const result = await page.evaluate(() => ({ check: 'roster selects complete Sova on normal WebAssembly engine', state: aeronaut.getState(), aircraft: aeronaut.getAircraft(), engine: aeronaut.getEngine(), errors: __sovaErrors }));
  if (result.state.aircraft !== 'ultralight' || result.engine.backend !== 'webassembly' || result.errors.length) throw new Error(JSON.stringify(result));
  await page.evaluate(value => { window.sovaValidation = { results: [value], note: 'Controlled 250 ms frames, normal GPU draws, Performance graphics. Functional proof only; no hardware frame-rate claim.' }; }, result);
  const record = async check => page.evaluate(check => {
    const result = { check, state: aeronaut.getState(), aircraft: aeronaut.getAircraft(), text: structuredClone(__sovaText), errors: [...__sovaErrors] };
    if (result.errors.length || result.state.crashed) throw new Error(JSON.stringify(result));
    sovaValidation.results.push(result); return result;
  }, check);
  await page.keyboard.press('Space');
  await page.keyboard.down('KeyS'); await page.keyboard.down('KeyD'); await page.keyboard.down('ShiftLeft');
  await page.evaluate(() => { for (let i = 0; i < 4; i++) __step(); });
  await page.keyboard.up('KeyS'); await page.keyboard.up('KeyD'); await page.keyboard.up('ShiftLeft');
  let r = await record('normal keyboard pitch, bank and power with moving surfaces');
  if (r.state.autopilot || r.state.pitch <= 0 || r.state.bank <= 0 || r.state.throttle <= 0.72 || r.aircraft.surfaces.ailerons[0] === 0) throw new Error('manual controls failed');
  await page.evaluate(() => aeronaut.setPaused(true));
  const time = r.state.flightTime;
  await page.keyboard.press('KeyG'); await page.keyboard.press('KeyF'); await page.evaluate(() => __step());
  r = await record('paused fixed gear and no-flap keys preserve configuration');
  if (r.state.flightTime !== time || !r.state.gearDown || r.state.flaps !== 0) throw new Error('fixed configuration changed');
  await page.evaluate(() => aeronaut.setPaused(false));
  await page.keyboard.press('KeyR'); await page.keyboard.press('KeyC'); await page.evaluate(() => __step());
  r = await record('restart retains Sova and live cockpit matches state');
  if (r.state.aircraft !== 'ultralight' || !r.text.wide.includes(String(Math.round(r.state.airspeed * 1.94384))) || !r.text.wide.includes('Fixed gear · No flaps')) throw new Error('restart or live deck failed');
  for (const [width, height] of [[1280, 800], [390, 844], [1600, 900]]) {
    await page.setViewportSize({ width, height }); await page.evaluate(() => __step());
    r = await record(`cockpit layout ${width}x${height}`);
    const layout = width < 500 ? 'compact' : 'wide';
    if (!r.text[layout]?.includes('Engine spool / %') || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('responsive deck failed');
  }
  // Public runway start, then ordinary held keys; never write pose, speed or controller state.
  await page.evaluate(() => { aeronaut.runwayStart('verdance-meadow', '35'); __step(); });
  await record('normal public runway start at Verdance Meadow');
  // Run check-ultralight-takeoff.browser.js five times to advance the next ten seconds in bounded batches.
  return await page.evaluate(() => sovaValidation);
}
