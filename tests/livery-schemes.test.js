import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, ShaderLib } from 'three';
import { createAircraft } from '../src/aircraft.js';
import { FLEET } from '../src/fleet.js';
import { AIRCRAFT_THEME_PRESETS, LIVERY_SCHEME_CHOICES, normalizeAircraftTheme } from '../src/aircraft-themes.js';
import { FACTORY_LIVERIES, LIVERY_SCHEMES, liverySlot, rivalScheme } from '../src/livery-schemes.js';

// Every baked vertex of the model's body paint, with its livery coordinates and colour slot.
function vertices(model) {
  const out = [];
  for (const mesh of model.livery.meshes) {
    const a = mesh.geometry.attributes.livery;
    for (let i = 0; i < a.count; i++) out.push({ u: a.getX(i), h: a.getY(i), r: a.getZ(i), s: a.getW(i), slot: model.livery.slotAt(mesh, i) });
  }
  return out;
}
const share = (list, test) => list.filter(test).length / Math.max(1, list.length);

for (const [id, scheme] of Object.entries(FACTORY_LIVERIES)) test(`${FLEET[id].name} wears the '${scheme}' scheme from the factory, baked over all its body paint`, () => {
  const model = createAircraft(id);
  assert.equal(model.livery?.scheme, scheme);
  const body = new Set(model.paint.materials.body);
  model.group.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh && body.has(o.material)) assert.ok(o.geometry.attributes.livery?.count === o.geometry.attributes.position.count, 'every painted vertex has coordinates');
  });
  const all = vertices(model), hull = all.filter(v => v.r <= 1.02 && v.u > 0.1 && v.u < 0.9);
  assert.ok(hull.length > 500, 'the fuselage is painted');
  // Inside the fuselage's width almost everything is its skin, between belly (-1) and roof (+1); the rest is fin,
  // canopy and fairing roots.
  assert.ok(share(hull, v => v.h > -1.1 && v.h < 1.1) > 0.75, `${(100 * share(hull, v => v.h > -1.1 && v.h < 1.1)).toFixed(0)}% on the skin`);
  assert.ok(share(all, v => v.slot) > 0.05 && share(all, v => v.slot) < 0.6, `scheme colours ${(100 * share(all, v => v.slot)).toFixed(0)}% of the paint`);
  model.dispose?.();
});

test('Boeing 737-800: a teal belly sweeping up into a teal tail, a coral cheatline, white crown and teal wingtips', () => {
  const model = createAircraft('airliner'), all = vertices(model);
  const belly = all.filter(v => v.r < 1 && v.u > 0.25 && v.u < 0.45 && v.h < -0.6);
  const crown = all.filter(v => v.r < 1 && v.u > 0.2 && v.u < 0.6 && v.h > 0.7);
  // The fin itself is moulded in teal; the scheme paints the upper tail cone it rises from.
  const fin = all.filter(v => v.r < 1 && v.u > 0.9 && v.h > 0.4);
  const tips = all.filter(v => v.s > 0.95);
  assert.ok(share(belly, v => v.slot === 1) > 0.95, 'belly');
  assert.ok(share(crown, v => v.slot === 0) > 0.95, 'crown');
  assert.ok(fin.length > 50 && share(fin, v => v.slot === 1) > 0.95, 'fin');
  assert.ok(share(tips, v => v.slot === 1) > 0.95, 'wingtips');
  assert.ok(all.some(v => v.slot === 2) && all.some(v => v.slot === 3), 'cheatline and radome');
  // The swoosh climbs: well aft, the side of the fuselage at mid-height is already teal.
  assert.ok(share(all.filter(v => v.r < 1 && v.u > 0.82 && v.u < 0.86 && Math.abs(v.h) < 0.2), v => v.slot === 1) > 0.9);
  model.dispose?.();
});

test('the scheme takes its colours from the paint roles, so hangar themes repaint it', () => {
  const model = createAircraft('regional'), colours = model.livery.uniforms.liveryColors.value;
  assert.equal(colours[1], model.paint.materials.accent[0].color, 'slot 1 is the accent paint itself');
  assert.equal(colours[2], model.paint.materials.stripe[0].color, 'slot 2 is the stripe paint itself');
  const glacier = AIRCRAFT_THEME_PRESETS.find(p => p.id === 'glacier');
  model.paint.apply('glacier');
  assert.equal(colours[1].getHexString(), new Color(glacier.colors.accent).getHexString());
  model.paint.restore();
  model.dispose?.();
});

