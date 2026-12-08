import test from 'node:test';
import assert from 'node:assert/strict';
import { bounded, positionAt, targetAt, percent } from '../docs/concepts/mouse-response/model.js';

test('mouse proposal normalizes about centre with limits at 30% of width', () => {
  for (const { left, width } of [{left:0,width:1000},{left:41.5,width:273},{left:-120,width:800}]) {
    const at = fraction => positionAt(left + width * fraction, {left,width});
    assert.ok(Math.abs(at(.5)) < 1e-12);
    assert.ok(Math.abs(at(.65) - .5) < 1e-12);
    assert.ok(Math.abs(at(.35) + .5) < 1e-12);
    assert.ok(Math.abs(at(.2) + 1) < 1e-12);
    assert.ok(Math.abs(at(.8) - 1) < 1e-12);
    assert.equal(at(-10), -1); assert.equal(at(10), 1);
  }
});
test('both mappings preserve endpoints, sign, symmetry and order', () => {
  for (const mode of ['default','fine']) {
    assert.equal(targetAt(-1,mode), -1); assert.equal(targetAt(0,mode), 0); assert.equal(targetAt(1,mode), 1);
    let previous = -1;
    for (let step = -1000; step <= 1000; step++) {
      const x = step / 1000, y = targetAt(x,mode);
      assert.ok(y >= previous); previous = y;
      assert.ok(Math.abs(y + targetAt(-x,mode)) < 1e-12);
      assert.equal(Math.sign(y),Math.sign(x));
      assert.ok(Math.abs(y) <= Math.abs(x) + 1e-12);
    }
  }
  assert.equal(targetAt(.5,'default'), .5); assert.equal(targetAt(.5,'fine'), .25);
  assert.equal(targetAt(-.5,'fine'), -.25); assert.equal(targetAt(.5,'unknown'), .5);
});
test('invalid geometry and non-finite positions fail to centre; excess travel clamps', () => {
  for (const value of [NaN,Infinity,-Infinity,undefined,'1']) {
    assert.equal(bounded(value),0); assert.equal(targetAt(value,'fine'),0);
    assert.equal(positionAt(value,{left:0,width:100}),0);
    assert.equal(positionAt(50,{left:value,width:100}),0);
    assert.equal(positionAt(50,{left:0,width:value}),0);
  }
  for (const width of [0,-100]) assert.equal(positionAt(50,{left:0,width}),0);
  assert.equal(targetAt(-4,'fine'),-1); assert.equal(targetAt(4,'fine'),1);
  assert.equal(Object.is(bounded(-0),-0),false);
});
test('signed display keeps zero neutral and reports trial mapping accurately', () => {
  assert.equal(percent(0),'0%'); assert.equal(percent(-0),'0%'); assert.equal(percent(-.001),'0%');
  assert.equal(percent(.5),'+50%'); assert.equal(percent(-.25),'−25%');
  assert.equal(percent(10),'+100%'); assert.equal(percent(NaN),'0%');
});
