import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET } from '../src/fleet.js';
import { AIRPORTS, airportById } from '../src/airports.js';
import { runwayPoint } from '../src/airfield.js';
import { groundHeight } from '../src/world.js';
import { AirTraffic, frequencies, phonetic, callsign, runwayFor, positionReport, windCall, routePhase, overheardCall } from '../src/atc.js';
import { circuitRoute, circuitPose, fieldToWorld } from '../src/circuit-traffic.js';
import { HUB_TRAFFIC, trafficPose } from '../src/hub-airport.js';

const surface = (x, z) => Math.max(10, groundHeight(x, z));
const alpine = airportById('alpine-field'), orvane = airportById('orvane-regional');

/** A radio with a hand-moved aircraft: `at(point, patch, seconds)` is one update after `seconds` of flight. */
function radio(type = FLEET.trainer) {
  const atc = new AirTraffic({ fields: AIRPORTS, heightAt: groundHeight });
  const state = { position: { x: 0, y: 0, z: 0 }, speed: 0, heading: 0, throttle: 0, grounded: true, crashed: false, verticalSpeed: 0, flightTime: 0, aircraft: type.id };
  const at = (p, patch = {}, seconds = 1, extra = {}) => { if (p) Object.assign(state.position, p); Object.assign(state, patch); state.flightTime += seconds; return atc.update(state, { time: state.flightTime, dt: seconds, type, wind: 'calm', ...extra }); };
  return { atc, state, at };
}
const texts = calls => calls.map(c => c.text);

test('callsigns, frequencies, runways and position reports read as a tower would say them', () => {
  assert.equal(phonetic('B06'), 'Bravo Zero Six');
  assert.deepEqual(callsign(FLEET.bush), { full: 'Brenta Bravo Zero Six', short: 'Bravo Zero Six', tail: 'BB06' });
  for (const id of Object.keys(FLEET)) assert.ok(callsign(FLEET[id]).full.length > 8, id);
  const f = frequencies(alpine);
  assert.match(f.tower, /^1[12]\d\.\d{2,3}$/); assert.equal(frequencies(alpine).tower, f.tower, 'deterministic');
  assert.notEqual(frequencies(orvane).tower, f.tower);
  assert.equal(runwayFor(alpine, 0.1).designator, '36'); assert.equal(runwayFor(alpine, Math.PI).designator, '18');
  const r = positionReport(alpine, { x: alpine.x, z: alpine.z + 9000 });
  assert.equal(r.direction, 'south'); assert.equal(r.miles, 5);
  assert.equal(windCall('calm'), 'wind calm'); assert.match(windCall('breeze'), /^wind 240 at 8 kt$/);
});

test('a flight from the runway: ready, cleared for take-off, departure, leaving the zone, inbound, final, cleared to land, welcome', () => {
  const { atc, state, at } = radio(FLEET.trainer);
  const p = runwayPoint(100, 0, alpine), g = surface(p.x, p.z);
  let calls = at({ x: p.x, y: g + 2, z: p.z }, { grounded: true, speed: 0, heading: alpine.heading }, 1);
  assert.equal(calls.length, 0, 'nothing in the first second');
  calls = [...at(null, {}, 1.5), ...at(null, {}, 1), ...at(null, {}, 1.5)];
  assert.equal(atc.phase, 'parked');
  assert.match(texts(calls)[0], /^Alpine Tower, Mira Tango Zero Two, high-wing trainer, ready for departure runway 36\.$/);
  assert.match(texts(calls)[1], /Tango Zero Two, Alpine Tower, wind calm, runway 36, cleared for take-off\./);
  assert.equal(calls[0].from, 'pilot'); assert.equal(calls[1].from, 'tower'); assert.equal(atc.station.name, 'Alpine Tower');
  // Airborne: departure hands us off, and the zone edge ends the service.
  const q = runwayPoint(1500, 0, alpine);
  calls = [...at({ x: q.x, y: surface(q.x, q.z) + 80, z: q.z }, { grounded: false, speed: 40, verticalSpeed: 4 }, 5), ...at(null, {}, 5)];
  assert.equal(atc.phase, 'departure');
  assert.match(texts(calls)[0], /airborne, contact Departure 1\d\d\.\d\d, good day\./); assert.match(texts(calls)[1], /^Departure, Mira Tango Zero Two, climbing through [\d,]+ ft\.$/);
  calls = at({ x: alpine.x, y: 900, z: alpine.z - 9000 }, {}, 60);
  assert.equal(atc.phase, 'enroute'); assert.match(texts(calls)[0], /leaving the zone, radar service terminated/);
  // Inbound to Orvane from the west, low enough to call: join instructions name a runway and a side.
  const west = { x: orvane.x - 9000, y: orvane.elevation + 600, z: orvane.z };
  calls = [...at(west, { heading: Math.PI / 2 }, 60), ...at(null, {}, 4)];
  assert.equal(atc.phase, 'arrival'); assert.equal(atc.field.id, 'orvane-regional');
  assert.match(texts(calls)[0], /^Orvane Tower, Mira Tango Zero Two, 5 miles west, [\d,]+ ft, inbound for landing\.$/);
  assert.match(texts(calls)[1], /Orvane Tower, wind calm, runway (14|32), join (left|right) downwind, report final\./);
  // Lined up on final for runway 14: cleared to land; then on the ground: welcome and the ground frequency.
  const rwy = orvane.runways[0], fin = runwayPoint(-2500, 0, orvane);
  calls = [...at({ x: fin.x, y: orvane.elevation + 130, z: fin.z }, { heading: rwy.heading, verticalSpeed: -3 }, 20), ...at(null, {}, 3)];
  assert.equal(atc.phase, 'final');
  assert.match(texts(calls)[0], /final runway 14\./); assert.match(texts(calls)[1], /runway 14, cleared to land, wind calm\./);
  const down = runwayPoint(600, 0, orvane);
  calls = [...at({ x: down.x, y: orvane.elevation + 2, z: down.z }, { grounded: true, speed: 20, verticalSpeed: 0 }, 20), ...at(null, {}, 2)];
  assert.equal(atc.phase, 'landed'); assert.match(texts(calls)[0], /welcome to Orvane Regional\. Taxi to the apron, monitor ground 121\.\d\d\./);
  // Stopped, the pilot is not asked to depart again until power comes up.
  calls = [...at(null, { speed: 0 }, 2), ...at(null, {}, 5)];
  assert.equal(atc.phase, 'parked'); assert.equal(calls.length, 0);
  calls = at(null, { throttle: 0.8, speed: 4 }, 1);
  assert.match(texts(calls)[0], /ready for departure runway 14\./);
  assert.ok(atc.log.length <= 14 && atc.snapshot().log.length === atc.log.length);
});