test('the body paint shader gets the scheme; switching schemes is live and plain paint switches every band off', () => {
  const model = createAircraft('twin'), [paint] = model.paint.materials.body;
  assert.match(paint.customProgramCacheKey(), /^livery\|/);
  const shader = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  paint.onBeforeCompile(shader, null);
  assert.match(shader.vertexShader, /vLivery = livery;/);
  assert.match(shader.fragmentShader, /#include <color_fragment>\n {2}diffuseColor\.rgb = liveryPaint\(diffuseColor\.rgb\);/);
  assert.doesNotMatch(shader.fragmentShader, /\bhalf\b/, 'half is reserved in GLSL ES');
  assert.ok(shader.uniforms.liveryBelly && shader.uniforms.liveryColors);
  model.livery.set('sweep'); assert.equal(model.livery.scheme, 'sweep'); assert.equal(shader.uniforms.liveryBelly.value.x, 1);
  model.livery.set(null);
  for (const band of ['Belly', 'Cheat', 'Line', 'Tail', 'Tips', 'Nose']) assert.equal(shader.uniforms[`livery${band}`].value.x, 0, band);
  assert.ok(vertices(model).every(v => v.slot === 0));
  model.dispose?.();
});

test('aircraft without a fuselage profile keep their plain paint untouched', () => {
  for (const id of Object.keys(FLEET).filter(id => !FACTORY_LIVERIES[id])) {
    const model = createAircraft(id);
    assert.equal(model.livery, undefined, id);
    for (const m of model.paint?.materials.body ?? []) assert.equal(m.userData.livery, undefined, id);
    model.dispose?.();
  }
});

test('the rule: later bands paint over earlier ones, and unbaked vertices stay plain', () => {
  const sweep = LIVERY_SCHEMES.sweep;
  assert.equal(liverySlot(sweep, [0.3, -0.9, 0.5, 0.05]), 1, 'belly');
  assert.equal(liverySlot(sweep, [0.3, 0.6, 0.5, 0.05]), 0, 'white above the windows');
  assert.equal(liverySlot(sweep, [0.01, 0.5, 0.2, 0.01]), 3, 'radome over everything');
  assert.equal(liverySlot(sweep, [0.5, 0, 4, 0.97]), 1, 'wingtip');
  assert.equal(liverySlot(sweep, [0.5, 0, 99, 0.5]), 0);
});

test('a theme can pick any scheme over any finish; Plain removes it and Factory brings the type\'s own back', () => {
  assert.deepEqual(LIVERY_SCHEME_CHOICES.map(c => c.id), [...Object.keys(LIVERY_SCHEMES), 'plain']);
  assert.deepEqual(normalizeAircraftTheme({ preset: 'glacier', scheme: 'band' }).scheme, 'band');
  assert.equal('scheme' in normalizeAircraftTheme({ preset: 'glacier', scheme: 'stars' }), false, 'unknown schemes are dropped');
  assert.equal(normalizeAircraftTheme({ preset: 'custom', colors: { body: '#fff', accent: '#123', stripe: '#abc' }, scheme: 'sport' }).scheme, 'sport');
  const model = createAircraft('airliner');
  model.paint.apply({ preset: 'midnight', scheme: 'executive' });
  assert.equal(model.livery.scheme, 'executive'); assert.equal(model.paint.theme.scheme, 'executive');
  model.paint.apply({ preset: 'factory', scheme: 'plain' });
  assert.equal(model.livery.scheme, null); assert.ok(vertices(model).every(v => v.slot === 0));
  model.paint.restore();
  assert.equal(model.livery.scheme, 'sweep');
  model.dispose?.();
});

test('race rivals each wear a scheme of their own, the same one every race', () => {
  const field = ['Racer 7', 'Racer 12', 'Racer 3', 'Racer 21', 'Racer 9'].map(rivalScheme);
  assert.ok(field.every(id => id in LIVERY_SCHEMES));
  assert.ok(new Set(field).size >= 3, field.join(' '));
  assert.equal(rivalScheme('Racer 7'), field[0]);
});
