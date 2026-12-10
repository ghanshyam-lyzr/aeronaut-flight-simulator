import test from 'node:test';
import assert from 'node:assert/strict';
import { groundHeight } from '../src/terrain.js';
import { ILS_APPROACHES, ILS, NM } from '../src/navaids.js';
import { plateData, drawPlate, PLATE, PLATE_SIZE } from '../src/approach-plate.js';

const FT = .3048, TAN = Math.tan(ILS.glideslope * Math.PI / 180);
const plates = ILS_APPROACHES.map(ils => plateData(ils));

test('every ILS has a plate: FAF on the glide path, DA 200 ft over the threshold, a gentle way in to the FAF', () => {
  for (const p of plates) {
    const { ils, elevation, faf, iaf } = p;
    assert.equal(elevation, Math.round(ils.elevation / FT));
    // The FAF is where the 3° path reaches its altitude, 1,500 ft or more over the threshold, a hundred-foot figure.
    assert.equal(faf.altitude % 100, 0);
    assert.ok(faf.altitude >= elevation + PLATE.fafAgl, ils.ident);
    assert.ok(Math.abs(elevation + faf.distance * NM * TAN / FT - faf.altitude) < 1e-6, `${ils.ident} FAF on the path`);
    assert.equal(p.da, elevation + 200);
    // The IAF is further out, no lower, and the descent between them gentle.
    assert.ok(iaf.distance >= faf.distance + 1 && iaf.distance <= PLATE.iaf && iaf.altitude >= faf.altitude, ils.ident);
    assert.ok((iaf.altitude - faf.altitude) / (iaf.distance - faf.distance) <= PLATE.gradient, `${ils.ident} intermediate gradient`);
    // The step-down table: each mile on the path, a little higher each mile.
    p.steps.forEach((s, i) => { assert.ok(Math.abs(s.altitude - (elevation + s.distance * NM * TAN / FT)) <= 5); if (i) assert.ok(s.altitude > p.steps[i - 1].altitude); });
    // Descent rates for a 3° path: about 5.3 ft/min for every knot.
    for (const d of p.descent) assert.ok(Math.abs(d.fpm - d.kt * 5.31) < 10, `${d.kt} kt`);
  }
});

test('the procedures clear the ground: glide path, intermediate segment and minimum sector altitude', () => {
  for (const p of plates) {
    const { ils, elevation, faf, iaf } = p, s = Math.sin(ils.course), c = Math.cos(ils.course);
    const ground = (nm, off = 0) => groundHeight(ils.threshold.x - s * nm * NM + c * off, ils.threshold.z + c * nm * NM + s * off) / FT;
    // From half a mile out to the FAF the path stays 100 ft or more over the centreline.
    for (let nm = .5; nm <= faf.distance; nm += .05) assert.ok(elevation + nm * NM * TAN / FT - ground(nm) > 100, `${ils.ident} path at ${nm.toFixed(2)} NM`);
    // The IAF altitude clears the ground under the intermediate segment by 1,000 ft.
    for (let nm = faf.distance; nm <= iaf.distance; nm += .05) for (const off of [-.15, 0, .15]) assert.ok(iaf.altitude - ground(nm, off * NM) >= 999, `${ils.ident} intermediate at ${nm.toFixed(2)} NM`);
    // The MSA: 1,000 ft over everything within 10 NM of the threshold, sampled more coarsely here.
    for (let dx = -10; dx <= 10; dx += 1.3) for (let dz = -10; dz <= 10; dz += 1.3) {
      if (Math.hypot(dx, dz) > 10) continue;
      assert.ok(p.msa >= groundHeight(ils.threshold.x + dx * NM, ils.threshold.z + dz * NM) / FT + 1000 - 1, `${ils.ident} MSA`);
    }
    // The profile it draws is the ground under the centreline.
    for (const [nm, ft] of p.profile.filter((_, i) => i % 10 === 0)) assert.ok(Math.abs(ft - Math.max(ground(nm), 10 / FT)) < 1e-6);
    // Spot heights stand above the field, and apart.
    for (const a of p.spots) assert.ok(a.feet > elevation && p.spots.every(b => a === b || Math.hypot(a.x - b.x, a.z - b.z) >= 2.5 * NM - 1));
    assert.ok(p.missed.altitude >= elevation + 2000 && p.missed.toward.kind === 'vor' && [null, 'left', 'right'].includes(p.missed.turn));
  }
});

test('a plate draws onto a canvas of PLATE_SIZE without touching anything else', () => {
  const calls = new Map();
  const ctx = new Proxy({}, {
    get: (target, key) => key in target ? target[key] : (...args) => { calls.set(key, (calls.get(key) ?? 0) + 1); if (key === 'measureText') return { width: String(args[0]).length * 6 }; },
    set: (target, key, value) => { target[key] = value; return true; },
  });
  drawPlate(ctx, plates[0], () => 100);
  assert.ok(calls.get('fillText') > 40, `${calls.get('fillText')} labels`);
  assert.ok(calls.get('fillRect') > (PLATE_SIZE.width / 8) * (470 / 8), 'terrain shading');
  assert.equal(calls.get('save'), calls.get('restore'));
});
