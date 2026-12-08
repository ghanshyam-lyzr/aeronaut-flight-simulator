// Deterministic flat-ground rollout diagnostics, not certified stopping performance.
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
const scalarFields = ['speed', 'airspeed', 'distance', 'brake', 'throttle', 'spool', 'pitch', 'bank',
  'heading', 'pitchTrim', 'verticalSpeed', 'gForce', 'flightTime'];
function snapshot(flight) {
  const s = flight.state, numbers = Object.fromEntries(scalarFields.map(key => [key, s[key]]));
  numbers.windTime = flight.wind.time;
  for (const field of ['position', 'velocity', 'windVelocity', 'quaternion']) {
    for (const axis of field === 'quaternion' ? ['x', 'y', 'z', 'w'] : ['x', 'y', 'z']) numbers[`${field}.${axis}`] = s[field][axis];
  }
  if (!Object.values(numbers).every(Number.isFinite)) throw new Error('Nonfinite or missing ground state');
  const flags = Object.fromEntries(['grounded', 'crashed', 'stalled', 'gearDown', 'autopilot'].map(key => [key, s[key]]));
  if (!Object.values(flags).every(value => typeof value === 'boolean')) throw new Error('Invalid ground flags');
  return { numbers, flags };
}

function cadenceDifferences(report) {
  const indexed = new Map(report.runs.map(run => [run.id, run]));
  return report.runs.filter(run => run.cadence !== '120hz').map(run => {
    const reference = indexed.get(`${run.aircraft}/${run.scenario}/${run.backend}/120hz`);
    const a = run.trace.at(-1).numbers, b = reference.trace.at(-1).numbers;
    return { id: run.id,
      endpointPositionM: Math.hypot(...['x', 'y', 'z'].map(axis => a[`position.${axis}`] - b[`position.${axis}`])),
      stoppingTimeDifferenceS: run.peaks.stoppingThresholdObserved && reference.peaks.stoppingThresholdObserved
        ? Math.abs(run.peaks.firstBelowThresholdS - reference.peaks.firstBelowThresholdS) : null,
      stoppingDistanceDifferenceM: run.peaks.stoppingThresholdObserved && reference.peaks.stoppingThresholdObserved
        ? Math.abs(run.peaks.firstBelowThresholdDistanceM - reference.peaks.firstBelowThresholdDistanceM) : null };
  });
}

