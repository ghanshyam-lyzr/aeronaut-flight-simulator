// Deterministic flight measurements, not a CPU benchmark or a flight-feel score.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { arch, cpus, platform, release } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(import.meta.url);
const defaultRoot = resolve(dirname(here), '..');
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const axes = ['pitch', 'roll', 'yaw', 'throttle'];
const scalarFields = ['speed', 'airspeed', 'pitch', 'bank', 'heading', 'verticalSpeed', 'gForce',
  'throttle', 'spool', 'rotorSpeed', 'pitchTrim', 'flightTime', 'distance'];
const flags = ['crashed', 'stalled', 'grounded', 'autopilot'];

// Limits come from tests/handling.test.js and tests/wasm.test.js. They measure
// numerical consistency, never physical accuracy or which aircraft feels better.
export const LIMITS = Object.freeze({ backendAbsolute: 1e-7, baselineAbsolute: 1e-7,
  cadencePositionM: 0.01, cadenceAttitudeRad: 0.0001, cadenceThrottle: 1e-12,
  quaternionNorm: 1e-12, clockS: 1e-10 });

function compatibility(report) {
  const { environment: e, conditions, provenance: { harnessSha256 }, units, limits } = report;
  return hash(JSON.stringify({ conditions, harnessSha256, units, limits,
    environment: [e.node, e.platform, e.arch, e.dependencyLockSha256] }));
}

export function scenarios(windSeed = 42) {
  if (!Number.isInteger(windSeed) || windSeed < 0 || windSeed > 1e6) throw new Error('windSeed must be an integer from 0 to 1000000');
  const calm = { id: 'calm', direction: 0, speed: 0, gust: 0, veer: 0, seed: 0 };
  return [
    { id: 'neutral', wind: calm, events: [] },
    ...['pitch', 'roll', 'yaw'].map(axis => ({ id: `${axis}-reversal`, wind: calm,
      events: [[0.013, { [axis]: 0.2 }], [1.013, { [axis]: -0.2 }], [2.013, {}]] })),
    { id: 'trim-reversal-hold', wind: calm,
      events: [[0.013, { trim: 0.5 }], [1.013, { trim: -0.25 }], [2.013, {}]] },
    { id: 'mixed-gusts', wind: { id: 'benchmark', direction: 80 * Math.PI / 180,
      speed: 4.63, gust: 1.54, veer: 0.15, seed: windSeed },
    events: [[0.013, { pitch: 0.22, roll: -0.3, yaw: 0.15, throttle: 0.2 }], [0.113, {}],
      [0.537, { pitch: -0.18, roll: 0.2, yaw: -0.12, throttle: -0.15 }], [0.713, {}],
      [1.137, { pitch: 0.08, roll: -0.06, yaw: 0.04, throttle: 0.04 }], [2.613, {}]] },
  ];
}

function snapshot(flight) {
  const s = flight.state, numbers = Object.fromEntries(scalarFields.map(key => [key, s[key]]));
  for (const field of ['position', 'velocity', 'quaternion', 'windVelocity']) {
    for (const axis of (field === 'quaternion' ? ['x', 'y', 'z', 'w'] : ['x', 'y', 'z'])) {
      numbers[`${field}.${axis}`] = s[field][axis];
    }
  }
  for (const axis of ['pitch', 'roll', 'yaw']) numbers[`${axis}Rate`] = flight[`${axis}Rate`];
  numbers.windTime = flight.wind.time;
  for (const [key, value] of Object.entries(numbers)) {
    if (!Number.isFinite(value)) throw new Error(`Nonfinite ${key}: ${value}`);
  }
  return { numbers, flags: Object.fromEntries(flags.map(key => [key, s[key]])) };
}

