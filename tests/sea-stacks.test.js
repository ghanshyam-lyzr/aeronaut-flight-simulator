import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL } from '../src/regions.js';
import { AIRPORTS, localCoordinates } from '../src/airports.js';
import { seaStackSpots, buildSeaStacks, STACKS } from '../src/sea-stacks.js';

const spots = seaStackSpots();

test('sea stacks stand in the shallows off real cliffs, apart, and clear of every approach', () => {
  assert.ok(spots.length >= 80 && spots.length <= STACKS.max, `${spots.length} stacks`);
  for (const s of spots) {
    assert.ok(s.base < WATER_LEVEL - STACKS.depth[0] + 1e-9 && s.base > WATER_LEVEL - STACKS.depth[1], 'in the shallows');
    assert.ok(s.h >= STACKS.height[0] && s.h <= STACKS.height[1] && s.r >= STACKS.radius[0]);
    // A cliff within reach: ground well above the sea within the band round it.
    let high = -Infinity;
    for (let k = 0; k < 16; k++) for (const r of [STACKS.near[0], (STACKS.near[0] + STACKS.near[1]) / 2, STACKS.near[1], 100, 180]) high = Math.max(high, groundHeight(s.x + Math.cos(k * Math.PI / 8) * r, s.z + Math.sin(k * Math.PI / 8) * r));
    assert.ok(high > WATER_LEVEL + STACKS.rise, 'by a cliff');
    for (const a of AIRPORTS) {
      const { along, cross } = localCoordinates(a, s.x, s.z);
      assert.ok(!(along > -5000 && along < a.runwayLength + 5000 && Math.abs(cross) < 600), `clear of ${a.id}`);
    }
  }
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    const a = spots[i], b = spots[j];
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > (a.r + b.r) * 1.5, 'apart');
  }
  // The same every run.
  assert.deepEqual(seaStackSpots().map(s => [s.x, s.z]), spots.map(s => [s.x, s.z]));
});

test('they are one mesh, from below the sea bed to their tops above the water', () => {
  const scene = new Scene(), mesh = buildSeaStacks(scene, spots.slice(0, 20));
  try {
    assert.equal(scene.children.length, 1);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    assert.ok(box.min.y < Math.min(...spots.slice(0, 20).map(s => s.base)), 'footed below the bed');
    assert.ok(Math.abs(box.max.y - Math.max(...spots.slice(0, 20).map(s => WATER_LEVEL + s.h))) < 1e-3, 'tops where they should be');
    assert.ok(mesh.geometry.attributes.color && mesh.material.flatShading);
  } finally { mesh.geometry.dispose(); mesh.material.dispose(); }
});

test('sea arches join a few stacks to their cliffs: one foot by the stack, the other on dry ground, clear of the approaches', async () => {
  const { seaArchSpots, ARCHES } = await import('../src/sea-stacks.js');
  const arches = seaArchSpots(spots);
  assert.ok(arches.length >= 5 && arches.length <= ARCHES.max, `${arches.length} arches`);
  for (const a of arches) {
    assert.ok(a.half * 2 >= ARCHES.span[0] - 1e-9 && a.half * 2 <= ARCHES.span[1] + 1e-9);
    const ends = [-1, 1].map(k => [a.x + Math.cos(a.yaw) * a.half * k, a.z + Math.sin(a.yaw) * a.half * k]);
    // One end at a stack, the other on the land the arch reaches.
    assert.ok(spots.some(s => Math.hypot(s.x - ends[0][0], s.z - ends[0][1]) < 1), 'from a stack');
    assert.ok(groundHeight(...ends[1]) > WATER_LEVEL + 12, 'to the cliff');
    for (const f of AIRPORTS) {
      const { along, cross } = localCoordinates(f, a.x, a.z);
      assert.ok(!(along > -5000 && along < f.runwayLength + 5000 && Math.abs(cross) < 600));
    }
  }
});
