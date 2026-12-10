import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../src/flight.js';
import { groundHeight } from '../src/world.js';
import { MISSIONS, missionById } from '../src/mission-catalog.js';
import { MissionRun } from '../src/mission.js';
import { payFor } from '../src/career.js';
import { PAYLOAD, payloadFor, PayloadMonitor, payloadPayFactor, payloadPayLine, payloadBriefMarkup, payloadRowView, payloadResultView, traitLine } from '../src/payload.js';

function run(id, type = 'trainer') {
  const mission = missionById(id), flight = new FlightController(groundHeight, type), m = new MissionRun(), s = flight.state, pm = new PayloadMonitor();
  m.start(flight, mission); pm.start(payloadFor(mission));
  const fly = (seconds = 1, patch = {}) => { Object.assign(s, patch); s.flightTime += seconds; m.update(seconds, s); pm.update(s, m); };
  return { mission, m, s, pm, fly };
}

test('every tour, rescue, instrument and cargo flight carries something, drawn the same way every time from the mission id', () => {
  for (const m of MISSIONS) {
    const p = payloadFor(m);
    if (['tour', 'rescue', 'ifr', 'cargo', 'emergency'].includes(m.kind)) {
      assert.ok(p, m.id); assert.deepEqual(payloadFor(m), p, 'deterministic');
      if (p.kind === 'passengers') { assert.ok(p.people.length >= (m.kind === 'emergency' ? 1 : 2) && p.people.length <= 4 && p.count >= p.people.length); assert.equal(new Set(p.people.map(x => x.name)).size, p.people.length, 'distinct names'); for (const x of p.people) assert.ok(x.age >= 18 && traitLine(x.trait)); }
      else { assert.equal(p.kind, 'cargo'); assert.ok(p.title && p.line); }
    } else assert.equal(p, null, m.id);
  }
  const rescue = payloadFor(MISSIONS.find(m => m.kind === 'rescue')); assert.ok(rescue.people.some(x => x.role === 'patient' && x.trait === 'steady'));
  assert.ok(payloadFor(MISSIONS.find(m => m.kind === 'ifr')).count >= 12);
  assert.equal(payloadFor(null), null);
});

test('passengers lose comfort to hard pulls, drops, steep banks, stalls, low passes and a hard landing, and win it back from calm stretches and the sights', () => {
  const { m, s, pm, fly } = run('tour-lake-azure-loop');
  assert.ok(pm.active && pm.comfort === 100 && pm.rating === 5 && pm.moods().every(x => x.mood === 'happy'));
  fly(1, { gForce: 3 }); assert.equal(pm.events.at(-1).type, 'jolt'); assert.ok(pm.reaction && pm.reaction.type === 'jolt');
  fly(1, { gForce: 3 }); assert.equal(pm.events.filter(e => e.type === 'jolt').length, 1, 'a cooldown stops a double count');
  const steadyBefore = pm.moods().find(x => x.trait === 'steady'), thrillBefore = pm.moods().find(x => x.trait === 'thrill');
  assert.ok(steadyBefore && steadyBefore.comfort < 100 && thrillBefore && thrillBefore.comfort >= 100, 'the steady passenger minds, the thrill-seeker does not');
  fly(1, { gForce: 1, bank: 1.2 }); fly(1.5, { bank: 1.2 }); assert.equal(pm.events.at(-1).type, 'steep');
  fly(1, { bank: 0, stalled: true }); assert.equal(pm.events.at(-1).type, 'stall'); fly(1, { stalled: false });
  const before = pm.comfort; for (let i = 0; i < 21; i++) fly(1, { gForce: 1, bank: 0 }); assert.ok(pm.comfort > before && pm.events.at(-1).type === 'calm', 'a calm stretch wins comfort back');
  m.event = { type: 'objective', index: 0, name: m.mission.objectives[0].name, time: m.elapsed }; const b2 = pm.comfort; fly(0.5); assert.ok(pm.comfort >= b2 && pm.events.at(-1).type === 'view' && pm.reaction.type === 'view');
  m.touchdown = { sink: 4, cross: 0, alignment: 0, halfWidth: 20 }; fly(0.5); assert.equal(pm.events.at(-1).type, 'hard'); fly(0.5); assert.equal(pm.events.filter(e => e.type === 'hard').length, 1);
  assert.ok(pm.comfort < 80 && pm.rating <= 4);
  const snap = pm.snapshot(); assert.equal(snap.kind, 'passengers'); assert.equal(snap.comfort, pm.comfort); assert.equal(snap.condition, null);
  fly(4); assert.equal(pm.reaction, null, 'reactions fade');
  pm.start(null); assert.ok(!pm.active && pm.comfort === null && pm.rating === null && pm.snapshot() === null);
});

