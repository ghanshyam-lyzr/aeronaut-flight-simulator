import test from 'node:test';
import assert from 'node:assert/strict';
import {assertRenderFrame, assertRenderRecovery} from '../scripts/render-smoke-assertions.js';

const expected = {quality: 'high', weather: 'clear', view: 'cockpit', aircraft: 'jet'};
function validFrame() {
  return {state: {...expected, paused: true, flightTime: 0}, engine: {backend: 'webassembly'},
    contextLost: false, glError: 0, shaderErrors: [], consoleErrors: [],
    render: {calls: 12, triangles: 2400}, resources: {programs: 4}, gpu: 'fixture',
    readback: {width: 2, height: 2, bytes: 16, distinctRGB: true, opaquePixels: 4}};
}
test('accepts a rendered paused scene', () => {
  const frame = validFrame();
  assert.equal(assertRenderFrame(frame, expected), frame);
});
test('rejects a shader failure even when WebGL reports NO_ERROR', () => {
  const frame = validFrame();
  frame.shaderErrors.push({method: 'linkProgram', log: 'fragment shader failed'});
  assert.throws(() => assertRenderFrame(frame, expected), /shader compilation\/link failure/);
});
test('rejects a uniform opaque clear buffer', () => {
  const frame = validFrame(); frame.readback.distinctRGB = false;
  assert.throws(() => assertRenderFrame(frame, expected), /uniform RGB/);
});
test('rejects missing scene submission despite nonuniform pixels', () => {
  const frame = validFrame(); frame.render.triangles = 0;
  assert.throws(() => assertRenderFrame(frame, expected), /no scene triangles/);
});
test('rejects lost contexts and GL errors', () => {
  for (const change of [{contextLost: true}, {glError: 1282}]) {
    assert.throws(() => assertRenderFrame({...validFrame(), ...change}, expected), /WebGL/);
  }
});
test('rejects ignored quality or camera settings', () => {
  for (const key of Object.keys(expected)) {
    const frame = validFrame(); frame.state[key] = 'wrong';
    assert.throws(() => assertRenderFrame(frame, expected), new RegExp(`unexpected ${key}`));
  }
});
test('rejects partial and transparent readbacks', () => {
  for (const change of [{bytes: 12}, {width: 0}, {opaquePixels: 0}]) {
    const frame = validFrame(); Object.assign(frame.readback, change);
    assert.throws(() => assertRenderFrame(frame, expected), /readback|transparent/);
  }
});
test('rejects browser errors and missing compiled programs', () => {
  const frame = validFrame(); frame.consoleErrors.push('uncaught exception');
  assert.throws(() => assertRenderFrame(frame, expected), /browser console\/page error/);
  frame.consoleErrors = []; frame.resources.programs = 0;
  assert.throws(() => assertRenderFrame(frame, expected), /no compiled renderer programs/);
});
test('rejects an unpaused or advanced flight and silent backend fallback', () => {
  for (const change of [{paused: false}, {flightTime: 1}]) {
    const frame = validFrame(); Object.assign(frame.state, change);
    assert.throws(() => assertRenderFrame(frame, expected), /flight must remain paused/);
  }
  const frame = validFrame(); frame.engine.backend = 'javascript';
  assert.throws(() => assertRenderFrame(frame, expected), /WebAssembly/);
});

function recoveredFrame() {
  const frame = validFrame();
  frame.resources.geometries = 10; frame.resources.textures = 4;
  frame.render.frame = 33; frame.readback.hash = 42;
  frame.idle = {frame: 33, hash: 42};
  return frame;
}
test('accepts recovery with fewer startup-only geometries and a stable idle frame', () => {
  const before = recoveredFrame(), after = recoveredFrame();
  before.resources.geometries = 14;
  assert.equal(assertRenderRecovery(before, after), after);
});
test('rejects missing reflection textures or shader programs despite a drawn scene', () => {
  for (const key of ['textures', 'programs']) {
    const after = recoveredFrame(); after.resources[key]--;
    assert.throws(() => assertRenderRecovery(recoveredFrame(), after), new RegExp(key));
  }
});
test('rejects flight changes and missing geometry after recovery', () => {
  const after = recoveredFrame(); after.state.flightTime = 1;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /flight state/);
  const missing = recoveredFrame(); missing.render.triangles--;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), missing), /triangles/);
});
test('rejects recovery resource growth and drift across repeated cycles', () => {
  const after = recoveredFrame(); after.resources.geometries++;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /grew/);
  after.resources.geometries -= 2;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), after, recoveredFrame()), /Repeated recovery/);
});
test('rejects continual redraw or framebuffer changes while paused after recovery', () => {
  const after = recoveredFrame(); after.idle.frame++;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /kept redrawing/);
  after.idle.frame--; after.idle.hash++;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /framebuffer changed/);
});
