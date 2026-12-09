import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD, fieldAt, farmable, inField, farmlandShader } from '../src/farmland.js';
import { groundHeight } from '../src/terrain.js';
import { outerTrees } from '../src/world.js';
import { WORLD } from '../src/regions.js';

const slopeAt = (x, z) => {
  const h = groundHeight(x, z), gx = (groundHeight(x + 16, z) - h) / 16, gz = (groundHeight(x, z + 16) - h) / 16;
  return 1 - 1 / Math.hypot(1, gx, gz);
};

test('fields are long strips of a sensible size, the same on every call', () => {
  assert.deepEqual(fieldAt(-21000, 6000), fieldAt(-21000, 6000));
  // March across one strip, along one field and through one block.
  for (const [x, z] of [[-21000, 6000], [3000, 9000], [52000, 12000], [-40000, -30000]]) {
    const here = fieldAt(x, z);
    assert.ok(here.side >= 0 && here.end >= 0 && here.lane >= 0);
    assert.ok(here.side <= (FIELD.strip[0] + FIELD.strip[1]) / 2 && here.end <= (FIELD.length[0] + FIELD.length[1]) / 2 && here.lane <= FIELD.block / 2);
    // The point lies within its own field's reach of the field's centre.
    assert.ok(Math.hypot(here.x - x, here.z - z) < Math.hypot(FIELD.strip[0] + FIELD.strip[1], FIELD.length[0] + FIELD.length[1]) / 2 + 1);
  }
});

test('a good share of the flat lowland is farmed, in many crops', () => {
  let flat = 0, farmed = 0;
  const crops = new Set();
  for (let z = WORLD.minZ + 500; z < WORLD.maxZ; z += 1370) for (let x = WORLD.minX + 500; x < WORLD.maxX; x += 1370) {
    const h = groundHeight(x, z);
    if (farmable(slopeAt(x, z), h) < 1) continue;
    flat++;
    const f = fieldAt(x, z);
    if (f.farmed) { farmed++; crops.add(Math.floor(f.crop * 50)); }
  }
  assert.ok(flat > 1500, `${flat} flat samples`);
  const share = farmed / flat;
  assert.ok(share > .25 && share < .75, `farmed share ${share.toFixed(2)}`);
  assert.ok(crops.size > 30, `${crops.size} crop draws`);
});

test('no farmland on steep ground, beaches or the high pastures', () => {
  assert.equal(farmable(.2, 400), 0);
  assert.equal(farmable(0, 15), 0);
  assert.equal(farmable(0, FIELD.altitude[1] + 1), 0);
  assert.equal(farmable(0, 400), 1);
});

test('trees beyond the Divide keep out of the fields', () => {
  for (const [i, j] of [[13, 8], [2, 9], [6, 14], [11, 1], [14, 6]]) for (const [x, y, z] of outerTrees(i, j)) {
    assert.ok(!inField(x, z, slopeAt(x, z), y + 2), `tree in a field at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('the shader twin is generated from the same numbers', () => {
  assert.doesNotMatch(farmlandShader, /undefined|NaN/);
  for (const n of [FIELD.block, FIELD.strip[0], FIELD.length[1], FIELD.open]) assert.ok(farmlandShader.includes(String(n)), `${n}`);
  assert.equal(farmlandShader.split('{').length, farmlandShader.split('}').length);
});

test('crops carry their rows, tramlines, headlands, furrows and swaths, and use no GLSL reserved word', () => {
  for (const part of ['cropTexture', 'headland', 'tram', 'cropRows', 'cropBands', 'farmCrop']) assert.ok(farmlandShader.includes(part), part);
  // Words GLSL ES 3.00 keeps for itself: a variable named after one fails to compile.
  const reserved = ['patch', 'sample', 'filter', 'input', 'output', 'active', 'common', 'partition', 'resource', 'subroutine', 'noperspective', 'superp', 'union', 'enum', 'typedef', 'template', 'this', 'goto', 'inline', 'noinline', 'volatile', 'public', 'static', 'extern', 'external', 'interface', 'long', 'short', 'double', 'half', 'fixed', 'unsigned', 'cast', 'namespace', 'using', 'packed', 'row_major', 'buffer', 'shared', 'coherent', 'restrict', 'readonly', 'writeonly', 'atomic_uint', 'sizeof'];
  const words = new Set(farmlandShader.replace(/\/\/.*$/gm, '').match(/[A-Za-z_]\w*/g));
  for (const word of reserved) assert.ok(!words.has(word), word);
});
