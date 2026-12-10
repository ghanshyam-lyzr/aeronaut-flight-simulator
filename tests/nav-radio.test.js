import test from 'node:test';
import assert from 'node:assert/strict';
import { VORS, NDBS, ILS_APPROACHES, NM, ILS } from '../src/navaids.js';
import { stationsInRange, indication, RECEPTION, FULL_SCALE } from '../src/nav-radio.js';

const vor = VORS.find(v => v.ident === 'ORV'), ndb = NDBS[0], ils = ILS_APPROACHES.find(i => i.ident === 'IAZF');
// A point `nm` from (x, z) on true bearing `b` (radians).
const from = (p, b, nm) => ({ x: p.x + Math.sin(b) * nm * NM, z: p.z - Math.cos(b) * nm * NM });

test('the stations in range, nearest first, each within its kind\'s reach', () => {
  const list = stationsInRange(900, -1800);
  assert.ok(list.length > 5);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].distance >= list[i - 1].distance);
  for (const s of list) assert.ok(s.distance <= RECEPTION[s.navaid.kind]);
  assert.ok(list.some(s => s.navaid.kind === 'vor') && list.some(s => s.navaid.kind === 'ils'));
  // Beyond an NDB's reach only the VORs are still heard.
  for (const s of stationsInRange(69000, -69000)) if (s.distance > RECEPTION.ndb) assert.equal(s.navaid.kind, 'vor');
});

test('a VOR: on the selected course the needle centres with TO, off it the needle shows the way back, past the station FROM', () => {
  const course = Math.PI / 2; // 090° to the station: approach it from the west.
  const on = from(vor, course + Math.PI, 20), state = p => ({ ...p, y: 3000, heading: course });
  const centred = indication(vor, course, state(on));
  assert.ok(centred.valid && centred.toFrom === 'TO' && Math.abs(centred.deviation) < 1e-9 && Math.abs(centred.dme - Math.hypot(20 * NM, 3000) / NM) < 1e-9);
  // South of the course line, the station's radial lies to the left of the aircraft's track: fly left... the needle sits left.
  const south = indication(vor, course, state({ x: on.x, z: on.z + 1 * NM }));
  assert.ok(south.deviation < 0 && south.deviation > -1, `${south.deviation}`);
  const north = indication(vor, course, state({ x: on.x, z: on.z - 1 * NM }));
  assert.ok(north.deviation > 0, 'north of the line, fly right');
  // Five degrees off reads half scale.
  const five = indication(vor, course, state(from(vor, course + Math.PI + 5 * Math.PI / 180, 20)));
  assert.ok(Math.abs(Math.abs(five.deviation) - 5 / FULL_SCALE.vor) < 1e-6);
  // Past the station on the same course: FROM, needle centred.
  const past = indication(vor, course, state(from(vor, course, 10)));
  assert.equal(past.toFrom, 'FROM'); assert.ok(Math.abs(past.deviation) < 1e-9);
  // Out of range: no signal.
  assert.equal(indication(vor, course, state(from(vor, 0, RECEPTION.vor + 5))).valid, false);
});

test('an ILS: localizer and glide slope centred on the beam, needles toward it off it, nothing behind the runway', () => {
  const out = 6, p = from(ils.threshold, ils.course + Math.PI, out), y = ils.elevation + Math.tan(ILS.glideslope * Math.PI / 180) * out * NM;
  const on = indication(ils, ils.course, { ...p, y, heading: ils.course });
  assert.ok(on.valid && Math.abs(on.deviation) < 1e-9 && Math.abs(on.glideslope) < 1e-9);
  // Right of the course and high: fly left (needle left), and down (diamond low).
  const right = indication(ils, ils.course, { x: p.x + Math.cos(ils.course) * 150, z: p.z + Math.sin(ils.course) * 150, y: y + 60, heading: ils.course });
  assert.ok(right.deviation < 0 && right.glideslope > 0);
  // A full-scale deflection holds at the stop.
  const wide = indication(ils, ils.course, { x: p.x + Math.cos(ils.course) * 3000, z: p.z + Math.sin(ils.course) * 3000, y, heading: ils.course });
  assert.equal(wide.deviation, -1);
  // Beyond the far end, the localizer is no good.
  const behind = from(ils.threshold, ils.course, 4);
  assert.equal(indication(ils, ils.course, { ...behind, y, heading: ils.course }).valid, false);
});

test('an NDB: the needle points at the station, relative to the heading; no DME', () => {
  const p = from(ndb, Math.PI, 5); // 5 NM south of it: the station bears 360°.
  for (const heading of [0, Math.PI / 2, 4]) {
    const ind = indication(ndb, 0, { ...p, y: 1000, heading });
    assert.ok(ind.valid && ind.dme === null);
    assert.ok(Math.abs(Math.atan2(Math.sin(ind.bearing + heading), Math.cos(ind.bearing + heading))) < 1e-9, `heading ${heading}`);
  }
});
