import test from 'node:test';
import assert from 'node:assert/strict';
import { smokeBurst, SMOKE } from '../src/tyre-smoke.js';
import { aircraftType } from '../src/fleet.js';

const trainer = aircraftType('trainer'), jet = aircraftType('jet'), helicopter = aircraftType('helicopter');

test('faster and firmer touchdowns raise more tyre smoke', () => {
  const gentle = smokeBurst({ sink: .4, speed: 25, time: 10 }, trainer), firm = smokeBurst({ sink: 2.6, speed: 50, time: 10 }, trainer);
  assert.equal(gentle.kind, 'smoke');
  assert.ok(firm.puffs.length > gentle.puffs.length);
  assert.ok(firm.strength > gentle.strength);
  for (const burst of [gentle, firm]) assert.ok(burst.puffs.length >= SMOKE.puffs.min && burst.puffs.length <= SMOKE.puffs.max);
});

test('puffs leave both main wheels, behind the centre, and live a bounded time', () => {
  const { puffs } = smokeBurst({ sink: 1.5, speed: 60, time: 4 }, jet);
  assert.ok(puffs.some(p => p.x < 0) && puffs.some(p => p.x > 0));
  for (const p of puffs) {
    assert.ok(p.z > 0, 'aft of the centre of gravity');
    assert.ok(p.life >= SMOKE.life.min && p.life <= SMOKE.life.max);
    assert.ok(p.size > 0 && p.grow > 0 && p.rise > 0 && p.delay >= 0);
  }
});

test('skids raise dust rather than tyre smoke', () => {
  const burst = smokeBurst({ sink: 1, speed: 1, time: 3 }, helicopter);
  assert.equal(burst.kind, 'dust');
  assert.ok(burst.puffs.every(p => p.carry < .1));
});

test('Performance quality releases fewer puffs, and a burst is the same every time', () => {
  const record = { sink: 2, speed: 45, time: 8.5 };
  assert.ok(smokeBurst(record, trainer, 'low').puffs.length < smokeBurst(record, trainer, 'high').puffs.length);
  assert.deepEqual(smokeBurst(record, trainer), smokeBurst(record, trainer));
  assert.ok(smokeBurst(record, trainer, 'high').puffs.length <= SMOKE.pool);
});

test('the contact surface: pavement on paved runways and aprons, soft ground off them and on grass strips', async () => {
  const { contactSurface } = await import('../src/tyre-smoke.js');
  const { AIRPORTS, airportById } = await import('../src/airports.js');
  const { runwayPoint } = await import('../src/airfield.js');
  for (const field of AIRPORTS.filter(a => a.surface !== 'grass')) {
    const on = runwayPoint(field.runwayLength / 2, 0, field), away = -Math.sign(field.apron.cross[0] + field.apron.cross[1]) || 1, off = runwayPoint(field.runwayLength / 2, away * (field.runwayWidth / 2 + 120), field);
    assert.equal(contactSurface(on.x, on.z), 'paved', `${field.id} runway`);
    assert.notEqual(contactSurface(off.x, off.z), 'paved', `${field.id} beside the runway, away from the apron`);
    const apron = runwayPoint((field.apron.along[0] + field.apron.along[1]) / 2, (field.apron.cross[0] + field.apron.cross[1]) / 2, field);
    assert.equal(contactSurface(apron.x, apron.z), 'paved', `${field.id} apron`);
  }
  const meadow = airportById('sorre-meadow'), strip = runwayPoint(meadow.runwayLength / 2, 0, meadow);
  assert.equal(contactSurface(strip.x, strip.z), 'soft');
});

test('wheels throw low tan dust on soft ground, skids grey grit on pavement', () => {
  const record = { sink: 1.5, speed: 30, time: 5 };
  const paved = smokeBurst(record, trainer, 'high', 'paved'), soft = smokeBurst(record, trainer, 'high', 'soft');
  assert.equal(paved.look, 'smoke'); assert.equal(soft.look, 'dust');
  assert.equal(soft.puffs.length, paved.puffs.length);
  soft.puffs.forEach((p, i) => { assert.ok(p.rise < paved.puffs[i].rise && p.carry < paved.puffs[i].carry && p.grow > paved.puffs[i].grow); });
  assert.equal(smokeBurst(record, helicopter, 'high', 'paved').look, 'grit');
  assert.equal(smokeBurst(record, helicopter, 'high', 'soft').look, 'dust');
});

test('rotor downwash is strongest low over the surface and gone a few rotor radii up', async () => {
  const { downwashStrength, DOWNWASH } = await import('../src/tyre-smoke.js');
  const r = 5.5;
  assert.equal(downwashStrength(r * DOWNWASH.reach + 1, r, 1), 0);
  assert.ok(downwashStrength(2, r, 1) > downwashStrength(12, r, 1));
  assert.ok(downwashStrength(2, r, 1) > downwashStrength(2, r, .3), 'a lightly loaded rotor blows less');
  assert.equal(downwashStrength(2, r, 0), 0);
});

test('downwash blows dust outward on grass, spray on water and grit off pavement', async () => {
  const { downwashPuffs } = await import('../src/tyre-smoke.js');
  const soft = downwashPuffs({ strength: 1, radius: 5.5, surface: 'soft', time: 3 });
  assert.equal(soft.look, 'dust');
  assert.ok(soft.puffs.length > 0);
  for (const p of soft.puffs) assert.ok(p.x * p.dx + p.z * p.dz > 0, 'every puff moves away from the rotor');
  assert.equal(downwashPuffs({ strength: 1, radius: 5.5, surface: 'water' }).look, 'spray');
  assert.equal(downwashPuffs({ strength: 1, radius: 5.5, surface: 'paved' }).look, 'grit');
  assert.ok(downwashPuffs({ strength: 1, radius: 5.5, quality: 'low', time: 3 }).puffs.length < soft.puffs.length);
  assert.deepEqual(downwashPuffs({ strength: .7, radius: 5.5, time: 9 }), downwashPuffs({ strength: .7, radius: 5.5, time: 9 }));
});

test('skimming low and fast over water throws spray; higher or slower throws none', async () => {
  const { skimStrength, skimPuffs, SKIM } = await import('../src/tyre-smoke.js');
  assert.equal(skimStrength(SKIM.reach + 1, 1, 60), 0, 'too high');
  assert.equal(skimStrength(1, 1, 10), 0, 'too slow');
  assert.ok(skimStrength(1, 1, 60) > skimStrength(4, 1, 60) && skimStrength(4, 1, 60) > 0);
  assert.ok(skimStrength(5, 2, 60) > skimStrength(5, 1, 60), 'a bigger aircraft throws spray from higher up');
  const spray = skimPuffs({ strength: 1, scale: 1, time: 4 });
  assert.equal(spray.look, 'spray');
  assert.ok(spray.puffs.length > 0 && spray.puffs.every(p => p.back > 0 && Math.sign(p.throw) === Math.sign(p.side)), 'behind, thrown outward');
  assert.ok(skimPuffs({ strength: 1, scale: 1, quality: 'low', time: 4 }).puffs.length < spray.puffs.length);
});
