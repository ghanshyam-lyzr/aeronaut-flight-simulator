import test from 'node:test';
import assert from 'node:assert/strict';
import { ALPINE, alpineReach, groundHeight, valleyCurve } from '../src/terrain.js';
import { CORE, WORLD, AIRPORT_SITES } from '../src/regions.js';
import { AIRPORTS } from '../src/airports.js';

const slope = (x, z) => Math.hypot(groundHeight(x + 40, z) - groundHeight(x - 40, z), groundHeight(x, z + 40) - groundHeight(x, z - 40)) / 80;

test('the outer ranges are alpine: high ground beyond the original world is steep, with sharp crests', () => {
  const slopes = [];
  for (let z = WORLD.minZ + 2000; z < WORLD.maxZ - 2000; z += 613) for (let x = WORLD.minX + 2000; x < WORLD.maxX - 2000; x += 613) {
    if (Math.max(Math.abs(x), Math.abs(z)) < CORE.maxX + ALPINE.edge + 2000 || groundHeight(x, z) < 1800) continue;
    slopes.push(slope(x, z));
  }
  slopes.sort((a, b) => a - b);
  assert.ok(slopes.length > 5000);
  // Before the crests the median was 1.17 (a 49.5° fall over 80 m); now the faces are a third steeper.
  assert.ok(slopes[Math.floor(slopes.length / 2)] > 1.4, `median ${slopes[Math.floor(slopes.length / 2)].toFixed(2)}`);
});

test('the original world\'s own ranges are alpine too, away from its valley', () => {
  const slopes = [];
  for (let z = CORE.minZ + 1000; z < CORE.maxZ - 1000; z += 431) for (let x = CORE.minX + 1000; x < CORE.maxX - 1000; x += 431) {
    if (Math.abs(x - valleyCurve(z)) < 9000 || groundHeight(x, z) < 1800) continue;
    slopes.push(slope(x, z));
  }
  slopes.sort((a, b) => a - b);
  assert.ok(slopes.length > 5000);
  // Before the crests the median was 1.22; now 1.67.
  assert.ok(slopes[Math.floor(slopes.length / 2)] > 1.45, `median ${slopes[Math.floor(slopes.length / 2)].toFixed(2)}`);
});

test('the crests ease off over every field\'s runway and finals, and leave the original valley as it was', () => {
  for (const a of [...AIRPORTS, ...AIRPORT_SITES]) {
    // On the runway and its extended centreline out to the guarded reach, and a little either side, none at all.
    for (let d = -a.runwayLength / 2 - ALPINE.approach; d <= a.runwayLength / 2 + ALPINE.approach; d += 250) for (const cross of [-ALPINE.guard[0] * .9, 0, ALPINE.guard[0] * .9]) {
      const x = a.x + d * Math.sin(a.heading) + cross * Math.cos(a.heading), z = a.z - d * Math.cos(a.heading) + cross * Math.sin(a.heading);
      assert.ok(alpineReach(x, z) < 1e-12, `${a.id} at ${d}, ${cross}`);
    }
  }
  // Inside the original world, none within ALPINE.valley[0] (less the line's wobble) of the original valley's line,
  // whose walls stay bit for bit (world-regions.test.js pins them within 5.5 km).
  for (let k = 0; k < 400; k++) {
    const z = (k * 104729 % 691 / 690 - .5) * CORE.size, x = valleyCurve(z) + (k * 7919 % 701 / 700 - .5) * 2 * (ALPINE.valley[0] - 150);
    assert.equal(alpineReach(x, z), 0, `${x}, ${z}`);
  }
  // Well away from the fields, beyond the Divide and on the original world's own ranges, the crests stand in full.
  assert.equal(alpineReach(-62000, -2000), 1);
  assert.equal(alpineReach(-14000, -20000), 1);
});

test('the faces are fluted with couloirs and stepped with rock bands: rougher at the scale of a few hundred metres', () => {
  assert.ok(ALPINE.couloir > 200 && ALPINE.depth > 50 && ALPINE.band > 100 && ALPINE.bands > 0 && ALPINE.bands < 1);
  const rough = [];
  for (let z = WORLD.minZ + 3000; z < WORLD.maxZ - 3000; z += 517) for (let x = WORLD.minX + 3000; x < WORLD.maxX - 3000; x += 517) {
    if (Math.abs(x - valleyCurve(z)) < 9000 && Math.max(Math.abs(x), Math.abs(z)) < CORE.maxX) continue;
    const h = groundHeight(x, z);
    if (h < 1800) continue;
    const d = 110, hx = groundHeight(x + d, z) + groundHeight(x - d, z) - 2 * h, hz = groundHeight(x, z + d) + groundHeight(x, z - d) - 2 * h;
    rough.push(Math.hypot(hx, hz));
  }
  rough.sort((a, b) => a - b);
  // The crests alone gave a median bend of 157 m over 110 m; the couloirs and bands raise it to 171.
  assert.ok(rough[Math.floor(rough.length / 2)] > 165, `median ${rough[Math.floor(rough.length / 2)].toFixed(1)}`);
});