function replay(api, conditions, initial, scenario, backend, cadence) {
  const flight = new api.FlightController(() => conditions.terrainHeightM, initial.aircraft,
    { engine: backend === 'javascript' ? 'javascript' : 'auto' });
  if (flight.backend !== backend) throw new Error(`Requested ${backend}, got ${flight.backend}`);
  Object.assign(flight.state, initial.state);
  flight.state.position.set(...initial.position);
  flight.state.velocity.set(...initial.velocity);
  flight.setQuaternion();
  flight.setWind(scenario.wind, { immediate: true });
  const input = new api.FlightInputs(0, conditions.response);
  for (const [time, controls] of scenario.events) input.set(controls, time);
  const digest = createHash('sha256'), trace = [{ time: 0, ...snapshot(flight) }];
  const peaks = { pitchRate: 0, rollRate: 0, yawRate: 0, minG: 1, maxG: 1 };
  let elapsed = 0, slices = 0, minSliceS = Infinity, maxSliceS = 0, nextSample = conditions.sampleIntervalS;
  let quaternionNormError = 0;
  for (let frame = 0; elapsed < conditions.durationS;) {
    elapsed = Math.min(conditions.durationS, elapsed + cadence.stepsS[frame++ % cadence.stepsS.length]);
    input.advance(elapsed, (dt, controls) => {
      flight.update(dt, controls);
      const sample = snapshot(flight);
      // Hash every integrated slice, not just the sparse trace or endpoint.
      digest.update(JSON.stringify([dt, controls, sample]));
      minSliceS = Math.min(minSliceS, dt); maxSliceS = Math.max(maxSliceS, dt); slices++;
      for (const axis of ['pitch', 'roll', 'yaw']) peaks[`${axis}Rate`] = Math.max(peaks[`${axis}Rate`], Math.abs(flight[`${axis}Rate`]));
      peaks.minG = Math.min(peaks.minG, flight.state.gForce); peaks.maxG = Math.max(peaks.maxG, flight.state.gForce);
      quaternionNormError = Math.max(quaternionNormError, Math.abs(flight.state.quaternion.length() - 1));
    });
    // Do not split a render frame just to sample: retain the chosen partition.
    if (elapsed >= nextSample || elapsed === conditions.durationS) {
      trace.push({ time: elapsed, ...snapshot(flight) });
      while (nextSample <= elapsed) nextSample += conditions.sampleIntervalS;
    }
  }
  return { trace, peaks, slices, minSliceS, maxSliceS, quaternionNormError,
    replaySha256: digest.digest('hex') };
}

function differences(a, b, tolerance, label, failures) {
  if (!a || !b || JSON.stringify(Object.keys(a.numbers).sort()) !== JSON.stringify(Object.keys(b.numbers).sort())
    || JSON.stringify(Object.keys(a.flags).sort()) !== JSON.stringify(Object.keys(b.flags).sort())) {
    throw new Error(`Incompatible sample fields: ${label}`);
  }
  let worst = { absolute: 0, field: null };
  for (const key of Object.keys(a.numbers)) {
    const x = a.numbers[key], y = b.numbers[key];
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`Nonfinite sample: ${label} ${key}`);
    const absolute = Math.abs(x - y);
    if (absolute > worst.absolute) worst = { absolute, field: key };
    if (absolute > tolerance) failures.push(`${label} ${key}: ${x} vs ${y}`);
  }
  for (const key of Object.keys(a.flags)) {
    if (typeof a.flags[key] !== 'boolean' || typeof b.flags[key] !== 'boolean') throw new Error(`Invalid flag: ${label} ${key}`);
    if (a.flags[key] !== b.flags[key]) failures.push(`${label} ${key}: ${a.flags[key]} vs ${b.flags[key]}`);
  }
  return worst;
}

