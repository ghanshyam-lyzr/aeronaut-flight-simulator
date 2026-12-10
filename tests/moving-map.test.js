import test from 'node:test';
import assert from 'node:assert/strict';
import { MovingMap, project, terrainTone, TERRAIN_TINTS, TERRAIN_ALERT, TILE_REFRESH } from '../src/moving-map.js';
import { createCockpit } from '../src/aircraft.js';
import { AIRPORTS } from '../src/airports.js';
import { NAVAIDS } from '../src/navaids.js';
import { disposeObject } from '../src/helicopter.js';

const NM = 1852;
const world = { heightAt: (x, z) => 400 + Math.max(0, Math.abs(x) - 2000) * 0.5 + (z < -5000 ? 900 : 0), airports: AIRPORTS, navaids: NAVAIDS };

test('terrain tones: red at or above the aircraft, yellow just below it unless landing, topographic tints otherwise', () => {
  assert.equal(terrainTone(1000, 900), TERRAIN_ALERT.red); assert.equal(terrainTone(895, 900), TERRAIN_ALERT.red);
  assert.equal(terrainTone(820, 900), TERRAIN_ALERT.yellow); assert.equal(terrainTone(820, 900, true), TERRAIN_TINTS[2][1], 'landing, the floor keeps its tint');
  assert.equal(terrainTone(100, 2000), TERRAIN_TINTS[0][1]); assert.equal(terrainTone(500, 2000), TERRAIN_TINTS[1][1]); assert.equal(terrainTone(1200, 3000), TERRAIN_TINTS[2][1]);
  assert.equal(terrainTone(2000, 4000), TERRAIN_TINTS[3][1]); assert.equal(terrainTone(3000, 5000), TERRAIN_TINTS[4][1]);
});

test('heading-up projection: ahead is up, and a point north of an eastbound aircraft is on its left', () => {
  const ahead = project(0, -1000, 0, 0.1); assert.ok(Math.abs(ahead.x) < 1e-9 && ahead.y < 0, 'north ahead when heading north');
  const east = project(1000, 0, Math.PI / 2, 0.1); assert.ok(east.y < -99 && Math.abs(east.x) < 1e-9, 'east is ahead when heading east');
  const north = project(0, -1000, Math.PI / 2, 0.1); assert.ok(north.x < -99 && Math.abs(north.y) < 1e-6, 'north is to the left when heading east');
});

test('the map draws the airports, navaids, tuned course and destination in range, and resamples terrain only when the aircraft has moved on', t => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name === 'createImageData' ? () => null : name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => { calls.push([name, ...args]); }, set: () => true });
  const original = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const map = new MovingMap({ samples: 8 }), text = (c, value) => calls.push(['text', String(value)]);
  const azr = NAVAIDS.find(n => n.ident === 'AZR'), state = { position: { x: azr.x + 2000, y: 1200, z: azr.z + 2000 }, heading: 0.3 };
  const drawn = map.draw(ctx, { cx: 100, cy: 100, radius: 100, rangeNm: 10, state, world, nav: { tuned: 'AZR', course: 1 }, destination: { dx: 3000, dz: -4000, name: 'QAAF' }, text });
  assert.ok(drawn.navaids.includes('AZR')); assert.equal(drawn.tuned, 'AZR');
  assert.ok(drawn.airports.length > 0, 'airports within ten miles are drawn'); assert.ok(calls.some(([n, v]) => n === 'text' && v === 'QAAF'), 'the destination is named');
  assert.equal(map.heightCalls, 64, 'the terrain tile was sampled once');
  map.draw(ctx, { cx: 100, cy: 100, radius: 100, rangeNm: 10, state: { ...state, position: { ...state.position, x: state.position.x + 500 } }, world, text });
  assert.equal(map.heightCalls, 64, 'a short move reuses the tile');
  map.draw(ctx, { cx: 100, cy: 100, radius: 100, rangeNm: 10, state: { ...state, position: { ...state.position, x: state.position.x + 10 * NM * TILE_REFRESH.move + 10 } }, world, text });
  assert.equal(map.heightCalls, 128, 'a move past the refresh share resamples');
  map.draw(ctx, { cx: 100, cy: 100, radius: 100, rangeNm: 10, state: { ...state, position: { ...state.position, x: state.position.x + 10 * NM * TILE_REFRESH.move + 10, y: 1200 + TILE_REFRESH.climb + 1 } }, world, text });
  assert.equal(map.heightCalls, 192, 'a climb resamples the tones');
  const far = map.draw(ctx, { cx: 100, cy: 100, radius: 100, rangeNm: 10, state: { position: { x: 500000, y: 1000, z: 500000 }, heading: 0 }, world, text });
  assert.deepEqual(far.airports, []); assert.deepEqual(far.navaids, []);
  const bare = new MovingMap(); const none = bare.draw(ctx, { cx: 0, cy: 0, radius: 50, state: {}, world: null });
  assert.deepEqual(none, { airports: [], navaids: [], tuned: null }, 'no world, nothing drawn, no error');
});

test('the glass, dial and fighter decks paint the map from the hook\'s world data', t => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, name) => name === 'createImageData' ? () => null : name.startsWith('create') ? () => ({ addColorStop() {} }) : (...args) => { calls.push([name, ...args]); }, set: () => true });
  const original = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const field = AIRPORTS[0], state = { position: { x: field.x + 1500, y: field.elevation + 300, z: field.z + 3000 }, heading: 0, speed: 40, airspeed: 40, spool: 0.6, throttle: 0.6, flightTime: 1 };
  for (const id of ['jet', 'trainer', 'fighter']) {
    calls.length = 0;
    const deck = createCockpit(id);
    deck.userData.update(state, {}, { world, nav: { tuned: null, course: 0 }, systems: { fuel: 1, failures: {} } }, true);
    const labels = calls.filter(([n]) => n === 'fillText').map(([, v]) => String(v));
    assert.ok(labels.includes(field.ident), `${id}: the nearby airport's ident is on the map`);
    assert.ok(calls.some(([n]) => n === 'drawImage'), `${id}: the terrain tile is drawn`);
    disposeObject(deck);
  }
});
