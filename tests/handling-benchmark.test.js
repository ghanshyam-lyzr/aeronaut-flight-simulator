import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBenchmark, compareReports, scenarios, LIMITS } from '../scripts/benchmark-handling.js';
import { TRIM_RATE, hasPitchTrim } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';

// Exercise both a fixed wing and rotorcraft through the actual timestamped input
// pipeline and both engines, including when test:wasm preinitializes the kernel.
const report = await runBenchmark({ aircraft: ['trainer', 'tandem'], repeats: 2 });
const clone = () => structuredClone(report);

test('handling benchmark records repeatable, finite flight evidence and explicit provenance', () => {
  assert.equal(report.checks.passed, true, JSON.stringify(report.checks.failures));
  assert.equal(report.runs.length, 2 * 6 * 2 * 3);
  assert.equal(report.conditions.scenarios.at(-1).wind.seed, 42);
  assert.deepEqual(Object.values(report.conditions.response), [1, 1, 1, 1]);
  assert.equal(report.provenance.commit, execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
  for (const key of ['sourceSha256', 'harnessSha256', 'wasmSha256']) assert.match(report.provenance[key], /^[a-f0-9]{64}$/);
  assert.equal(report.units.speed, 'm/s'); assert.equal(report.units.pitchRate, 'rad/s');
  assert.ok(report.checks.backendWorstAbsolute.absolute < LIMITS.backendAbsolute);
  for (const run of report.runs) {
    assert.equal(run.repeatSha256.length, 2);
    assert.equal(new Set(run.repeatSha256).size, 1, `${run.id}: every physics slice replays exactly`);
    assert.ok(run.slices >= 480);
    assert.ok(run.minSliceS > 0 && run.maxSliceS <= report.conditions.physicsMaxSliceS + 1e-12);
    assert.equal(run.trace[0].time, 0); assert.equal(run.trace.at(-1).time, 4);
    assert.equal(run.trace[0].numbers['position.y'], 5000);
    assert.ok(run.quaternionNormError <= LIMITS.quaternionNorm);
    if (run.scenario.endsWith('-reversal')) {
      const axis = run.scenario.split('-')[0];
      assert.ok(run.peaks[`${axis}Rate`] > 0.01, `${run.id}: controls actually moved the aircraft`);
      // Rotorcraft cyclic release commands a return to level, which can still
      // be rotating here. Fixed-wing rates and rotorcraft pedals simply damp.
      if (run.aircraft === 'trainer' || axis === 'yaw') {
        assert.ok(Math.abs(run.trace.at(-1).numbers[`${axis}Rate`]) < 0.001, `${run.id}: released rate decays`);
      }
    }
  }
});

test('trim recording reverses the wheel and holds released trim on both engines and every cadence', () => {
  const runs = report.runs.filter(run => run.scenario === 'trim-reversal-hold');
  assert.equal(runs.length, 2 * 2 * 3);
  for (const run of runs) {
    for (const sample of run.trace) {
      const positiveSeconds = Math.max(0, Math.min(sample.time, 1.013) - 0.013);
      const negativeSeconds = Math.max(0, Math.min(sample.time, 2.013) - 1.013);
      const expected = hasPitchTrim(FLEET[run.aircraft])
        ? TRIM_RATE * (0.5 * positiveSeconds - 0.25 * negativeSeconds) : 0;
      assert.ok(Math.abs(sample.numbers.pitchTrim - expected) < 1e-9,
        `${run.id} at ${sample.time}s: trim follows the held time, then stays fixed`);
    }
    if (hasPitchTrim(FLEET[run.aircraft])) {
      assert.ok(run.trace.at(-1).numbers.pitchTrim > 0, `${run.id}: release retains nonzero trim`);
    }
  }
});

test('response workloads change stick motion, preserve trim and cannot share baselines', async () => {
  const workloads = [];
  for (const response of [0.5, 2]) {
    const workload = await runBenchmark({ aircraft: ['trainer', 'tandem'], repeats: 2, response });
    assert.deepEqual(Object.values(workload.conditions.response), Array(4).fill(response));
    assert.equal(workload.checks.passed, true, JSON.stringify(workload.checks.failures));
    for (const run of workload.runs.filter(r => r.scenario === 'trim-reversal-hold')) {
      assert.deepEqual(run.trace, report.runs.find(r => r.id === run.id).trace, `${run.id}: axis response does not affect trim`);
    }
    workloads.push(workload);
  }
  const [slow, fast] = workloads;
  for (const backend of ['javascript', 'webassembly']) {
    const id = `trainer/pitch-reversal/${backend}/120hz`;
    const pitch = r => Math.abs(r.runs.find(run => run.id === id).trace[1].numbers.pitch);
    assert.ok(pitch(fast) > pitch(slow), `${id}: faster response changes the early correction`);
  }
  assert.throws(() => compareReports(slow, fast), /Incompatible/);
});

test('wind seeds rotate only the gust recording and require a matching baseline', async () => {
  for (const windSeed of [0, 1e6]) assert.equal(scenarios(windSeed).at(-1).wind.seed, windSeed);
  assert.equal(scenarios().at(-1).wind.seed, 42, 'building another workload does not mutate the default');
  const seeded = await runBenchmark({ aircraft: ['trainer', 'tandem'], repeats: 2, windSeed: 1 });
  assert.equal(seeded.conditions.scenarios.at(-1).wind.seed, 1);
  assert.equal(seeded.checks.passed, true, JSON.stringify(seeded.checks.failures));
  for (const run of seeded.runs) {
    const original = report.runs.find(r => r.id === run.id);
    if (run.scenario === 'mixed-gusts') {
      assert.notDeepEqual(run.trace, original.trace, `${run.id}: another seed changes the gust-driven flight`);
    } else {
      assert.deepEqual(run, original, `${run.id}: calm recordings are unaffected`);
    }
  }
  assert.throws(() => compareReports(seeded, report), /Incompatible/);
  assert.equal(compareReports(seeded, structuredClone(seeded)).unchanged, true);
});

test('a pitch response override changes pitch inputs without changing independent recordings', async () => {
  const axisResponse = { pitch: 0.5 };
  const workload = await runBenchmark({ aircraft: ['trainer', 'tandem'], repeats: 2, axisResponse });
  assert.equal(workload.checks.passed, true, JSON.stringify(workload.checks.failures));
  assert.deepEqual(workload.conditions.response, { pitch: 0.5, roll: 1, yaw: 1, throttle: 1 });
  assert.deepEqual(axisResponse, { pitch: 0.5 }, 'caller settings remain unchanged');
  for (const run of workload.runs) {
    const original = report.runs.find(r => r.id === run.id);
    if (['pitch-reversal', 'mixed-gusts'].includes(run.scenario)) {
      assert.notDeepEqual(run.trace, original.trace, `${run.id}: pitch input shaping changes motion`);
    } else {
      assert.deepEqual(run, original, `${run.id}: inactive pitch settings do not affect other inputs`);
    }
  }
  assert.throws(() => compareReports(workload, report), /Incompatible/);
  assert.equal(compareReports(workload, structuredClone(workload)).unchanged, true);
});

test('unchanged evidence compares across commits but changed intermediate motion and flags do not', () => {
  const baseline = clone(); baseline.provenance.commit = 'a'.repeat(40);
  assert.equal(compareReports(report, baseline).unchanged, true);
  // The endpoint is still identical: an endpoint-only comparison would miss this.
  baseline.runs[0].trace[2].numbers.pitch += 0.01;
  baseline.runs[0].trace[2].flags.stalled = true;
  const difference = compareReports(report, baseline);
  assert.equal(difference.unchanged, false); assert.equal(difference.changedValues, 2);
  assert.equal(difference.worst.field, 'pitch');
});

test('baseline comparison also detects a between-sample peak change', () => {
  const baseline = clone(); baseline.runs[0].peaks.maxG += 0.1;
  const difference = compareReports(report, baseline);
  assert.equal(difference.unchanged, false);
  assert.match(difference.changes[0], /peaks maxG/);
  assert.deepEqual(difference.worst, {
    absolute: Math.abs(report.runs[0].peaks.maxG - baseline.runs[0].peaks.maxG),
    field: 'peaks.maxG', run: report.runs[0].id,
  });
});

test('worst difference selects the largest sample or peak and identifies its location', () => {
  const baseline = clone();
  baseline.runs[0].trace[2].numbers.pitch += 0.01;
  // Use a later run to exercise replacement of an earlier sample maximum.
  baseline.runs[1].peaks.pitchRate += 0.1;
  let difference = compareReports(report, baseline);
  assert.deepEqual(difference.worst, {
    absolute: Math.abs(report.runs[1].peaks.pitchRate - baseline.runs[1].peaks.pitchRate),
    field: 'peaks.pitchRate', run: report.runs[1].id,
  });
  // A still larger sample in a later run replaces the peak maximum.
  baseline.runs[2].trace[3].numbers.pitch += 0.2;
  difference = compareReports(report, baseline);
  assert.deepEqual(difference.worst, {
    absolute: Math.abs(report.runs[2].trace[3].numbers.pitch - baseline.runs[2].trace[3].numbers.pitch),
    field: 'pitch', run: report.runs[2].id, sample: 3,
  });
});

test('baseline guards reject changed conditions, environments, units and failed or incomplete evidence', () => {
  const mutations = [
    b => { b.conditions.scenarios.at(-1).wind.seed++; },
    b => { b.environment.node = 'v0.0.0'; },
    b => { b.environment.dependencyLockSha256 = '0'.repeat(64); },
    b => { b.units.speed = 'knots'; },
    b => { b.provenance.harnessSha256 = '0'.repeat(64); },
    b => { b.checks.passed = false; },
    b => { b.checks.failures.push('lost time'); },
    b => { b.runs.pop(); },
    b => { b.runs[1] = b.runs[0]; },
    b => { b.runs[0].trace.pop(); },
    b => { b.runs[0].trace[1].time += 0.001; },
    b => { delete b.runs[0].trace[0].numbers.speed; },
    b => { b.runs[0].trace[0].numbers.speed = null; },
    b => { b.runs[0].trace[0].flags.stalled = 0; },
  ];
  for (const mutate of mutations) {
    const baseline = clone(); mutate(baseline);
    assert.throws(() => compareReports(report, baseline));
  }
});

test('comparison requires unique candidate and baseline run IDs while allowing run reordering', () => {
  const reordered = clone(); reordered.runs.reverse();
  assert.equal(compareReports(reordered, report).unchanged, true);
  assert.equal(compareReports(report, reordered).unchanged, true);
  for (const index of [1, report.runs.length - 1]) {
    const duplicate = clone(); duplicate.runs[index] = structuredClone(duplicate.runs[0]);
    assert.throws(() => compareReports(duplicate, report), /Duplicate.*runs/);
    assert.throws(() => compareReports(report, duplicate), /Duplicate.*runs/);
  }
});

test('benchmark rejects misspelled aircraft and meaningless repeat counts', async () => {
  await assert.rejects(runBenchmark({ aircraft: ['trianer'] }), /known fleet ids/);
  await assert.rejects(runBenchmark({ aircraft: ['trainer', 'trainer'] }), /unique/);
  await assert.rejects(runBenchmark({ aircraft: [] }), /unique/);
  for (const repeats of [1, 0, NaN, Infinity, 2.5, 21]) await assert.rejects(runBenchmark({ repeats }), /repeats/);
  for (const response of [0, 0.49, 2.01, NaN, Infinity, '1', null]) {
    await assert.rejects(runBenchmark({ response }), /response/);
  }
  for (const windSeed of [-1, 1e6 + 1, 1.5, NaN, Infinity, '1', null]) {
    await assert.rejects(runBenchmark({ windSeed }), /windSeed/);
  }
  for (const axisResponse of [null, 1, '1', [], new Date(), { pith: 1 }, { pitch: null },
    { roll: '1' }, { yaw: NaN }, { throttle: Infinity }, { pitch: 0.49 }, { roll: 2.01 }]) {
    await assert.rejects(runBenchmark({ axisResponse }), /axisResponse/);
  }
});

test('CLI writes a machine-readable report and returns failure for changed evidence', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'aeronaut-handling-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const baselinePath = join(directory, 'baseline.json'), output = join(directory, 'candidate.json');
  await writeFile(baselinePath, JSON.stringify(report));
  const args = ['scripts/benchmark-handling.js', '--aircraft', 'trainer,tandem', '--repeats', '2', '--output', output, '--baseline', baselinePath];
  let result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, true);
  const changed = clone(); changed.runs[0].trace[1].numbers.speed += 1;
  await writeFile(baselinePath, JSON.stringify(changed));
  result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, false);
  result = spawnSync(process.execPath, ['scripts/benchmark-handling.js', '--repeats', '0'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /repeats/);
  const responseArgs = ['scripts/benchmark-handling.js', '--aircraft', 'trainer,tandem', '--repeats', '2', '--response', '0.5', '--output', output];
  result = spawnSync(process.execPath, responseArgs, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(Object.values(JSON.parse(await readFile(output, 'utf8')).conditions.response), Array(4).fill(0.5));
  result = spawnSync(process.execPath, [...responseArgs, '--baseline', baselinePath], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /Incompatible/);
  result = spawnSync(process.execPath, ['scripts/benchmark-handling.js', '--response', '2.1'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /response/);
  const seedArgs = ['scripts/benchmark-handling.js', '--aircraft', 'trainer,tandem', '--repeats', '2', '--wind-seed', '1', '--output', output];
  result = spawnSync(process.execPath, seedArgs, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).conditions.scenarios.at(-1).wind.seed, 1);
  result = spawnSync(process.execPath, [...seedArgs, '--baseline', baselinePath], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /Incompatible/);
  result = spawnSync(process.execPath, ['scripts/benchmark-handling.js', '--wind-seed', '0.5'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /windSeed/);
  const axisArgs = ['scripts/benchmark-handling.js', '--aircraft', 'trainer,tandem', '--repeats', '2',
    '--roll-response', '2', '--response', '0.75', '--pitch-response', '0.5', '--throttle-response', '1.5', '--output', output];
  result = spawnSync(process.execPath, axisArgs, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const asymmetric = JSON.parse(await readFile(output, 'utf8'));
  assert.deepEqual(asymmetric.conditions.response, { pitch: 0.5, roll: 2, yaw: 0.75, throttle: 1.5 });
  await writeFile(baselinePath, JSON.stringify(asymmetric));
  result = spawnSync(process.execPath, [...axisArgs, '--baseline', baselinePath], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, true);
  result = spawnSync(process.execPath, [...axisArgs, '--yaw-response', '0.75', '--baseline', baselinePath], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  // Every explicit axis is recognized, and a changed resolved axis is incompatible.
  result = spawnSync(process.execPath, [...axisArgs, '--yaw-response', '1', '--baseline', baselinePath], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /Incompatible/);
  for (const axis of ['pitch', 'roll', 'yaw', 'throttle']) {
    result = spawnSync(process.execPath, ['scripts/benchmark-handling.js', `--${axis}-response`, '2.1'], { encoding: 'utf8' });
    assert.equal(result.status, 2); assert.match(result.stderr, /axisResponse/);
  }
  result = spawnSync(process.execPath, [...axisArgs, '--roll-response', '1'], { encoding: 'utf8' });
  assert.equal(result.status, 2); assert.match(result.stderr, /Duplicate/);
});
