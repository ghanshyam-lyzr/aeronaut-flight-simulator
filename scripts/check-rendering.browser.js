// Run with browser MCP browser_run_code_unsafe's filename argument and Vite :5173.
// Optional page.__renderSmokeOptions = {baseURL, cases, screenshots, contextCycles, resumeFrames}.
async page => {
  const options = {baseURL: 'http://localhost:5173', screenshots: false, ...page.__renderSmokeOptions};
  const contextCycles = options.contextCycles ?? 0;
  if (!Number.isSafeInteger(contextCycles) || contextCycles < 0 || contextCycles > 10) throw new Error('contextCycles must be an integer from 0 to 10');
  const resumeFrames = options.resumeFrames ?? 0;
  if (!Number.isSafeInteger(resumeFrames) || resumeFrames < 0 || resumeFrames > 10) throw new Error('resumeFrames must be an integer from 0 to 10');
  const cases = options.cases ?? [
    {quality: 'low', weather: 'clear', view: 'chase', aircraft: 'trainer', width: 1280, height: 800},
    {quality: 'low', weather: 'overcast', view: 'orbit', aircraft: 'trainer', width: 390, height: 844},
    {quality: 'medium', weather: 'golden', view: 'chase', aircraft: 'trainer', width: 1280, height: 800},
    {quality: 'medium', weather: 'clear', view: 'cockpit', aircraft: 'jet', width: 390, height: 844},
    {quality: 'high', weather: 'clear', view: 'cockpit', aircraft: 'jet', width: 1600, height: 900},
    {quality: 'high', weather: 'overcast', view: 'chase', aircraft: 'trainer', width: 1280, height: 800},
  ];
  if (!cases.length) throw new Error('Rendering smoke requires at least one case');
  const results = [];
  page.__renderSmokeResults = results;
  page.__renderSmokeComplete = false;
  for (const [index, scenario] of cases.entries()) {
    const context = await page.context().browser().newContext({
      viewport: {width: scenario.width, height: scenario.height}, deviceScaleFactor: 1,
    });
    try {
      await context.addInitScript(scenario => {
        localStorage.setItem('aeronaut-settings', JSON.stringify({version: 2, camera: scenario.view, ...scenario, muted: true}));
        // Keep startup deterministic, then explicitly draw one paused app frame.
        // Poll readiness by timer because no continuous animation frame runs.
        window.__smokeNow = 1000;
        window.__smokeFrames = [];
        performance.now = () => window.__smokeNow;
        window.requestAnimationFrame = callback => window.__smokeFrames.push(callback);
        window.__smokeShaders = [];
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
          const gl = getContext.call(this, kind, ...args);
          if (gl && (kind === 'webgl2' || kind === 'webgl')) window.__smokeGL = gl;
          return gl;
        };
        // A rejected shader can leave getError() at NO_ERROR. Observe actual
        // compile/link results before the app's first scene is drawn.
        for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
          const prototype = window[name]?.prototype;
          if (!prototype) continue;
          for (const [method, status, parameter, log] of [
            ['compileShader', 'COMPILE_STATUS', 'getShaderParameter', 'getShaderInfoLog'],
            ['linkProgram', 'LINK_STATUS', 'getProgramParameter', 'getProgramInfoLog'],
          ]) {
            const original = prototype[method];
            prototype[method] = function(object) {
              const result = original.call(this, object);
              if (!this[parameter](object, this[status])) window.__smokeShaders.push({method, log: this[log](object)});
              return result;
            };
          }
        }
      }, scenario);
      const p = await context.newPage(), consoleErrors = [];
      p.on('pageerror', error => consoleErrors.push(error.message));
      p.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
      await p.goto(options.baseURL, {waitUntil: 'domcontentloaded', timeout: 60000});
      await p.waitForFunction(() => !!window.aeronaut, null, {polling: 100, timeout: 90000});
      const frame = await p.evaluate(async ({baseURL, scenario}) => {
        const {assertRenderFrame} = await import(`${baseURL}/scripts/render-smoke-assertions.js`);
        aeronaut.setPaused(true);
        window.__smokeSample = (advance = true) => {
          if (advance) window.__smokeNow += 1000 / 60;
          const callbacks = window.__smokeFrames.splice(0);
          if (!callbacks.length) throw new Error('App did not schedule a rendering frame');
          callbacks.forEach(callback => callback(window.__smokeNow));
          const gl = window.__smokeGL;
          if (!gl) throw new Error('App did not create a WebGL context');
          const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
          const pixels = new Uint8Array(width * height * 4);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          let distinctRGB = false, opaquePixels = 0, hash = 2166136261;
          for (let i = 0; i < pixels.length; i += 4) {
            distinctRGB ||= pixels[i] !== pixels[0] || pixels[i + 1] !== pixels[1] || pixels[i + 2] !== pixels[2];
            opaquePixels += pixels[i + 3] === 255;
            for (let j = 0; j < 4; j++) hash = Math.imul(hash ^ pixels[i + j], 16777619) >>> 0;
          }
          const debug = gl.getExtension('WEBGL_debug_renderer_info');
          const frame = {
            state: aeronaut.getState(), engine: aeronaut.getEngine(),
            render: aeronaut.getRendererInfo(), resources: aeronaut.getPaintResources(),
            contextLost: gl.isContextLost(), glError: gl.getError(), shaderErrors: window.__smokeShaders,
            gpu: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
            readback: {width, height, bytes: pixels.length, distinctRGB, opaquePixels, hash},
            consoleErrors: [],
          };
          // Console events are checked again outside the page after readback.
          return frame;
        };
        const frame = window.__smokeSample();
        assertRenderFrame(frame, scenario);
        return frame;
      }, {baseURL: options.baseURL, scenario});
      frame.consoleErrors = consoleErrors;
      // Flush browser events before accepting a sample, including late errors.
      await p.evaluate(() => 0);
      if (consoleErrors.length) throw new Error(`Browser errors: ${consoleErrors.join('; ')}`);
      if (options.screenshots) {
        frame.screenshot = `/tmp/forge-browser/render-smoke-${index}-${scenario.quality}-${scenario.view}.png`;
        await p.screenshot({path: frame.screenshot, fullPage: false});
      }
      results.push({scenario, ...frame});
      if (contextCycles) {
        const result = results.at(-1);
        result.recovery = [];
        for (let cycle = 0; cycle < contextCycles; cycle++) {
          await p.evaluate(async () => {
            const gl = window.__smokeGL, canvas = gl.canvas;
            const extension = gl.getExtension('WEBGL_lose_context');
            if (!extension) throw new Error('WEBGL_lose_context unavailable; recovery not measured');
            window.__smokeRestore = extension;
            await new Promise((resolve, reject) => {
              const timeout = setTimeout(() => reject(new Error('Context loss event timed out')), 10000);
              canvas.addEventListener('webglcontextlost', () => {clearTimeout(timeout); resolve();}, {once: true});
              extension.loseContext();
            });
          });
          await p.evaluate(async () => {
            await new Promise((resolve, reject) => {
              const timeout = setTimeout(() => reject(new Error('Context restoration event timed out')), 10000);
              window.__smokeGL.canvas.addEventListener('webglcontextrestored', () => {clearTimeout(timeout); resolve();}, {once: true});
              window.__smokeRestore.restoreContext();
            });
          });
          const recovered = await p.evaluate(() => window.__smokeSample(false));
          recovered.consoleErrors = [...consoleErrors];
          result.recovery.push(recovered);
          if (options.screenshots) {
            recovered.screenshot = `/tmp/forge-browser/render-recovery-${index}-${cycle}-${scenario.quality}-${scenario.view}.png`;
            await p.screenshot({path: recovered.screenshot, fullPage: false});
          }
          const idle = await p.evaluate(() => window.__smokeSample(false));
          recovered.idle = {frame: idle.render.frame, hash: idle.readback.hash};
          await p.evaluate(async ({before, after, first, expected}) => {
            const {assertRenderFrame, assertRenderRecovery} = await import('/scripts/render-smoke-assertions.js');
            assertRenderFrame(after, expected);
            assertRenderRecovery(before, after, first);
          }, {before: frame, after: recovered, first: result.recovery[0], expected: scenario});
        }
        if (resumeFrames) {
          const resumed = await p.evaluate(count => {
            aeronaut.setPaused(false);
            let frame;
            for (let i = 0; i < count; i++) frame = window.__smokeSample();
            return frame;
          }, resumeFrames);
          await p.evaluate(() => 0);
          resumed.consoleErrors = [...consoleErrors];
          result.resumed = resumed;
          if (resumed.state.paused || resumed.state.flightTime <= 0 || resumed.contextLost || resumed.glError || resumed.shaderErrors.length || consoleErrors.length || !resumed.readback.distinctRGB || !resumed.readback.opaquePixels || !resumed.render.calls) throw new Error('Live rendering/flight did not resume after recovery');
        }
      }
    } catch (error) {
      throw new Error(`${JSON.stringify(scenario)}: ${error.message}`);
    } finally {
      await context.close();
    }
  }
  page.__renderSmokeComplete = true;
  return {results, scope: 'Real app initialization, shader compile/link, paused app frame and synchronous RGBA readback. No FPS, frame-budget, visual-quality or hardware-performance claim.'};
}