test('a low pass over open country frightens passengers, but not on take-off or landing', () => {
  const { m, s, pm, fly } = run('tour-lake-azure-loop');
  const ground = m.groundAt(s.position.x, s.position.z);
  s.position.y = ground + 20; fly(1, { airspeed: 50, grounded: false }); assert.equal(pm.events.at(-1)?.type, 'low');
  const landing = run('landing-alpine-field-18'.replace('landing-alpine-field-18', MISSIONS.find(x => x.kind === 'rescue').id));
  landing.m.next = landing.mission.objectives.findIndex(o => ['hover', 'setdown', 'land'].includes(o.kind));
  const g2 = landing.m.groundAt(landing.s.position.x, landing.s.position.z); landing.s.position.y = g2 + 20; landing.fly(1, { airspeed: 50, grounded: false });
  assert.ok(!landing.pm.events.some(e => e.type === 'low'));
});

test('cargo keeps a condition: fragile loads suffer more, a hard landing breaks things, and the pay follows', () => {
  const cargo = MISSIONS.filter(m => m.kind === 'cargo'), fragile = cargo.find(m => payloadFor(m).fragile), sturdy = cargo.find(m => !payloadFor(m).fragile);
  assert.ok(fragile && sturdy);
  const a = run(fragile.id), b = run(sturdy.id);
  a.fly(1, { gForce: 3, grounded: false }); b.fly(1, { gForce: 3, grounded: false });
  assert.ok(a.pm.condition < b.pm.condition && b.pm.condition < 100 && a.pm.cargo);
  assert.ok(a.pm.moods().length === 1 && payloadRowView(a.pm).label.includes(fragile.id ? a.pm.payload.title : ''));
  b.m.touchdown = { sink: 4, cross: 0, alignment: 0, halfWidth: 20 }; b.fly(0.5); assert.equal(b.pm.events.at(-1).type, 'hard'); assert.ok(b.pm.condition < 80);
  assert.equal(payloadPayFactor({ payload: { kind: 'cargo', comfort: 100 } }), 1.1); assert.equal(payloadPayFactor({ payload: { kind: 'cargo', comfort: 70 } }), 0.9); assert.equal(payloadPayFactor({ payload: { kind: 'cargo', comfort: 30 } }), 0.7);
  assert.equal(payloadPayFactor({ payload: { kind: 'passengers', comfort: 95 } }), 1.1); assert.equal(payloadPayFactor({ payload: { kind: 'passengers', comfort: 30 } }), 0.8); assert.equal(payloadPayFactor({}), 1);
  assert.match(payloadPayLine({ payload: { kind: 'passengers', comfort: 95 } }), /tipped/); assert.equal(payloadPayLine({ payload: { kind: 'passengers', comfort: 60 } }), '');
  const base = payFor(fragile, { score: 1500 }), tipped = payFor(fragile, { score: 1500, payload: { kind: 'cargo', comfort: 100 } }), damaged = payFor(fragile, { score: 1500, payload: { kind: 'cargo', comfort: 20 } });
  assert.ok(tipped > base && damaged < base, `${damaged} < ${base} < ${tipped}`);
});

test('the brief lists who is on board, the card shows faces and the reaction, and the result carries reviews', () => {
  const mission = missionById('tour-lake-azure-loop'), p = payloadFor(mission), html = payloadBriefMarkup(p);
  assert.ok(html.includes('On board') && p.people.every(x => html.includes(x.name)) && html.includes('tips 10%'));
  assert.ok(payloadBriefMarkup(payloadFor(MISSIONS.find(m => m.kind === 'cargo'))).includes('Delivered intact'));
  assert.ok(payloadBriefMarkup(payloadFor(MISSIONS.find(m => m.kind === 'ifr'))).includes('passengers</strong> in the cabin'));
  assert.equal(payloadBriefMarkup(null), '');
  const { m, pm, fly } = run('tour-lake-azure-loop');
  fly(1); let row = payloadRowView(pm); assert.equal(row.icons.length, p.people.length); assert.ok(row.icons.every(i => i === 'smile') && row.label.includes(`${p.people.length} of ${p.people.length} happy`) && row.reaction === '');
  fly(1, { gForce: 3 }); row = payloadRowView(pm); assert.ok(row.reaction.length > 0);
  for (let i = 0; i < 3; i++) { fly(2.5, { gForce: 3 }); fly(1, { gForce: 1 }); } fly(1, { stalled: true }); fly(1, { stalled: false });
  m.touchdown = { sink: 4, cross: 0, alignment: 0, halfWidth: 20 }; fly(0.5);
  m.elapsed = 500; m.complete();
  const view = payloadResultView(pm, m);
  assert.equal(view.reviews.length, p.people.length); assert.ok(view.rating <= 3 && /comfort \d+%/.test(view.line));
  const steady = view.reviews[p.people.findIndex(x => x.trait === 'steady')]; assert.ok(steady.stars <= 3 && /could have done without|And that landing/.test(steady.text), steady.text);
  assert.ok(view.reviews.every(r => r.starsText.length === 5));
  assert.equal(payloadRowView(new PayloadMonitor()), null); assert.equal(payloadResultView(new PayloadMonitor(), m), null);
  const c = run(MISSIONS.find(x => x.kind === 'cargo').id); c.fly(1); c.m.elapsed = 100; c.m.complete();
  const cv = payloadResultView(c.pm, c.m); assert.equal(cv.reviews.length, 0); assert.match(cv.line, /without a rattle/);
});
