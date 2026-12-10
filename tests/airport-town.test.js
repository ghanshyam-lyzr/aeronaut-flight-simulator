import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AIRPORT_TOWN, airportTownPlan, inAirportTown, onStationSquare, offAeroport, offCalme } from '../src/airport-town.js';
import { buildAirportTown } from '../src/airport-town-scenery.js';
import { groundHeight } from '../src/terrain.js';
import { RAIL_ROUTES, onLandmark } from '../src/landmarks.js';
import { AIRPORTS } from '../src/airports.js';
import { cornersOf } from '../src/city.js';

const plan = airportTownPlan((x, z) => onLandmark(x, z));
const route = RAIL_ROUTES.find(r => r.line.name === 'Ligne de la Calme'), halt = route.at(route.stops[1]), airport = AIRPORTS.find(a => a.id === 'calmeterre-international');
const hotels = plan.houses.filter(h => h.kind === 'hotel'), [avenue, boulevard] = plan.streets.filter(s => s.kind === 'avenue');

test('a station square west of the Calmeterre-Aéroport halt with the Hôtel de l\'Aéroport, airport coaches and a taxi rank', () => {
  const s = plan.station;
  assert.ok(s.x < halt.x - 100 && s.x > halt.x - 200 && Math.abs(s.z - halt.z) < 60, 'the square beside the platform');
  assert.ok(Math.abs(s.tilt) < .05 && Math.abs(s.roll) < .1 && s.roll > 0, 'tilted to the ground rising to the track');
  const hotel = hotels.find(h => Math.abs(h.x - s.x) < 20 && h.z < s.z - s.d / 2);
  assert.ok(hotel && hotel.top - groundHeight(hotel.x, hotel.z) > 22 && hotel.d >= 40, 'seven storeys along the square\'s north side');
  assert.equal(plan.coaches.length, AIRPORT_TOWN.station.coaches);
  assert.ok(plan.coaches.every(c => onStationSquare(c.x, c.z)) && plan.cars.filter(c => onStationSquare(c.x, c.z)).length === 5);
  assert.ok(Math.abs(halt.x - airport.x) > 1200 && s.x < halt.x, 'the town keeps west of the halt, away from the airfield');
});

test('the Avenue de l\'Aéroport runs west from the square to the Calme\'s bank and the Boulevard de la Calme crosses it along the plain, both lined with blocks, shops, trees, lamps and cars', () => {
  const [ax, az] = AIRPORT_TOWN.aeroport.from, [bx, bz] = AIRPORT_TOWN.aeroport.to;
  assert.ok(onStationSquare(ax, az, 4) && Math.hypot(avenue.points.at(-1)[0] - bx, avenue.points.at(-1)[1] - bz) < 1);
  assert.ok(groundHeight(bx, bz) > 60 && groundHeight(bx - 400, bz) < 40, 'the avenue ends above the river');
  assert.ok(boulevard.points[0][0] === AIRPORT_TOWN.calme.from[0] && boulevard.points.at(-1)[1] === AIRPORT_TOWN.calme.to[1]);
  const onAvenue = plan.houses.filter(h => offAeroport(h.x, h.z) < 30 && h.kind !== 'hotel'), onBoulevard = plan.houses.filter(h => offCalme(h.x, h.z) < 30 && h.kind !== 'hotel');
  assert.ok(onAvenue.length >= 50 && onAvenue.every(h => h.kind === 'shop'), `${onAvenue.length} blocks with shopfronts along the avenue`);
  assert.ok(onBoulevard.length >= 120 && onBoulevard.filter(h => h.kind === 'shop').length >= 30, `${onBoulevard.length} blocks along the boulevard`);
  for (const h of onAvenue) assert.ok(h.top - groundHeight(h.x, h.z) > 16 && offCalme(h.x, h.z) > 32, 'five storeys and more, clear of the crossing');
  for (const h of onBoulevard) assert.ok(h.top - groundHeight(h.x, h.z) > 13 && offAeroport(h.x, h.z) > 32);
  const head = hotels.filter(h => Math.abs(h.z - az) < 40 && h.x < ax);
  assert.equal(head.length, 4, 'two hotels each side at the avenue\'s head');
  assert.ok(plan.cars.length >= 300 && plan.trees.length >= 300 && plan.lamps.length >= 100);
  const lanes = plan.streets.filter(s => s.kind === 'lane');
  assert.ok(lanes.length >= 40 && plan.houses.filter(h => h.kind === 'house').length >= 300, 'cross lanes of houses off both');
});

test('every house on ground no steeper than its footing takes, off the halt, inside the ground the town keeps for itself; the scenery is a handful of draws', () => {
  for (const h of plan.houses) {
    const g = groundHeight(h.x, h.z);
    assert.ok(h.base < g && h.base > g - 4);
    for (const [x, z] of cornersOf({ x: h.x, z: h.z, w: h.w, d: h.d, angle: h.rot })) assert.ok(Math.abs(groundHeight(x, z) - g) < 4.2);
    assert.ok(!onLandmark(h.x, h.z) && !onStationSquare(h.x, h.z) && inAirportTown(h.x, h.z));
  }
  assert.ok(!inAirportTown(57000, 4500) && !inAirportTown(55000, 4500) && !inAirportTown(55750, 2600), 'the airfield, the river and the fields beyond stay as they are');
  const scene = new THREE.Scene(), group = buildAirportTown(scene, { plan }), draws = []; group.traverse(o => { if (o.isMesh || o.isPoints) draws.push(o.name); });
  assert.ok(draws.length <= 14, `${draws.length} draws`);
  for (const name of ['airport town lanes', 'airport town avenues', 'airport town pavements', 'airport town cars', 'airport town coaches', 'airport town station', 'airport town kiosk', 'airport town lamps', 'lamp glow', 'airport town benches']) assert.ok(draws.includes(name), name);
  assert.equal(airportTownPlan().houses.length, plan.houses.length);
});
