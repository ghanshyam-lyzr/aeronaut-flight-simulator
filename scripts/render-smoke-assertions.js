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
