import test from 'node:test';
import assert from 'node:assert/strict';
import { COVER, BALES, TUFTS, coverCell, baleCell, baleGeometry, tuftGeometry, rockGeometry, sidesOnly } from '../src/groundcover.js';
import { cardTree, CARDS } from '../src/trees.js';
import { classifyGround, onRoad } from '../src/world.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';
import { AIRPORTS } from '../src/airports.js';
import * as THREE from 'three';

const cellOf = (x, z) => [Math.floor(x / COVER.cell), Math.floor(z / COVER.cell)];
const baleCellOf = (x, z) => [Math.floor(x / BALES.cell), Math.floor(z / BALES.cell)];
// A pasture and a wheat field in Val Verdance, and a scree slope above it.
const pasture = cellOf(-20200, 5120), wheat = cellOf(-21712, 6576), scree = cellOf(-18626, 10985);

test('a cell is scattered the same on every visit', () => {
  assert.deepEqual(coverCell(...pasture, classifyGround), coverCell(...pasture, classifyGround));
});

test('a pasture is thick with grass tufts and wildflowers, with a bush or two along it', () => {
  let tufts = [], bushes = 0;
  for (let d = 0; d < 3; d++) { const c = coverCell(pasture[0] + d, pasture[1], classifyGround); tufts = tufts.concat(c.tufts); bushes += c.bushes.length; }
  assert.ok(tufts.length > 700, `${tufts.length} tufts`);
  const kinds = new Set(tufts.map(t => TUFTS[t[3]]));
  assert.ok(kinds.has('grass') && kinds.has('flowers'), [...kinds].join());
  assert.ok(!kinds.has('wheat'));
  assert.ok(bushes > 0);
});

test('a wheat field grows wheat and nothing else', () => {
  const { tufts, rocks } = coverCell(...wheat, classifyGround);
  assert.ok(tufts.length > 600, `${tufts.length} tufts`);
  assert.ok(tufts.every(t => TUFTS[t[3]] === 'wheat'));
  assert.equal(rocks.length, 0);
});

test('boulders lie on the scree, among a thin turf', () => {
  let rocks = 0, tufts = 0;
  for (let d = 0; d < 4; d++) { const c = coverCell(scree[0] + d, scree[1] + d, classifyGround); rocks += c.rocks.length; tufts += c.tufts.length; }
  assert.ok(rocks > 8, `${rocks} rocks`);
  assert.ok(tufts > 0 && tufts < 4 * COVER.tufts * .4, `${tufts} tufts`);
});

test('everything stands on the ground', () => {
  for (const cell of [pasture, wheat, scree]) {
    const { tufts, rocks, bushes } = coverCell(...cell, classifyGround);
    for (const [x, y, z] of [...tufts, ...rocks, ...bushes]) assert.ok(Math.abs(y - groundHeight(x, z)) < 1.5, `${y} against ${groundHeight(x, z)}`);
  }
});

test('nothing grows on water, roads or runways', () => {
  for (const a of AIRPORTS.slice(0, 3)) assert.equal(classifyGround(a.x, a.z), null, a.name);
  let checked = 0;
  for (let n = 0; n < 4000; n++) {
    const x = -30000 + (n * 7919 % 30000), z = -10000 + (n * 104729 % 30000);
    if (groundHeight(x, z) < WATER_LEVEL || onRoad(x, z)) { assert.equal(classifyGround(x, z), null, `${x}, ${z}`); checked++; }
  }
  assert.ok(checked > 10);
});

test('a tuft is two upright crossed cards, lit from above', () => {
  const g = tuftGeometry();
  assert.equal(g.index.count / 3, 4);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { assert.ok(p.getY(i) === 0 || p.getY(i) === 1); assert.equal(n.getY(i), 1); }
});

test('a boulder is a lumpy stone, wider than it is tall', () => {
  const g = rockGeometry();
  g.computeBoundingBox();
  const s = g.boundingBox.getSize(new THREE.Vector3());
  assert.ok(s.y < s.x && s.y < s.z * 1.1, JSON.stringify(s));
  assert.ok(s.x < 3.2 && s.x > 1.4);
});

test("a bush is a broadleaf's standing cards without the level crown card", () => {
  const tree = cardTree('broadleaf', 3), bush = sidesOnly(tree);
  assert.equal(bush.index.count, tree.index.count - 6);
  for (let k = 0; k < bush.index.count; k++) assert.equal(bush.attributes.card.getX(bush.index.getX(k)), CARDS.broadleafSide);
});

const spot = { maize: [-23117, 2978], rape: [-22365, 10446], young: [-21679, 7429], hay: [-23215, 10320] };

test('maize, rape and young cereal grow their own plants', () => {
  for (const [crop, kind] of [['maize', 'maize'], ['rape', 'rape'], ['young', 'young']]) {
    const { tufts } = coverCell(...cellOf(...spot[crop]), classifyGround);
    assert.ok(tufts.length > 300, `${crop}: ${tufts.length}`);
    // The cell may reach over a field's edge; most of it is the crop.
    assert.ok(tufts.filter(t => TUFTS[t[3]] === kind).length > tufts.length * .7, crop);
  }
});

test('hay and stubble fields are baled, a field at a time, and the bales lie on the ground', () => {
  assert.deepEqual(baleCell(...baleCellOf(...spot.hay), classifyGround), baleCell(...baleCellOf(...spot.hay), classifyGround));
  let bales = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const [i, j] = baleCellOf(...spot.hay); bales = bales.concat(baleCell(i + a, j + b, classifyGround)); }
  assert.ok(bales.length > 20, `${bales.length} bales`);
  for (const [x, y, z, , wrap] of bales) {
    assert.equal(classifyGround(x, z)?.cover, 'dry');
    assert.ok(Math.abs(y - groundHeight(x, z)) < .01);
    assert.ok([0, 1, 2].includes(wrap));
  }
  // Every bale of one field has the same wrapping.
  const byField = new Map();
  for (const [x, , z, , wrap] of bales) { const f = classifyGround(x, z).field; assert.equal(byField.get(f) ?? wrap, wrap); byField.set(f, wrap); }
});

test('a bale is a cylinder 1.5 m across lying on its side on the ground', () => {
  const g = baleGeometry();
  g.computeBoundingBox();
  const s = g.boundingBox.getSize(new THREE.Vector3());
  assert.ok(Math.abs(s.x - 1.2) < .01 && Math.abs(s.y - 1.5) < .02 && Math.abs(s.z - 1.5) < .05, JSON.stringify(s));
  assert.ok(Math.abs(g.boundingBox.min.y + .03) < .02);
});