export async function benchmarkBrakes({ root = defaultRoot, aircraft, repeats = 3, power = 'idle' } = {}) {
  root = resolve(root);
  if (!['idle', 'taxi'].includes(power)) throw new Error('power must be idle or taxi');
  const taxi = power === 'taxi', brakeReleaseS = taxi ? 12.013 : 1.013;
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 20) throw new Error('repeats must be an integer from 2 to 20');
  const load = file => import(pathToFileURL(resolve(root, 'src', file)));
  const [{ FlightController, brakeDeceleration }, { FlightInputs, TRAVEL }, { FLEET }, { initNumerics }] = await Promise.all([
    load('flight.js'), load('controls.js'), load('fleet.js'), load('wasm/runtime.js'),
  ]);
  const ids = aircraft ?? Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft).sort();
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length
    || ids.some(id => !Object.hasOwn(FLEET, id) || FLEET[id].flight.rotorcraft)) throw new Error('Select unique fixed-wing aircraft ids');
  const wasm = await readFile(resolve(root, 'src/wasm/engine.wasm')); await initNumerics(wasm);
  const conditions = { workload: 'ground-braking', power, durationS: 16, sampleIntervalS: 0.25, physicsMaxSliceS: 1 / 120,
    stoppedBelowMps: 0.5, terrainHeightM: 78, repeats, brakeRampS: TRAVEL.brake,
    response: { pitch: 1, roll: 1, yaw: 1, throttle: 1 },
    wind: { id: 'calm', direction: 0, speed: 0, gust: 0, veer: 0, seed: 0 },
    backends: ['javascript', 'webassembly'], cadences: [{ id: '120hz', stepsS: [1 / 120] },
      { id: '30hz', stepsS: [1 / 30] }, { id: 'irregular', stepsS: [0.011, 0.023, 0.083, 0.017, 0.13, 0.003] }],
    scenarios: [{ id: 'coast', events: [], pressureTimeS: 0 },
      { id: 'held', events: [[0.013, { brake: 1 }]], pressureTimeS: 16 - 0.013 - TRAVEL.brake / 2 },
      { id: 'release', events: [[0.013, { brake: 1 }], [brakeReleaseS, {}]], pressureTimeS: brakeReleaseS - 0.013 - TRAVEL.brake / 2 }],
    initials: ids.map(id => ({ aircraft: id, position: [0, 78 + (FLEET[id].groundClearance ?? 2.8), 0],
      speed: taxi ? 5 : FLEET[id].landing.speed * 0.85, throttle: taxi ? 0.3 : 0, spool: taxi ? 0.3 : 0, gearDown: true, flaps: 0,
      heading: 0, pitch: 0, bank: 0, pitchTrim: 0, grounded: true, autopilot: false,
      groundTargetMps: taxi ? (0.3 - 0.2) * FLEET[id].flight.groundThrust : 0,
      groundResponsePerS: taxi ? FLEET[id].flight.groundRate : 0.35,
      brakeDecelerationMps2: brakeDeceleration(FLEET[id]) })),
  };
  const source = createHash('sha256');
  for (const file of git(root, 'ls-files', '-z', 'src', 'native', 'package.json', 'package-lock.json').split('\0').filter(Boolean)) {
    source.update(file + '\0').update(await readFile(resolve(root, file)));
  }
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), conditions, limits: LIMITS,
    provenance: { commit: git(root, 'rev-parse', 'HEAD'), dirtyStatus: git(root, 'status', '--porcelain'),
      sourceSha256: source.digest('hex'), harnessSha256: hash(await readFile(here)),
      comparatorSha256: hash(await readFile(resolve(dirname(here), 'benchmark-handling.js'))), wasmSha256: hash(wasm) },
    environment: { node: process.version, platform: platform(), arch: arch(), osRelease: release(),
      cpu: cpus()[0]?.model, cpuCount: cpus().length, dependencyLockSha256: hash(await readFile(resolve(root, 'package-lock.json'))) },
    units: { speed: 'm/s', airspeed: 'm/s', distance: 'm', position: 'm', velocity: 'm/s', windVelocity: 'm/s',
      pitch: 'rad', bank: 'rad', heading: 'rad clockwise from north', pitchTrim: 'rad', verticalSpeed: 'm/s',
      gForce: 'g', brake: 'fraction', throttle: 'fraction', spool: 'fraction', quaternion: 'unit quaternion (x,y,z,w)',
      groundTargetMps: 'm/s', groundResponsePerS: '1/s', brakeDecelerationMps2: 'm/s²',
      stoppingThresholdObserved: 'indicator (0 or 1)', time: 's', flightTime: 's', windTime: 's', dt: 's', pressureTimeS: 's', firstBelowThresholdS: 's',
      firstBelowThresholdDistanceM: 'm', minSliceS: 's', maxSliceS: 's', endpointPositionM: 'm', stoppingTimeDifferenceS: 's', stoppingDistanceDifferenceM: 'm' },
    runs: [], cadenceDifferences: [], checks: { failures: [], backendWorstAbsolute: 0 } };
  // Same compatibility protocol as compareReports; source/commit may differ, experiments may not.
  const e = report.environment;
  report.compatibilitySha256 = hash(JSON.stringify({ conditions, harnessSha256: report.provenance.harnessSha256,
    units: report.units, limits: report.limits, environment: [e.node, e.platform, e.arch, e.dependencyLockSha256] }));
  const fail = message => { if (!report.checks.failures.includes(message)) report.checks.failures.push(message); };
  for (const initial of conditions.initials) for (const scenario of conditions.scenarios) for (const cadence of conditions.cadences) {
    let javascriptSlices;
    for (const backend of conditions.backends) {
      const id = `${initial.aircraft}/${scenario.id}/${backend}/${cadence.id}`, repeatSha256 = [];
      let first;
      for (let repeat = 0; repeat < repeats; repeat++) {
        const flight = new FlightController(() => conditions.terrainHeightM, initial.aircraft, { engine: backend === 'javascript' ? 'javascript' : 'auto' });
        if (flight.backend !== backend) throw new Error(`Requested ${backend}, got ${flight.backend}`);
        const s = flight.runwayStart(...initial.position);
        Object.assign(s, { speed: initial.speed, throttle: initial.throttle, spool: initial.spool }); s.velocity.set(0, 0, -s.speed); flight.setWind(conditions.wind, { immediate: true });
        const input = new FlightInputs(0, conditions.response);
        for (const [time, controls] of scenario.events) input.set(controls, time);
        const trace = [{ time: 0, ...snapshot(flight) }], digest = createHash('sha256'), full = [];
        let elapsed = 0, nextSample = conditions.sampleIntervalS, slices = 0, minSliceS = Infinity, maxSliceS = 0;
        let firstBelowThresholdS = null, firstBelowThresholdDistanceM = null, pressureTimeS = 0, maxBrake = 0, reachedZero = false;
        for (let frame = 0; elapsed < conditions.durationS;) {
          elapsed = Math.min(conditions.durationS, elapsed + cadence.stepsS[frame++ % cadence.stepsS.length]);
          input.advance(elapsed, (dt, controls) => {
            const before = s.speed, from = input.time;
            flight.update(dt, controls); const sample = snapshot(flight);
            digest.update(JSON.stringify([dt, controls, sample]));
            if (repeat === 0) full.push(sample);
            minSliceS = Math.min(minSliceS, dt); maxSliceS = Math.max(maxSliceS, dt); slices++;
            pressureTimeS += controls.brake * dt; maxBrake = Math.max(maxBrake, controls.brake);
            if (firstBelowThresholdS === null && s.speed < conditions.stoppedBelowMps) {
              firstBelowThresholdS = s.flightTime; firstBelowThresholdDistanceM = s.distance;
            }
            if (!s.grounded || s.crashed || s.stalled || s.speed < 0 || (!taxi && s.speed > before + LIMITS.backendAbsolute)) fail(`${id}: invalid rollout`);
            if (s.spool !== initial.spool || s.throttle !== initial.throttle) fail(`${id}: changed fixed power`);
            if (taxi && reachedZero && (scenario.id === 'held' || (scenario.id === 'release' && from < brakeReleaseS - 1e-9)) && s.speed !== 0) fail(`${id}: crept against held brakes`);
            if (s.speed === 0) reachedZero = true;
            if (controls.brake < 0 || controls.brake > 1 || s.brake !== controls.brake) fail(`${id}: pressure bounds`);
            if (Math.abs(s.quaternion.length() - 1) > LIMITS.quaternionNorm) fail(`${id}: quaternion norm`);
            if (scenario.id === 'release' && from >= brakeReleaseS - 1e-9 && s.brake !== 0) fail(`${id}: lingering brake after release`);
            if (scenario.id === 'coast' && Math.abs(s.speed - (initial.groundTargetMps + (initial.speed - initial.groundTargetMps) * Math.exp(-initial.groundResponsePerS * s.flightTime))) > LIMITS.backendAbsolute) fail(`${id}: ground speed differs from exponential model`);
            if (before - s.speed > (0.35 * before + initial.brakeDecelerationMps2) * dt + LIMITS.backendAbsolute) fail(`${id}: unbounded deceleration`);
          });
          if (elapsed >= nextSample || elapsed === conditions.durationS) {
            trace.push({ time: elapsed, ...snapshot(flight) });
            while (nextSample <= elapsed) nextSample += conditions.sampleIntervalS;
          }
        }
        repeatSha256.push(digest.digest('hex'));
        if (repeatSha256[repeat] !== repeatSha256[0]) fail(`${id}: replay differs`);
        if (Math.abs(s.flightTime - conditions.durationS) > LIMITS.clockS || Math.abs(flight.wind.time - conditions.durationS) > LIMITS.clockS) fail(`${id}: lost clock`);
        if (Math.abs(pressureTimeS - scenario.pressureTimeS) > LIMITS.clockS) fail(`${id}: incorrect ramp integral`);
        if (firstBelowThresholdS === null && (!taxi || scenario.id !== 'coast')) fail(`${id}: did not reach stopping threshold`);
        if (taxi && scenario.id === 'coast' && (reachedZero || s.speed <= 1)) fail(`${id}: taxi power failed to keep rolling`);
        if (taxi && scenario.id === 'release' && (!reachedZero || s.speed <= 1)) fail(`${id}: failed to stop then resume after release`);
        if (scenario.id === 'held' && s.speed !== 0) fail(`${id}: held brakes did not reach zero`);
        if (repeat === 0) {
          first = { trace, slices, minSliceS, maxSliceS,
            peaks: { stoppingThresholdObserved: Number(firstBelowThresholdS !== null), firstBelowThresholdS: firstBelowThresholdS ?? conditions.durationS,
              firstBelowThresholdDistanceM: firstBelowThresholdDistanceM ?? s.distance, pressureTimeS, maxBrake } };
          if (backend === 'javascript') javascriptSlices = full;
          else {
            if (javascriptSlices.length !== full.length) throw new Error('Different engine partitions');
            for (let i = 0; i < full.length; i++) {
              for (const key of Object.keys(full[i].numbers)) {
                const d = Math.abs(full[i].numbers[key] - javascriptSlices[i].numbers[key]);
                report.checks.backendWorstAbsolute = Math.max(report.checks.backendWorstAbsolute, d);
                if (d > LIMITS.backendAbsolute) fail(`${id}: backend ${key}`);
              }
              for (const key of Object.keys(full[i].flags)) if (full[i].flags[key] !== javascriptSlices[i].flags[key]) fail(`${id}: backend ${key}`);
            }
          }
        }
      }
      report.runs.push({ id, aircraft: initial.aircraft, scenario: scenario.id, backend, cadence: cadence.id, ...first, repeatSha256 });
    }
  }
  const indexed = new Map(report.runs.map(run => [run.id, run]));
  for (const run of report.runs) {
    if (run.scenario === 'held' && !taxi) {
      const coast = indexed.get(run.id.replace('/held/', '/coast/'));
      // Existing tests/brakes.test.js contracts, with the same threshold and initial speed.
      if (run.peaks.firstBelowThresholdDistanceM >= coast.peaks.firstBelowThresholdDistanceM * 0.8
        || run.peaks.firstBelowThresholdS >= coast.peaks.firstBelowThresholdS * 0.6) fail(`${run.id}: held brake benefit`);
    }
    if (taxi && run.scenario === 'held') {
      const coast = indexed.get(run.id.replace('/held/', '/coast/'));
      if (run.trace.at(-1).numbers.distance >= coast.trace.at(-1).numbers.distance) fail(`${run.id}: no taxi brake benefit`);
    }
  }
  report.cadenceDifferences = cadenceDifferences(report);
  report.checks.passed = !report.checks.failures.length;
  return report;
}

