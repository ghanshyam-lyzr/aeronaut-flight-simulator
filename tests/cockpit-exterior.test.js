import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion } from 'three';
import { createCockpit, DIAL_DECK_TYPES, GLASS_DECK_TYPES, ROTORCRAFT_DECK_TYPES } from '../src/aircraft.js';
import { nearestPoint, wingGeometry, PROP, ROTOR, SURFACES, PROP_TYPES } from '../src/cockpit-exterior.js';
import { disposeObject } from '../src/helicopter.js';

const named = (root, name) => { const out = []; root.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const flight = (over = {}) => ({ throttle: 0.5, flaps: 0, rotorSpeed: 0, position: { x: 0, y: 500, z: 0 }, quaternion: new Quaternion(), flightTime: 0, ...over });

test('every modelled deck but the jets shows its own aircraft from the seat, beside the deck and clear of the near plane', () => {
  for (const id of [...DIAL_DECK_TYPES, ...ROTORCRAFT_DECK_TYPES, 'fighter', 'interceptor', 'ultralight', 'gyro', 'airship']) {
    const deck = createCockpit(id), exterior = deck.userData.exterior;
    assert.ok(exterior?.group, `${id} has an exterior`); assert.equal(exterior.group.name, 'own aircraft');
    assert.ok(!deck.children.includes(exterior.group), `${id}: the exterior rides beside the deck, not inside it`);
    deck.userData.update(flight(), { roll: 0 }, {});
    assert.ok(nearestPoint(exterior.group) > 1.05, `${id}: nothing of the aircraft comes within the near plane (${nearestPoint(exterior.group).toFixed(2)} m)`);
    disposeObject(deck); disposeObject(exterior.group);
  }
  for (const id of GLASS_DECK_TYPES) { const deck = createCockpit(id), exterior = deck.userData.exterior; assert.ok(exterior && exterior.props.length === 0 && exterior.rotors.length === 0 && named(exterior.group, 'wing').length === 0 && named(exterior.group, 'nose').length === 0, `${id}: the airliners see nothing of themselves from the flight deck`); disposeObject(deck); }
});

test('the piston types have a cowling and a propeller that spins up with the throttle and blurs into a disc; gliders and jets do not', () => {
  for (const id of DIAL_DECK_TYPES) {
    const deck = createCockpit(id), exterior = deck.userData.exterior;
    assert.ok(named(exterior.group, 'cowling').length >= 1, `${id} has a cowling`);
    if (!PROP_TYPES.includes(id)) { assert.equal(exterior.props.length, 0, `${id} has no propeller`); disposeObject(deck); continue; }
    assert.equal(exterior.props.length, id === 'twin' ? 2 : 1, `${id}: propellers`);
    const prop = exterior.props[0], state = flight({ throttle: 0 });
    deck.userData.update(state, {}, {}); const idleAngle = prop.hub.rotation.z;
    for (let i = 1; i <= 120; i++) { state.flightTime = i / 60; deck.userData.update(state, {}, {}); }
    assert.ok(Math.abs(prop.spin - PROP.idle) < 1e-6, `${id}: two seconds at idle and the prop turns at idle speed`);
    assert.ok(prop.hub.rotation.z > idleAngle, 'the hub has turned'); assert.ok(prop.disc.material.opacity < 0.1, 'at idle the blades read as blades');
    state.throttle = 1; for (let i = 121; i <= 300; i++) { state.flightTime = i / 60; deck.userData.update(state, {}, {}); }
    assert.ok(Math.abs(prop.spin - PROP.full) < 1e-6, `${id}: at full power the prop is at full spin`);
    assert.ok(prop.disc.material.opacity > PROP.blur * 0.9, 'at full power the blades blur into a disc');
    disposeObject(deck);
  }
});

test('the wing surfaces follow the controls: ailerons with roll, flaps with the flap setting', () => {
  const deck = createCockpit('trainer'), exterior = deck.userData.exterior;
  assert.equal(exterior.ailerons.length, 2); assert.equal(exterior.flaps.length, 2);
  deck.userData.update(flight(), { roll: 1 }, {});
  const right = exterior.ailerons.find(a => a.side > 0), left = exterior.ailerons.find(a => a.side < 0);
  assert.ok(Math.abs(right.pivot.rotation.x + SURFACES.aileron) < 1e-9, 'rolling right the right aileron goes up');
  assert.ok(Math.abs(left.pivot.rotation.x - SURFACES.aileron) < 1e-9, 'and the left one goes down');
  for (const f of exterior.flaps) assert.equal(f.pivot.rotation.x, 0, 'flaps up');
  deck.userData.update(flight({ flaps: 2 }), { roll: 0 }, {});
  for (const f of exterior.flaps) assert.ok(Math.abs(f.pivot.rotation.x - 2 * SURFACES.flapStep) < 1e-9, 'full flap drops the flaps two steps');
  for (const a of exterior.ailerons) assert.equal(a.pivot.rotation.x + 0, 0);
  const wings = named(exterior.group, 'wing'); assert.equal(wings.length, 2);
  assert.ok(wings.every(w => Math.abs(w.position.y - 1.66) < 1e-9), 'the trainer wing is on the roof');
  disposeObject(deck);
});

test('the rotorcraft carry a rotor disc overhead that blurs with rotor speed and skids below the chin windows', () => {
  for (const id of ROTORCRAFT_DECK_TYPES) {
    const deck = createCockpit(id), exterior = deck.userData.exterior, [rotor] = exterior.rotors;
    assert.ok(rotor, `${id} has a rotor`); assert.ok(rotor.group.position.y > 2, 'overhead'); assert.equal(named(exterior.group, 'skid').length, 2);
    deck.userData.update(flight({ rotorSpeed: 0 }), {}, {}); assert.equal(rotor.disc.material.opacity, 0, 'stopped, the blades stand still and the disc is clear');
    const state = flight({ rotorSpeed: 1 }); const before = rotor.hub.rotation.y; deck.userData.update(state, {}, {}); state.flightTime = 0.1; deck.userData.update(state, {}, {});
    assert.ok(rotor.hub.rotation.y !== before, 'turning'); assert.ok(Math.abs(rotor.spin - ROTOR.spin) < 1e-9); assert.ok(rotor.disc.material.opacity > ROTOR.blur * 0.9, 'at speed the blades blur into the disc');
    disposeObject(deck);
  }
});

test('the fighter looks down a long nose, the trike and gyro fly under their wing or rotor, the airship under its hull', () => {
  const fighter = createCockpit('fighter').userData.exterior;
  const nose = named(fighter.group, 'nose')[0]; assert.ok(nose && nose.position.z < -3, 'the nose runs ahead'); assert.equal(named(fighter.group, 'wing').length, 2);
  const trike = createCockpit('ultralight').userData.exterior; assert.equal(named(trike.group, 'wing').length, 2); assert.ok(named(trike.group, 'wing')[0].position.y > 2, 'the wing is overhead'); assert.equal(trike.props.length, 1);
  const gyro = createCockpit('gyro').userData.exterior; assert.equal(gyro.rotors.length, 1); assert.equal(gyro.props.length, 1);
  const airship = createCockpit('airship').userData.exterior; const hull = named(airship.group, 'envelope')[0]; assert.ok(hull && hull.position.y > 10, 'the envelope hangs overhead');
});

test('a wing is an airfoil tapered to the tip', () => {
  const g = wingGeometry(4, 1.5, 0.2, 0.5), pos = g.attributes.position;
  let rootX = 0, tipX = 0, rootY = 0, tipY = 0;
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i), x = Math.abs(pos.getX(i)), y = Math.abs(pos.getY(i)); if (z < 1e-6) { rootX = Math.max(rootX, x); rootY = Math.max(rootY, y); } if (z > 4 - 1e-6) { tipX = Math.max(tipX, x); tipY = Math.max(tipY, y); } }
  assert.ok(Math.abs(rootX - 0.75) < 1e-6, 'root chord'); assert.ok(Math.abs(tipX - 0.375) < 1e-6, 'tip chord is tapered'); assert.ok(tipY < rootY, 'thinner at the tip');
});
