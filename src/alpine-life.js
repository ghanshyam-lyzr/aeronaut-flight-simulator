// Alpine life: paragliders circling in the lift off the slopes below their launch
// sites (Mont Argent above the alpine lake, Argent 2000's ridges, the walls of Val
// Verdance), hot-air balloons drifting down Val Verdance, and skiers coming down
// Argent 2000's pistes. Every one's place follows from the time alone, so the
// same sky is there on every visit; buildAlpineLife draws them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, hash, riverX } from './terrain.js';
import { drawnHeight } from './rivers.js';
import { RESORT, skiPistes } from './ski.js';

export const LIFE = Object.freeze({
  // Launch sites, [x, z] and how many wings fly there.
  paragliding: Object.freeze([
    // Each flies out from its launch towards its valley: over the alpine lake, the resort, Val Verdance's floor.
    Object.freeze({ name: 'Mont Argent', launch: [-4800, -4000], toward: [-400, -4000], wings: 9 }),
    Object.freeze({ name: 'Les Crêtes', launch: RESORT.lifts[0].to, toward: RESORT.base, wings: 6 }),
    Object.freeze({ name: 'Verdance est', launch: [-19244, 5000], toward: [-21800, 5000], wings: 7 }),
    Object.freeze({ name: 'Verdance ouest', launch: [-24481, 1000], toward: [-22300, 1000], wings: 6 }),
  ]),
  wing: Object.freeze({ span: 11, chord: 2.6, line: 7, speed: 10, radius: [55, 130], out: [350, 750], height: [180, 650] }),
  // A balloon meet: a dozen drifting down the valley together, over 3 km of it, round again at the end of the track.
  balloons: Object.freeze({ count: 12, track: [-8000, 12000], drift: 2.2, height: [800, 1300], spread: 1100, group: [3200, 3000] }),
  skiers: Object.freeze({ count: 160, speed: [7, 15] }),
});

const r = (i, k) => hash(i * 7919 + k * 31, 4093 + k * 17);

/** The paragliders: { site, cx, cz, base, radius, phase, speed, climb, turn, colour } each. */
export function paragliders() {
  const out = [], W = LIFE.wing;
  LIFE.paragliding.forEach((site, s) => {
    const [x, z] = site.launch, h = groundHeight(x, z);
    // Out from the launch over the valley, where the lift off the sunny slope is (g: from the valley towards the launch).
    const gx = x - site.toward[0], gz = z - site.toward[1], g = Math.hypot(gx, gz) || 1;
    for (let k = 0; k < site.wings; k++) {
      const i = s * 100 + k, out_ = W.out[0] + r(i, 1) * (W.out[1] - W.out[0]), spread = (r(i, 2) - .5) * 700;
      const cx = x - gx / g * out_ + gz / g * spread, cz = z - gz / g * out_ - gx / g * spread;
      out.push({ site: site.name, cx, cz, base: Math.max(h - 150, groundHeight(cx, cz)) + W.height[0] + r(i, 3) * (W.height[1] - W.height[0]),
        radius: W.radius[0] + r(i, 4) * (W.radius[1] - W.radius[0]), phase: r(i, 5) * Math.PI * 2, speed: W.speed * (.85 + r(i, 6) * .3),
        climb: 30 + r(i, 7) * 60, turn: r(i, 8) < .5 ? 1 : -1, colour: Math.floor(r(i, 9) * 8) });
    }
  });
  return out;
}

/** A paraglider at `time` seconds: { x, y, z, heading, bank } (heading: radians from +x towards +z; bank into the turn). */
export function paragliderPose(p, time) {
  const w = p.speed / p.radius * p.turn, a = p.phase + w * time;
  // Circling, its circle wandering a little, slowly climbing and sinking out again.
  const wx = Math.sin(time * .013 + p.phase) * 60, wz = Math.cos(time * .011 + p.phase * 2) * 60;
  return { x: p.cx + wx + Math.cos(a) * p.radius, y: p.base + Math.sin(time * .02 + p.phase) * p.climb, z: p.cz + wz + Math.sin(a) * p.radius,
    heading: a + Math.PI / 2 * p.turn, bank: Math.atan(p.speed * p.speed / (p.radius * 9.81)) * p.turn };
}