test('a go-around on final goes back to the circuit, and a crash or a reset silences the radio', () => {
  const { atc, state, at } = radio(FLEET.jet);
  const fin = runwayPoint(-3000, 0, alpine);
  at({ x: fin.x, y: surface(fin.x, fin.z) + 300, z: fin.z }, { grounded: false, heading: alpine.heading, speed: 60, verticalSpeed: -3 }, 1);
  at(null, {}, 5); at(null, {}, 5);
  assert.equal(atc.phase, 'final', 'an air start on final calls final straight away');
  const calls = [...at({ y: surface(fin.x, fin.z) + 400 }, { verticalSpeed: 6 }, 5), ...at(null, {}, 3)];
  assert.equal(atc.phase, 'arrival'); assert.ok(texts(calls).some(t => /going around\./.test(t))); assert.ok(texts(calls).some(t => /climb runway heading, report downwind\./.test(t)));
  at(null, { verticalSpeed: -3 }, 5); assert.equal(atc.phase, 'arrival', 'no new final call straight after a go-around');
  state.crashed = true; assert.equal(at(null, {}, 5).length, 0);
  state.crashed = false; state.flightTime = 0; at(null, { grounded: true, speed: 0 }, 1);
  assert.equal(atc.phase, 'none', 'a reset starts the radio afresh');
});

test('traffic: an advisory names the nearest aircraft by clock and distance, and their clearances are overheard once per phase', () => {
  const { atc, at } = radio(FLEET.trainer);
  at({ x: -15000, y: 1500, z: 20000 }, { grounded: false, heading: 0, speed: 50 }, 1);
  const other = { name: 'Mira T2', x: -15000 + 1200, y: 1550, z: 20000 - 1200, phase: 'downwind', runway: '36', station: 'Alpine Tower', call: 'Mira T2: downwind runway 36.' };
  let calls = [...at(null, {}, 1, { traffic: [other] }), ...at(null, {}, 4, { traffic: [other] })];
  assert.match(texts(calls)[0], /traffic, Mira T2 downwind runway 36, 2 o'clock, one mile, same altitude\./);
  assert.match(texts(calls)[1], /^Mira T2: downwind runway 36\.$/); assert.equal(calls[1].from, 'traffic');
  assert.match(texts(calls)[2], /Traffic in sight/);
  calls = at(null, {}, 5, { traffic: [other] });
  assert.equal(calls.length, 0, 'no repeat within 25 s, and the same overheard call is not repeated');
  calls = at(null, {}, 30, { traffic: [{ ...other, y: 1750 }] });
  assert.match(texts(calls)[0], /800 ft above/);
});

test('route phases: the circuit aircraft taxi, roll, climb out, fly downwind, base and final; the hub arrivals land', () => {
  const route = circuitRoute(alpine);
  assert.ok(route, 'Alpine Field has a circuit');
  const phases = new Set();
  for (let t = 0; t < 1500; t += 2) phases.add(routePhase(route, t).phase);
  for (const p of ['taxiing', 'climbing out', 'downwind', 'base', 'final']) assert.ok(phases.has(p), `${p} happens`);
  for (let t = 0; t < 1500; t += 2) { const ph = routePhase(route, t), pose = circuitPose(route, t); if (pose.y < 1) assert.ok(['parked', 'taxiing', 'rolling', 'landing'].includes(ph.phase), `${ph.phase} on the ground at ${t}`); }
  const [x, z] = fieldToWorld(alpine, 0, 0); assert.ok(Math.hypot(x - alpine.runways[0].threshold.x, z - alpine.runways[0].threshold.z) < 1, 'the field frame starts at the primary threshold');
  const arrival = HUB_TRAFFIC.find(r => r.name === 'arrival 01R'), seen = new Set();
  for (let t = 0; t < 1200; t += 2) if (trafficPose(arrival, t).shown) seen.add(routePhase(arrival, t).phase);
  assert.ok(seen.has('final') && seen.has('landing') && seen.has('taxiing'), [...seen].join(','));
  const departure = HUB_TRAFFIC.find(r => r.name === 'departure 01R'), seenD = new Set();
  for (let t = 0; t < 1200; t += 2) if (trafficPose(departure, t).shown) seenD.add(routePhase(departure, t).phase);
  assert.ok(seenD.has('rolling') && seenD.has('climbing out'), [...seenD].join(','));
  assert.equal(overheardCall('Airliner', 'rolling', '01R', 'Calmeterre Tower', 2), 'Calmeterre Tower: Airliner, runway 01R, cleared for take-off.');
  assert.equal(overheardCall('Airliner', 'rolling', '01R', 'Calmeterre Tower', 20), null, 'only as the phase begins');
  assert.equal(overheardCall('Mira T2', 'taxiing', '36', 'Alpine Tower', 1), null);
});
