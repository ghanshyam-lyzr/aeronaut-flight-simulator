import test from 'node:test';
import assert from 'node:assert/strict';
import { onLandmark, nearChurch, LANDMARK_DISCS, CHURCHES, CHURCH } from '../src/landmarks.js';
import { regionAt, REGIONS, WORLD } from '../src/regions.js';
import { regionIdAt } from '../src/world.js';

// onLandmark the slow way: brute force over every disc: churches, structures, and the cable lines' stations, pylons and corridors.
// The discs sorted by x, so each point checks only those within the widest radius of it.
const byX = [...LANDMARK_DISCS].sort((a, b) => a[0] - b[0]), widest = Math.max(...LANDMARK_DISCS.map(d => d[2]));
const firstFrom = x => { let lo = 0, hi = byX.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (byX[mid][0] < x) lo = mid + 1; else hi = mid; } return lo; };
const reference = {
  onLandmark: (x, z) => {
    for (let i = firstFrom(x - widest); i < byX.length && byX[i][0] <= x + widest; i++) {
      const [lx, lz, r] = byX[i];
      if (Math.abs(x - lx) < r && Math.abs(z - lz) < r && Math.hypot(x - lx, z - lz) < r) return true;
    }
    return false;
  },
};

test('onLandmark answers exactly as before, at and around every church and structure', () => {
  let inside = 0, checked = 0;
  // Every church and structure, and every fiftieth pylon, corridor and track disc (their neighbours overlap).
  for (const [x, z, r] of LANDMARK_DISCS.filter((d, i) => i % 50 === 0 || d[2] > 14)) {
    // A grid over the landmark's square and a ring just around it, through every cell edge nearby.
    for (let u = -1.3; u <= 1.3; u += .05) for (let v = -1.3; v <= 1.3; v += .05) {
      const px = x + u * r, pz = z + v * r, got = onLandmark(px, pz);
      assert.equal(got, reference.onLandmark(px, pz), `${px}, ${pz}`); inside += got; checked++;
    }
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) assert.equal(onLandmark(x + dx, z + dz), reference.onLandmark(x + dx, z + dz));
  }
  // And on cell boundaries and across the whole world.
  let seed = 7;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < 200000; k++) {
    const x = (random() - .5) * WORLD.size * 1.1, z = (random() - .5) * WORLD.size * 1.1;
    assert.equal(onLandmark(x, z), reference.onLandmark(x, z)); checked++;
  }
  for (let k = -200; k <= 200; k++) assert.equal(onLandmark(k * 512, 46220), reference.onLandmark(k * 512, 46220));
  assert.ok(inside > 1000 && checked > 200000, `${inside} of ${checked} points on a landmark`);
});

test("the forest's regionIdAt matches regionAt, including region edges and outside the world", () => {
  const xs = new Set(), zs = new Set();
  for (const { bounds: [x0, z0, x1, z1] } of REGIONS) for (const d of [-1, -1e-9, 0, 1e-9, 1]) { xs.add(x0 + d); xs.add(x1 + d); zs.add(z0 + d); zs.add(z1 + d); }
  for (const e of [WORLD.minX, WORLD.maxX]) for (const d of [-1, 0, 1]) { xs.add(e + d); zs.add(e + d); }
  for (const x of xs) for (const z of zs) assert.equal(regionIdAt(x, z), regionAt(x, z)?.id, `${x}, ${z}`);
  for (let x = WORLD.minX - 2000; x <= WORLD.maxX + 2000; x += 977) for (let z = WORLD.minZ - 2000; z <= WORLD.maxZ + 2000; z += 983)
    assert.equal(regionIdAt(x, z), regionAt(x, z)?.id, `${x}, ${z}`);
});

test('nearChurch answers exactly as before, around every church and across the world', () => {
  const before = (x, z) => CHURCHES.some(c => Math.hypot(x - c.x, z - c.z) < CHURCH.clear);
  let near = 0, checked = 0;
  for (const c of CHURCHES) for (let u = -1.4; u <= 1.4; u += .02) for (let v = -1.4; v <= 1.4; v += .02) {
    const x = c.x + u * CHURCH.clear, z = c.z + v * CHURCH.clear, got = nearChurch(x, z);
    assert.equal(got, before(x, z), `${x}, ${z}`); near += got; checked++;
  }
  let seed = 11;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < 100000; k++) { const x = (random() - .5) * 150000, z = (random() - .5) * 150000; assert.equal(nearChurch(x, z), before(x, z)); checked++; }
  assert.ok(CHURCHES.length > 10 && near > 5000, `${near} of ${checked} points near a church`);
});
