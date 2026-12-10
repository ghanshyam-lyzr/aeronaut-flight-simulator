// Vehicles with real shapes: cars, vans, postbuses and lorries for the roads, and
// tractors working the fields. Each is one geometry, noses along +z and wheels on
// y = 0, its parts coloured per vertex (body 1, so the instance colour tints it;
// glass, tyres and trim dark; lights pale) for one instanced draw a kind. The
// tractors' places follow from the fields (farmland.js) and the time alone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './terrain.js';
import { FIELD, fieldAt, farmable } from './farmland.js';

const GLASS = [.09, .11, .13], TYRE = [.05, .05, .05], TRIM = [.2, .2, .21], LAMP = [1.4, 1.35, 1.2], TAIL = [.9, .12, .1], BODY = [1, 1, 1];

/** A part: geometry painted one colour, its uvs dropped, ready to merge. */
function part(geometry, colour) {
  const g = geometry.toNonIndexed(); g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(colour).flat(), 3));
  return g;
}
const box = (w, h, d, x, y, z, colour) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);
/** Four (or more) wheels: [x, z] pairs, radius r, width w. */
const wheels = (pairs, r, w) => pairs.map(([x, z]) => part(new THREE.CylinderGeometry(r, r, w, 10).rotateZ(Math.PI / 2).translate(x, r, z), TYRE));

/** A car: a body with a bonnet and boot, a glasshouse, wheels, headlamps and tail lights. 4.3 m long. */
export function carGeometry() {
  return mergeGeometries([
    box(1.78, .62, 4.3, 0, .58, 0, BODY),
    box(1.6, .5, 2.1, 0, 1.14, -.3, GLASS), box(1.5, .08, 1.9, 0, 1.43, -.32, BODY),
    box(1.82, .12, 4.34, 0, .33, 0, TRIM),
    box(.32, .12, .05, -.62, .72, 2.16, LAMP), box(.32, .12, .05, .62, .72, 2.16, LAMP),
    box(.3, .12, .05, -.65, .74, -2.16, TAIL), box(.3, .12, .05, .65, .74, -2.16, TAIL),
    ...wheels([[-.8, 1.35], [.8, 1.35], [-.8, -1.35], [.8, -1.35]], .33, .24),
  ]);
}

/** A van: a tall box body behind a short bonnet, a windscreen and side windows up front. 5.2 m long. */
export function vanGeometry() {
  return mergeGeometries([
    box(1.95, 1.75, 4.4, 0, 1.3, -.4, BODY), box(1.9, .75, .9, 0, .82, 2.2, BODY),
    box(1.97, .55, 1.0, 0, 1.75, 1.4, GLASS), box(1.98, .12, 5.24, 0, .38, .03, TRIM),
    box(.3, .14, .05, -.7, .9, 2.66, LAMP), box(.3, .14, .05, .7, .9, 2.66, LAMP),
    box(.2, .3, .05, -.85, .9, -2.62, TAIL), box(.2, .3, .05, .85, .9, -2.62, TAIL),
    ...wheels([[-.86, 1.8], [.86, 1.8], [-.86, -1.6], [.86, -1.6]], .36, .26),
  ]);
}

/** A postbus: a long body with a band of windows all round, a destination board and three axles' worth of presence. 12 m long. */
export function busGeometry() {
  return mergeGeometries([
    box(2.5, 2.3, 12, 0, 1.65, 0, BODY),
    box(2.52, .95, 10.6, 0, 2.05, -.3, GLASS), box(2.3, 1.1, .06, 0, 2.0, 6.01, GLASS),
    box(1.4, .25, .06, 0, 2.95, 6.02, LAMP), box(2.52, .14, 12.04, 0, .55, 0, TRIM),
    box(.35, .16, .05, -.9, .8, 6.02, LAMP), box(.35, .16, .05, .9, .8, 6.02, LAMP),
    box(.25, .4, .05, -1.05, 1.0, -6.02, TAIL), box(.25, .4, .05, 1.05, 1.0, -6.02, TAIL),
    ...wheels([[-1.1, 3.9], [1.1, 3.9], [-1.1, -3.4], [1.1, -3.4]], .5, .32),
  ]);
}

