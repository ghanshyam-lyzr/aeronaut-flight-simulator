import test from 'node:test';
import assert from 'node:assert/strict';
import { VINES, vineyardAt, mayBeVineyard, vineyardShader } from '../src/vineyards.js';
import { canopyAt } from '../src/canopy.js';
import { groundHeight } from '../src/terrain.js';
import { WORLD } from '../src/regions.js';

const normalAt = (x, z) => { const gx = (groundHeight(x + 10, z) - groundHeight(x - 10, z)) / 20, gz = (groundHeight(x, z + 10) - groundHeight(x, z - 10)) / 20, l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };

test('vineyards take a small share of the sunny low slopes, out of the woods', () => {
  let land = 0, vines = 0;
  for (let z = WORLD.minZ + 150; z < WORLD.maxZ; z += 400) for (let x = WORLD.minX + 150; x < WORLD.maxX; x += 400) {
    const h = groundHeight(x, z);
    if (h < 20) continue;
    land++;
    const [nx, ny, nz] = normalAt(x, z), m = vineyardAt(x, z, h, nx, ny, nz);
    if (m > .5) {
      vines++;
      assert.ok(nz > 0, 'a vineyard facing north');
      assert.ok(h > VINES.altitude[0] && h < VINES.altitude[3]);
      assert.ok(canopyAt(x, z, h, 1 - ny) < .3, 'a vineyard in the woods');
    }
  }
  assert.ok(vines / land > .001 && vines / land < .02, `${(vines / land * 100).toFixed(2)}% of the land`);
});

test('the quick test never rules out a vineyard', () => {
  for (let z = -30000; z < 30000; z += 211) for (let x = -30000; x < 30000; x += 197) {
    const h = groundHeight(x, z), [nx, ny, nz] = normalAt(x, z);
    if (vineyardAt(x, z, h, nx, ny, nz) > 0) assert.ok(mayBeVineyard(x, z, h), `${x}, ${z}`);
  }
});

test('the shader twin is generated from the same numbers', () => {
  assert.doesNotMatch(vineyardShader, /undefined|NaN/);
  for (const n of [...VINES.slope, ...VINES.altitude, ...VINES.parcel, VINES.planted]) assert.ok(vineyardShader.includes(String(n)), `${n}`);
  assert.equal(vineyardShader.split('{').length, vineyardShader.split('}').length);
});
