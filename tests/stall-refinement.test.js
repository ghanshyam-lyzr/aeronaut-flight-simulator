import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { attitudeDifference, measureStallRefinement, compareRefinementReports } from '../scripts/measure-stall-refinement.js';
import { measureStallCrossing } from '../scripts/measure-stall-crossing.js';
import { LIMITS } from '../scripts/benchmark-handling.js';

const report = await measureStallRefinement({ aircraft: ['trainer', 'jet'], repeats: 2 });
const clone = () => structuredClone(report);

test('quaternion differences identify signs and retain small-angle precision with an exact self zero', () => {
  const q = [0.1, 0.2, 0.3, 0.4];
  assert.equal(attitudeDifference(q, q), 0);
  assert.equal(attitudeDifference(q, q.map(v => -v)), 0);
  for (const angle of [1e-10, 1e-5, Math.PI / 2, Math.PI]) {
    const turn = [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)];
    assert.ok(Math.abs(attitudeDifference([0, 0, 0, 1], turn) - angle) < 1e-15);
    assert.ok(Math.abs(attitudeDifference([0, 0, 0, 2], turn.map(v => -3 * v)) - angle) < 1e-15);
  }
  for (const bad of [[0, 0, 0, 0], [0, 0, NaN, 1], [0, 0, Infinity, 1], [0, 1]]) {
    assert.throws(() => attitudeDifference(bad, [0, 0, 0, 1]), /quaternion/);
  }
});

test('refinement preserves all clocks, repeats, per-slice engine parity and the finest reference', () => {
  assert.equal(report.checks.passed, true, JSON.stringify(report.checks.failures));
  assert.equal(report.runs.length, 2 * 2 * 7);
  assert.ok(report.checks.backendWorstAbsolute <= LIMITS.backendAbsolute);
  assert.equal(report.conditions.referenceCadence, '1920hz');
  for (const run of report.runs) {
    assert.equal(new Set(run.repeatSha256).size, 1);
    assert.equal(run.trace.length, 17);
    assert.equal(run.trace[0].time, 0); assert.equal(run.trace.at(-1).time, 4);
    assert.ok(Math.abs(run.trace.at(-1).numbers.flightTime - 4) < LIMITS.clockS);
    assert.ok(run.peaks.firstStallS > 0 && run.peaks.firstExitS > run.peaks.firstStallS);
    const cadence = report.conditions.cadences.find(c => c.id === run.cadence);
    assert.ok(run.peaks.maxSliceS <= Math.min(Math.max(...cadence.stepsS), 1 / 120) + LIMITS.clockS);
    assert.ok(run.trace.every(s => !s.flags.grounded && !s.flags.crashed));
    const d = report.differencesToReference.find(d => d.id === run.id);
    assert.equal(d.reference, `${run.aircraft}/${run.backend}/1920hz`);
    if (run.cadence === '1920hz') {
      for (const key of ['positionM', 'attitudeRad', 'speedMps', 'verticalSpeedMps', 'spoolDifference', 'exitObservationS']) assert.equal(d[key], 0);
    }
  }
  const coarse = report.runs.find(r => r.id === 'jet/javascript/120hz');
  const fine = report.runs.find(r => r.id === 'jet/javascript/1920hz');
  assert.ok(fine.peaks.maxSliceS < coarse.peaks.maxSliceS);
  assert.ok(fine.peaks.slices > coarse.peaks.slices * 10, 'frames actually refine physics slices');
});

test('shared render cadences reproduce the established low-speed experiment observations', async () => {
  const previous = await measureStallCrossing({ aircraft: ['trainer'], repeats: 2 });
  assert.equal(previous.checks.passed, true);
  assert.deepEqual(report.conditions.initials[0], previous.conditions.initials[0]);
  assert.deepEqual(report.conditions.events, previous.conditions.events);
  for (const old of previous.runs) {
    const run = report.runs.find(r => r.id === old.id);
    assert.equal(run.peaks.firstStallS, old.firstStallS); assert.equal(run.peaks.firstExitS, old.firstExitS);
    const indexed = new Map(old.trace.map(s => [s.time, s]));
    for (const sample of run.trace) {
      const before = indexed.get(sample.numbers.flightTime);
      assert.ok(before, 'sample corresponds to an actual physics slice');
      for (const key of ['speed', 'airspeed', 'pitch', 'bank', 'heading', 'verticalSpeed', 'spool', 'gForce']) assert.equal(sample.numbers[key], before[key]);
      assert.equal(sample.numbers.windTime, before.windTime);
      for (const key of ['grounded', 'crashed', 'stalled']) assert.equal(sample.flags[key], before[key]);
      for (const [i, axis] of ['x', 'y', 'z', 'w'].entries()) {
        assert.equal(sample.numbers[`quaternion.${axis}`], before.quaternion[i]);
        if (i < 3) assert.equal(sample.numbers[`position.${axis}`], before.position[i]);
      }
    }
  }
});

