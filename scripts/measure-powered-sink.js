// An analytic reference for one coupled arcade-model transient, not physical flight accuracy.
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
const scalarFields = ['speed', 'airspeed', 'throttle', 'spool', 'verticalSpeed', 'pitch', 'bank', 'heading', 'gForce', 'distance', 'flightTime'];
const vectorFields = ['position', 'velocity', 'quaternion', 'windVelocity'];
const numericFields = [...scalarFields, 'windTime', ...vectorFields.flatMap(field =>
  (field === 'quaternion' ? ['x', 'y', 'z', 'w'] : ['x', 'y', 'z']).map(axis => `${field}.${axis}`)),
  'referenceSpool', 'referenceVerticalSpeed', 'referenceAltitude', 'spoolError', 'verticalSpeedError', 'altitudeError'];
const flagFields = ['grounded', 'crashed', 'stalled', 'autopilot'];
const peakFields = ['maxAltitudeErrorM', 'maxVerticalSpeedErrorMps', 'maxSpoolError',
  'minSpeedMarginMps', 'minSliceS', 'maxSliceS', 'slices'];

// Solve q'=a(L-q), v'=r(-b(0.32-q)-v), y'=v, without production integrator helpers.
// Both spool endpoints stay below 0.32, so neither idle-sink clipping nor the 0.35 spool branch intervenes.
export function poweredSinkReference({ initialSpool: q, throttle: lever, spoolResponse: a,
  verticalResponse: r, sinkPerFraction: b, initialVerticalSpeed: v }, time) {
  if (![q, lever, a, r, b, v, time].every(Number.isFinite) || q < 0 || q >= 0.32 || lever < 0 || lever >= 0.32
    || a <= 0 || r <= 0 || b < 0 || time < 0) throw new Error('Invalid powered-sink reference parameters');
  const constant = -b * (0.32 - lever), exponential = b * (q - lever);
  const integral = rate => -Math.expm1(-rate * time) / rate;
  const delta = Math.abs(r - a);
  const convolution = delta === 0 ? time * Math.exp(-r * time)
    : Math.exp(-Math.min(r, a) * time) * -Math.expm1(-delta * time) / delta;
  return { spool: lever + (q - lever) * Math.exp(-a * time),
    verticalSpeed: constant + (v - constant) * Math.exp(-r * time) + exponential * r * convolution,
    verticalDisplacement: constant * time + (v - constant) * integral(r) + exponential * (integral(a) - convolution) };
}

function snapshot(flight, initial) {
  const s = flight.state, reference = poweredSinkReference(initial.reference, s.flightTime);
  const numbers = Object.fromEntries(scalarFields.map(key => [key, s[key]]));
  numbers.windTime = flight.wind.time;
  for (const field of vectorFields) {
    for (const axis of field === 'quaternion' ? ['x', 'y', 'z', 'w'] : ['x', 'y', 'z']) numbers[`${field}.${axis}`] = s[field][axis];
  }
  numbers.referenceSpool = reference.spool; numbers.referenceVerticalSpeed = reference.verticalSpeed;
  numbers.referenceAltitude = initial.altitudeM + reference.verticalDisplacement;
  numbers.spoolError = s.spool - reference.spool;
  numbers.verticalSpeedError = s.verticalSpeed - reference.verticalSpeed;
  numbers.altitudeError = s.position.y - numbers.referenceAltitude;
  if (!Object.values(numbers).every(Number.isFinite)) throw new Error('Nonfinite powered-sink state');
  return { numbers, flags: Object.fromEntries(flagFields.map(key => [key, s[key]])) };
}

