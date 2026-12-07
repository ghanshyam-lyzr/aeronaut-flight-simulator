import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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

test('rejects missing recovered geometry counts instead of accepting unknown resources', () => {
  const after = recoveredFrame(); delete after.resources.geometries;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /invalid geometries count/);
});
test('rejects absent or invalid resource counts in recovery reference frames', () => {
  for (const key of ['geometries', 'textures', 'programs']) {
    for (const value of [undefined, 0, -1, 1.5, NaN, Infinity, '4']) {
      const before = recoveredFrame(), after = recoveredFrame();
      before.resources[key] = after.resources[key] = value;
      assert.throws(() => assertRenderRecovery(before, after), /invalid .* count/);
    }
  }
  const first = recoveredFrame(); delete first.resources.geometries;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), recoveredFrame(), first), /first.*invalid geometries count/);
});
test('rejects missing paused counters and hashes rather than comparing undefined values', () => {
  const counter = recoveredFrame(); delete counter.render.frame; delete counter.idle.frame;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), counter), /invalid.*frame counter/);
  const hash = recoveredFrame(); delete hash.readback.hash; delete hash.idle.hash;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), hash), /invalid.*hash/);
  for (const value of [0, -1, 1.5, NaN, Infinity, '33']) {
    const after = recoveredFrame(); after.render.frame = after.idle.frame = value;
    assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /invalid.*frame counter/);
  }
  for (const value of [undefined, -1, 1.5, NaN, Infinity, 2 ** 32, '42']) {
    const after = recoveredFrame(); after.readback.hash = after.idle.hash = value;
    assert.throws(() => assertRenderRecovery(recoveredFrame(), after), /invalid.*hash/);
  }
  const idle = recoveredFrame(); delete idle.idle;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), idle), /invalid idle frame counter/);
  const idleHash = recoveredFrame(); delete idleHash.idle.hash;
  assert.throws(() => assertRenderRecovery(recoveredFrame(), idleHash), /invalid idle framebuffer hash/);
});
test('accepts a valid zero-valued framebuffer hash', () => {
  const after = recoveredFrame(); after.readback.hash = after.idle.hash = 0;
  assert.equal(assertRenderRecovery(recoveredFrame(), after), after);
});
test('rejects resized or missing framebuffer dimensions across context recovery', () => {
  for (const key of ['width', 'height']) {
    const resized = recoveredFrame(); resized.readback[key] *= 2; resized.readback.bytes *= 2;
    assert.throws(() => assertRenderRecovery(recoveredFrame(), resized), new RegExp(`framebuffer ${key}`));
    const before = recoveredFrame(), after = recoveredFrame();
    delete before.readback[key]; delete after.readback[key];
    assert.throws(() => assertRenderRecovery(before, after), new RegExp(`invalid framebuffer ${key}`));
  }
});
test('accepts retained low and high browser recovery metrics across repeated cycles', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/context-recovery-metrics.json', import.meta.url), 'utf8'));
  assert.equal(fixture.cases.length, 2);
  for (const row of fixture.cases) {
    assert.equal(row.recovery.length, 2);
    for (const after of row.recovery) {
      assert.equal(assertRenderRecovery(row.before, after, row.recovery[0]), after);
    }
  }
});
