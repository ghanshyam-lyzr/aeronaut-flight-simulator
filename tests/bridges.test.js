import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3, Matrix4, Quaternion } from 'three';
import { buildVillages, roadBridges, groundHeight, BRIDGE, chartRoads } from '../src/world.js';
import { WATER_LEVEL } from '../src/regions.js';

function villages() {
  const scene = new Scene();
  buildVillages(scene);
  return scene;
}
const dispose = scene => scene.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); });

test('a road crossing water gets a bridge from bank to bank, arched to clear the water', () => {
  // Straight across Lake Azure, 70 m between points.
  const line = Array.from({ length: 60 }, (_, i) => [-2400 + i * 70, -2400]);
  const [bridge, ...rest] = roadBridges([line]);
  assert.equal(rest.length, 0);
  const [a, b] = [bridge.path[0], bridge.path.at(-1)];
  assert.ok(groundHeight(...a) > BRIDGE.dry && groundHeight(...b) > BRIDGE.dry, 'both ends on dry ground');
  assert.ok(bridge.path.slice(1, -1).every(p => groundHeight(...p) <= BRIDGE.dry));
  assert.ok(bridge.path.some(p => groundHeight(...p) < WATER_LEVEL));
  assert.equal(bridge.deck(0), bridge.ends[0]); assert.equal(bridge.deck(1), bridge.ends[1]);
  assert.ok(bridge.deck(.5) >= WATER_LEVEL + BRIDGE.clearance[0], `middle at ${bridge.deck(.5).toFixed(1)} m`);
  // A dry road has none, and nor does one that ends in the water.
  assert.equal(roadBridges([line.slice(0, 5)]).length, 0);
  assert.equal(roadBridges([line.slice(0, 30)]).length, 0);
});

test('the world builds its bridges, and no road ribbon lies on the water', () => {
  const scene = villages();
  try {
    const decks = scene.children.filter(m => m.name === 'bridges'), piers = scene.children.find(m => m.name === 'bridge piers');
    assert.equal(decks.length, 2);
    assert.ok(piers.count >= 40, `${piers.count} piers`);
    // Every deck vertex stands clear of the water and within reach of the ground.
    const p = new Vector3(), positions = decks[0].geometry.attributes.position;
    for (let i = 0; i < positions.count; i += 7) {
      p.fromBufferAttribute(positions, i);
      assert.ok(p.y > WATER_LEVEL + 2 && p.y < 70, `deck vertex at ${p.y.toFixed(1)} m`);
    }
    // Piers reach from below the ground up to the deck.
    const m = new Matrix4(), scale = new Vector3();
    for (let i = 0; i < piers.count; i++) {
      piers.getMatrixAt(i, m); m.decompose(p, new Quaternion(), scale);
      assert.ok(p.y < groundHeight(p.x, p.z), 'pier footed in the ground');
      assert.ok(scale.y > 4 && scale.y < 120);
    }
    // The ribbons: no triangle's centre lies over water.
    const roads = scene.children.find(m => m.name === 'roads').geometry, index = roads.index, pos = roads.attributes.position;
    let over = 0;
    for (let t = 0; t < index.count; t += 3) {
      let x = 0, z = 0;
      for (let k = 0; k < 3; k++) { x += pos.getX(index.getX(t + k)) / 3; z += pos.getZ(index.getX(t + k)) / 3; }
      if (groundHeight(x, z) < WATER_LEVEL - 1) over++;
    }
    assert.equal(over, 0, `${over} road triangles over water`);
  } finally { dispose(scene); }
});

test('the chart draws the roads the world builds, stopping at water, and every bridge between two of them', () => {
  const { roads, bridges } = chartRoads();
  let length = 0;
  for (const r of roads) {
    assert.ok(r.points.length >= 2);
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az] = r.points[i - 1], [bx, bz] = r.points[i], step = Math.hypot(bx - ax, bz - az);
      assert.ok(step < 400, 'no run jumps a gap');
      assert.ok(groundHeight((ax + bx) / 2, (az + bz) / 2) > WATER_LEVEL - 1, `no road over water at ${ax.toFixed(0)}, ${az.toFixed(0)}`);
      length += step;
    }
    for (const [x, z] of r.points) assert.ok(x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ, 'its box holds it');
  }
  assert.ok(length > 300000, `${(length / 1000).toFixed(0)} km of road`);
  assert.equal(bridges.length, 3);
  // Each bridge lands on a drawn road at both banks.
  const ends = roads.flatMap(r => r.points);
  for (const b of bridges) for (const [x, z] of [b.points[0], b.points.at(-1)]) assert.ok(ends.some(p => Math.hypot(p[0] - x, p[1] - z) < 1e-6), `bridge end ${x.toFixed(0)}, ${z.toFixed(0)}`);
});

