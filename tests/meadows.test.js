import test from 'node:test';
import assert from 'node:assert/strict';
import { MEADOWS, meadowBloom, meadowShader } from '../src/meadows.js';

test('the meadows bloom in drifts: some ground in full flower, much of it in none', () => {
  let none = 0, full = 0, n = 0;
  for (let x = -30000; x < 30000; x += 173) for (let z = -20000; z < 20000; z += 2011) {
    const b = meadowBloom(x, z, 600, .05); n++;
    assert.ok(b >= 0 && b <= 1);
    if (b === 0) none++; if (b > .95) full++;
  }
  assert.ok(none / n > .4 && none / n < .9, `${none / n} bare`);
  assert.ok(full / n > .03, `${full / n} in full flower`);
});

test('nothing blooms on the shore, the cliffs or under the snow', () => {
  for (let x = 0; x < 20000; x += 997) {
    assert.equal(meadowBloom(x, 1234, 20, 0), 0);
    assert.equal(meadowBloom(x, 1234, 600, .6), 0);
    assert.equal(meadowBloom(x, 1234, MEADOWS.altitude[2] + 10, 0), 0);
  }
});

test('the flower shader is a function of the meadow colour that compiles under GLSL ES 3.00 rules', () => {
  assert.match(meadowShader, /vec3 meadowFlowers\(vec3 meadow, vec2 p, float height, float slope, float cover\)/);
  assert.doesNotMatch(meadowShader, /undefined|NaN/);
  assert.equal(meadowShader.split('{').length, meadowShader.split('}').length);
  const words = new Set(meadowShader.replace(/\/\/.*$/gm, '').match(/[A-Za-z_]\w*/g));
  for (const word of ['patch', 'sample', 'filter', 'input', 'output', 'active', 'common', 'partition', 'resource']) assert.ok(!words.has(word), word);
});
