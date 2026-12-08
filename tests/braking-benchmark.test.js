import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { benchmarkBrakes, compareBrakingReports } from '../scripts/benchmark-brakes.js';
import { LIMITS } from '../scripts/benchmark-handling.js';

const report = await benchmarkBrakes({ aircraft: ['trainer', 'widebody'], repeats: 2 });
const clone = () => structuredClone(report);
const taxi = await benchmarkBrakes({ aircraft: ['trainer', 'widebody', 'racer'], repeats: 2, power: 'taxi' });

test('braking recordings replay on explicit engines with complete clocks, ground state and provenance', () => {
  assert.equal(report.conditions.power, 'idle');
  assert.equal(report.checks.passed, true, JSON.stringify(report.checks.failures));
  assert.equal(report.runs.length, 2 * 3 * 2 * 3);
  assert.ok(report.checks.backendWorstAbsolute < LIMITS.backendAbsolute);
  for (const key of ['harnessSha256', 'sourceSha256', 'wasmSha256', 'comparatorSha256']) assert.match(report.provenance[key], /^[a-f0-9]{64}$/);
  assert.equal(report.units.brake, 'fraction'); assert.equal(report.units.pressureTimeS, 's');
  for (const run of report.runs) {
    assert.equal(new Set(run.repeatSha256).size, 1);
    assert.equal(run.repeatSha256.length, 2);
    assert.ok(run.slices >= 16 * 120);
    assert.ok(run.minSliceS > 0 && run.maxSliceS <= 1 / 120 + 1e-12);
    assert.ok(run.trace.length >= 60);
    const initial = report.conditions.initials.find(i => i.aircraft === run.aircraft);
    assert.equal(run.trace[0].numbers.speed, initial.speed);
    assert.equal(run.trace[0].numbers.airspeed, initial.speed);
    assert.equal(run.trace[0].numbers['velocity.z'], -initial.speed);
    for (const sample of run.trace) {
      assert.equal(sample.flags.grounded, true); assert.equal(sample.flags.crashed, false);
      assert.equal(sample.numbers['position.y'], initial.position[1]);
      assert.equal(sample.numbers.spool, 0);
    }
    assert.ok(Math.abs(run.trace.at(-1).numbers.flightTime - 16) < LIMITS.clockS);
  }
});

test('coast follows the existing exponential speed law; held brakes stop; recorded release has no residual pressure', () => {
  for (const run of report.runs) {
    const initial = report.conditions.initials.find(i => i.aircraft === run.aircraft);
    const scenario = report.conditions.scenarios.find(s => s.id === run.scenario);
    assert.ok(Math.abs(run.peaks.pressureTimeS - scenario.pressureTimeS) < LIMITS.clockS);
    assert.ok(run.peaks.firstBelowThresholdS > 0 && run.peaks.firstBelowThresholdS < 16);
    assert.ok(run.peaks.firstBelowThresholdDistanceM > 0);
    if (run.scenario === 'coast') {
      for (const sample of run.trace) assert.ok(Math.abs(sample.numbers.speed - initial.speed * Math.exp(-0.35 * sample.numbers.flightTime)) < LIMITS.backendAbsolute);
    } else if (run.scenario === 'held') {
      assert.equal(run.trace.at(-1).numbers.speed, 0);
      const stopped = run.trace.findIndex(s => s.numbers.speed === 0);
      assert.ok(stopped > 0); assert.ok(run.trace.slice(stopped).every(s => s.numbers.speed === 0));
    } else {
      assert.ok(run.trace.some(s => s.numbers.brake > 0));
      assert.ok(run.trace.filter(s => s.time >= 1.013 + 1 / 120).every(s => s.numbers.brake === 0));
    }
  }
  assert.equal(report.cadenceDifferences.length, 2 * 3 * 2 * 2);
});

test('matched baseline comparison detects sampled, metric and unsampled replay changes', () => {
  const before = clone(); before.provenance.commit = 'a'.repeat(40);
  assert.equal(compareBrakingReports(report, before).unchanged, true);
  before.runs[0].trace[2].numbers.speed += 0.01;
  assert.equal(compareBrakingReports(report, before).unchanged, false);
  const metric = clone(); metric.runs[0].peaks.maxBrake += 0.1;
  assert.equal(compareBrakingReports(report, metric).unchanged, false);
  const betweenSamples = clone(); betweenSamples.runs[0].repeatSha256.fill('b'.repeat(64));
  const comparison = compareBrakingReports(report, betweenSamples);
  assert.equal(comparison.unchanged, false);
  assert.deepEqual(comparison.changedReplayRuns, [report.runs[0].id]);
});