export async function runBenchmark({ root = defaultRoot, aircraft, repeats = 3, response = 1, axisResponse = {}, windSeed = 42 } = {}) {
  root = resolve(root);
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 20) throw new Error('repeats must be an integer from 2 to 20');
  if (!Number.isFinite(response) || response < 0.5 || response > 2) throw new Error('response must be a number from 0.5 to 2');
  if (!axisResponse || typeof axisResponse !== 'object' || Array.isArray(axisResponse)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(axisResponse))
    || Object.entries(axisResponse).some(([axis, value]) => !axes.includes(axis)
      || !Number.isFinite(value) || value < 0.5 || value > 2)) {
    throw new Error('axisResponse must contain only pitch, roll, yaw or throttle numbers from 0.5 to 2');
  }
  const recordings = scenarios(windSeed);
  const load = file => import(pathToFileURL(resolve(root, 'src', file)));
  const [{ FlightController }, { FlightInputs }, { FLEET }, { initNumerics }] = await Promise.all([
    load('flight.js'), load('controls.js'), load('fleet.js'), load('wasm/runtime.js'),
  ]);
  const selected = aircraft ?? Object.keys(FLEET).sort();
  if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length
    || selected.some(id => !Object.hasOwn(FLEET, id))) throw new Error('aircraft must be unique, known fleet ids');
  const wasm = await readFile(resolve(root, 'src/wasm/engine.wasm'));
  await initNumerics(wasm);
  const conditions = {
    durationS: 4, physicsMaxSliceS: 1 / 120, sampleIntervalS: 0.25, terrainHeightM: 78, repeats,
    response: Object.fromEntries(axes.map(axis => [axis, axisResponse[axis] ?? response])),
    backends: ['javascript', 'webassembly'],
    cadences: [{ id: '120hz', stepsS: [1 / 120] }, { id: '30hz', stepsS: [1 / 30] },
      { id: 'irregular', stepsS: [0.011, 0.023, 0.083, 0.017, 0.13, 0.003] }],
    scenarios: recordings,
    initials: selected.map(aircraft => {
      const f = FLEET[aircraft].flight;
      return { aircraft, position: [0, 5000, 1900], velocity: [0, 0, f.rotorcraft ? 0 : -f.cruiseSpeed],
        state: { speed: f.cruiseSpeed, airspeed: f.cruiseSpeed, throttle: f.cruiseThrottle, spool: f.cruiseThrottle,
          rotorSpeed: f.rotorcraft ? 1 : 0, heading: 0, pitch: 0, bank: 0, verticalSpeed: 0,
          pitchTrim: 0, gearDown: !!f.rotorcraft || !!FLEET[aircraft].fixedGear, flaps: 0, autopilot: false } };
    }),
  };
  const source = createHash('sha256');
  const files = git(root, 'ls-files', '-z', 'src', 'native', 'package.json', 'package-lock.json').split('\0').filter(Boolean);
  for (const file of files) source.update(file + '\0').update(await readFile(resolve(root, file)));
  const harnessSha256 = hash(await readFile(here));
  const environment = { node: process.version, platform: platform(), arch: arch(), osRelease: release(),
    cpu: cpus()[0]?.model, cpuCount: cpus().length,
    dependencyLockSha256: hash(await readFile(resolve(root, 'package-lock.json'))) };
  const report = {
    schemaVersion: 1, generatedAt: new Date().toISOString(),
    provenance: { commit: git(root, 'rev-parse', 'HEAD'), dirtyStatus: git(root, 'status', '--porcelain'),
      sourceSha256: source.digest('hex'), harnessSha256, wasmSha256: hash(wasm) },
    environment, conditions, limits: LIMITS,
    units: { position: 'm', distance: 'm', speed: 'm/s', airspeed: 'm/s', velocity: 'm/s', windVelocity: 'm/s',
      verticalSpeed: 'm/s', pitch: 'rad', bank: 'rad', heading: 'rad clockwise from north',
      pitchRate: 'rad/s', rollRate: 'rad/s', yawRate: 'rad/s', pitchTrim: 'rad', quaternion: 'unit quaternion (x,y,z,w)',
      time: 's', flightTime: 's', windTime: 's', minSliceS: 's', maxSliceS: 's',
      gForce: 'g', minG: 'g', maxG: 'g', throttle: 'fraction', spool: 'fraction', rotorSpeed: 'fraction' },
    runs: [], checks: { failures: [], backendWorstAbsolute: { absolute: 0 }, cadenceWorstPositionM: 0, cadenceWorstAttitudeRad: 0 },
  };
  report.compatibilitySha256 = compatibility(report);
  for (const initial of conditions.initials) for (const scenario of conditions.scenarios) {
    for (const backend of conditions.backends) for (const cadence of conditions.cadences) {
      const id = `${initial.aircraft}/${scenario.id}/${backend}/${cadence.id}`;
      let first;
      const repeatSha256 = [];
      for (let repeat = 0; repeat < repeats; repeat++) {
        const run = replay({ FlightController, FlightInputs }, conditions, initial, scenario, backend, cadence);
        first ??= run;
        repeatSha256.push(run.replaySha256);
        if (run.replaySha256 !== first.replaySha256) report.checks.failures.push(`${id}: replay ${repeat + 1} differs`);
        if (run.quaternionNormError > LIMITS.quaternionNorm) report.checks.failures.push(`${id}: quaternion norm`);
        const end = run.trace.at(-1);
        for (const key of ['flightTime', 'windTime']) {
          if (Math.abs(end.numbers[key] - conditions.durationS) > LIMITS.clockS) report.checks.failures.push(`${id}: lost ${key}`);
        }
        if (end.flags.crashed) report.checks.failures.push(`${id}: unexpected crash`);
      }
      report.runs.push({ id, aircraft: initial.aircraft, scenario: scenario.id, backend, cadence: cadence.id, ...first, repeatSha256 });
    }
  }
  const indexed = new Map(report.runs.map(run => [run.id, run]));
  for (const run of report.runs) {
    if (run.backend === 'webassembly') {
      const reference = indexed.get(run.id.replace('/webassembly/', '/javascript/'));
      for (let i = 0; i < run.trace.length; i++) {
        const worst = differences(run.trace[i], reference.trace[i], LIMITS.backendAbsolute,
          `${run.id} sample ${i}`, report.checks.failures);
        if (worst.absolute > report.checks.backendWorstAbsolute.absolute) report.checks.backendWorstAbsolute = { ...worst, run: run.id };
      }
    }
    if (run.cadence !== '120hz') {
      const reference = indexed.get(`${run.aircraft}/${run.scenario}/${run.backend}/120hz`);
      const a = run.trace.at(-1), b = reference.trace.at(-1);
      const positionM = Math.hypot(...['x', 'y', 'z'].map(axis => a.numbers[`position.${axis}`] - b.numbers[`position.${axis}`]));
      const q = s => ['x', 'y', 'z', 'w'].map(axis => s.numbers[`quaternion.${axis}`]);
      const qa = q(a), qb = q(b);
      const dot = qa.reduce((sum, value, i) => sum + value * qb[i], 0) / (Math.hypot(...qa) * Math.hypot(...qb));
      const attitudeRad = 2 * Math.acos(Math.min(1, Math.abs(dot)));
      report.checks.cadenceWorstPositionM = Math.max(report.checks.cadenceWorstPositionM, positionM);
      report.checks.cadenceWorstAttitudeRad = Math.max(report.checks.cadenceWorstAttitudeRad, attitudeRad);
      if (positionM > LIMITS.cadencePositionM || attitudeRad > LIMITS.cadenceAttitudeRad
        || Math.abs(a.numbers.throttle - b.numbers.throttle) > LIMITS.cadenceThrottle
        || flags.some(key => a.flags[key] !== b.flags[key])) report.checks.failures.push(`${run.id}: cadence mismatch`);
    }
  }
  report.checks.passed = !report.checks.failures.length;
  return report;
}

