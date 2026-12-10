import test from 'node:test';
import assert from 'node:assert/strict';
import { standWorker, groveTrees, hedgerowTrees, GROVE_CELLS, HEDGE_CELLS } from '../src/world.js';

// A stand-in for stand-worker.js: it records what it is asked and answers when told to.
function fakeWorker() {
  const fake = { posted: [], terminated: false, postMessage(message) { fake.posted.push(message); }, terminate() { fake.terminated = true; } };
  fake.answer = (key, trees) => fake.onmessage({ data: { key, trees } });
  return fake;
}

test('the stands\' worker is asked once per stand, and hands back what it planted with the stand it was asked for', () => {
  const worker = fakeWorker(), stands = standWorker(() => worker);
  const grove = { key: 7, i: 3, j: 4, distance: 120, layer: { index: 2 } }, hedge = { key: 9, i: 1, j: 2, distance: 400, layer: { index: 1 } };
  stands.request(grove); stands.request(grove); stands.request(hedge);
  assert.deepEqual(worker.posted, [{ key: 7, layer: 2, i: 3, j: 4 }, { key: 9, layer: 1, i: 1, j: 2 }]);
  assert.ok(stands.working && stands.waiting);
  worker.answer(7, [[1, 2, 3, .5, .5]]);
  worker.answer(7, [[9, 9, 9, .5, .5]]); // a second answer for the same stand is ignored
  assert.deepEqual(stands.take(), [[grove, [[1, 2, 3, .5, .5]]]]);
  assert.deepEqual(stands.take(), []);
  // What is still out comes back for the main thread to plant (world finish()), and its late answer is dropped.
  assert.deepEqual(stands.reclaim(), [hedge]);
  worker.answer(9, []);
  assert.deepEqual(stands.take(), []);
  assert.ok(!stands.waiting);
});

test('a failed worker stops taking stands and says so, so the main thread plants them again', () => {
  const worker = fakeWorker();
  let failures = 0;
  const stands = standWorker(() => worker, () => failures++);
  stands.request({ key: 1, i: 0, j: 0, layer: { index: 0 } });
  worker.onerror({ preventDefault() {} });
  assert.equal(failures, 1);
  assert.ok(!stands.working && worker.terminated && !stands.waiting);
  stands.request({ key: 2, i: 0, j: 0, layer: { index: 0 } });
  assert.equal(worker.posted.length, 1);
  assert.equal(standWorker(() => { throw new Error('no workers'); }), null);
  assert.equal(standWorker(null), null);
});

test('a cell\'s trees are the same every time they are planted, wherever that is', () => {
  // The worker and the main thread call the same functions: planting must not depend on what was planted before.
  const i = Math.floor(GROVE_CELLS / 2), j = Math.floor(GROVE_CELLS / 2) + 1, hi = Math.floor(HEDGE_CELLS / 2), hj = hi;
  const first = [groveTrees(i, j), hedgerowTrees(hi, hj)];
  groveTrees(i + 1, j); hedgerowTrees(hi, hj + 1);
  assert.deepEqual([groveTrees(i, j), hedgerowTrees(hi, hj)], first);
  assert.deepEqual(structuredClone(first), first, 'and they survive the trip from the worker');
});
