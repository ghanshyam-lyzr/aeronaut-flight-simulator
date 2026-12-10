import test from 'node:test';
import assert from 'node:assert/strict';
import { RIVER, riverX, riverHalf, riverSurface, groundHeight, groundShader, hash, nearRiver, westValleyCurve } from '../src/terrain.js';
import { WATER_LEVEL, SHAPES } from '../src/regions.js';
import { AIRPORTS } from '../src/airports.js';
import { riverSections, riverGeometry, drawnHeight, DRAWN_SPACING, RIBBON } from '../src/rivers.js';
import { SEGMENTS, classifyGround, inRiver } from '../src/world.js';
import { WORLD } from '../src/regions.js';

// Runs the GLSL twin as JavaScript, as tests/world-regions.test.js does.
function glslAsJs() {
  const body = groundShader
    .replace(/^float groundHash[^\n]*\n/m, '')
    .replace(/\bfloat (\w+)\(([^)]*)\)\s*\{/g, (_, name, args) => `function ${name}(${args.replace(/\bfloat /g, '')}) {`)
    .replace(/\bfloat /g, 'let ');
  const prelude = `const {abs,min,max,sin,exp,floor,sqrt,pow}=Math; const clamp=(x,a,b)=>min(b,max(a,x)), mix=(a,b,t)=>a+(b-a)*t, vec2=(a,b)=>[a,b], length=v=>sqrt(v[0]*v[0]+v[1]*v[1]);`;
  return new Function('groundHash', `${prelude}\n${body}\nreturn groundHeight;`)(hash);
}

test('the Vérane runs down Val Verdance from its spring to Lac Vérane, in a channel under its banks', () => {
  let last = Infinity;
  for (let z = RIVER.from + 400; z < RIVER.mouth; z += 37) {
    const x = riverX(z), half = riverHalf(z), surface = riverSurface(z);
    // On the valley's floor.
    assert.ok(Math.abs(x - westValleyCurve(z)) < SHAPES.westValley.floor + 900, `${z}`);
    // The bed is under the water and the banks rise above it.
    assert.ok(groundHeight(x, z) < surface - .3, `bed at ${z}`);
    for (const side of [-1, 1]) assert.ok(groundHeight(x + side * (half + RIVER.bank * .9), z) > surface + .2, `bank at ${z}`);
    last = surface;
  }
  // It reaches the lake's level, and the lake is water.
  assert.ok(Math.abs(riverSurface(RIVER.mouth) - RIVER.level) < .01);
  assert.ok(groundHeight(RIVER.lake.x, RIVER.lake.z) < WATER_LEVEL - 10);
  assert.ok(last < 30);
});

test('it keeps well clear of Verdance Meadow and its graded field', () => {
  const a = AIRPORTS.find(p => p.id === 'verdance-meadow');
  for (let z = a.z - 1700; z <= a.z + 1700; z += 25) assert.ok(Math.abs(riverX(z) - a.x) > 800, `${z}: ${riverX(z) - a.x}`);
});

test('the GLSL twin cuts the same channel and lake', () => {
  const shader = glslAsJs();
  let worst = 0;
  for (let z = RIVER.from - 150; z < RIVER.lake.z + RIVER.lake.rz * 1.4; z += 97) for (const off of [-300, -40, -12, -3, 0, 5, 14, 33, 120]) {
    const x = riverX(Math.min(z, RIVER.to)) + off;
    worst = Math.max(worst, Math.abs(shader(x, z) - groundHeight(x, z)));
  }
  assert.ok(worst < 1e-6, `${worst}`);
});

test('the water is laid flush on the drawn ground and ends in the lake', () => {
  assert.equal(DRAWN_SPACING, WORLD.tileSize / SEGMENTS);
  const sections = riverSections();
  assert.ok(sections.length > 4000);
  for (const s of sections) {
    // Flush on the drawn ground, at every vertex across.
    s.heights.forEach((y, k) => assert.ok(Math.abs(y - RIBBON.lift - drawnHeight(s.x + (k / (RIBBON.across - 1) * 2 - 1) * (s.half + RIBBON.overlap), s.z)) < 1e-6, `${s.z}`));
  }
  const end = sections.at(-1);
  assert.ok(end.z > RIVER.mouth - 600 && groundHeight(end.x, end.z) < WATER_LEVEL);
  const g = riverGeometry(sections);
  assert.equal(g.attributes.position.count, sections.length * RIBBON.across);
  assert.equal(g.index.count, (sections.length - 1) * (RIBBON.across - 1) * 6);
});

