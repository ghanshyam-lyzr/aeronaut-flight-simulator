import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Box3 } from 'three';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL, VILLAGES, inWorld } from '../src/regions.js';
import { AIRPORTS, airportById, runwayDirection, inProtectedArea, localCoordinates } from '../src/airports.js';
import { VORS, NDBS, ILS_APPROACHES, ILS, NM, NAVAIDS, airwayLegs, bearing, courseText, receive, navaidByFrequency, minimumAltitude } from '../src/navaids.js';
import { buildNavaids } from '../src/navaid-scenery.js';
import { onLandmark } from '../src/landmarks.js';

test('every station has its own ident and frequency, in the band its kind uses', () => {
  assert.equal(new Set(NAVAIDS.map(n => n.ident)).size, NAVAIDS.length);
  assert.equal(new Set(NAVAIDS.map(n => `${n.kind === 'ndb' ? 'k' : 'm'}${n.freq}`)).size, NAVAIDS.length);
  assert.ok(VORS.length >= 10 && NDBS.length >= 8 && ILS_APPROACHES.length >= 8);
  const tenths = f => Math.round(f * 10) % 10;
  for (const v of VORS) {
    assert.match(v.ident, /^[A-Z]{3}$/);
    assert.ok(v.freq >= 108 && v.freq <= 117.95, v.ident);
    // Below 112 MHz the VORs keep the even tenths; the ILS take the odd ones.
    if (v.freq < 112) assert.equal(tenths(v.freq) % 2, 0, v.ident);
  }
  for (const i of ILS_APPROACHES) {
    assert.match(i.ident, /^I[A-Z]{3}$/);
    assert.ok(i.freq >= 108.1 && i.freq <= 111.95 && tenths(i.freq) % 2 === 1, i.ident);
  }
  for (const n of NDBS) { assert.match(n.ident, /^[A-Z]{2}$/); assert.ok(n.freq >= 190 && n.freq <= 535, n.ident); }
  for (const n of NAVAIDS) assert.equal(navaidByFrequency(n.freq), n);
});

test('VORs and NDBs stand on dry, open ground clear of the runways, their approaches and the villages', () => {
  for (const s of [...VORS, ...NDBS]) {
    assert.ok(inWorld(s.x, s.z, 3000), s.ident);
    assert.ok(groundHeight(s.x, s.z) > WATER_LEVEL + 5, `${s.ident} is dry`);
    for (const a of AIRPORTS) assert.ok(!inProtectedArea(a, s.x, s.z), `${s.ident} clear of ${a.id}`);
    for (const [x, z, spread] of VILLAGES) assert.ok(Math.hypot(x - s.x, z - s.z) > spread + 250, `${s.ident} clear of the village at ${x}, ${z}`);
    // Its own ground is kept clear of trees and houses.
    assert.ok(onLandmark(s.x, s.z), `${s.ident} keeps its ground`);
  }
  // Each NDB serves its field from within 6 km.
  for (const n of NDBS) { const a = airportById(n.airport); assert.ok(Math.hypot(a.x - n.x, a.z - n.z) < 6000, n.ident); }
});