/** A lorry: a cab with its windscreen, a chassis and a box trailer on its wheels. 9.8 m long. */
export function lorryGeometry() {
  return mergeGeometries([
    box(2.45, 2.1, 2.1, 0, 1.75, 3.75, [.92, .92, .94]), box(2.47, .8, .06, 0, 2.3, 4.81, GLASS), box(2.47, .7, 1.4, 0, 2.3, 3.85, GLASS),
    box(2.0, .35, 9.6, 0, .75, .1, TRIM),
    box(2.55, 3.05, 7.4, 0, 2.5, -1.25, BODY),
    box(.32, .16, .05, -.9, .95, 4.82, LAMP), box(.32, .16, .05, .9, .95, 4.82, LAMP),
    box(.25, .3, .05, -1.05, 1.1, -4.96, TAIL), box(.25, .3, .05, 1.05, 1.1, -4.96, TAIL),
    ...wheels([[-1.05, 3.6], [1.05, 3.6], [-1.05, -2.6], [1.05, -2.6], [-1.05, -3.9], [1.05, -3.9]], .5, .4),
  ]);
}

/** A tractor: big back wheels, small front ones, a bonnet and a glazed cab; a plough or trailer behind. */
export function tractorGeometry() {
  return mergeGeometries([
    box(1.1, .9, 2.0, 0, 1.25, .9, BODY), box(1.4, .25, 1.5, 0, 1.75, -.5, BODY),
    box(1.3, 1.25, 1.35, 0, 2.4, -.5, GLASS), box(1.36, .1, 1.45, 0, 3.07, -.5, BODY),
    box(.12, .9, .12, .4, 2.2, 1.4, TRIM),
    ...wheels([[-1.0, -.55], [1.0, -.55]], .8, .55), ...wheels([[-.75, 1.5], [.75, 1.5]], .45, .35),
    // A reversible plough on its three-point hitch: a frame and its shares, in red.
    box(1.8, .25, 2.4, 0, .55, -2.9, [.75, .16, .12]), ...[-.6, 0, .6].map(x => box(.2, .55, .5, x, .3, -3.3, [.3, .3, .32])),
  ]);
}

export const TRACTORS = Object.freeze({
  cell: 600,                 // metres; tractors are found a cell at a time round the eye
  range: 2600,               // and drawn this far
  tries: 14,                 // candidate fields per cell
  share: .6,                 // of the fields being worked that have a tractor in them
  speed: [2.2, 1.4],         // m/s: least, plus up to
  run: [40, 55],             // half the length of a pass, metres
  lanes: 5, lane: 6,         // passes side by side, metres apart
});

/**
 * The tractors in cell (i, j): { x, z, angle, half, speed, phase, look } each, working a
 * field being ploughed, mown or drilled (farmland.js crops). `heightAt(x, z)` gives the ground.
 */
export function tractorCell(i, j, heightAt) {
  const T = TRACTORS, out = [];
  for (let n = 0; n < T.tries; n++) {
    const r = q => hash(i * 4211 + n * 59 + q, j * 3083 + n * 23 + q * 7);
    const f = fieldAt(i * T.cell + r(1) * T.cell, j * T.cell + r(2) * T.cell);
    if (!f.farmed || r(3) > T.share || f.crop < .32 || f.crop >= .82 || (f.crop >= .46 && f.crop < .58)) continue;
    const y = heightAt(f.x, f.z), slope = Math.hypot(heightAt(f.x + 20, f.z) - y, heightAt(f.x, f.z + 20) - y) / 20;
    if (farmable(1 - 1 / Math.hypot(1, slope), y) < .5) continue;
    const angle = FIELD.angle + (hash(f.block[0], f.block[1]) - .5) * FIELD.turn;
    out.push({ x: f.x, z: f.z, angle, half: T.run[0] + r(4) * T.run[1], speed: T.speed[0] + r(5) * T.speed[1], phase: r(6) * 1000, look: r(7), crop: f.crop });
  }
  return out;
}

/** Where a tractor is at `time`: { x, z, heading }, up and down its field, a lane over at each headland. */
export function tractorPose(t, time) {
  const T = TRACTORS, pass = 2 * t.half, d = t.phase + time * t.speed, k = Math.floor(d / pass), s = d - k * pass, back = k % 2 === 1;
  const along = back ? t.half - s : s - t.half, lane = (k % T.lanes - (T.lanes - 1) / 2) * T.lane;
  const ca = Math.cos(t.angle), sa = Math.sin(t.angle);
  return { x: t.x + ca * along - sa * lane, z: t.z + sa * along + ca * lane, heading: t.angle + (back ? Math.PI : 0) };
}
