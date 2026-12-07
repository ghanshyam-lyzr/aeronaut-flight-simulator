// Diagnostic arcade-model measurement, not aircraft performance or a recovery exercise.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { arch, cpus, platform, release } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIMITS } from './benchmark-handling.js';

const here = fileURLToPath(import.meta.url), defaultRoot = resolve(dirname(here), '..');
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
function snapshot(flight) {
  const s = flight.state;
  const result = { time: s.flightTime, windTime: flight.wind.time, speed: s.speed, airspeed: s.airspeed,
    pitch: s.pitch, bank: s.bank, heading: s.heading, verticalSpeed: s.verticalSpeed,
    spool: s.spool, gForce: s.gForce, position: s.position.toArray(), quaternion: s.quaternion.toArray(),
    stalled: s.stalled, crashed: s.crashed, grounded: s.grounded };
  for (const value of Object.values(result).flat()) {
    if (typeof value !== 'boolean' && !Number.isFinite(value)) throw new Error('Nonfinite or missing flight state');
  }
  return result;
}

export async function measureStallCrossing({ root = defaultRoot, aircraft, repeats = 3 } = {}) {
  root = resolve(root);
  if (!Number.isInteger(repeats) || repeats < 2 || repeats > 20) throw new Error('repeats must be an integer from 2 to 20');
  const load = file => import(pathToFileURL(resolve(root, 'src', file)));
  const [{ FlightController }, { FlightInputs }, { FLEET }, { initNumerics }] = await Promise.all([
    load('flight.js'), load('controls.js'), load('fleet.js'), load('wasm/runtime.js'),
  ]);
  const ids = aircraft ?? Object.keys(FLEET).filter(id => !FLEET[id].flight.rotorcraft).sort();
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length
    || ids.some(id => !Object.hasOwn(FLEET, id) || FLEET[id].flight.rotorcraft)) throw new Error('Select unique fixed-wing aircraft ids');
  const wasm = await readFile(resolve(root, 'src/wasm/engine.wasm'));
  await initNumerics(wasm);
  const conditions = { durationS: 4, terrainHeightM: 78, repeats, response: { pitch: 1, roll: 1, yaw: 1, throttle: 1 },
    wind: { id: 'calm', direction: 0, speed: 0, gust: 0, veer: 0, seed: 0 },
    events: [[0.013, { pitch: -0.2 }], [1.013, {}]],
    backends: ['javascript', 'webassembly'], cadences: [
      { id: '120hz', stepsS: [1 / 120] }, { id: '30hz', stepsS: [1 / 30] },
      { id: 'irregular', stepsS: [0.011, 0.023, 0.083, 0.017, 0.13, 0.003] }],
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
    provenance: { commit: git(root, 'rev-parse', 'HEAD'), dirtyStatus: git(root, 'status', '--porcelain'),
      harnessSha256: hash(await readFile(here)), sourceSha256: source.digest('hex'), wasmSha256: hash(wasm) },
    environment: { node: process.version, platform: platform(), arch: arch(), osRelease: release(),
      cpu: cpus()[0]?.model, cpuCount: cpus().length, dependencyLockSha256: hash(await readFile(resolve(root, 'package-lock.json'))) },
    units: { time: 's', windTime: 's', dt: 's', speed: 'm/s', airspeed: 'm/s', position: 'm',
      pitch: 'rad', bank: 'rad', heading: 'rad clockwise from north', verticalSpeed: 'm/s',
      spool: 'fraction', gForce: 'g', quaternion: 'unit quaternion (x,y,z,w)',
      endpointPositionM: 'm', endpointAttitudeRad: 'rad', stallExitDifferenceS: 's' },
    limits: LIMITS, runs: [], cadenceDifferences: [], checks: { failures: [], backendWorstAbsolute: 0 } };
  for (const initial of conditions.initials) for (const backend of conditions.backends) for (const cadence of conditions.cadences) {
    const id = `${initial.aircraft}/${backend}/${cadence.id}`, repeatSha256 = [];
    let first;
    for (let repeat = 0; repeat < repeats; repeat++) {
      const flight = new FlightController(() => conditions.terrainHeightM, initial.aircraft, { engine: backend === 'javascript' ? 'javascript' : 'auto' });
      if (flight.backend !== backend) throw new Error(`Requested ${backend}, got ${flight.backend}`);
      Object.assign(flight.state, initial.state); flight.state.position.set(...initial.position); flight.state.velocity.set(...initial.velocity);
      flight.setQuaternion(); flight.setWind(conditions.wind, { immediate: true });
      const input = new FlightInputs(0, conditions.response);
      for (const [time, controls] of conditions.events) input.set(controls, time);
      const trace = [{ dt: 0, ...snapshot(flight) }], digest = createHash('sha256');
      let elapsed = 0, firstStallS = null, firstExitS = null;
      for (let frame = 0; elapsed < conditions.durationS;) {
        elapsed = Math.min(conditions.durationS, elapsed + cadence.stepsS[frame++ % cadence.stepsS.length]);
        input.advance(elapsed, (dt, controls) => {
          flight.update(dt, controls);
          const sample = { dt, ...snapshot(flight) }; trace.push(sample); digest.update(JSON.stringify([controls, sample]));
          if (sample.stalled && firstStallS === null) firstStallS = sample.time;
          if (!sample.stalled && firstStallS !== null && firstExitS === null) firstExitS = sample.time;
          if (sample.crashed || sample.grounded) report.checks.failures.push(`${id}: lost airborne flight`);
          if (Math.abs(Math.hypot(...sample.quaternion) - 1) > LIMITS.quaternionNorm) report.checks.failures.push(`${id}: quaternion norm`);
        });
      }
      repeatSha256.push(digest.digest('hex'));
      first ??= { trace, firstStallS, firstExitS };
      if (repeatSha256[repeat] !== repeatSha256[0]) report.checks.failures.push(`${id}: replay differs`);
      for (const key of ['time', 'windTime']) {
        if (Math.abs(trace.at(-1)[key] - conditions.durationS) > LIMITS.clockS) report.checks.failures.push(`${id}: lost clock`);
      }
      if (firstStallS === null || firstExitS === null) report.checks.failures.push(`${id}: no observed stall and exit`);
    }
    report.runs.push({ id, aircraft: initial.aircraft, backend, cadence: cadence.id, ...first, repeatSha256 });
  }
  const indexed = new Map(report.runs.map(run => [run.id, run]));
  for (const run of report.runs) {
    if (run.backend === 'webassembly') {
      const reference = indexed.get(run.id.replace('/webassembly/', '/javascript/'));
      if (reference.trace.length !== run.trace.length) throw new Error('Different engine partitions');
      for (let i = 0; i < run.trace.length; i++) for (const key of Object.keys(run.trace[i])) {
        const a = run.trace[i][key], b = reference.trace[i][key];
        if (typeof a === 'boolean') {
          if (a !== b) report.checks.failures.push(`${run.id}: backend flag ${key}`);
        } else for (let j = 0; j < (Array.isArray(a) ? a.length : 1); j++) {
          const difference = Math.abs((Array.isArray(a) ? a[j] : a) - (Array.isArray(b) ? b[j] : b));
          report.checks.backendWorstAbsolute = Math.max(report.checks.backendWorstAbsolute, difference);
          if (difference > LIMITS.backendAbsolute) report.checks.failures.push(`${run.id}: backend ${key}`);
        }
      }
    }
    if (run.cadence !== '120hz') {
      const reference = indexed.get(`${run.aircraft}/${run.backend}/120hz`), a = run.trace.at(-1), b = reference.trace.at(-1);
      const dot = a.quaternion.reduce((sum, v, i) => sum + v * b.quaternion[i], 0) / (Math.hypot(...a.quaternion) * Math.hypot(...b.quaternion));
      report.cadenceDifferences.push({ id: run.id, endpointPositionM: Math.hypot(...a.position.map((v, i) => v - b.position[i])),
        endpointAttitudeRad: 2 * Math.acos(Math.min(1, Math.abs(dot))),
        stallExitDifferenceS: run.firstExitS === null || reference.firstExitS === null ? null : Math.abs(run.firstExitS - reference.firstExitS) });
    }
  }
  report.checks.passed = !report.checks.failures.length;
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  try {
    const options = {}, args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      const key = args[i];
      if (!['--root', '--output'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(options, key)) {
        throw new Error('Usage: node scripts/measure-stall-crossing.js [--root checkout] [--output report.json]');
      }
      options[key] = args[++i];
    }
    const report = await measureStallCrossing({ root: options['--root'] }), output = JSON.stringify(report) + '\n';
    if (options['--output']) { await writeFile(resolve(options['--output']), output); console.log(JSON.stringify({ commit: report.provenance.commit, checks: report.checks, output: resolve(options['--output']) })); }
    else process.stdout.write(output);
    if (!report.checks.passed) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