test('nothing grows in the river; reeds line it, and no tree stands in it', () => {
  for (let z = RIVER.from + 1000; z < RIVER.mouth - 1000; z += 911) {
    const x = riverX(z), half = riverHalf(z);
    assert.equal(classifyGround(x, z), null);
    assert.equal(classifyGround(x + half + 4, z)?.cover, 'reeds', `${z}`);
    assert.ok(inRiver(x + half + 4, z) && !inRiver(x + half + 60, z));
    assert.ok(nearRiver(x, z));
  }
});

test('the Ligne de Verdance crosses the river on viaducts, clear of the water', async () => {
  const { RAIL_ROUTES } = await import('../src/landmarks.js');
  const line = RAIL_ROUTES.find(r => r.line.name === 'Ligne de Verdance');
  const over = line.samples.filter(p => p.river);
  assert.ok(over.length >= 5);
  for (const p of over) assert.ok(p.y > riverSurface(p.z) + 3 && p.y > groundHeight(p.x, p.z) + 3, `${p.z}`);
});

test('waterfalls spill off both walls of Val Verdance into the river, into the alpine lake and down the Vauclair trough', async () => {
  const { waterfalls, findWaterfalls, mistPuffs, VALLEYS, streamGeometry } = await import('../src/waterfalls.js');
  const falls = waterfalls();
  assert.deepEqual(falls.map(f => [f.x, f.z]), waterfalls().map(f => [f.x, f.z]));
  // The search can be spread over frames: it yields, and finds the same falls.
  const search = findWaterfalls();
  let step, yields = 0;
  while (!(step = search.next()).done) yields++;
  assert.ok(yields > 50);
  assert.deepEqual(step.value.map(f => [f.x, f.z]), falls.map(f => [f.x, f.z]));
  for (const valley of VALLEYS) {
    const mine = falls.filter(f => f.valley === valley.name);
    assert.ok(mine.length >= Math.min(4, valley.count), `${valley.name}: ${mine.length}`);
    for (const f of mine) {
      assert.ok(f.drop > 250 && f.steep > 150, `${valley.name} ${f.drop} ${f.steep}`);
      if (valley.toRiver) assert.equal(f.ends, 'river');
      // Downhill all the way, give or take the drawn ground's creases and the floor's hummocks.
      for (let i = 1; i < f.path.length; i++) assert.ok(f.path[i].y < f.path[i - 1].y + 8, `${valley.name} at ${i}`);
      assert.equal(streamGeometry(f.path, f.ends === 'floor').attributes.position.count, f.path.length * 2);
      assert.equal(mistPuffs(f).length, 6);
    }
  }
  assert.ok(falls.filter(f => f.ends === 'water').length >= 4);
  assert.equal(new Set(falls.filter(f => f.valley === 'Val Verdance').map(f => Math.sign(f.x - riverX(f.z)))).size, 2);
});

test('Lac Vérane has two jetties out from its shores, with boats', async () => {
  const { lakeJetties, jettyGeometry, JETTY } = await import('../src/rivers.js');
  const jetties = lakeJetties();
  assert.equal(jetties.length, JETTY.bearings.length);
  for (const j of jetties) {
    // From the shore out over the water.
    assert.ok(drawnHeight(j.x, j.z) >= WATER_LEVEL);
    assert.ok(groundHeight(j.x + Math.cos(j.angle) * JETTY.length, j.z + Math.sin(j.angle) * JETTY.length) < WATER_LEVEL);
  }
  const g = jettyGeometry(jetties);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.y < WATER_LEVEL + 2 && g.boundingBox.min.y > WATER_LEVEL - 4);
});
