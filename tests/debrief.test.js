import test from 'node:test';
import assert from 'node:assert/strict';
import { countUp, starTimes, debriefFrame, trackPoints, timeline, metricTone, verdictTone } from '../src/debrief-data.js';

test('the score counts up, eased, and lands exactly', () => {
  assert.equal(countUp(0, 1490), 0); assert.equal(countUp(-1, 1490), 0);
  assert.equal(countUp(1.4, 1490), 1490); assert.equal(countUp(9, 1490), 1490);
  const a = countUp(.3, 1490), b = countUp(.7, 1490), c = countUp(1.2, 1490);
  assert.ok(a > 0 && a < b && b < c && c < 1490, 'rising');
  assert.ok(countUp(.7, 1490) > 1490 / 2, 'eased out: past halfway at half time');
  assert.ok(Number.isInteger(countUp(.33, 1490)));
});

test('stars land one after another, only those earned', () => {
  assert.deepEqual(starTimes(0), []);
  assert.deepEqual(starTimes(3), [1.1, 1.42, 1.74]);
  assert.equal(starTimes(5).length, 3);
});

test('the map frames the planned route and the track flown together', () => {
  const planned = [[0, 0], [8000, 0]], flown = [{ x: 0, z: 0 }, { x: 4000, z: 6000 }, { x: 8000, z: 0 }];
  const f = debriefFrame(planned, flown, 1.6);
  assert.ok(Math.abs((f[2] - f[0]) / (f[3] - f[1]) - 1.6) < 1e-9);
  assert.ok(f[0] < 0 && f[2] > 8000 && f[1] < 0 && f[3] > 6000, 'both inside');
  assert.deepEqual(trackPoints([{ x: 1, z: 2 }, { x: NaN, z: 1 }, [3, 4], null]), [[1, 2], [3, 4]]);
  const empty = debriefFrame([], []);
  assert.ok(empty[2] - empty[0] >= 4000);
});

test('the timeline lists reached objectives with times and the ones never reached', () => {
  const steps = timeline([{ name: 'Take off', time: 12.4 }, { name: 'Lanz Gorge', time: 125, failed: true, note: 'Too low' }], 4, ['Take off', 'Lanz Gorge', 'Overhead', 'Land']);
  assert.deepEqual(steps.map(s => [s.n, s.name, s.time, s.state]), [[1, 'Take off', '0:12', 'done'], [2, 'Lanz Gorge', '2:05', 'failed'], [3, 'Overhead', '', 'missed'], [4, 'Land', '', 'missed']]);
  assert.equal(steps[1].note, 'Too low');
  assert.equal(timeline([], 1)[0].name, 'Objective 1');
});

test('readings take a tone', () => {
  assert.equal(metricTone({ label: 'Penalties', value: '0' }), 'good');
  assert.equal(metricTone({ label: 'Penalties', value: '−120' }), 'warn');
  assert.equal(metricTone({ label: 'Pay', value: 'unpaid' }), 'plain');
  assert.equal(metricTone({ label: 'Pay', value: '₣ 5,000' }), 'gold');
  assert.equal(metricTone({ label: 'Time', value: '9:58.0', unit: 'par 10:00.0' }), 'good');
  assert.equal(metricTone({ label: 'Time', value: '10:12.0', unit: 'par 10:00.0' }), 'plain');
  assert.equal(metricTone({ label: 'Precision', value: '500' }), 'good');
  assert.equal(metricTone({ label: 'Finish', value: '1st' }), 'gold');
  assert.equal(verdictTone(true, 3), 'perfect'); assert.equal(verdictTone(true, 1), 'complete'); assert.equal(verdictTone(false, 0), 'ended');
});
