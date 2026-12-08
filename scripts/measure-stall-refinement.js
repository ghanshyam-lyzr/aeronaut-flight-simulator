// Numerical step refinement of an arcade model, not a physical reference solution.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { arch, cpus, platform, release } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareReports, LIMITS } from './benchmark-handling.js';

const here = fileURLToPath(import.meta.url), defaultRoot = resolve(dirname(here), '..');
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const scalarFields = ['speed', 'airspeed', 'pitch', 'bank', 'heading', 'verticalSpeed', 'throttle',
  'spool', 'pitchTrim', 'gForce', 'distance', 'flightTime'];
function snapshot(flight) {
  const s = flight.state, numbers = Object.fromEntries(scalarFields.map(key => [key, s[key]]));
  numbers.windTime = flight.wind.time;
  for (const key of ['pitchRate', 'rollRate', 'yawRate']) numbers[key] = flight[key];
  for (const field of ['position', 'velocity', 'windVelocity', 'quaternion']) {
    for (const axis of field === 'quaternion' ? ['x', 'y', 'z', 'w'] : ['x', 'y', 'z']) numbers[`${field}.${axis}`] = s[field][axis];
  }
  const flags = Object.fromEntries(['grounded', 'crashed', 'stalled', 'gearDown', 'autopilot', 'afterburner'].map(key => [key, s[key]]));
  if (!Object.values(numbers).every(Number.isFinite) || !Object.values(flags).every(value => typeof value === 'boolean')) {
    throw new Error('Nonfinite or missing refinement state');
  }
  return { numbers, flags };
}

// Normalize first, identify q and -q, and avoid acos(dot)'s loss of precision near identity.
export function attitudeDifference(a, b) {
  const na = Math.hypot(...a), nb = Math.hypot(...b);
  if (a.length !== 4 || b.length !== 4 || !a.every(Number.isFinite) || !b.every(Number.isFinite) || !Number.isFinite(na) || !Number.isFinite(nb) || !na || !nb) {
    throw new Error('Expected finite nonzero quaternions');
  }
  const qa = a.map(v => v / na), qb = b.map(v => v / nb);
  const sign = qa.reduce((sum, v, i) => sum + v * qb[i], 0) < 0 ? -1 : 1;
  return 4 * Math.atan2(Math.hypot(...qa.map((v, i) => v - sign * qb[i])),
    Math.hypot(...qa.map((v, i) => v + sign * qb[i])));
}

function referenceDifferences(report) {
  const indexed = new Map(report.runs.map(run => [run.id, run]));
  const q = sample => ['x', 'y', 'z', 'w'].map(axis => sample.numbers[`quaternion.${axis}`]);
  return report.runs.map(run => {
    const reference = indexed.get(`${run.aircraft}/${run.backend}/${report.conditions.referenceCadence}`);
    if (!reference) throw new Error('Missing refinement reference');
    const a = run.trace.at(-1), b = reference.trace.at(-1);
    return { id: run.id, reference: reference.id,
      positionM: Math.hypot(...['x', 'y', 'z'].map(axis => a.numbers[`position.${axis}`] - b.numbers[`position.${axis}`])),
      attitudeRad: attitudeDifference(q(a), q(b)), speedMps: Math.abs(a.numbers.speed - b.numbers.speed),
      verticalSpeedMps: Math.abs(a.numbers.verticalSpeed - b.numbers.verticalSpeed), spoolDifference: Math.abs(a.numbers.spool - b.numbers.spool),
      exitObservationS: Math.abs(run.peaks.firstExitS - reference.peaks.firstExitS) };
  });
}