test('comparison rejects unlike experiments and incomplete or failed evidence', () => {
  for (const mutate of [
    b => { b.conditions.scenarios[1].events[0][0] += 0.001; },
    b => { b.environment.node = 'v0'; },
    b => { b.provenance.comparatorSha256 = 'c'.repeat(64); },
    b => { b.checks.passed = false; },
    b => { b.runs.pop(); },
    b => { b.runs[0].trace.pop(); },
    b => { delete b.runs[0].trace[0].numbers.brake; },
    b => { b.runs[0].trace[0].numbers.brake = null; },
    b => { b.runs[0].repeatSha256.pop(); },
    b => { b.runs[0].repeatSha256[1] = 'd'.repeat(64); },
  ]) {
    const b = clone(); mutate(b); assert.throws(() => compareBrakingReports(report, b));
  }
});

test('comparison requires the declared run matrix even when both reports omit the same evidence', () => {
  for (const remove of [runs => [], runs => runs.slice(1)]) {
    const current = clone(), baseline = clone();
    current.runs = remove(current.runs); baseline.runs = remove(baseline.runs);
    assert.throws(() => compareBrakingReports(current, baseline), /braking runs/);
  }
  const duplicated = clone();
  duplicated.runs[0] = structuredClone(duplicated.runs[1]);
  assert.throws(() => compareBrakingReports(duplicated, report), /braking runs/);
  const mislabeled = clone();
  mislabeled.runs[0].aircraft = 'widebody';
  assert.throws(() => compareBrakingReports(mislabeled, report), /braking runs/);
});

test('comparison requires complete sampling windows independently in both braking reports', () => {
  for (const original of [report, taxi]) for (const mutate of [
    run => { run.trace = []; },
    run => { run.trace.pop(); },
    run => { run.trace.shift(); },
    run => { run.trace.splice(2, 1); },
    run => { run.trace[2] = structuredClone(run.trace[1]); },
    run => { run.trace.at(-1).time += 0.01; },
  ]) {
    const current = structuredClone(original), baseline = structuredClone(original);
    mutate(current.runs[0]); mutate(baseline.runs[0]);
    assert.throws(() => compareBrakingReports(current, baseline), /braking samples/);
  }
});

test('comparison rejects missing or stale derived cadence diagnostics in either report', () => {
  for (const original of [report, taxi]) {
    const reordered = structuredClone(original);
    reordered.cadenceDifferences.reverse();
    reordered.cadenceDifferences = reordered.cadenceDifferences.map(row => Object.fromEntries(Object.entries(row).reverse()));
    assert.equal(compareBrakingReports(original, reordered).unchanged, true);
  }
  for (const original of [report, taxi]) for (const mutate of [
    r => { delete r.cadenceDifferences; },
    r => { r.cadenceDifferences = []; },
    r => { r.cadenceDifferences.pop(); },
    r => { r.cadenceDifferences[0] = structuredClone(r.cadenceDifferences[1]); },
    r => { r.cadenceDifferences[0].endpointPositionM += 1; },
    r => { r.cadenceDifferences[0].stoppingTimeDifferenceS = 99; },
    r => { r.cadenceDifferences[0].stoppingDistanceDifferenceM = 99; },
  ]) {
    const changed = structuredClone(original); mutate(changed);
    assert.throws(() => compareBrakingReports(changed, original), /braking cadence/);
    assert.throws(() => compareBrakingReports(original, changed), /braking cadence/);
  }
  const staleSource = clone(); staleSource.runs[0].peaks.firstBelowThresholdDistanceM += 0.1;
  assert.throws(() => compareBrakingReports(staleSource, report), /braking cadence/);
});

test('braking diagnostics reject rotorcraft, duplicate aircraft and invalid repeats', async () => {
  for (const aircraft of [['tandem'], ['missing'], ['trainer', 'trainer'], []]) await assert.rejects(benchmarkBrakes({ aircraft }), /fixed-wing/);
  for (const power of ['runup', null, 0]) await assert.rejects(benchmarkBrakes({ power }), /power/);
  for (const repeats of [1, 0, 21, NaN, 2.5]) await assert.rejects(benchmarkBrakes({ repeats }), /repeats/);
});

