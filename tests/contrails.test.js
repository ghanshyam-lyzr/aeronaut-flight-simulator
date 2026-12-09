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

test('wingtips trail vapour only in a hard, fast pull, most readily in humid air', async () => {
  const { vapourStrength, VAPOUR } = await import('../src/contrails.js');
  assert.equal(vapourStrength(1, 120), 0, 'level flight');
  assert.equal(vapourStrength(5, 30), 0, 'too slow');
  assert.ok(vapourStrength(5, 120) > vapourStrength(3, 120) && vapourStrength(3, 120) > 0);
  assert.ok(vapourStrength(4, 120, 'overcast') > vapourStrength(4, 120, 'clear'));
  assert.ok(VAPOUR.life < 5, 'vapour vanishes within seconds');
});

test('wingtips are the model vertices farthest out on each side', async () => {
  const THREE = await import('three');
  const { wingtips } = await import('../src/contrails.js');
  const model = new THREE.Group(), wing = new THREE.Mesh(new THREE.BoxGeometry(10, .2, 2)), body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 8));
  wing.position.set(0, .5, -1); model.add(wing, body);
  model.position.set(100, 50, 20); model.rotation.y = 1;
  const [left, right] = wingtips(model);
  assert.ok(Math.abs(left[0] + 5) < 1e-6 && Math.abs(right[0] - 5) < 1e-6);
  assert.ok(Math.abs(left[1] - .5) < 1e-6 && Math.abs(right[2] + 1) < 1e-6, 'the middle of the tip, in the model frame');
});
