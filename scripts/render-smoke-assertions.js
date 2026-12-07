// Shared by the real browser probe and Node's negative regression fixtures.
// This is a correctness check, not an image-quality or frame-time budget.
export function assertRenderFrame(frame, expected) {
  const failures = [];
  const check = (condition, message) => { if (!condition) failures.push(message); };
  const positive = value => Number.isSafeInteger(value) && value > 0;
  for (const key of ['quality', 'weather', 'view', 'aircraft']) {
    check(frame.state?.[key] === expected[key], `unexpected ${key}`);
  }
  check(frame.state?.paused === true && frame.state?.flightTime === 0, 'flight must remain paused at its initial state');
  check(frame.engine?.backend === 'webassembly', 'normal WebAssembly flight backend unavailable');
  check(frame.contextLost === false, 'WebGL context lost');
  check(frame.glError === 0, `WebGL error: ${frame.glError}`);
  check(Array.isArray(frame.shaderErrors) && frame.shaderErrors.length === 0, 'shader compilation/link failure');
  check(Array.isArray(frame.consoleErrors) && frame.consoleErrors.length === 0, 'browser console/page error');
  check(positive(frame.render?.calls) && positive(frame.render?.triangles), 'no scene triangles submitted');
  check(positive(frame.resources?.programs), 'no compiled renderer programs');
  const {width, height, bytes, distinctRGB, opaquePixels} = frame.readback ?? {};
  check(positive(width) && positive(height) && bytes === width * height * 4, 'incomplete RGBA readback');
  check(distinctRGB === true, 'blank or uniform RGB frame');
  check(positive(opaquePixels), 'transparent frame');
  check(typeof frame.gpu === 'string' && frame.gpu.length > 0, 'renderer identity missing');
  if (failures.length) throw new Error(`Rendering smoke failed: ${failures.join('; ')}`);
  return frame;
}

export function assertRenderRecovery(before, after, first = after) {
  const positive = value => Number.isSafeInteger(value) && value > 0;
  const hash = value => Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
  // Missing metrics must fail before comparisons: undefined === undefined and
  // range comparisons against undefined can otherwise accept incomplete proof.
  for (const [label, frame] of [['before', before], ['after', after], ['first', first]]) {
    for (const key of ['geometries', 'textures', 'programs']) {
      if (!positive(frame.resources?.[key])) throw new Error(`Context recovery ${label} has invalid ${key} count`);
    }
    if (!positive(frame.render?.frame)) throw new Error(`Context recovery ${label} has invalid render frame counter`);
    if (!hash(frame.readback?.hash)) throw new Error(`Context recovery ${label} has invalid framebuffer hash`);
    for (const key of ['width', 'height']) {
      if (!positive(frame.readback?.[key])) throw new Error(`Context recovery ${label} has invalid framebuffer ${key}`);
    }
  }
  if (!positive(after.idle?.frame)) throw new Error('Context recovery has invalid idle frame counter');
  if (!hash(after.idle?.hash)) throw new Error('Context recovery has invalid idle framebuffer hash');
  for (const key of ['width', 'height']) {
    if (after.readback[key] !== before.readback[key] || first.readback[key] !== before.readback[key]) throw new Error(`Context recovery changed framebuffer ${key}`);
  }
  if (JSON.stringify(before.state) !== JSON.stringify(after.state)) throw new Error('Context recovery changed paused flight state');
  for (const key of ['calls', 'triangles']) {
    if (before.render[key] !== after.render[key]) throw new Error(`Context recovery changed scene ${key}`);
  }
  // Startup can upload geometry absent from the final paused view. Textures and
  // programs must survive in full: losing the sky reflection still draws a scene.
  if (after.resources.geometries > before.resources.geometries) throw new Error('Context recovery grew geometries');
  for (const key of ['textures', 'programs']) {
    if (after.resources[key] !== before.resources[key]) throw new Error(`Context recovery changed ${key} count`);
  }
  for (const key of ['geometries', 'textures', 'programs']) {
    if (after.resources[key] !== first.resources[key]) throw new Error(`Repeated recovery changed ${key} count`);
  }
  if (after.idle.frame !== after.render.frame) throw new Error('Idle paused scene kept redrawing after restoration');
  if (after.idle.hash !== after.readback.hash) throw new Error('Idle restored framebuffer changed');
  return after;
}
