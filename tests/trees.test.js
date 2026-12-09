import test from 'node:test';
import assert from 'node:assert/strict';
import { ATLAS, CARD, CARDS, CROWN, cardTree, speciesShader, bleed, atlasCells } from '../src/trees.js';

test('each card reads only its own part of the atlas and says which it is', () => {
  for (const kind of ['conifer', 'broadleaf']) for (const cards of [2, 3]) {
    const g = cardTree(kind, cards), uv = g.attributes.uv, card = g.attributes.card;
    for (let i = 0; i < uv.count; i++) {
      const c = card.getX(i), v = uv.getY(i), e = 1e-4;   // stored as float32
      if (c === CARDS.coniferSide) assert.ok(kind === 'conifer' && v >= .6 - e && v <= 1 + e);
      else if (c === CARDS.broadleafSide) assert.ok(kind === 'broadleaf' && v >= .2 - e && v <= .6 + e);
      else assert.ok(c === (kind === 'conifer' ? CARDS.coniferTop : CARDS.broadleafTop) && v >= 0 && v <= 1);
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
    }
  }
});

test('a level crown card lies across each tree for the view from above', () => {
  for (const kind of ['conifer', 'broadleaf']) {
    const g = cardTree(kind, 3), p = g.attributes.position, card = g.attributes.card, top = [];
    for (let i = 0; i < p.count; i++) if (card.getX(i) >= 2) top.push([p.getX(i), p.getY(i), p.getZ(i)]);
    assert.equal(top.length, 4);
    for (const [x, y, z] of top) {
      assert.ok(Math.abs(y - CARD[kind].height * CROWN[kind].y) < 1e-4);
      assert.ok(Math.abs(Math.abs(x) - CARD[kind].width * CROWN[kind].reach / 2) < 1e-4);
    }
  }
});

test("cards stand on the ground, cross at the trunk and match their cell's shape", () => {
  for (const kind of ['conifer', 'broadleaf']) {
    const g = cardTree(kind, 3), p = g.attributes.position;
    let top = 0, bottom = Infinity, reach = 0;
    for (let i = 0; i < p.count; i++) { top = Math.max(top, p.getY(i)); bottom = Math.min(bottom, p.getY(i)); reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i))); }
    assert.equal(bottom, 0); assert.equal(top, CARD[kind].height);
    // The crown card reaches a little past the side cards for a broadleaf: crowns from above meet.
    assert.ok(Math.abs(reach - Math.max(CARD[kind].width / 2, Math.SQRT2 * CARD[kind].width * CROWN[kind].reach / 2)) < 1e-4);
    // Cells are 256 x 512 for conifers and 512 square for broadleaves; cards keep that shape.
    assert.equal(CARD[kind].height / CARD[kind].width, kind === 'conifer' ? 2 : 1);
    // Every normal leans up, so no card goes black edge-on.
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > .3);
  }
  assert.equal(ATLAS.conifers.length * 256, ATLAS.width);
  assert.equal(ATLAS.broadleaves.length * 512, ATLAS.width);
  assert.equal(ATLAS.tops.length * 256, ATLAS.width);
});

test('the shader picks a species cell per tree, by height, and keeps the rounded normals on both faces', () => {
  const shader = { vertexShader: 'a\n#include <uv_vertex>\nb', fragmentShader: 'c\n#include <normal_fragment_begin>\n#include <alphatest_fragment>\nd' };
  speciesShader(shader);
  assert.match(shader.vertexShader, /vMapUv\.x = \(uv\.x \+ treeCell\)/);
  assert.match(shader.vertexShader, /treeAt\.y < 700\./);
  assert.match(shader.vertexShader, /attribute float card;/);
  assert.doesNotMatch(shader.fragmentShader, /normal \*= faceDirection/);
  assert.match(shader.fragmentShader, /vTreeTop > \.5/);
});

test('clear atlas pixels take their cell\'s leaf colour and stay clear', () => {
  // Two 2x1 cells side by side: one with a green leaf pixel, one with a red one.
  const data = new Uint8ClampedArray([0, 0, 0, 0, 40, 120, 30, 255, 200, 20, 10, 255, 0, 0, 0, 0]);
  bleed(data, 4, [[0, 0, 2, 1], [2, 0, 2, 1]]);
  assert.deepEqual([...data.slice(0, 4)], [40, 120, 30, 0]);
  assert.deepEqual([...data.slice(12, 16)], [200, 20, 10, 0]);
  assert.deepEqual([...data.slice(4, 8)], [40, 120, 30, 255]);
});

test('the atlas cells tile the atlas', () => {
  const area = atlasCells().reduce((s, [, , w, h]) => s + w * h, 0);
  assert.equal(area, ATLAS.width * ATLAS.height);
  for (const [x, y, w, h] of atlasCells()) assert.ok(x + w <= ATLAS.width && y + h <= ATLAS.height);
});
