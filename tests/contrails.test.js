import test from 'node:test';
import assert from 'node:assert/strict';
import { contrailStrength, CONTRAIL, EXHAUSTS } from '../src/contrails.js';
import { FLEET } from '../src/fleet.js';

test('no contrail forms below the contrail level, and a full one above it', () => {
  assert.equal(contrailStrength(CONTRAIL.from - 1), 0);
  assert.equal(contrailStrength(600), 0);
  assert.ok(contrailStrength((CONTRAIL.from + CONTRAIL.full) / 2) > 0 && contrailStrength((CONTRAIL.from + CONTRAIL.full) / 2) < 1);
  assert.equal(contrailStrength(CONTRAIL.full + 500, 1), 1);
});

test('idle engines make a thinner trail than full power', () => {
  assert.ok(contrailStrength(5000, 0) < contrailStrength(5000, 1));
  assert.ok(contrailStrength(5000, 0) > 0);
});

test('only the jets draw contrails, from behind their wings or tails', () => {
  const jets = ['turbofan', 'fighter', 'airliner', 'regional', 'widebody'];
  for (const [id, exhausts] of Object.entries(EXHAUSTS)) {
    assert.ok(FLEET[id], `${id} is in the fleet`);
    assert.ok(jets.includes(FLEET[id].engine), `${id} is a jet`);
    assert.ok(exhausts.length >= 1 && exhausts.length <= 2);
  }
  for (const type of Object.values(FLEET)) if (jets.includes(type.engine)) assert.ok(EXHAUSTS[type.id], `${type.id} has exhausts`);
});
