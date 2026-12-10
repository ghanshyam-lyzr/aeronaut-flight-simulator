import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, ShaderLib, Vector3 } from 'three';
import { createAircraft } from '../src/aircraft.js';
import { BREAKUP, SCORCH, breakupLevel, createAirframeBreakup, cutAirframe, cutDistance, impactSeverity, pieceOf, wreckMaterial } from '../src/airframe-breakup.js';

const triangles = root => { let n = 0; root.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return n; };
const seeded = () => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
// A flight that has been cruising north-west at 70 m/s, then hits the ground at `touchdown`.
function crash(fx, model, touchdown, ground = 40) {
  const state = { crashed: false, position: new Vector3(0, ground + 3, 0) };
  for (let i = 0; i < 10; i++) { state.position.add(new Vector3(-35 / 30, -6 / 30, -60 / 30)); fx.update(1 / 30, state, model); }
  Object.assign(state, { crashed: true, touchdown });
  model.group.position.copy(state.position);
  fx.update(1 / 30, state, model);
  return state;
}

test('how hard it hit decides how far it comes apart', () => {
  assert.equal(breakupLevel(impactSeverity({ speed: 12, sink: 2 })), 0, 'a firm arrival stays whole');
  assert.equal(breakupLevel(impactSeverity({ speed: 38, sink: 3 })), 1, 'a crash tears off wings and tail');
  assert.equal(breakupLevel(impactSeverity({ speed: 70, sink: 9 })), 2, 'a high-speed impact splits the fuselage');
});

test('the cut: nose, cabin, each wing and the tail, from the fuselage profile', () => {
  const frame = { z0: -20, z1: 20, width: () => 2 };
  assert.equal(pieceOf(new Vector3(0, 0, -15), frame), 0);
  assert.equal(pieceOf(new Vector3(1.5, -1, 0), frame), 1);
  assert.equal(pieceOf(new Vector3(-9, 0, 2), frame), 2);
  assert.equal(pieceOf(new Vector3(9, 0, 2), frame), 3);
  assert.equal(pieceOf(new Vector3(6, 3, 17), frame), 4, 'stabilisers go with the tail');
});

for (const id of ['airliner', 'twin', 'jet', 'fighter', 'helicopter']) test(`${id}: the wreck keeps every visible triangle and the model's own materials`, () => {
  const model = createAircraft(id), pieces = cutAirframe(model, 2);
  const names = pieces.map(p => p.name);
  assert.ok(names.includes('left wing') && names.includes('right wing') && names.includes('tail'), names.join(', '));
  const materials = new Set(); model.group.traverse(o => { if (o.isMesh) materials.add(o.material); });
  let cut = 0;
  for (const p of pieces) p.group.traverse(o => { if (o.isMesh) { cut += o.geometry.attributes.position.count / 3; assert.ok(materials.has(o.material)); } });
  assert.ok(cut > triangles(model.group) * 0.6, `${cut} of ${triangles(model.group)} triangles`);
  const at = name => pieces.find(p => p.name === name).group.position;
  assert.ok(at('left wing').x < -1 && at('right wing').x > 1, 'wings either side');
  assert.ok(at('tail').z > at('right wing').z, 'tail aft');
  model.dispose?.();
});

test('a crash breaks the airliner: pieces fly on, tumble, and come to rest on the ground; a new flight rebuilds it', () => {
  const scene = new Scene(), fx = createAirframeBreakup(scene, () => 40, seeded()), model = createAircraft('airliner');
  scene.add(model.group);
  const state = crash(fx, model, { speed: 72, sink: 8 });
  assert.equal(fx.level, 2); assert.equal(fx.pieces.length, 5); assert.equal(model.group.visible, false, 'the intact model is hidden');
  const start = fx.pieces.map(p => p.group.position.clone());
  for (let i = 0; i < 30 * 20; i++) fx.update(1 / 30, state, model);
  for (const [i, p] of fx.pieces.entries()) {
    assert.ok(p.resting, `${p.name} at rest`);
    assert.ok(p.group.position.y >= 40 && p.group.position.y < 40 + Math.max(p.size.x, p.size.y, p.size.z), `${p.name} on the ground`);
    assert.ok(p.group.position.distanceTo(start[i]) > 2, `${p.name} moved`);
  }
  const [left, right] = ['left wing', 'right wing'].map(n => fx.pieces.find(p => p.name === n).group.position);
  assert.ok(left.distanceTo(right) > 20, 'the wings end up apart');
  // Carried on along the flight path (north-west, -x -z).
  const fuselage = fx.pieces.find(p => p.name === 'cabin').group.position;
  assert.ok(fuselage.z < state.position.z - 5, 'the fuselage ploughs on');
  fx.update(1 / 30, { crashed: false, position: new Vector3() }, model);
  assert.equal(fx.pieces.length, 0); assert.equal(model.group.visible, true);
  assert.equal(scene.children.filter(o => o.name.startsWith('wreck')).length, 0);
});