/** The balloons: { offset, side, y, colour } each, drifting down Val Verdance as a group. */
export function balloons() {
  const B = LIFE.balloons;
  return Array.from({ length: B.count }, (_, i) => ({ offset: B.group[0] + r(i + 500, 1) * B.group[1], side: (r(i + 500, 2) - .5) * 2 * B.spread,
    y: B.height[0] + r(i + 500, 3) * (B.height[1] - B.height[0]), colour: i % 6, spin: r(i + 500, 4) * Math.PI * 2 }));
}

/** A balloon at `time` seconds: { x, y, z, spin }, drifting south down the valley on the breeze, round again at the end. */
export function balloonPose(b, time) {
  const B = LIFE.balloons, span = B.track[1] - B.track[0], z = B.track[0] + ((b.offset + time * B.drift) % span + span) % span;
  const x = riverX(z) + b.side + Math.sin(time * .01 + b.spin) * 120;
  // Never lower than 300 m over the ground beneath (the valley's walls rise under those drifting near them).
  return { x, y: Math.max(b.y, groundHeight(x, z) + 300) + Math.sin(time * .05 + b.spin) * 25, z, spin: b.spin + time * .02 };
}

/** The skiers: { piste, offset, speed, lane, colour } each, spread over the pistes. */
export function skiers() {
  const S = LIFE.skiers, pistes = skiPistes().map(p => {
    const lengths = [0];
    for (let i = 1; i < p.path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(p.path[i].x - p.path[i - 1].x, p.path[i].z - p.path[i - 1].z));
    return { path: p.path, lengths, length: lengths.at(-1) };
  });
  return { pistes, list: Array.from({ length: S.count }, (_, i) => ({ piste: i % pistes.length, offset: r(i + 900, 1) * pistes[i % pistes.length].length,
    speed: S.speed[0] + r(i + 900, 2) * (S.speed[1] - S.speed[0]), lane: (r(i + 900, 3) - .5) * RESORT.piste.width * .7, colour: Math.floor(r(i + 900, 4) * 8), swing: 4 + r(i + 900, 5) * 6 })) };
}

/** A skier at `time` seconds, carving down the piste: { x, y, z, heading }; at the bottom they ride the lift up and start again. */
export function skierPose(s, pistes, time, cache) {
  const p = pistes[s.piste], d = ((s.offset + time * s.speed) % p.length + p.length) % p.length;
  let i = 1;
  while (i < p.lengths.length - 1 && p.lengths[i] < d) i++;
  const a = p.path[i - 1], b = p.path[i], t = (d - p.lengths[i - 1]) / (p.lengths[i] - p.lengths[i - 1] || 1);
  const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, carve = Math.sin(d / s.swing / 3) * s.swing + s.lane;
  const x = a.x + tx * t - tz / l * carve, z = a.z + tz * t + tx / l * carve;
  return { x, y: drawnHeight(x, z, cache) + .25, z, heading: Math.atan2(tz, tx) + Math.cos(d / s.swing / 3) * .5 };
}

const PALETTE = [0xd8352a, 0xf2b630, 0x2b7bd6, 0x3fae5a, 0xe86fb0, 0xf07f22, 0x7a4fc9, 0x1fb3b3];