export function compareBrakingReports(current, baseline) {
  if (current.provenance.comparatorSha256 !== baseline.provenance.comparatorSha256) throw new Error('Incompatible comparator');
  for (const report of [current, baseline]) {
    if (!report.checks?.passed || report.checks.failures?.length) throw new Error('Failing braking report');
    const expected = new Set();
    for (const initial of report.conditions.initials) for (const scenario of report.conditions.scenarios)
      for (const backend of report.conditions.backends) for (const cadence of report.conditions.cadences) {
        expected.add(`${initial.aircraft}/${scenario.id}/${backend}/${cadence.id}`);
      }
    if (!expected.size || !Array.isArray(report.runs) || report.runs.length !== expected.size
      || new Set(report.runs.map(run => run.id)).size !== expected.size
      || report.runs.some(run => !expected.has(run.id)
        || run.id !== `${run.aircraft}/${run.scenario}/${run.backend}/${run.cadence}`)) {
      throw new Error('Incomplete or mismatched braking runs');
    }
    const { durationS, sampleIntervalS } = report.conditions;
    const sampleCount = Math.ceil(durationS / sampleIntervalS) + 1;
    if (!Number.isFinite(durationS) || durationS <= 0 || !Number.isFinite(sampleIntervalS)
      || sampleIntervalS <= 0 || !Number.isSafeInteger(sampleCount)) throw new Error('Invalid braking samples schedule');
    for (const run of report.runs) {
      // Supported frame steps are shorter than the sampling interval, so each
      // scheduled observation occupies its own window, ending at durationS.
      if (!Array.isArray(run.trace) || run.trace.length !== sampleCount
        || run.trace.some((sample, i) => !Number.isFinite(sample.time)
          || (i === 0 ? sample.time !== 0 : i === sampleCount - 1 ? sample.time !== durationS
            : sample.time < i * sampleIntervalS || sample.time >= Math.min((i + 1) * sampleIntervalS, durationS)))) {
        throw new Error('Incomplete or mismatched braking samples');
      }
      if (!Array.isArray(run.repeatSha256) || run.repeatSha256.length !== report.conditions.repeats
        || run.repeatSha256.some(value => typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))
        || new Set(run.repeatSha256).size !== 1) throw new Error('Incomplete or nonrepeatable braking evidence');
    }
    if (!Array.isArray(report.cadenceDifferences)) throw new Error('Missing braking cadence diagnostics');
    const derived = cadenceDifferences(report), recorded = new Map(report.cadenceDifferences.map(row => [row.id, row]));
    if (report.cadenceDifferences.length !== derived.length || recorded.size !== derived.length
      || derived.some(row => !recorded.has(row.id)
        || Object.keys(row).some(key => recorded.get(row.id)[key] !== row[key]))) {
      throw new Error('Incomplete or inconsistent braking cadence diagnostics');
    }
  }
  const comparison = compareReports(current, baseline);
  const previous = new Map(baseline.runs.map(run => [run.id, run]));
  const changedReplayRuns = current.runs.filter(run => run.repeatSha256[0] !== previous.get(run.id).repeatSha256[0]).map(run => run.id);
  return { ...comparison, unchanged: comparison.unchanged && !changedReplayRuns.length, changedReplayRuns };
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  try {
    const options = {}, args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      const key = args[i];
      if (!['--root', '--output', '--baseline', '--aircraft', '--repeats', '--power'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(options, key)) throw new Error('Usage: node scripts/benchmark-brakes.js [--root checkout] [--aircraft trainer,jet] [--repeats 3] [--power idle|taxi] [--output report.json] [--baseline report.json]');
      options[key] = args[++i];
    }
    const baseline = options['--baseline'] ? JSON.parse(await readFile(resolve(options['--baseline']), 'utf8')) : null;
    const report = await benchmarkBrakes({ root: options['--root'], power: options['--power'] ?? 'idle', aircraft: options['--aircraft']?.split(','),
      repeats: options['--repeats'] === undefined ? 3 : Number(options['--repeats']) });
    if (baseline) report.comparison = compareBrakingReports(report, baseline);
    const output = JSON.stringify(report) + '\n';
    if (options['--output']) { await writeFile(resolve(options['--output']), output); console.log(JSON.stringify({ commit: report.provenance.commit, cases: report.runs.length, checks: report.checks, comparison: report.comparison })); }
    else process.stdout.write(output);
    if (!report.checks.passed || report.comparison?.unchanged === false) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