export async function measureStallRefinement({ root = defaultRoot, aircraft, repeats = 3 } = {}) {
  root = resolve(root);
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 20) throw new Error('repeats must be an integer from 2 to 20');
  const load = file => import(pathToFileURL(resolve(root, 'src', file)));
  const [{ FlightController }, { FlightInputs }, { FLEET }, { initNumerics }] = await Promise.all([
    load('flight.js'), load('controls.js'), load('fleet.js'), load('wasm/runtime.js'),
  ]);
  const ids = aircraft ?? Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft).sort();
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length
    || ids.some(id => !Object.hasOwn(FLEET, id) || FLEET[id].flight.rotorcraft)) throw new Error('Select unique fixed-wing aircraft ids');
  const wasm = await readFile(resolve(root, 'src/wasm/engine.wasm')); await initNumerics(wasm);
  const conditions = { workload: 'stall-step-refinement', durationS: 4, sampleIntervalS: 0.25,
    physicsMaxSliceS: 1 / 120, referenceCadence: '1920hz', terrainHeightM: 78, repeats,
    response: { pitch: 1, roll: 1, yaw: 1, throttle: 1 },
    wind: { id: 'calm', direction: 0, speed: 0, gust: 0, veer: 0, seed: 0 },
    events: [[0.013, { pitch: -0.2 }], [1.013, {}]], backends: ['javascript', 'webassembly'],
    cadences: [...[120, 240, 480, 960, 1920].map(hz => ({ id: `${hz}hz`, stepsS: [1 / hz] })),
      { id: '30hz', stepsS: [1 / 30] }, { id: 'irregular', stepsS: [0.011, 0.023, 0.083, 0.017, 0.13, 0.003] }],
    initials: ids.map(aircraft => ({ aircraft, position: [0, 5000, 1900], velocity: [0, 0, -FLEET[aircraft].flight.stallSpeed * 0.95],
      state: { speed: FLEET[aircraft].flight.stallSpeed * 0.95, airspeed: FLEET[aircraft].flight.stallSpeed * 0.95,
        throttle: 1, spool: 0, pitch: 0, bank: 0, heading: 0, pitchTrim: 0, verticalSpeed: 0,
        gearDown: !!FLEET[aircraft].fixedGear, flaps: 0, autopilot: false } })),
  };
  const source = createHash('sha256');
  for (const file of git(root, 'ls-files', '-z', 'src', 'native', 'package.json', 'package-lock.json').split('\0').filter(Boolean)) {
    source.update(file + '\0').update(await readFile(resolve(root, file)));
  }
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), conditions,
    provenance: { commit: git(root, 'rev-parse', 'HEAD'), dirtyStatus: git(root, 'status', '--porcelain'), sourceSha256: source.digest('hex'),
      harnessSha256: hash(await readFile(here)), comparatorSha256: hash(await readFile(resolve(dirname(here), 'benchmark-handling.js'))), wasmSha256: hash(wasm) },
    environment: { node: process.version, platform: platform(), arch: arch(), osRelease: release(),
      cpu: cpus()[0]?.model, cpuCount: cpus().length, dependencyLockSha256: hash(await readFile(resolve(root, 'package-lock.json'))) },
    units: { time: 's', flightTime: 's', windTime: 's', dt: 's', minSliceS: 's', maxSliceS: 's', slices: 'count', firstStallS: 's', firstExitS: 's',
      speed: 'm/s', airspeed: 'm/s', velocity: 'm/s', windVelocity: 'm/s', position: 'm', distance: 'm', verticalSpeed: 'm/s',
      pitch: 'rad', bank: 'rad', heading: 'rad clockwise from north', pitchTrim: 'rad', pitchRate: 'rad/s', rollRate: 'rad/s', yawRate: 'rad/s',
      throttle: 'fraction', spool: 'fraction', gForce: 'g', quaternion: 'unit quaternion (x,y,z,w)',
      positionM: 'm', attitudeRad: 'rad', speedMps: 'm/s', verticalSpeedMps: 'm/s', spoolDifference: 'fraction', exitObservationS: 's' },
    limits: LIMITS, runs: [], differencesToReference: [], checks: { failures: [], backendWorstAbsolute: 0 } };
  const e = report.environment;
  report.compatibilitySha256 = hash(JSON.stringify({ conditions, harnessSha256: report.provenance.harnessSha256,
    units: report.units, limits: report.limits, environment: [e.node, e.platform, e.arch, e.dependencyLockSha256] }));
  const fail = message => { if (!report.checks.failures.includes(message)) report.checks.failures.push(message); };
  for (const initial of conditions.initials) for (const cadence of conditions.cadences) {
    let javascriptSlices;
    for (const backend of conditions.backends) {
      const id = `${initial.aircraft}/${backend}/${cadence.id}`, repeatSha256 = [];
      let first;
      for (let repeat = 0; repeat < repeats; repeat++) {
        const flight = new FlightController(() => conditions.terrainHeightM, initial.aircraft, { engine: backend === 'javascript' ? 'javascript' : 'auto' });
        if (flight.backend !== backend) throw new Error(`Requested ${backend}, got ${flight.backend}`);
        Object.assign(flight.state, initial.state); flight.state.position.set(...initial.position); flight.state.velocity.set(...initial.velocity);
        flight.setQuaternion(); flight.setWind(conditions.wind, { immediate: true });
        const input = new FlightInputs(0, conditions.response);
        for (const [time, controls] of conditions.events) input.set(controls, time);
        const trace = [{ time: 0, ...snapshot(flight) }], digest = createHash('sha256'), full = [];
        let elapsed = 0, nextSample = conditions.sampleIntervalS, firstStallS = null, firstExitS = null;
        let slices = 0, minSliceS = Infinity, maxSliceS = 0;
        for (let frame = 0; elapsed < conditions.durationS;) {
          elapsed = Math.min(conditions.durationS, elapsed + cadence.stepsS[frame++ % cadence.stepsS.length]);
          input.advance(elapsed, (dt, controls) => {
            flight.update(dt, controls); const sample = snapshot(flight);
            digest.update(JSON.stringify([dt, controls, sample]));
            if (repeat === 0) full.push(sample);
            slices++; minSliceS = Math.min(minSliceS, dt); maxSliceS = Math.max(maxSliceS, dt);
            if (sample.flags.stalled && firstStallS === null) firstStallS = sample.numbers.flightTime;
            if (!sample.flags.stalled && firstStallS !== null && firstExitS === null) firstExitS = sample.numbers.flightTime;
            if (sample.flags.crashed || sample.flags.grounded) fail(`${id}: lost airborne flight`);
            if (Math.abs(flight.state.quaternion.length() - 1) > LIMITS.quaternionNorm) fail(`${id}: quaternion norm`);
          });
          if (elapsed >= nextSample || elapsed === conditions.durationS) {
            trace.push({ time: elapsed, ...snapshot(flight) }); nextSample += conditions.sampleIntervalS;
          }
        }
        repeatSha256.push(digest.digest('hex'));
        if (repeatSha256[repeat] !== repeatSha256[0]) fail(`${id}: replay differs`);
        for (const clock of [flight.state.flightTime, flight.wind.time]) if (Math.abs(clock - conditions.durationS) > LIMITS.clockS) fail(`${id}: lost clock`);
        if (firstStallS === null || firstExitS === null) fail(`${id}: no observed stall and exit`);
        if (maxSliceS > Math.max(...cadence.stepsS.map(dt => Math.min(dt, conditions.physicsMaxSliceS))) + LIMITS.clockS) fail(`${id}: oversized slice`);
        if (repeat === 0) {
          first = { trace, peaks: { firstStallS: firstStallS ?? conditions.durationS, firstExitS: firstExitS ?? conditions.durationS, minSliceS, maxSliceS, slices } };
          if (backend === 'javascript') javascriptSlices = full;
          else {
            if (full.length !== javascriptSlices.length) throw new Error('Different engine partitions');
            for (let i = 0; i < full.length; i++) {
              for (const [key, value] of Object.entries(full[i].numbers)) {
                const difference = Math.abs(value - javascriptSlices[i].numbers[key]);
                report.checks.backendWorstAbsolute = Math.max(report.checks.backendWorstAbsolute, difference);
                if (difference > LIMITS.backendAbsolute) fail(`${id}: backend ${key}`);
              }
              for (const [key, value] of Object.entries(full[i].flags)) if (value !== javascriptSlices[i].flags[key]) fail(`${id}: backend flag ${key}`);
            }
          }
        }
      }
      report.runs.push({ id, aircraft: initial.aircraft, backend, cadence: cadence.id, ...first, repeatSha256 });
    }
  }
  report.differencesToReference = referenceDifferences(report);
  report.checks.passed = !report.checks.failures.length;
  return report;
}

