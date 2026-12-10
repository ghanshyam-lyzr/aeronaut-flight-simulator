import test from 'node:test';
import assert from 'node:assert/strict';
import { GLACIER, glacierAt, glacierShader } from '../src/glaciers.js';
import { groundHeight, outerTrees } from '../src/world.js';
import { SHAPES, LANDMARKS, WORLD } from '../src/regions.js';

const I = SHAPES.icecap;

test('outlet glaciers pour from La Calotte down to their snouts, the ice falling all the way', () => {
  for (const outlet of I.outlets) {
    const [first] = outlet.points, last = outlet.points.at(-1);
    assert.ok(first[2] - last[2] > 500, `${outlet.name} drops ${first[2] - last[2]} m`);
    // Along its line the ground is its ice surface (give or take the ice's ripples, and where the next stretch's ice meets it), and never climbs.
    let previous = Infinity;
    for (let k = 0; k < outlet.points.length - 1; k++) for (let t = 0; t <= 1; t += .1) {
      const a = outlet.points[k], b = outlet.points[k + 1], x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, h = groundHeight(x, z);
      // (The Glacier de Vauclair runs on into the Vauclair trough, whose own cut may lie a little lower.)
      const surface = a[2] + (b[2] - a[2]) * t * t * (3 - 2 * t);
      assert.ok(h - surface < 20 && surface - h < (x > -42500 ? 70 : 20), `${outlet.name} at ${Math.round(x)}, ${Math.round(z)}: ${Math.round(h)} m`);
      assert.ok(h < previous + 10, `${outlet.name} climbs at ${Math.round(x)}, ${Math.round(z)}`);
      previous = h;
    }
    assert.ok(LANDMARKS.some(l => l.name === outlet.name && l.type === 'glacier'), `${outlet.name} on the chart`);
  }
});

test('the southern outlets cut through the cap\'s walls: rock rises either side of the ice', () => {
  for (const outlet of I.outlets.filter(o => o.points[0][1] > -52000)) {
    const [a, b] = [outlet.points[2], outlet.points[3]], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, w = (a[3] + b[3]) / 2;
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, floor = groundHeight(x, z);
    for (const s of [-1, 1]) assert.ok(groundHeight(x + nx * w * 1.6 * s, z + nz * w * 1.6 * s) > floor + 150, `${outlet.name}'s wall`);
  }
});

test('ice is where the glaciers are, and nowhere else; it reaches across their floors', () => {
  for (const outlet of I.outlets) {
    const [a, b] = outlet.points.slice(-2), g = glacierAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    assert.equal(g.ice, 1);
    assert.ok(g.along > .6 && g.along < 1);
    assert.equal(glacierAt(b[0] + (b[0] - a[0]), b[1] + (b[1] - a[1])).ice, 0, `${outlet.name} ends at its snout`);
  }
  for (const [x, z] of [[0, 0], [I.x, I.z], [50000, -52500], [-40000, -30000]]) assert.equal(glacierAt(x, z).ice, 0);
  const [a] = I.outlets[0].points, side = glacierAt(a[0] + a[3] * .4, a[1]);
  assert.ok(side.ice === 1 && Math.abs(side.across) > .3);
});

test('no tree stands on the ice', () => {
  const cell = (x, z) => [Math.floor((x - WORLD.minX) / WORLD.tileSize), Math.floor((z - WORLD.minZ) / WORLD.tileSize)];
  for (const outlet of I.outlets) {
    const last = outlet.points.at(-1);
    for (const [x, , z] of outerTrees(...cell(last[0], last[1]))) assert.equal(glacierAt(x, z).ice, 0);
  }
});

test('the shader twin is generated from the same numbers', () => {
  assert.doesNotMatch(glacierShader, /undefined|NaN/);
  assert.equal(glacierShader.split('{').length, glacierShader.split('}').length);
  for (const n of [GLACIER.firn - GLACIER.firnBlend, ...GLACIER.edge, ...GLACIER.steep, ...GLACIER.icefall]) assert.ok(glacierShader.includes(String(n)), `${n}`);
  for (const o of I.outlets) for (const p of o.points.slice(0, -1)) assert.ok(glacierShader.includes(String(p[0])), `${p[0]}`);
});
