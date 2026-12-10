import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createAircraft } from '../src/aircraft.js';
import { FLEET } from '../src/fleet.js';
import { CANOPY_OPACITY, CREWED, CREW_EYE, CREW_SINK } from '../src/aircraft-crew.js';
import { cutAirframe } from '../src/airframe-breakup.js';
import { bakedAircraft } from '../src/parked-aircraft.js';

for (const id of CREWED) test(`${FLEET[id].name}: a crew sits under a see-through canopy, inside the airframe`, () => {
  const model = createAircraft(id), crew = model.crew;
  assert.ok(crew?.isMesh && crew.name === 'crew', 'one crew mesh');
  assert.ok(crew.material.vertexColors && crew.geometry.attributes.color, 'coloured in one draw');
  if (model.materials.glass) { assert.equal(model.materials.glass.transparent, true); assert.equal(model.materials.glass.opacity, CANOPY_OPACITY); }
  // The figure's head sits at the eye point (just below it), in the model's frame.
  model.group.updateMatrixWorld(true);
  const box = new Box3().setFromObject(crew), eye = new Vector3(...(CREW_EYE[id] ?? FLEET[id].cockpitOffset ?? [0, 1.05, -1.8])).applyMatrix4(model.group.matrixWorld);
  assert.ok(box.containsPoint(eye.clone().setY(eye.y - CREW_SINK)), 'the eye point is inside the crew');
  const airframe = new Box3(); model.group.traverse(o => { if (o.isMesh && o !== crew) airframe.expandByObject(o); });
  assert.ok(airframe.containsBox(box), 'nothing sticks out of the aircraft');
  model.dispose?.();
});

test('side-by-side cockpits carry two; the rest one; cabin aircraft carry none (their windows sit on the hull)', () => {
  const count = id => { const m = createAircraft(id); let heads = 0; const p = m.crew?.geometry.attributes.position; return p ? p.count : 0; };
  assert.ok(count('pushpull') > count('racer') * 1.6, "two at the Cervin's side-by-side seats");
  for (const id of ['airliner', 'widebody', 'twin', 'trainer', 'helicopter', 'jet']) assert.equal(createAircraft(id).crew, undefined, id);
});

test("the crew stays out of the cockpit view's way, out of wrecks and out of parked aircraft", () => {
  const model = createAircraft('aerobatic');
  assert.equal(model.crew.userData.noWreck, true);
  for (const piece of cutAirframe(model, 2)) piece.group.traverse(o => { if (o.isMesh) assert.notEqual(o.material, model.crew.material); });
  const parts = bakedAircraft('crew-test-aerobatic', () => createAircraft('aerobatic'));
  assert.ok(parts.every(p => !p.material.vertexColors || !p.geometry.attributes.color), 'parked aircraft stand empty');
});
