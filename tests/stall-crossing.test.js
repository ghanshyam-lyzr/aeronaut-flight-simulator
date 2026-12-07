import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { belowStallFraction } from '../src/stall.js';
import { initNumerics } from '../src/wasm/runtime.js';
import { measureStallCrossing } from '../scripts/measure-stall-crossing.js';
import { LIMITS } from '../scripts/benchmark-handling.js';

await initNumerics(await readFile(new URL('../src/wasm/engine.wasm', import.meta.url)));

test('stall exposure integrates a linear threshold crossing independently of step partition', () => {
  // A linear margin crosses zero at 0.7 s, in either direction. Its time below
  // zero is known geometrically, independently of the interpolation helper.
  for (const direction of [-1, 1]) for (const scale of [0.01, 1, 100]) {
    const margin = time => direction * scale * (time - 0.7), end = 2;
    for (const steps of [[2], [0.1], [0.7, 0.3], [0.011, 0.023, 0.083, 0.017, 0.13, 0.003]]) {
      let t = 0, exposure = 0;
      for (let i = 0; t < end;) {
        const next = Math.min(end, t + steps[i++ % steps.length]);
        exposure += (next - t) * belowStallFraction(margin(t), margin(next)); t = next;
      }
      assert.ok(Math.abs(exposure - (direction > 0 ? 0.7 : 1.3)) < 1e-12);
    }
  }
  for (const [before, after, expected] of [[0, 0, 0], [0, 2, 0], [2, 0, 0],
    [-2, 0, 1], [0, -2, 1], [-1, -2, 1], [1, 2, 0]]) {
    assert.equal(belowStallFraction(before, after), expected);
  }
});

test('every fixed wing retains the nose drop during a slice that exits stall, on both engines', () => {
  for (const type of Object.values(FLEET).filter(type => !type.flight.rotorcraft)) {
    for (const backend of ['javascript', 'webassembly']) {
      const flight = new FlightController(() => 78, type.id, { engine: backend === 'javascript' ? 'javascript' : 'auto' });
      assert.equal(flight.backend, backend);
      const s = flight.state;
      Object.assign(s, { speed: type.flight.stallSpeed - 0.0001, throttle: 1, spool: 1,
        pitch: 0, bank: 0, pitchTrim: 0, gearDown: !!type.fixedGear, flaps: 0, autopilot: false });
      s.position.y = 5000; flight.setQuaternion();
      flight.update(1 / 120);
      assert.equal(s.stalled, false, `${type.id}/${backend}: crosses above stall within the slice`);
      const minimumFullSliceDrop = 0.25 * (1 - Math.exp(-0.7 / 120));
      assert.ok(s.pitch < 0 && -s.pitch < minimumFullSliceDrop,
        `${type.id}/${backend}: a partial, nonzero nose drop: ${s.pitch}`);
      assert.equal(s.crashed, false);
    }
  }
});

test('trainer low-speed power-up stays within existing cadence bounds with repeatable engine parity', async () => {
  const report = await measureStallCrossing({ aircraft: ['trainer'], repeats: 2 });
  assert.equal(report.checks.passed, true, JSON.stringify(report.checks.failures));
  assert.equal(report.runs.length, 6);
  assert.ok(report.checks.backendWorstAbsolute <= LIMITS.backendAbsolute);
  for (const run of report.runs) {
    assert.equal(new Set(run.repeatSha256).size, 1);
    assert.ok(run.firstStallS > 0 && run.firstExitS > run.firstStallS);
    assert.equal(run.trace.at(-1).stalled, false);
    assert.ok(run.trace.every(sample => sample.dt >= 0 && sample.dt <= 1 / 120 + 1e-12));
  }
  for (const difference of report.cadenceDifferences) {
    assert.ok(difference.endpointPositionM < LIMITS.cadencePositionM, `${difference.id}: ${difference.endpointPositionM} m`);
    assert.ok(difference.endpointAttitudeRad < LIMITS.cadenceAttitudeRad, `${difference.id}: ${difference.endpointAttitudeRad} rad`);
  }
  await assert.rejects(measureStallCrossing({ aircraft: ['tandem'] }), /fixed-wing/);
  await assert.rejects(measureStallCrossing({ repeats: 1 }), /repeats/);
});
