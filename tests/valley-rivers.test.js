import test from 'node:test';
import assert from 'node:assert/strict';
import { VALLEY_RIVERS, VALLEY_RIBBON, riverLine, riverChannels, ribbonGeometry, offLimits, buildValleyRivers } from '../src/valley-rivers.js';
import { drawnHeight } from '../src/rivers.js';
import { SHAPES, WATER_LEVEL } from '../src/regions.js';
import { bergSpots } from '../src/glacier-lakes.js';
import { groundHeight } from '../src/terrain.js';

const lines = new Map(VALLEY_RIVERS.map(r => [r.name, riverLine(r)]));
const graviers = SHAPES.icecap.lakes.find(l => l.name === 'Lac des Graviers');

test('every river runs on, keeps off the runways and Vauclair\'s streets, and ends where it is given', () => {
  for (const river of VALLEY_RIVERS) {
    const line = lines.get(river.name);
    assert.ok(line.length > 100, river.name);
    for (let i = 1; i < line.length; i++) assert.ok(Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) < VALLEY_RIBBON.step * 1.6, `${river.name} at ${i}`);
    for (const [x, z] of line) assert.ok(!offLimits(x, z), `${river.name} at ${Math.round(x)}, ${Math.round(z)}`);
    assert.ok(Math.hypot(line[0][0] - river.points[0][0], line[0][1] - river.points[0][1]) < 1, `${river.name} starts at its source`);
  }
});

test('the Vauclair runs down its trough from the glacier to the sea-level water of Lac Long', () => {
  const line = lines.get('Vauclair'), g = ribbonGeometry(riverChannels(VALLEY_RIVERS[0], line)[0].points);
  assert.ok(g.userData.until > 0, 'it stops where the world\'s water takes over');
  const cache = new Map(), top = drawnHeight(...line[0], cache), bottom = drawnHeight(...line[g.userData.until], cache);
  assert.ok(top > 1800 && bottom < WATER_LEVEL, `${top} to ${bottom}`);
  // Downhill on the whole: each 5 km lower than the 5 km before, give or take the floor's hummocks.
  const step = Math.round(5000 / VALLEY_RIBBON.step);
  for (let i = step; i < g.userData.until; i += step) assert.ok(drawnHeight(...line[i], cache) < drawnHeight(...line[i - step], cache) + 40, `at ${i}`);
});

test('La Calotte\'s meltwater braids across its gravel to Lac des Graviers, a lake below its level with no icebergs', () => {
  assert.ok(graviers && graviers.bergs === false);
  assert.ok(groundHeight(graviers.x, graviers.z) < graviers.level - 8);
  assert.ok(!bergSpots().some(b => Math.hypot((b.x - graviers.x) / graviers.rx, (b.z - graviers.z) / graviers.rz) < 1.2));
  for (const river of VALLEY_RIVERS.filter(r => r.braids)) {
    const line = lines.get(river.name), end = line.at(-1);
    assert.ok(Math.hypot((end[0] - graviers.x) / graviers.rx, (end[1] - graviers.z) / graviers.rz) < 1.3, `${river.name} reaches the lake`);
    const channels = riverChannels(river, line);
    assert.equal(channels.length, river.braids);
    // The channels part and cross again, always on the gravel.
    for (const c of channels) c.points.forEach((p, i) => assert.ok(Math.hypot(p.x - line[i][0], p.z - line[i][1]) <= river.gravel * .8 + 1e-6, `${river.name} braid at ${i}`));
    const apart = channels[0].points.map((p, i) => Math.hypot(p.x - channels[1].points[i].x, p.z - channels[1].points[i].z));
    assert.ok(Math.max(...apart) > river.gravel * .5 && Math.min(...apart.slice(40, -40)) < river.gravel * .3, river.name);
  }
});

test('the rivers are two draws, water and gravel, with nothing amiss in them', () => {
  const group = buildValleyRivers(null);
  assert.deepEqual(group.children.map(c => c.name), ['valley river water', 'outwash gravel']);
  for (const mesh of group.children) {
    const p = mesh.geometry.attributes.position.array;
    assert.ok(p.length > 1000 && p.every(Number.isFinite));
    assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius));
  }
  const water = group.children[0].geometry;
  assert.ok(water.attributes.fall && water.attributes.uv && water.attributes.fall.array.every(f => f >= 0));
});
