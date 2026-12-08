import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { poweredSinkReference, measurePoweredSink, comparePoweredSinkReports } from '../scripts/measure-powered-sink.js';

const parameters = { initialSpool: 0.1, throttle: 0.3, spoolResponse: 2.8,
  verticalResponse: 2.1, sinkPerFraction: 6, initialVerticalSpeed: -1.32 };

// Independent RK4 integration of the defining coupled differential equations.
function numericalReference(p, duration) {
  let state = [p.initialSpool, p.initialVerticalSpeed, 0], elapsed = 0;
  const derivative = ([q, v]) => [p.spoolResponse * (p.throttle - q),
    p.verticalResponse * (-p.sinkPerFraction * (0.32 - q) - v), v];
  const add = (x, k, h) => x.map((v, i) => v + k[i] * h);
  while (elapsed < duration) {
    const end = Math.min(duration, elapsed + 1 / 2048), h = end - elapsed;
    const a = derivative(state), b = derivative(add(state, a, h / 2)), c = derivative(add(state, b, h / 2)), d = derivative(add(state, c, h));
    state = state.map((v, i) => v + h * (a[i] + 2 * b[i] + 2 * c[i] + d[i]) / 6); elapsed = end;
  }
  return state;
}

test('analytic forcing solution agrees with independent RK4, including equal and nearby rates', () => {
  for (const p of [parameters, { ...parameters, initialSpool: 0.3, throttle: 0.1, initialVerticalSpeed: -0.12 },
    { ...parameters, spoolResponse: 3.6, verticalResponse: 8 },
    { ...parameters, spoolResponse: 2.1 }, { ...parameters, spoolResponse: 2.1 + 1e-12 },
    { ...parameters, sinkPerFraction: 0 }, { ...parameters, initialSpool: 0.3 }]) {
    for (const time of [0, 0.013, 0.5, 2]) {
      const actual = poweredSinkReference(p, time), expected = numericalReference(p, time);
      for (const [i, key] of ['spool', 'verticalSpeed', 'verticalDisplacement'].entries()) {
        assert.ok(Math.abs(actual[key] - expected[i]) < 1e-11, `${key} at ${time}: ${actual[key]} vs ${expected[i]}`);
      }
    }
  }
});

test('reference rejects parameters outside its unclipped domain', () => {
  for (const change of [{ initialSpool: -0.1 }, { initialSpool: 0.32 }, { throttle: 0.32 },
    { spoolResponse: 0 }, { verticalResponse: -1 }, { sinkPerFraction: -1 }, { initialVerticalSpeed: NaN }]) {
    assert.throws(() => poweredSinkReference({ ...parameters, ...change }, 2), /reference/);
  }
  for (const time of [-1, NaN, Infinity]) assert.throws(() => poweredSinkReference(parameters, time), /reference/);
});

const report = await measurePoweredSink({ repeats: 2 });
const clone = () => structuredClone(report);

test('diagnostic keeps its complete matrix, assumptions, clocks, repeats and per-slice engine parity', () => {
  assert.equal(report.checks.passed, true, JSON.stringify(report.checks.failures));
  assert.equal(report.runs.length, 2 * 2 * 2 * 7);
  assert.ok(report.checks.backendWorstAbsolute <= report.limits.backendAbsolute);
  for (const run of report.runs) {
    assert.equal(run.trace.length, 9); assert.equal(run.trace[0].time, 0); assert.equal(run.trace.at(-1).time, 2);
    assert.equal(run.repeatSha256.length, 2); assert.equal(new Set(run.repeatSha256).size, 1);
    assert.ok(run.peaks.minSpeedMarginMps > 0);
    assert.ok(run.peaks.maxSpoolError < report.limits.baselineAbsolute);
    assert.ok(run.trace.every(s => Object.values(s.flags).every(v => v === false)));
    for (const sample of run.trace) {
      assert.ok(Math.abs(sample.numbers.flightTime - sample.time) < report.limits.clockS);
      assert.ok(Math.abs(sample.numbers.windTime - sample.time) < report.limits.clockS);
      assert.ok(Object.values(sample.numbers).every(Number.isFinite));
    }
  }
  const coarse = report.runs.find(r => r.id === 'trainer/spool-up/javascript/120hz');
  const fine = report.runs.find(r => r.id === 'trainer/spool-up/javascript/1920hz');
  assert.ok(fine.peaks.slices > coarse.peaks.slices * 10);
  assert.ok(fine.peaks.maxSliceS < coarse.peaks.maxSliceS);
});

