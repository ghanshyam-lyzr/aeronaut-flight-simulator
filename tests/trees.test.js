import test from 'node:test';
import assert from 'node:assert/strict';
import { ATLAS, CARD, cardTree, speciesShader } from '../src/trees.js';

test('each kind of tree reads only its own half of the atlas, so the shader can tell them apart', () => {
  for (const [kind, inHalf] of [['conifer', v => v > .5], ['broadleaf', v => v < .5]]) for (const cards of [2, 3]) {
    const uv = cardTree(kind, cards).attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      assert.ok(inHalf(uv.getY(i)), `${kind} v ${uv.getY(i)}`);
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
    }
  }
});

test("cards stand on the ground, cross at the trunk and match their cell's shape", () => {
  for (const kind of ['conifer', 'broadleaf']) {
    const g = cardTree(kind, 3), p = g.attributes.position;
    let top = 0, bottom = Infinity, reach = 0;
    for (let i = 0; i < p.count; i++) { top = Math.max(top, p.getY(i)); bottom = Math.min(bottom, p.getY(i)); reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i))); }
    assert.equal(bottom, 0); assert.equal(top, CARD[kind].height);
    assert.ok(Math.abs(reach - CARD[kind].width / 2) < 1e-6);
    // Cells are 256 x 512 for conifers and 512 square for broadleaves; cards keep that shape.
    assert.equal(CARD[kind].height / CARD[kind].width, kind === 'conifer' ? 2 : 1);
    // Every normal leans up, so no card goes black edge-on.
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > .3);
  }
  assert.equal(ATLAS.conifers.length * 256, ATLAS.width);
  assert.equal(ATLAS.broadleaves.length * 512, ATLAS.width);
});

test('the shader picks a species cell per tree and keeps the rounded normals on both faces', () => {
  const shader = { vertexShader: 'a\n#include <uv_vertex>\nb', fragmentShader: 'c\n#include <normal_fragment_begin>\nd' };
  speciesShader(shader);
  assert.match(shader.vertexShader, /vMapUv\.x = \(uv\.x \+ treeCell\) \/ treeCells/);
  assert.match(shader.vertexShader, /uv\.y > \.5 \? 8\. : 4\./);
  assert.doesNotMatch(shader.fragmentShader, /normal \*= faceDirection/);
});