export async function measurePoweredSink({ root = defaultRoot, repeats = 3 } = {}) {
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 20) throw new Error('repeats must be an integer from 2 to 20');
  root = resolve(root);
  const load = file => import(pathToFileURL(resolve(root, 'src', file)));
  const [{ FlightController }, { FlightInputs }, { FLEET }, { initNumerics }, { stallSpeed }] = await Promise.all([
    load('flight.js'), load('controls.js'), load('fleet.js'), load('wasm/runtime.js'), load('stall.js'),
  ]);
  const wasm = await readFile(resolve(root, 'src/wasm/engine.wasm')); await initNumerics(wasm);
  const conditions = { workload: 'powered-idle-sink', durationS: 2, sampleIntervalS: 0.25, physicsMaxSliceS: 1 / 120,
    repeats, terrainHeightM: 78, positionM: [0, 5000, 1900], attitudeRad: [0, 0, 0], trimRad: 0,
    controls: 'neutral through FlightInputs; no events', response: { pitch: 1, roll: 1, yaw: 1, throttle: 1 },
    wind: { id: 'calm', direction: 0, speed: 0, gust: 0, veer: 0, seed: 0 }, backends: ['javascript', 'webassembly'],
    cadences: [...[120, 240, 480, 960, 1920].map(hz => ({ id: `${hz}hz`, stepsS: [1 / hz] })),
      { id: '30hz', stepsS: [1 / 30] }, { id: 'irregular', stepsS: [0.011, 0.023, 0.083, 0.017, 0.13, 0.003] }],
    initials: ['trainer', 'aerobatic'].flatMap(aircraft => [[0.1, 0.3, 'spool-up'], [0.3, 0.1, 'spool-down']].map(([q, lever, scenario]) => {
      const type = FLEET[aircraft], f = type.flight, sink = f.idleSink ?? 6;
      return { aircraft, scenario, altitudeM: 5000, speedMps: f.cruiseSpeed, gearDown: !!type.fixedGear,
        reference: { initialSpool: q, throttle: lever, spoolResponse: f.spoolUp,
          verticalResponse: f.aerobatic ? 8 : 2.1, sinkPerFraction: sink, initialVerticalSpeed: -sink * (0.32 - q) } };
    })),
  };
  const source = createHash('sha256');
  for (const file of git(root, 'ls-files', '-z', 'src', 'native', 'package.json', 'package-lock.json').split('\0').filter(Boolean)) {
    source.update(file + '\0').update(await readFile(resolve(root, file)));
  }
  const environment = { node: process.version, platform: platform(), arch: arch(), osRelease: release(), cpu: cpus()[0]?.model,
    cpuCount: cpus().length, dependencyLockSha256: hash(await readFile(resolve(root, 'package-lock.json'))) };
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), conditions, environment,
    provenance: { commit: git(root, 'rev-parse', 'HEAD'), dirtyStatus: git(root, 'status', '--porcelain'), sourceSha256: source.digest('hex'),
      harnessSha256: hash(await readFile(here)), comparatorSha256: hash(await readFile(resolve(dirname(here), 'benchmark-handling.js'))), wasmSha256: hash(wasm) },
    units: { time: 's', flightTime: 's', windTime: 's', position: 'm', distance: 'm', speed: 'm/s', airspeed: 'm/s',
      velocity: 'm/s', windVelocity: 'm/s', verticalSpeed: 'm/s', pitch: 'rad', bank: 'rad', heading: 'rad clockwise from north',
      throttle: 'fraction', spool: 'fraction', referenceSpool: 'fraction', referenceVerticalSpeed: 'm/s', referenceAltitude: 'm',
      spoolError: 'fraction', altitudeError: 'm', verticalSpeedError: 'm/s', quaternion: 'unit quaternion (x,y,z,w)',
      gForce: 'g', slices: 'count', dt: 's', sinkPerFraction: '(m/s)/fraction', response: '1/s' },
    limits: LIMITS, runs: [], checks: { failures: [], backendWorstAbsolute: 0 } };
  const e = environment;
  report.compatibilitySha256 = hash(JSON.stringify({ conditions, harnessSha256: report.provenance.harnessSha256,
    units: report.units, limits: report.limits, environment: [e.node, e.platform, e.arch, e.dependencyLockSha256] }));
  const fail = message => { if (!report.checks.failures.includes(message)) report.checks.failures.push(message); };
  for (const initial of conditions.initials) for (const cadence of conditions.cadences) {
    let javascriptSlices;
    for (const backend of conditions.backends) {
      const id = `${initial.aircraft}/${initial.scenario}/${backend}/${cadence.id}`, repeatSha256 = [];
      let first;
      for (let repeat = 0; repeat < repeats; repeat++) {
        const flight = new FlightController(() => conditions.terrainHeightM, initial.aircraft, { engine: backend === 'javascript' ? 'javascript' : 'auto' });
        if (flight.backend !== backend) throw new Error(`Requested ${backend}, got ${flight.backend}`);
        const s = flight.state, p = initial.reference;
        Object.assign(s, { speed: initial.speedMps, airspeed: initial.speedMps, pitch: 0, bank: 0, heading: 0, pitchTrim: 0,
          gearDown: initial.gearDown, flaps: 0, autopilot: false, spool: p.initialSpool, throttle: p.throttle, verticalSpeed: p.initialVerticalSpeed });
        s.position.set(...conditions.positionM); s.velocity.set(0, p.initialVerticalSpeed, -s.speed);
        flight.setQuaternion(); flight.setWind(conditions.wind, { immediate: true });
        const input = new FlightInputs(0, conditions.response), digest = createHash('sha256'), full = [];
        const trace = [{ time: 0, ...snapshot(flight, initial) }];
        const peaks = { maxAltitudeErrorM: 0, maxVerticalSpeedErrorMps: 0, maxSpoolError: 0,
          minSpeedMarginMps: Infinity, minSliceS: Infinity, maxSliceS: 0, slices: 0 };
        let elapsed = 0, nextSample = conditions.sampleIntervalS;
        for (let frame = 0; elapsed < conditions.durationS;) {
          elapsed = Math.min(conditions.durationS, elapsed + cadence.stepsS[frame++ % cadence.stepsS.length]);
          input.advance(elapsed, (dt, controls) => {
            flight.update(dt, controls); const sample = snapshot(flight, initial), n = sample.numbers;
            digest.update(JSON.stringify([dt, controls, sample])); if (repeat === 0) full.push(sample);
            peaks.maxAltitudeErrorM = Math.max(peaks.maxAltitudeErrorM, Math.abs(n.altitudeError));
            peaks.maxVerticalSpeedErrorMps = Math.max(peaks.maxVerticalSpeedErrorMps, Math.abs(n.verticalSpeedError));
            peaks.maxSpoolError = Math.max(peaks.maxSpoolError, Math.abs(n.spoolError));
            peaks.minSpeedMarginMps = Math.min(peaks.minSpeedMarginMps, s.speed - stallSpeed(flight.type, s.flaps, s) - 4);
            peaks.minSliceS = Math.min(peaks.minSliceS, dt); peaks.maxSliceS = Math.max(peaks.maxSliceS, dt); peaks.slices++;
            if (Object.values(sample.flags).some(Boolean) || s.pitch !== 0 || s.bank !== 0 || s.heading !== 0
              || s.throttle !== p.throttle || s.spool < 0 || s.spool >= 0.32 || peaks.minSpeedMarginMps <= 0) fail(`${id}: analytic fixture assumptions`);
            if (Math.abs(n.spoolError) > LIMITS.baselineAbsolute || Math.abs(s.quaternion.length() - 1) > LIMITS.quaternionNorm) fail(`${id}: spool or quaternion`);
          });
          if (elapsed >= nextSample || elapsed === conditions.durationS) {
            trace.push({ time: elapsed, ...snapshot(flight, initial) }); nextSample += conditions.sampleIntervalS;
          }
        }
        for (const time of [s.flightTime, flight.wind.time]) if (Math.abs(time - conditions.durationS) > LIMITS.clockS) fail(`${id}: clock`);
        if (peaks.maxSliceS > Math.min(conditions.physicsMaxSliceS, Math.max(...cadence.stepsS)) + LIMITS.clockS) fail(`${id}: oversized slice`);
        repeatSha256.push(digest.digest('hex'));
        if (repeatSha256[repeat] !== repeatSha256[0]) fail(`${id}: repeat mismatch`);
        if (repeat === 0) {
          first = { trace, peaks };
          if (backend === 'javascript') javascriptSlices = full;
          else {
            if (full.length !== javascriptSlices.length) throw new Error('Different engine partitions');
            for (let i = 0; i < full.length; i++) {
              for (const [key, value] of Object.entries(full[i].numbers)) {
                const difference = Math.abs(value - javascriptSlices[i].numbers[key]);
                report.checks.backendWorstAbsolute = Math.max(report.checks.backendWorstAbsolute, difference);
                if (difference > LIMITS.backendAbsolute) fail(`${id}: backend ${key}`);
              }
              if (JSON.stringify(full[i].flags) !== JSON.stringify(javascriptSlices[i].flags)) fail(`${id}: backend flags`);
            }
          }
        }
      }
      report.runs.push({ id, aircraft: initial.aircraft, scenario: initial.scenario, backend, cadence: cadence.id, ...first, repeatSha256 });
    }
  }
  report.checks.passed = !report.checks.failures.length;
  return report;
}

