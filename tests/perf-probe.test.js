import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PROBE_VIEWS, PROBE_PARTS, partOf, median, frameTimer, runProbe } from '../src/perf-probe.js';

const named = (name, extra = {}) => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), { name }, extra);

test('the probe sorts the world into its parts by what each object is', () => {
  const terrain = new THREE.MeshStandardMaterial(), tile = Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), terrain), { userData: { coarse: {} } });
  const block = new THREE.Mesh(new THREE.BufferGeometry(), terrain), stand = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 1);
  const part = o => PROBE_PARTS[partOf(o, terrain)]?.[0];
  assert.equal(part(tile), 'Terrain'); assert.equal(part(block), 'Terrain', 'blocks share the tiles\' material');
  assert.equal(part(named('lake')), 'Water'); assert.equal(part(named('volumetric-clouds-composite')), 'Clouds'); assert.equal(part(new THREE.Sprite()), 'Clouds');
  assert.equal(part(stand), 'Forest'); assert.equal(part(named('ground cover')), 'Ground cover');
  for (const name of ['villages', 'city', 'roads', 'landmarks']) assert.equal(part(named(name)), 'Towns and roads');
  for (const name of ['traffic', 'birds', 'herds']) assert.equal(part(named(name)), 'Traffic and life');
  assert.equal(partOf(new THREE.HemisphereLight()), -1);
  assert.equal(PROBE_VIEWS.length, 3);
  assert.equal(median([5, 1, 3]), 3); assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('each part costs the frame with it minus the frame without it, and everything is shown again after', async () => {
  globalThis.requestAnimationFrame ??= f => setTimeout(f, 0);
  const scene = new THREE.Scene(), lake = named('lake'), city = named('city'), light = new THREE.HemisphereLight();
  scene.add(lake, city, light);
  // A frame costs 10 ms, the lake 4 and the city 1 (the clock path: no GPU timer).
  let now = 0; const realNow = performance.now; performance.now = () => now;
  const gl = { getExtension: () => null, readPixels() {}, RGBA: 0, UNSIGNED_BYTE: 0 };
  const renderer = { getContext: () => gl, domElement: { width: 640, height: 360 }, render() { now += 5 + (lake.visible ? 4 : 0) + (city.visible ? 1 : 0); } };
  const places = [];
  try {
    assert.equal(frameTimer(renderer).method, 'clock');
    const result = await runProbe({ renderer, scene, camera: new THREE.PerspectiveCamera(), place: (...p) => places.push(p), settle: async () => {}, quality: 'high' });
    assert.equal(result.views.length, 3); assert.equal(places.length, 3);
    for (const view of result.views) {
      assert.equal(view.ms, 10);
      assert.deepEqual(view.parts.map(p => [p.name, p.ms]), [['Water', 4], ['Towns and roads', 1]]);
    }
    assert.ok(lake.visible && city.visible && light.visible);
    assert.deepEqual(result.size, [640, 360]);
  } finally { performance.now = realNow; }
});

test('the flight probe times the world\'s update per frame along the route, following the ground', async () => {
  const { runFlightProbe, frameStats, FLIGHT_ROUTE } = await import('../src/perf-probe.js');
  const route = { ...FLIGHT_ROUTE, seconds: .5 }, seen = [];
  let now = 0; const realNow = performance.now; performance.now = () => now;
  try {
    const result = await runFlightProbe({ route, pause: 0, Vector3: THREE.Vector3, ground: x => x > 950 ? 2000 : 0,
      update: (dt, t, p) => { seen.push(p.y); now += seen.length % 10 ? 3 : 20; } });
    assert.equal(result.times.length, 30);
    assert.equal(result.stats.over16, 3); assert.equal(result.stats.max, 20); assert.equal(result.stats.median, 3);
    assert.ok(seen.every(y => y >= route.from[1]));
    assert.ok(seen.some(y => y === 2000 + route.above), 'over high ground it climbs to keep its height above it');
  } finally { performance.now = realNow; }
  assert.deepEqual(frameStats([1, 2, 30]).over16, 1);
});
