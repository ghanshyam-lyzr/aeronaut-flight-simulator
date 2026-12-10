import test from 'node:test';
import assert from 'node:assert/strict';
import { COVER, BALES, OUTCROPS, TUFTS, coverCell, baleCell, outcropCell, baleGeometry, tuftGeometry, rockGeometry, sidesOnly } from '../src/groundcover.js';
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

const spot = { maize: [-23117, 2978], rape: [-22430, 8741], young: [-21679, 7429], hay: [-23215, 10320] };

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

test('the woods are edged with ferns', () => {
  const at = classifyGround(-22235, 3956);
  assert.equal(at?.cover, 'edge');
  let ferns = 0, all = 0;
  for (let d = -1; d <= 1; d++) { const { tufts } = coverCell(...cellOf(-22235 + d * 32, 3956), classifyGround); all += tufts.length; ferns += tufts.filter(t => TUFTS[t[3]] === 'fern').length; }
  assert.ok(ferns > all * .3, `${ferns} of ${all}`);
});

test('meadows in bloom grow more flowers', () => {
  let blooming = [0, 0], plain = [0, 0];
  for (let i = -40; i < 40; i++) for (let j = -40; j < 40; j += 8) {
    const x = -20200 + i * 64, z = 5120 + j * 64, at = classifyGround(x, z);
    if (at?.cover !== 'meadow') continue;
    const { tufts } = coverCell(...cellOf(x, z), classifyGround), bucket = at.bloom > .8 ? blooming : at.bloom === 0 ? plain : null;
    if (!bucket) continue;
    bucket[0] += tufts.filter(t => TUFTS[t[3]] === 'flowers').length; bucket[1] += tufts.length;
  }
  assert.ok(blooming[1] > 0 && plain[1] > 0);
  assert.ok(blooming[0] / blooming[1] > plain[0] / plain[1] * 1.8, `${blooming[0] / blooming[1]} against ${plain[0] / plain[1]}`);
});

test('rock outcrops break through the slopes above the valley floor, the same on every visit, half sunk', () => {
  const [ci, cj] = [Math.floor(-23750 / OUTCROPS.cell), Math.floor(3391 / OUTCROPS.cell)];
  assert.deepEqual(outcropCell(ci, cj, classifyGround), outcropCell(ci, cj, classifyGround));
  let slabs = [];
  for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) slabs = slabs.concat(outcropCell(ci + a, cj + b, classifyGround));
  assert.ok(slabs.length > 20, `${slabs.length} slabs`);
  for (const [x, y, z, w, h] of slabs) {
    const ground = groundHeight(x, z);
    assert.ok(ground > 450, `${ground}`);
    assert.ok(y < ground && y > ground - w, `${y} against ${ground}`);
    assert.ok(h < w * 1.1);
  }
  // None on the flat valley floor.
  for (let a = 0; a < 5; a++) assert.equal(outcropCell(Math.floor(-22200 / OUTCROPS.cell) + a, Math.floor(6300 / OUTCROPS.cell), classifyGround).length, 0);
});

test('a cell beyond the tufts\' reach is worked out without them, with exactly the same boulders and bushes', () => {
  const classify = (x, z) => ({ cover: (Math.floor(x / 9) + Math.floor(z / 7)) % 3 === 0 ? 'rock' : 'meadow', y: 100 + x * .01 + z * .02, bloom: .5 });
  for (const [i, j] of [[3, 5], [-12, 40], [201, -77]]) {
    const full = coverCell(i, j, classify), bare = coverCell(i, j, classify, false);
    assert.ok(full.tufts.length > 100, 'the full cell has its tufts');
    assert.equal(bare.tufts.length, 0);
    assert.deepEqual(bare.rocks, full.rocks);
    assert.deepEqual(bare.bushes, full.bushes);
  }
});