test('comparison detects saved state, flag and unsampled replay changes', () => {
  assert.equal(compareRefinementReports(report, clone()).unchanged, true);
  const state = clone(); state.runs[0].trace[2].numbers.speed += 0.1;
  assert.equal(compareRefinementReports(report, state).unchanged, false);
  const flag = clone(); flag.runs[0].trace[2].flags.stalled = !flag.runs[0].trace[2].flags.stalled;
  assert.equal(compareRefinementReports(report, flag).unchanged, false);
  const unsampled = clone(); unsampled.runs[0].repeatSha256.fill('a'.repeat(64));
  assert.deepEqual(compareRefinementReports(report, unsampled).changedReplayRuns, [report.runs[0].id]);
});

test('comparison rejects incomplete matrices, windows, repeats and derived references in either report', () => {
  for (const mutate of [
    r => r.runs.pop(), r => r.runs.push(r.runs[0]), r => { r.runs[0].backend = 'webassembly'; },
    r => { r.runs[0].trace = []; }, r => r.runs[0].trace.pop(), r => r.runs[0].trace.shift(),
    r => r.runs[0].trace.splice(2, 1), r => { r.runs[0].trace[2] = structuredClone(r.runs[0].trace[1]); },
    r => { r.runs[0].trace.at(-1).time += 0.01; }, r => r.runs[0].repeatSha256.pop(),
    r => { r.runs[0].repeatSha256[1] = 'a'.repeat(64); }, r => r.differencesToReference.pop(),
    r => { r.differencesToReference[0].positionM += 0.1; },
  ]) {
    const current = clone(), baseline = clone(); mutate(current); mutate(baseline);
    assert.throws(() => compareRefinementReports(current, baseline), /refinement/);
  }
  for (const target of ['conditions', 'environment', 'units', 'limits', 'provenance']) {
    const changed = clone();
    if (target === 'conditions') changed.conditions.wind.seed++;
    if (target === 'environment') changed.environment.node = 'different';
    if (target === 'units') changed.units.position = 'feet';
    if (target === 'limits') changed.limits.backendAbsolute *= 2;
    if (target === 'provenance') changed.provenance.comparatorSha256 = 'a'.repeat(64);
    assert.throws(() => compareRefinementReports(report, changed), /Incompatible/);
  }
  const failed = clone(); failed.checks.passed = false;
  assert.throws(() => compareRefinementReports(failed, report), /Failing/);
});

test('configuration rejects invalid fleet selections and repeat counts', async () => {
  for (const aircraft of [[], ['tandem'], ['trainer', 'trainer'], ['missing']]) await assert.rejects(measureStallRefinement({ aircraft }), /fixed-wing/);
  for (const repeats of [1, 0, 2.5, 21, NaN]) await assert.rejects(measureStallRefinement({ repeats }), /repeats/);
});

test('CLI writes evidence and distinguishes unchanged, changed and incompatible reports', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'aeronaut-refinement-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const baseline = join(directory, 'baseline.json'), output = join(directory, 'output.json');
  const subset = await measureStallRefinement({ aircraft: ['trainer'], repeats: 2 });
  await writeFile(baseline, JSON.stringify(subset));
  const args = ['scripts/measure-stall-refinement.js', '--aircraft', 'trainer', '--repeats', '2', '--baseline', baseline, '--output', output];
  let result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, true);
  subset.runs[0].repeatSha256.fill('a'.repeat(64)); await writeFile(baseline, JSON.stringify(subset));
  result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, false);
  subset.environment.node = 'different'; await writeFile(baseline, JSON.stringify(subset));
  result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /Incompatible/);
  result = spawnSync(process.execPath, ['scripts/measure-stall-refinement.js', '--repeats', '1'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /repeats/);
});