/** A paraglider's wing: an arched canopy, `span` wide, its cells in two shades. */
function wingGeometry() {
  const W = LIFE.wing, positions = [], colors = [], index = [], n = 14;
  for (let k = 0; k <= n; k++) {
    const a = (k / n - .5) * 1.9, x = Math.sin(a) * W.span * .55, y = Math.cos(a) * W.span * .22, shade = k % 2 ? 1 : .82;
    for (const z of [-W.chord / 2, W.chord / 2]) { positions.push(x, y, z); colors.push(shade, shade, shade); }
    if (k) { const b = (k - 1) * 2; index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index); g.computeVertexNormals();
  // Pilot and lines hang below; the wing's own origin is its centre, the pilot LIFE.wing.line under it.
  return g.translate(0, LIFE.wing.line, 0);
}

/** A hot-air balloon: a striped envelope over a basket, 24 m tall. */
function balloonGeometry() {
  const profile = [];
  for (let k = 0; k <= 16; k++) { const t = k / 16, y = t * 20, rad = Math.sin(Math.min(1, t * 1.15) * Math.PI * .92) * 8.5 * (t < .2 ? .55 + t * 2.25 : 1); profile.push(new THREE.Vector2(Math.max(.6, rad), y)); }
  const envelope = new THREE.LatheGeometry(profile, 16).translate(0, 4.5, 0).toNonIndexed();
  const colors = [];
  for (let i = 0; i < envelope.attributes.position.count; i++) {
    const x = envelope.attributes.position.getX(i), z = envelope.attributes.position.getZ(i), gore = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI * 2) * 16 + .001) % 2;
    colors.push(...(gore ? [1, 1, 1] : [.62, .62, .66]));
  }
  envelope.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const basket = new THREE.BoxGeometry(1.6, 1.2, 1.6).translate(0, .6, 0).toNonIndexed();
  basket.setAttribute('color', new THREE.Float32BufferAttribute(new Array(basket.attributes.position.count).fill([.42, .3, .2]).flat(), 3));
  envelope.deleteAttribute('uv'); basket.deleteAttribute('uv');
  return mergeGeometries([envelope, basket]);
}

/** Paragliders, balloons and skiers, in one group; group.userData.update(time) poses them. */
export function buildAlpineLife() {
  const group = new THREE.Group(); group.name = 'alpine life';
  const dummy = new THREE.Object3D(), color = new THREE.Color(), cache = new Map();
  const gliders = paragliders(), floats = balloons(), { pistes, list: skiing } = skiers();
  const wings = new THREE.InstancedMesh(wingGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .6 }), gliders.length);
  const pilot = mergeGeometries([new THREE.BoxGeometry(.6, 1.1, .7).translate(0, -.1, 0), ...[-1, 1].map(s => new THREE.BoxGeometry(.04, LIFE.wing.line * 1.05, .04).translate(0, LIFE.wing.line / 2, 0).rotateZ(s * .55))]);
  const pilots = new THREE.InstancedMesh(pilot, new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: .8 }), gliders.length);
  const envelopes = new THREE.InstancedMesh(balloonGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), floats.length);
  const figure = mergeGeometries([new THREE.BoxGeometry(.5, 1.1, .35).translate(0, .95, 0), new THREE.SphereGeometry(.17, 6, 4).translate(0, 1.66, 0), new THREE.BoxGeometry(.08, .04, 1.7).translate(-.15, .02, 0), new THREE.BoxGeometry(.08, .04, 1.7).translate(.15, .02, 0)].map(g => g.toNonIndexed()));
  const people = new THREE.InstancedMesh(figure, new THREE.MeshStandardMaterial({ roughness: .7 }), skiing.length);
  gliders.forEach((g, i) => wings.setColorAt(i, color.set(PALETTE[g.colour])));
  floats.forEach((b, i) => envelopes.setColorAt(i, color.set(PALETTE[(b.colour * 3) % PALETTE.length])));
  skiing.forEach((s, i) => people.setColorAt(i, color.set(PALETTE[s.colour])));
  for (const m of [wings, pilots, envelopes, people]) { m.frustumCulled = false; group.add(m); }
  group.userData.update = time => {
    gliders.forEach((g, i) => {
      const p = paragliderPose(g, time);
      // Drawn half as big again as life, as the birds are, so a wing reads from the distances it is seen at.
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, Math.PI / 2 - p.heading, 0, 'YXZ'); dummy.rotateZ(-p.bank * .7); dummy.scale.setScalar(1.6); dummy.updateMatrix();
      wings.setMatrixAt(i, dummy.matrix); pilots.setMatrixAt(i, dummy.matrix);
    });
    floats.forEach((b, i) => {
      const p = balloonPose(b, time);
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.spin, 0); dummy.scale.setScalar(1.5); dummy.updateMatrix();
      envelopes.setMatrixAt(i, dummy.matrix);
    });
    skiing.forEach((s, i) => {
      const p = skierPose(s, pistes, time, cache);
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, Math.PI / 2 - p.heading, 0); dummy.scale.setScalar(1.3); dummy.updateMatrix();
      people.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [wings, pilots, envelopes, people]) m.instanceMatrix.needsUpdate = true;
  };
  group.userData.update(0);
  return group;
}