// Reject unlike experiments instead of turning an incomplete or differently
// configured baseline into an apparent pass. A change is for review, not a score.
export function compareReports(current, baseline) {
  if (current.schemaVersion !== 1 || baseline.schemaVersion !== 1
    || current.compatibilitySha256 !== baseline.compatibilitySha256
    || compatibility(current) !== current.compatibilitySha256 || compatibility(baseline) !== baseline.compatibilitySha256
    || !baseline.checks?.passed || baseline.checks.failures?.length) throw new Error('Incompatible or failing baseline');
  if (JSON.stringify(current.conditions) !== JSON.stringify(baseline.conditions)) throw new Error('Incompatible baseline conditions');
  if (!Array.isArray(baseline.runs) || current.runs.length !== baseline.runs.length) throw new Error('Incomplete baseline runs');
  const previous = new Map(baseline.runs.map(run => [run.id, run]));
  if (previous.size !== current.runs.length) throw new Error('Duplicate baseline runs');
  if (new Set(current.runs.map(run => run.id)).size !== current.runs.length) throw new Error('Duplicate candidate runs');
  const changes = [];
  let worst = { absolute: 0, field: null };
  for (const run of current.runs) {
    const before = previous.get(run.id);
    if (!before || before.trace.length !== run.trace.length) throw new Error(`Incomplete baseline: ${run.id}`);
    for (let i = 0; i < run.trace.length; i++) {
      if (before.trace[i].time !== run.trace[i].time) throw new Error(`Incompatible sample time: ${run.id}`);
      const difference = differences(run.trace[i], before.trace[i], LIMITS.baselineAbsolute, `${run.id} sample ${i}`, changes);
      if (difference.absolute > worst.absolute) worst = { ...difference, run: run.id, sample: i };
    }
    const peakDifference = differences({ numbers: run.peaks, flags: {} }, { numbers: before.peaks, flags: {} },
      LIMITS.baselineAbsolute, `${run.id} peaks`, changes);
    if (peakDifference.absolute > worst.absolute) {
      worst = { ...peakDifference, field: `peaks.${peakDifference.field}`, run: run.id };
    }
  }
  return { baselineCommit: baseline.provenance.commit, unchanged: changes.length === 0, changedValues: changes.length,
    worst, changes: changes.slice(0, 100), omittedChanges: Math.max(0, changes.length - 100) };
}

