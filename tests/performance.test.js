import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { FLEET } from '../src/fleet.js';
import { Autopilot, FPM } from '../src/autopilot.js';
import { PUBLISHED, bestClimb, bestForceClimb, setPerformance, calibrated, performanceCard, solveClimbDrag, climbCapacity } from '../src/performance.js';
import { showroomEntries } from '../src/showroom-data.js';

const dt = 1 / 120, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calibratedIds = Object.keys(PUBLISHED).filter(id => PUBLISHED[id].calibrate !== false && calibrated(FLEET[id]));

// Flies a type at full power, pitching to hold its best-climb speed, and returns the climb rate (m/s) once settled.
function flownClimb(id, pitch, speed) {
  const flight = new FlightController(() => -5000, id), s = flight.state, f = flight.type.flight;
  s.autopilot = false;
  for (let i = 0; i < 120 * 90; i++) {
    const want = clamp(pitch + (s.speed - speed) * 0.03, pitch - 0.2, pitch + 0.25);
    const p = clamp((want - s.pitch) * 2 - (flight.pitchRate ?? 0) * 0.3, -1, 1) / f.pitchRate;
    const r = clamp(-s.bank * 2 - (flight.rollRate ?? 0) * 0.3, -1, 1) / f.rollRate;
    flight.update(dt, { pitch: clamp(p, -1, 1), roll: clamp(r, -1, 1), throttle: clamp((1 - s.throttle) * 5, -1, 1) });
  }
  return { rate: s.verticalSpeed, altitude: s.position.y };
}

test('realistic performance: every powered fixed-wing type climbs like its published class, on both engines', () => {
  setPerformance(FLEET, true);
  try {
    assert.ok(calibratedIds.length >= 20);
    for (const id of calibratedIds) {
      const best = bestClimb(FLEET[id]), published = PUBLISHED[id].climb * FPM;
      assert.ok(Math.abs(best.rate - published) / published < 0.01, `${id} solved`);
      const { rate: flown, altitude } = flownClimb(id, best.pitch, best.speed);
      // The force-modelled types feel the thinner air they have climbed into: compare with their best at that altitude.
      const expected = FLEET[id].flight.forceModel ? bestForceClimb(FLEET[id].flight, 1, !!FLEET[id].fixedGear, altitude).rate : published;
      assert.ok(Math.abs(flown - expected) / expected < 0.15, `${id} flies ${Math.round(flown / FPM)} ft/min against ${PUBLISHED[id].climb} (${PUBLISHED[id].analogue})`);
      assert.ok(best.speed > FLEET[id].flight.stallSpeed * 1.19, `${id} climbs above its stall`);
    }
    // The spread that was missing: a trainer, a 737 and a business jet no longer climb alike.
    const climb = id => Math.round(bestClimb(FLEET[id]).rate / FPM);
    assert.ok(climb('trainer') < 800 && climb('airliner') > 2800 && climb('jet') > 3800 && climb('jettrainer') > 9000);
  } finally { setPerformance(FLEET, false); }
});

test('classic performance restores the original values exactly; the cards show both', () => {
  const before = Object.fromEntries(calibratedIds.map(id => [id, FLEET[id].flight.climbDrag]));
  setPerformance(FLEET, true);
  const card = performanceCard(FLEET.trainer);
  assert.equal(card.analogue, 'Cessna 172S'); assert.equal(card.publishedClimb, 730); assert.equal(card.climb, 730);
  assert.ok(card.classic > 4000, `the classic trainer climbed ${card.classic} ft/min`);
  setPerformance(FLEET, false);
  for (const id of calibratedIds) assert.equal(FLEET[id].flight.climbDrag, before[id], `${id} restored`);
  assert.equal(PUBLISHED.fighter.calibrate, false); assert.ok(performanceCard(FLEET.fighter));
  assert.equal(performanceCard(FLEET.helicopter), null); assert.equal(performanceCard(FLEET.glider), null);
  assert.ok(solveClimbDrag(FLEET.trainer, 730) > solveClimbDrag(FLEET.trainer, 1500), 'more drag, less climb');
});

test('the autopilot asks a realistic trainer for no more climb than it has, and never stalls it', () => {
  setPerformance(FLEET, true);
  try {
    const flight = new FlightController(() => 78, 'trainer'), s = flight.state, ap = new Autopilot();
    ap.engage(flight); ap.toggleAutothrottle(flight);
    ap.targets.verticalSpeed = 1500 * FPM; ap.vertical = 'VS'; ap.targets.altitude = s.position.y + 2000;
    const y0 = s.position.y;
    for (let i = 0; i < 120 * 60; i++) flight.update(dt, ap.command(flight, dt, {}));
    const rate = (s.position.y - y0) / 60;
    assert.ok(ap.engaged && !s.stalled, `still flying: ${ap.lastEvent}`);
    assert.ok(rate > climbCapacity(FLEET.trainer) * 0.5 && rate < 730 * FPM, `climbs ${Math.round(rate / FPM)} ft/min`);
  } finally { setPerformance(FLEET, false); }
});

test('the showroom shows the climb the model flies: classic or the published class', () => {
  const climbOf = id => showroomEntries(FLEET, {}).find(e => e.id === id).specs.find(s => s.key === 'climb').text;
  assert.equal(climbOf('trainer'), '5,010 ft/min');
  setPerformance(FLEET, true);
  try {
    assert.equal(climbOf('trainer'), '730 ft/min');
    assert.equal(climbOf('airliner'), '3,000 ft/min');
    assert.equal(climbOf('helicopter'), '—');
  } finally { setPerformance(FLEET, false); }
});

test('realistic roll rates: every type rolls at its class\'s published rate, and classic restores the original', () => {
  const ids = Object.keys(PUBLISHED).filter(id => PUBLISHED[id].roll && FLEET[id]);
  const classic = Object.fromEntries(ids.map(id => [id, FLEET[id].flight.rollRate]));
  setPerformance(FLEET, true);
  try {
    for (const id of ids) {
      assert.ok(Math.abs(FLEET[id].flight.rollRate * 180 / Math.PI - PUBLISHED[id].roll) < 1e-9, `${id} calibrated`);
      if (FLEET[id].flight.aerobatic) continue;
      // Flown: full aileron from wings level, the steadiest rate before the bank limit.
      const flight = new FlightController(() => -5000, id), s = flight.state;
      s.autopilot = false;
      let prev = s.bank, max = 0;
      for (let i = 0; i < 120 * 2.5; i++) { flight.update(dt, { roll: 1 }); max = Math.max(max, Math.abs(s.bank - prev) / dt); prev = s.bank; }
      const flown = max * 180 / Math.PI;
      assert.ok(Math.abs(flown - PUBLISHED[id].roll) / PUBLISHED[id].roll < 0.1, `${id} rolls ${flown.toFixed(0)}°/s against ${PUBLISHED[id].roll} (${PUBLISHED[id].analogue})`);
    }
    assert.equal(performanceCard(FLEET.airliner).roll, 20); assert.equal(performanceCard(FLEET.fighter).roll, 270);
    assert.equal(showroomEntries(FLEET, {}).find(e => e.id === 'aerobatic').specs.find(s => s.key === 'roll').text, '400°/s');
  } finally { setPerformance(FLEET, false); }
  for (const id of ids) assert.equal(FLEET[id].flight.rollRate, classic[id], `${id} restored`);
});
