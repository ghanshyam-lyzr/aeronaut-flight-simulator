import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET, boatRoutes, boatPose, loopLength } from '../src/boats.js';
import { groundHeight } from '../src/terrain.js';
import { WATER_LEVEL, regionAt } from '../src/regions.js';

const routes = boatRoutes();

test('a fleet of yachts and launches, the same every time', () => {
  assert.equal(routes.length, FLEET.boats);
  assert.deepEqual(boatRoutes().slice(0, 20), routes.slice(0, 20));
  const sail = routes.filter(r => r.sail).length;
  assert.ok(sail > routes.length * .45 && sail < routes.length * .8, `${sail} yachts`);
  // The lakes get boats, not only the open sea.
  const lakes = routes.filter(r => ['southern-basin', 'central-valley'].includes(regionAt(r.x, r.z)?.id)).length;
  assert.ok(lakes > 80, `${lakes} on the lakes`);
});

test('every boat keeps to open water all the way round its loop', () => {
  for (const route of routes) for (let t = 0; t < 2000; t += 37) {
    const { x, z } = boatPose(route, t);
    assert.ok(groundHeight(x, z) < WATER_LEVEL - 1, `boat aground at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('boats move at their speed, bow first', () => {
  for (const route of routes.slice(0, 40)) {
    // Faster down the long sides of the loop, slower round its ends: the right speed on average.
    const lap = loopLength(route) / Math.abs(route.speed), steps = 400;
    let moved = 0;
    for (let k = 0; k < steps; k++) { const p = boatPose(route, k * lap / steps), q = boatPose(route, (k + 1) * lap / steps); moved += Math.hypot(q.x - p.x, q.z - p.z); }
    assert.ok(Math.abs(moved / lap - Math.abs(route.speed)) < Math.abs(route.speed) * .02, `${(moved / lap).toFixed(2)} m/s at ${route.speed.toFixed(2)}`);
    const a = boatPose(route, 100), b = boatPose(route, 100.5);
    const along = Math.atan2(b.z - a.z, b.x - a.x), off = Math.abs(Math.atan2(Math.sin(along - a.heading), Math.cos(along - a.heading)));
    assert.ok(off < .15, `heading off by ${off.toFixed(2)}`);
  }
});