test('each ILS lies along its runway: localizer beyond the far end, glide slope beside the touchdown zone, 3° path', () => {
  for (const i of ILS_APPROACHES) {
    const a = runwayDirection(airportById(i.airport), i.runway);
    assert.ok(Math.abs(i.course - a.heading) < 1e-9, i.ident);
    const t = localCoordinates(a, i.threshold.x, i.threshold.z), l = localCoordinates(a, i.localizer.x, i.localizer.z), g = localCoordinates(a, i.glideslope.x, i.glideslope.z);
    assert.ok(Math.abs(t.along) < 1e-6 && Math.abs(t.cross) < 1e-6, `${i.ident} threshold`);
    assert.ok(Math.abs(l.along - a.runwayLength - ILS.localizer) < 1e-6 && Math.abs(l.cross) < 1e-6, `${i.ident} localizer`);
    assert.ok(Math.abs(g.along - ILS.gsAlong) < 1e-6 && g.cross < -a.runwayWidth / 2 - 100, `${i.ident} glide slope`);
    // Both aerials stand on dry ground.
    for (const p of [i.localizer, i.glideslope]) assert.ok(groundHeight(p.x, p.z) > WATER_LEVEL + 1, `${i.ident} aerial dry`);
    // On the beam: 5 km out on the extended centreline, 3° up.
    const out = 5000, x = i.threshold.x - Math.sin(i.course) * out, z = i.threshold.z + Math.cos(i.course) * out;
    const on = receive(i, x, z, i.elevation + Math.tan(ILS.glideslope * Math.PI / 180) * out);
    assert.ok(Math.abs(on.localizer) < 1e-9 && Math.abs(on.glideslope) < 1e-9, `${i.ident} on the beam`);
    // Right of the course and high: positive deviations.
    const right = receive(i, x + Math.cos(i.course) * 200, z + Math.sin(i.course) * 200, i.elevation + 400);
    assert.ok(right.localizer > 2 && right.glideslope > 1, `${i.ident} deviations`);
    // The DME's slant range, and the threshold dead ahead along the course.
    assert.ok(Math.abs(on.bearing - i.course) < 1e-9 && Math.abs(on.distance - Math.hypot(out, out * Math.tan(Math.PI / 60)) / NM) < 1e-9, `${i.ident} bearing and distance`);
  }
  // Every long lit paved runway with a VOR within 30 km has at least one ILS.
  for (const a of AIRPORTS.filter(a => a.lit && a.surface === 'asphalt' && a.runwayLength >= 1400)) assert.ok(ILS_APPROACHES.some(i => i.airport === a.id), a.id);
});

test('airways join the VORs, with true courses, distances and minimum altitudes clear of the ground', () => {
  const legs = airwayLegs();
  assert.ok(legs.length >= 10);
  for (const v of VORS) assert.ok(legs.some(l => l.from === v || l.to === v), `${v.ident} is on an airway`);
  for (const l of legs) {
    assert.ok(Math.abs(l.distance * NM - Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z)) < 1e-6);
    assert.ok(Math.abs(((l.reverse - l.course + Math.PI * 4) % (Math.PI * 2)) - Math.PI) < 1e-9, 'reverse course');
    // The MEA clears every point on the leg by 1,000 ft.
    const n = 40;
    for (let k = 0; k <= n; k++) {
      const x = l.from.x + (l.to.x - l.from.x) * k / n, z = l.from.z + (l.to.z - l.from.z) * k / n;
      assert.ok(l.mea * .3048 >= groundHeight(x, z) + 1000 * .3048 - 1, `${l.airway} ${l.from.ident}-${l.to.ident} at ${k}/${n}`);
    }
    assert.equal(l.mea % 100, 0);
  }
  // The courses as a chart writes them.
  assert.equal(courseText(bearing(0, 0, 0, -1)), '360');
  assert.equal(courseText(bearing(0, 0, 1, 0)), '090');
  assert.equal(courseText(bearing(0, 0, 0, 1)), '180');
  assert.equal(minimumAltitude({ x: 0, z: 0 }, { x: 1000, z: 0 }, 100, () => 3048), 11000);
});

test('the stations stand on their ground as a handful of draws', () => {
  const scene = new Scene(), group = buildNavaids(scene);
  try {
    const meshes = group.children.filter(m => m.isMesh);
    assert.ok(meshes.length <= 4, `${meshes.length} draws`);
    const box = new Box3();
    for (const m of meshes) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); }
    assert.ok(box.max.y < 3500 && box.min.y > -10);
    // A VOR's counterpoise stands 4 m or so over the lowest ground under it, nowhere buried.
    const deck = meshes.find(m => m.material.color.getHex() === 0x8b9096).geometry.attributes.position;
    for (const v of VORS) {
      let top = -Infinity;
      for (let i = 0; i < deck.count; i++) if (Math.hypot(deck.getX(i) - v.x, deck.getZ(i) - v.z) < 15.5) top = Math.max(top, deck.getY(i));
      assert.ok(top > groundHeight(v.x, v.z) + 2 && top < groundHeight(v.x, v.z) + 9, `${v.ident} deck at ${(top - groundHeight(v.x, v.z)).toFixed(1)} m`);
    }
  } finally { scene.traverse(m => { m.geometry?.dispose(); }); }
});