async function main() {
  const options = {}, args = process.argv.slice(2);
  const responseOptions = axes.map(axis => `--${axis}-response`);
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!['--root', '--aircraft', '--repeats', '--response', ...responseOptions, '--wind-seed', '--output', '--baseline'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--')) {
      throw new Error('Usage: node scripts/benchmark-handling.js [--root checkout] [--aircraft trainer,fighter] [--repeats 3] [--response 0.5] [--pitch-response 0.5] [--roll-response 2] [--yaw-response 0.75] [--throttle-response 1.5] [--wind-seed 1] [--output report.json] [--baseline report.json]');
    }
    if (options[key] !== undefined) throw new Error(`Duplicate option ${key}`);
    options[key] = args[++i];
  }
  // Read a baseline before opening the output, so one path can be reused safely.
  const baseline = options['--baseline'] ? JSON.parse(await readFile(resolve(options['--baseline']), 'utf8')) : null;
  const report = await runBenchmark({ root: options['--root'], repeats: options['--repeats'] === undefined ? 3 : Number(options['--repeats']),
    aircraft: options['--aircraft']?.split(','), response: options['--response'] === undefined ? 1 : Number(options['--response']),
    axisResponse: Object.fromEntries(axes.filter(axis => options[`--${axis}-response`] !== undefined)
      .map(axis => [axis, Number(options[`--${axis}-response`])])),
    windSeed: options['--wind-seed'] === undefined ? 42 : Number(options['--wind-seed']) });
  if (baseline) report.comparison = compareReports(report, baseline);
  const output = JSON.stringify(report) + '\n';
  if (options['--output']) await writeFile(resolve(options['--output']), output);
  else process.stdout.write(output);
  if (options['--output']) console.log(JSON.stringify({ output: resolve(options['--output']),
    commit: report.provenance.commit, runs: report.runs.length, repeats: report.conditions.repeats,
    checks: report.checks, comparison: report.comparison }));
  if (!report.checks.passed || report.comparison?.unchanged === false) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