test('CLI returns success for matching evidence, failure for a changed replay, and configuration errors separately', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'aeronaut-braking-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const baseline = join(directory, 'baseline.json'), output = join(directory, 'output.json');
  await writeFile(baseline, JSON.stringify(report));
  const args = ['scripts/benchmark-brakes.js', '--aircraft', 'trainer,widebody', '--repeats', '2', '--baseline', baseline, '--output', output];
  let result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, true);
  const changed = clone(); changed.runs[0].repeatSha256.fill('e'.repeat(64));
  await writeFile(baseline, JSON.stringify(changed));
  result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, false);
  result = spawnSync(process.execPath, ['scripts/benchmark-brakes.js', '--repeats', '1'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /repeats/);
});


test('taxi recordings hold fixed power, stay stopped against held brakes, then roll again on release', () => {
  assert.equal(taxi.conditions.power, 'taxi');
  assert.equal(taxi.checks.passed, true, JSON.stringify(taxi.checks.failures));
  assert.equal(taxi.runs.length, 3 * 3 * 2 * 3);
  assert.equal(taxi.conditions.scenarios.at(-1).events.at(-1)[0], 12.013);
  for (const run of taxi.runs) {
    assert.equal(new Set(run.repeatSha256).size, 1);
    assert.equal(run.trace[0].numbers.speed, 5);
    assert.ok(run.trace.every(s => s.numbers.throttle === 0.3 && s.numbers.spool === 0.3));
    const observed = run.peaks.stoppingThresholdObserved;
    const end = run.trace.at(-1).numbers;
    if (run.scenario === 'coast') {
      assert.equal(observed, 0);
      assert.equal(run.peaks.firstBelowThresholdS, taxi.conditions.durationS, 'censored observation, not a stop');
      assert.ok(run.trace.every(s => s.numbers.speed > 1));
    } else {
      assert.equal(observed, 1);
      assert.ok(run.peaks.firstBelowThresholdS < 12.013);
      const beforeRelease = run.trace.filter(s => s.time <= 12.013).at(-1);
      assert.equal(beforeRelease.numbers.speed, 0);
      const stopped = run.trace.findIndex(s => s.numbers.speed === 0);
      assert.ok(stopped > 0);
      assert.ok(run.trace.slice(stopped).filter(s => s.time <= 12.013).every(s => s.numbers.speed === 0));
      if (run.scenario === 'held') assert.equal(end.speed, 0);
      else {
        assert.ok(run.trace.filter(s => s.time >= 12.013 + 1 / 120).every(s => s.numbers.brake === 0));
        assert.ok(end.speed > 1);
        assert.ok(end.distance > beforeRelease.numbers.distance);
      }
    }
    const scenario = taxi.conditions.scenarios.find(s => s.id === run.scenario);
    assert.ok(Math.abs(run.peaks.pressureTimeS - scenario.pressureTimeS) < LIMITS.clockS);
  }
  for (const d of taxi.cadenceDifferences.filter(d => d.id.includes('/coast/'))) {
    assert.equal(d.stoppingTimeDifferenceS, null); assert.equal(d.stoppingDistanceDifferenceM, null);
  }
  assert.equal(compareBrakingReports(taxi, structuredClone(taxi)).unchanged, true);
  assert.throws(() => compareBrakingReports(taxi, report), /Incompatible/);
  const mislabeled = structuredClone(taxi); mislabeled.runs[0].peaks.stoppingThresholdObserved = 1;
  assert.equal(compareBrakingReports(taxi, mislabeled).unchanged, false);
});

test('CLI selects taxi recordings explicitly and rejects an unknown power condition', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'aeronaut-taxi-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, 'output.json');
  let result = spawnSync(process.execPath, ['scripts/benchmark-brakes.js', '--aircraft', 'trainer', '--repeats', '2', '--power', 'taxi', '--output', output], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const emitted = JSON.parse(await readFile(output, 'utf8'));
  assert.equal(emitted.conditions.power, 'taxi'); assert.equal(emitted.checks.passed, true);
  result = spawnSync(process.execPath, ['scripts/benchmark-brakes.js', '--power', 'runup'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /power/);
});