test('comparison detects changed observations and unsampled replay changes without an error budget', () => {
  assert.equal(comparePoweredSinkReports(report, clone()).unchanged, true);
  const observed = clone(), n = observed.runs[0].trace[2].numbers;
  n['position.y'] += 0.01; n.altitudeError = n['position.y'] - n.referenceAltitude;
  assert.equal(comparePoweredSinkReports(observed, report).unchanged, false);
  const replay = clone(); replay.runs[0].repeatSha256.fill('f'.repeat(64));
  assert.deepEqual(comparePoweredSinkReports(replay, report).changedReplayRuns, [report.runs[0].id]);
});

test('comparison rejects incomplete or inconsistent evidence in either report', () => {
  for (const mutate of [r => r.runs.pop(), r => r.runs.push(r.runs[0]),
    r => { r.runs[0].scenario = 'wrong'; }, r => r.runs[0].trace.pop(), r => r.runs[0].trace.shift(),
    r => { r.runs[0].trace[2].time = r.runs[0].trace[1].time; },
    r => { r.runs[0].trace[2].numbers.referenceAltitude += 1; },
    r => { r.runs[0].trace[2].numbers.altitudeError += 1; },
    r => { delete r.runs[0].trace[2].numbers.speed; },
    r => { r.runs[0].trace[2].numbers.windTime += 1; },
    r => { r.runs[0].trace[2].flags.stalled = true; },
    r => r.runs[0].repeatSha256.pop(), r => { r.runs[0].repeatSha256[0] = 'bad'; },
    r => { r.checks.passed = false; }]) {
    const changed = clone(); mutate(changed);
    assert.throws(() => comparePoweredSinkReports(changed, report), /powered-sink/);
    assert.throws(() => comparePoweredSinkReports(report, changed), /powered-sink/);
  }
  for (const mutate of [r => { r.environment.node = 'different'; }, r => { r.units.time = 'minutes'; },
    r => { r.conditions.durationS = 3; }, r => { r.provenance.comparatorSha256 = 'different'; }]) {
    const changed = clone(); mutate(changed);
    assert.throws(() => comparePoweredSinkReports(changed, report), /[Ii]ncompatible|powered-sink/);
  }
});

test('comparison independently requires complete finite per-slice summaries', () => {
  for (const mutate of [
    r => { r.runs[0].peaks = {}; },
    ...Object.keys(report.runs[0].peaks).flatMap(key => [
      r => { delete r.runs[0].peaks[key]; },
      r => { r.runs[0].peaks[key] = null; },
    ]),
  ]) {
    const changed = clone(); mutate(changed);
    assert.throws(() => comparePoweredSinkReports(changed, structuredClone(changed)), /powered-sink.*peaks/);
    assert.throws(() => comparePoweredSinkReports(changed, report), /powered-sink.*peaks/);
    assert.throws(() => comparePoweredSinkReports(report, changed), /powered-sink.*peaks/);
  }
});

test('CLI saves compatible evidence and reports changed replay or invalid configuration', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'aeronaut-powered-sink-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const baseline = join(directory, 'baseline.json'), output = join(directory, 'output.json');
  await writeFile(baseline, JSON.stringify(report));
  const args = ['scripts/measure-powered-sink.js', '--repeats', '2', '--baseline', baseline, '--output', output];
  let result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, true);
  const changed = clone(); changed.runs[0].repeatSha256.fill('f'.repeat(64));
  await writeFile(baseline, JSON.stringify(changed));
  result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(await readFile(output, 'utf8')).comparison.unchanged, false);
  for (const args of [['--repeats', '1'], ['--repeats', '2', '--repeats', '2'], ['--missing', 'x']]) {
    result = spawnSync(process.execPath, ['scripts/measure-powered-sink.js', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2);
  }
});

test('diagnostic rejects invalid repeats', async () => {
  for (const repeats of [0, 1, 2.5, 21, NaN]) await assert.rejects(measurePoweredSink({ repeats }), /repeats/);
});