export function compareRefinementReports(current, baseline) {
  if (current.provenance.comparatorSha256 !== baseline.provenance.comparatorSha256) throw new Error('Incompatible comparator');
  for (const report of [current, baseline]) {
    if (!report.checks?.passed || report.checks.failures?.length) throw new Error('Failing refinement report');
    const { initials, backends, cadences, durationS, sampleIntervalS } = report.conditions, expected = new Set();
    for (const initial of initials) for (const backend of backends) for (const cadence of cadences) expected.add(`${initial.aircraft}/${backend}/${cadence.id}`);
    if (!expected.size || !Array.isArray(report.runs) || report.runs.length !== expected.size
      || new Set(report.runs.map(run => run.id)).size !== expected.size
      || report.runs.some(run => !expected.has(run.id) || run.id !== `${run.aircraft}/${run.backend}/${run.cadence}`)) throw new Error('Incomplete or mismatched refinement runs');
    const sampleCount = Math.ceil(durationS / sampleIntervalS) + 1;
    if (!Number.isFinite(durationS) || durationS <= 0 || !Number.isFinite(sampleIntervalS) || sampleIntervalS <= 0 || !Number.isSafeInteger(sampleCount)) throw new Error('Invalid refinement samples schedule');
    for (const run of report.runs) {
      if (!Array.isArray(run.trace) || run.trace.length !== sampleCount
        || run.trace.some((sample, i) => !Number.isFinite(sample.time)
          || (i === 0 ? sample.time !== 0 : i === sampleCount - 1 ? sample.time !== durationS
            : sample.time < i * sampleIntervalS || sample.time >= Math.min((i + 1) * sampleIntervalS, durationS)))) throw new Error('Incomplete or mismatched refinement samples');
      if (!Array.isArray(run.repeatSha256) || run.repeatSha256.length !== report.conditions.repeats
        || run.repeatSha256.some(value => typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))
        || new Set(run.repeatSha256).size !== 1) throw new Error('Incomplete or nonrepeatable refinement evidence');
    }
    if (JSON.stringify(report.differencesToReference) !== JSON.stringify(referenceDifferences(report))) throw new Error('Incomplete or inconsistent refinement differences');
  }
  const comparison = compareReports(current, baseline), previous = new Map(baseline.runs.map(run => [run.id, run]));
  const changedReplayRuns = current.runs.filter(run => run.repeatSha256[0] !== previous.get(run.id).repeatSha256[0]).map(run => run.id);
  return { ...comparison, unchanged: comparison.unchanged && !changedReplayRuns.length, changedReplayRuns };
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  try {
    const options = {}, args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      const key = args[i];
      if (!['--root', '--output', '--baseline', '--aircraft', '--repeats'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(options, key)) {
        throw new Error('Usage: node scripts/measure-stall-refinement.js [--root checkout] [--aircraft trainer,jet] [--repeats 3] [--output report.json] [--baseline report.json]');
      }
      options[key] = args[++i];
    }
    const baseline = options['--baseline'] ? JSON.parse(await readFile(resolve(options['--baseline']), 'utf8')) : null;
    const report = await measureStallRefinement({ root: options['--root'], aircraft: options['--aircraft']?.split(','), repeats: options['--repeats'] === undefined ? 3 : Number(options['--repeats']) });
    if (baseline) report.comparison = compareRefinementReports(report, baseline);
    const output = JSON.stringify(report) + '\n';
    if (options['--output']) { await writeFile(resolve(options['--output']), output); console.log(JSON.stringify({ commit: report.provenance.commit, cases: report.runs.length, checks: report.checks, comparison: report.comparison })); }
    else process.stdout.write(output);
    if (!report.checks.passed || report.comparison?.unchanged === false) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