export function comparePoweredSinkReports(current, baseline) {
  if (current.provenance.comparatorSha256 !== baseline.provenance.comparatorSha256) throw new Error('Incompatible powered-sink comparator');
  for (const report of [current, baseline]) {
    if (!report.checks?.passed || report.checks.failures?.length) throw new Error('Failing powered-sink report');
    const c = report.conditions, expected = new Set();
    for (const initial of c.initials) for (const backend of c.backends) for (const cadence of c.cadences) expected.add(`${initial.aircraft}/${initial.scenario}/${backend}/${cadence.id}`);
    if (!expected.size || !Array.isArray(report.runs) || report.runs.length !== expected.size
      || new Set(report.runs.map(r => r.id)).size !== expected.size || report.runs.some(r => !expected.has(r.id)
        || r.id !== `${r.aircraft}/${r.scenario}/${r.backend}/${r.cadence}`)) throw new Error('Incomplete powered-sink matrix');
    const count = Math.ceil(c.durationS / c.sampleIntervalS) + 1;
    if (!Number.isSafeInteger(count) || count < 2) throw new Error('Invalid powered-sink schedule');
    for (const run of report.runs) {
      if (!run.peaks || Object.keys(run.peaks).length !== peakFields.length
        || peakFields.some(key => !Number.isFinite(run.peaks[key]))) throw new Error('Incomplete or invalid powered-sink peaks');
      if (!Array.isArray(run.repeatSha256) || run.repeatSha256.length !== c.repeats
        || new Set(run.repeatSha256).size !== 1 || run.repeatSha256.some(h => !/^[a-f0-9]{64}$/.test(h))) throw new Error('Incomplete powered-sink repeats');
      if (!Array.isArray(run.trace) || run.trace.length !== count || run.trace.some((s, i) => !Number.isFinite(s.time)
        || (i === 0 ? s.time !== 0 : i === count - 1 ? s.time !== c.durationS : s.time < i * c.sampleIntervalS || s.time >= (i + 1) * c.sampleIntervalS))) throw new Error('Incomplete powered-sink trace');
      const initial = c.initials.find(i => i.aircraft === run.aircraft && i.scenario === run.scenario);
      for (const sample of run.trace) {
        const n = sample.numbers, flags = sample.flags;
        if (!n || Object.keys(n).length !== numericFields.length || numericFields.some(k => !Number.isFinite(n[k]))
          || !flags || Object.keys(flags).length !== flagFields.length || flagFields.some(k => flags[k] !== false)
          || Math.abs(n.flightTime - sample.time) > LIMITS.clockS || Math.abs(n.windTime - sample.time) > LIMITS.clockS
          || n.pitch !== 0 || n.bank !== 0 || n.heading !== 0 || n.throttle !== initial.reference.throttle
          || n.spool < 0 || n.spool >= 0.32) throw new Error('Invalid powered-sink sample or assumptions');
        const ref = poweredSinkReference(initial.reference, n.flightTime);
        if (n.referenceSpool !== ref.spool || n.referenceVerticalSpeed !== ref.verticalSpeed
          || n.referenceAltitude !== initial.altitudeM + ref.verticalDisplacement
          || n.spoolError !== n.spool - ref.spool || n.verticalSpeedError !== n.verticalSpeed - ref.verticalSpeed
          || n.altitudeError !== n['position.y'] - n.referenceAltitude) throw new Error('Inconsistent powered-sink reference');
      }
    }
  }
  const comparison = compareReports(current, baseline), previous = new Map(baseline.runs.map(r => [r.id, r]));
  const changedReplayRuns = current.runs.filter(r => r.repeatSha256[0] !== previous.get(r.id).repeatSha256[0]).map(r => r.id);
  return { ...comparison, unchanged: comparison.unchanged && !changedReplayRuns.length, changedReplayRuns };
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  try {
    const options = {}, args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      const key = args[i];
      if (!['--root', '--repeats', '--output', '--baseline'].includes(key) || !args[i + 1]
        || args[i + 1].startsWith('--') || Object.hasOwn(options, key)) throw new Error('Usage: node scripts/measure-powered-sink.js [--root checkout] [--repeats 3] [--output report.json] [--baseline report.json]');
      options[key] = args[++i];
    }
    const baseline = options['--baseline'] ? JSON.parse(await readFile(resolve(options['--baseline']), 'utf8')) : null;
    const report = await measurePoweredSink({ root: options['--root'], repeats: options['--repeats'] === undefined ? 3 : Number(options['--repeats']) });
    if (baseline) report.comparison = comparePoweredSinkReports(report, baseline);
    const json = JSON.stringify(report) + '\n';
    if (options['--output']) { await writeFile(resolve(options['--output']), json); console.log(JSON.stringify({ commit: report.provenance.commit, cases: report.runs.length, checks: report.checks, comparison: report.comparison })); }
    else process.stdout.write(json);
    if (!report.checks.passed || report.comparison?.unchanged === false) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
