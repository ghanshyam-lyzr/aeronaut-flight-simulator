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

test('meltwater lakes lie at the southern snouts, below their level inside and dammed above it all round', async () => {
  const { bergSpots, GLACIER_LAKES } = await import('../src/glacier-lakes.js');
  for (const lake of I.lakes) {
    assert.ok(groundHeight(lake.x, lake.z) < lake.level - 10, `${lake.name} is deep at its heart`);
    // Wherever its water is drawn (its whole ellipse) beyond the shore, the ground stands above the water, so the surface never shows past its moraine.
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      const x = lake.x + Math.cos(a) * lake.rx, z = lake.z + Math.sin(a) * lake.rz;
      assert.ok(groundHeight(x, z) > lake.level + 2, `${lake.name}'s rim at ${Math.round(x)}, ${Math.round(z)}`);
    }
    // A glacier's snout lies at its edge (but for the outwash lake below, which no glacier calves into).
    if (lake.bergs === false) continue;
    const snout = I.outlets.map(o => o.points.at(-1)).find(([x, z]) => Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) < 2.2);
    assert.ok(snout, `${lake.name} at a snout`);
    assert.ok(LANDMARKS.some(l => l.name === lake.name && l.type === 'lake'));
  }
  const bergs = bergSpots();
  assert.ok(bergs.length > 20 && bergs.length <= GLACIER_LAKES.bergs * I.lakes.length);
  for (const b of bergs) assert.ok(groundHeight(b.x, b.z) < b.y - 4 && b.width >= GLACIER_LAKES.width[0] && b.width <= GLACIER_LAKES.width[1]);
});

test('nunataks stand as horns of rock well above the ice round them', () => {
  for (const [x, z, rise, r] of I.nunataks) {
    const top = groundHeight(x, z), round = Math.min(...[0, 1, 2, 3, 4, 5].map(k => groundHeight(x + Math.cos(k) * r * 1.4, z + Math.sin(k) * r * 1.4)));
    assert.ok(top - round > rise * .6, `${x}, ${z}: ${Math.round(top - round)} m above the ice`);
    // Steep: halfway out from the summit the ground has already fallen a good share of the rise, on average round it.
    const half = [0, 1, 2, 3, 4, 5].reduce((sum, k) => sum + groundHeight(x + Math.cos(k) * r / 2, z + Math.sin(k) * r / 2), 0) / 6;
    assert.ok(top - half > rise * .15, `${x}, ${z}: ${Math.round(top - half)} m in half its radius`);
  }
});

test('the Altiport de la Calotte: a flagged snow strip on the smooth summit of the dome, the highest field, ringed by horns', async () => {
  const { airportById, AIRPORTS, GRADED_AIRPORTS } = await import('../src/airports.js');
  const a = airportById('calotte');
  assert.ok(a && a.kind === 'glacier' && a.region === 'ice-cap' && a.surface === 'grass' && !a.lit);
  assert.ok(AIRPORTS.every(b => b === a || b.elevation < a.elevation), 'the highest field');
  assert.ok(Math.hypot(a.x - I.x, a.z - I.z) < 1500, 'on the summit');
  assert.ok(GRADED_AIRPORTS.some(g => g.airport === a));
  // The ice round the summit lies smooth: no buried range pokes through within the summit's reach.
  for (let r = 0; r <= I.summit[0]; r += 200) for (let k = 0; k < 16; k++) {
    const x = I.x + Math.cos(k * Math.PI / 8) * r, z = I.z + Math.sin(k * Math.PI / 8) * r;
    assert.ok(groundHeight(x, z) < I.top + 60, `${Math.round(x)}, ${Math.round(z)}: ${Math.round(groundHeight(x, z))} m`);
  }
  // The horns stand well clear of the strip and its finals.
  for (const [x, z, , r] of I.nunataks) assert.ok(Math.hypot(x - a.x, z - a.z) > a.runwayLength / 2 + r + 2500);
  // No crevasses or glacier ice on the strip: the margins and outlets lie far off.
  assert.equal(glacierAt(a.x, a.z).ice, 0);
});