test('a crash at moderate speed tears off wings and tail but leaves one fuselage; a firm arrival stays whole', () => {
  const scene = new Scene(), fx = createAirframeBreakup(scene, () => 0, seeded()), model = createAircraft('twin');
  crash(fx, model, { speed: 36, sink: 3 }, 0);
  assert.equal(fx.level, 1);
  assert.deepEqual(fx.pieces.map(p => p.name).sort(), ['fuselage', 'left wing', 'right wing', 'tail']);
  const gentle = createAirframeBreakup(new Scene(), () => 0), other = createAircraft('twin');
  crash(gentle, other, { speed: 10, sink: 1 }, 0);
  assert.equal(gentle.pieces.length, 0); assert.equal(other.group.visible, true);
});

test('on a lake the wreck floats and slowly settles', () => {
  const fx = createAirframeBreakup(new Scene(), () => 2, seeded()), model = createAircraft('regional');
  const state = crash(fx, model, { speed: 60, sink: 6 }, BREAKUP.water);
  for (let i = 0; i < 30 * 15; i++) fx.update(1 / 30, state, model);
  for (const p of fx.pieces) {
    assert.ok(p.resting, p.name);
    assert.ok(Math.abs(p.group.position.y - BREAKUP.water) < Math.max(p.size.x, p.size.y, p.size.z), `${p.name} at the surface`);
  }
});

test('the tear: every piece knows how far each point lies from where it was torn off', () => {
  const frame = { z0: -20, z1: 20, width: () => 2 };
  assert.equal(cutDistance(new Vector3(0, 0, 10.4), 4, frame), 0, 'tail at its tear');
  assert.ok(Math.abs(cutDistance(new Vector3(0, 0, 18), 4, frame) - 7.6) < 1e-9, 'tail tip 7.6 m aft of it');
  assert.ok(Math.abs(cutDistance(new Vector3(-12, 0, 0), 2, frame) - 9.35) < 1e-9, 'wingtip 9.35 m outboard of the root tear');
  assert.equal(cutDistance(new Vector3(0, 0, -6.8), 1, frame), 0, 'cabin at the nose tear');
  assert.ok(Math.abs(cutDistance(new Vector3(0, 0, -6.8), 1, frame, 1) - 2.65) < 1e-9, 'a fuselage in one piece has no nose tear, only the wing roots');
  const pieces = cutAirframe(createAircraft('airliner'), 2);
  for (const p of pieces) p.group.traverse(o => {
    if (!o.isMesh) return;
    const wreck = o.geometry.attributes.wreck;
    assert.equal(wreck.count, o.geometry.attributes.position.count, p.name);
  });
  const near = pieces.map(p => { let min = Infinity; p.group.traverse(o => { if (o.isMesh) for (const d of o.geometry.attributes.wreck.array) min = Math.min(min, d); }); return min; });
  assert.ok(near.every(d => d < 0.5), `every piece reaches its tear: ${near.map(d => d.toFixed(2))}`);
});

test('the wreck burns: scorched copies of the model\'s materials, charring and glowing while the fire lasts, gone on a new flight', () => {
  const scene = new Scene(), fx = createAirframeBreakup(scene, () => 40, seeded()), model = createAircraft('twin');
  const own = new Set(); model.group.traverse(o => { if (o.isMesh) own.add(o.material); });
  const state = crash(fx, model, { speed: 70, sink: 8 });
  const used = new Set(); for (const p of fx.pieces) p.group.traverse(o => { if (o.isMesh) used.add(o.material); });
  for (const m of used) { assert.ok(!own.has(m), 'a copy, never the flying model\'s material'); assert.ok(own.has(m.userData.wreckOf)); }
  assert.deepEqual([fx.scorch.x, fx.scorch.y, fx.scorch.z], [1 / 30, 1, 1].map((v, i) => i ? v : fx.scorch.x));
  for (let i = 0; i < 30 * SCORCH.burn; i++) fx.update(1 / 30, state, model);
  assert.ok(fx.scorch.x > SCORCH.burn - 0.1 && fx.scorch.y < 0.01, 'the embers die with the fire');
  const disposed = []; for (const m of used) m.addEventListener('dispose', () => disposed.push(m));
  fx.update(1 / 30, { crashed: false, position: new Vector3() }, model);
  assert.equal(disposed.length, used.size);
});

test('the scorch shader: char along the tear and embers on lit materials, the livery still painted first', () => {
  const model = createAircraft('regional'), [paint] = model.paint.materials.body, uniforms = { wreckState: { value: null } };
  const scorched = wreckMaterial(paint, uniforms);
  assert.equal(scorched.userData.wreckOf, paint); assert.match(scorched.customProgramCacheKey(), /^wreck\|livery\|/);
  const shader = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  scorched.onBeforeCompile(shader, null);
  assert.ok(shader.uniforms.wreckState && shader.uniforms.liveryColors, 'both the livery and the scorch uniforms');
  const f = shader.fragmentShader;
  assert.ok(f.indexOf('liveryPaint(diffuseColor.rgb)') < f.indexOf('float charred = wreckChar()'), 'charred over the livery');
  assert.match(f, /totalEmissiveRadiance \+= .*wreckEmber/);
  assert.match(shader.vertexShader, /vWreck = wreck; vWreckPos = position;/);
  const basic = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
  wreckMaterial(model.materials.glass ?? paint, uniforms).onBeforeCompile(basic, null);
  assert.match(basic.fragmentShader, /float charred = wreckChar\(\)/);
  assert.doesNotMatch(basic.fragmentShader, /\bhalf\b/);
});
