import test from 'node:test';
import assert from 'node:assert/strict';
import {assertRenderFrame} from '../scripts/render-smoke-assertions.js';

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
