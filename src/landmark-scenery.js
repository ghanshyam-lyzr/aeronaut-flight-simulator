// The built landmarks of landmarks.js as scenery: lighthouses with flashing lamps,
// Aurin's harbour, the Vauclair cable car with its moving cabins, the Château de Brisa and a church with its spire in every village. Static parts
// are merged by material, and churches are instanced, so the lot costs a dozen
// draws; only the lamps change, one uniform colour per lighthouse each frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from './terrain.js';
import { STRUCTURES, CHURCHES, CABLEWAYS, CABLE, RAIL, RAIL_ROUTES, FREIGHT, freightPosition, lampLevel, cabinPositions, gondolaPositions, trainDistance } from './landmarks.js';
import { WATER_LEVEL } from './regions.js';

// Foundations run this far below the lowest ground under a part, so nothing
// floats on a slope.
const FOOTING = 8;

function materials() {
  return {
    white: new THREE.MeshStandardMaterial({ color: 0xece8dc, roughness: .8 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb23a2c, roughness: .7 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2f3436, roughness: .5, metalness: .4 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fb4bb, roughness: .15, metalness: .3, transparent: true, opacity: .4, depthWrite: false }),
    stone: new THREE.MeshStandardMaterial({ color: 0xa49d8c, roughness: .95 }),
    slate: new THREE.MeshStandardMaterial({ color: 0x3f4a50, roughness: .75 }),
    tile: new THREE.MeshStandardMaterial({ color: 0x8a4a35, roughness: .85 }),
    dome: new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: .25, metalness: .6 }),
    // One draw for every part painted its own colour (see paint).
    painted: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, vertexColors: true }),
  };
}

/** Lowest ground under a disc of `radius` at (x, z). */
function lowest(x, z, radius) {
  let y = groundHeight(x, z);
  for (let a = 0; a < 8; a++) y = Math.min(y, groundHeight(x + Math.cos(a * Math.PI / 4) * radius, z + Math.sin(a * Math.PI / 4) * radius));
  return y;
}

/**
 * Collects parts in world coordinates and merges them by material: `add` places a
 * geometry at (x, y, z) turned `yaw` about a structure's own origin.
 */
function batch() {
  const parts = new Map();
  return {
    add(geometry, material, origin, yaw, x, y, z, rotation) {
      const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(rotation ?? new THREE.Euler()), new THREE.Vector3(1, 1, 1));
      const world = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z).multiply(new THREE.Matrix4().makeRotationY(-yaw)).multiply(local);
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(geometry.applyMatrix4(world));
    },
    meshes() {
      return [...parts].map(([material, geometries]) => {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        geometries.forEach(g => g.dispose());
        return mesh;
      });
    },
  };
}

// A tapered tower in red and white bands, a gallery, a glazed lantern under a red
// cap, and the keeper's cottage behind it on the landward side.
function lighthouse(parts, m, s) {
  const base = lowest(s.x, s.z, 6), origin = { x: s.x, y: base, z: s.z }, top = s.height - 8, bands = 4;
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  add(new THREE.CylinderGeometry(5.2, 5.6, FOOTING + 2, 12), m.stone, 0, (2 - FOOTING) / 2, 0);
  for (let i = 0; i < bands; i++) {
    const h = top / bands, r0 = 3.6 - i * h / top * 1.2, r1 = 3.6 - (i + 1) * h / top * 1.2;
    add(new THREE.CylinderGeometry(r1, r0, h, 14), i % 2 ? m.red : m.white, 0, 2 + h * (i + .5), 0);
  }
  const deck = 2 + top;
  add(new THREE.CylinderGeometry(3.4, 2.6, .8, 14), m.iron, 0, deck + .4, 0);
  add(new THREE.CylinderGeometry(3.3, 3.3, 1.1, 14, 1, true), m.iron, 0, deck + 1.3, 0);
  add(new THREE.CylinderGeometry(1.9, 1.9, 3.2, 10), m.glass, 0, deck + 2.4, 0);
  add(new THREE.ConeGeometry(2.4, 2.4, 10), m.red, 0, deck + 5.2, 0);
  add(new THREE.SphereGeometry(.45, 6, 4), m.iron, 0, deck + 6.6, 0);
  // The cottage stands behind (+z is behind a structure facing its heading).
  const cottage = lowest(s.x - 12 * Math.sin(s.heading), s.z + 12 * Math.cos(s.heading), 7) - base;
  add(new THREE.BoxGeometry(8, 4.5 + FOOTING, 11), m.white, 0, cottage + (4.5 - FOOTING) / 2, 12);
  add(new THREE.CylinderGeometry(1, 1, 11.4, 3).rotateX(-Math.PI / 2).scale(9 / Math.sqrt(3), 2.2, 1).translate(0, 1.1, 0), m.tile, 0, cottage + 4.5, 12);
  return { x: s.x, y: base + deck + 2.4, z: s.z };
}

// The Château de Brisa: a curtain wall with battlements round a courtyard, round
// towers at its corners under conical slate roofs, and a square keep.
function castle(parts, m, s) {
  const half = 32, base = lowest(s.x, s.z, half * 1.45), origin = { x: s.x, y: base, z: s.z };
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  const wall = 13, thick = 3;
  for (const [x, z, w, d] of [[0, -half, half * 2, thick], [0, half, half * 2, thick], [-half, 0, thick, half * 2], [half, 0, thick, half * 2]]) {
    add(new THREE.BoxGeometry(w, wall + FOOTING, d), m.stone, x, (wall - FOOTING) / 2, z);
    const along = w > d, n = Math.floor((along ? w : d) / 4);
    for (let i = 0; i < n; i += 2) {
      const t = -half + 4 * i + 2;
      add(new THREE.BoxGeometry(along ? 2 : thick, 1.8, along ? thick : 2), m.stone, along ? t : x, wall + .9, along ? z : t);
    }
  }
  for (const [x, z] of [[-half, -half], [half, -half], [-half, half], [half, half]]) {
    add(new THREE.CylinderGeometry(5.5, 6, 20 + FOOTING, 14), m.stone, x, (20 - FOOTING) / 2, z);
    add(new THREE.ConeGeometry(6.6, 9, 14), m.slate, x, 24.5, z);
  }
  // A gatehouse in the front wall and the keep toward the back of the courtyard.
  add(new THREE.BoxGeometry(14, 17 + FOOTING, 8), m.stone, 0, (17 - FOOTING) / 2, -half);
  add(new THREE.BoxGeometry(6, 7, 8.4), m.iron, 0, 3.5, -half);
  add(new THREE.BoxGeometry(18, 26 + FOOTING, 18), m.stone, 4, (26 - FOOTING) / 2, 10);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.BoxGeometry(3, 2, 3), m.stone, 4 + x * 7.5, 27, 10 + z * 7.5);
  add(new THREE.CylinderGeometry(3, 3.2, 34, 12), m.stone, 13, 17, 19);
  add(new THREE.ConeGeometry(3.8, 7, 12), m.slate, 13, 37.5, 19);
  // A hall along the west wall of the courtyard.
  add(new THREE.BoxGeometry(12, 10, 34), m.stone, -half + 9, 5, 4);
  add(new THREE.CylinderGeometry(1, 1, 34.4, 3).rotateX(-Math.PI / 2).scale(13 / Math.sqrt(3), 4, 1).translate(0, 2, 0), m.slate, -half + 9, 10, 4);
}

// The harbour's colours, carried by the geometry so they share m.painted.
const PAINT = Object.freeze({ paving: 0x8f8a7e, block: 0xc2bdb0, timber: 0x7a5a3c, navy: 0x24405e, hull: 0xeeece4, scarlet: 0xa8392b,
  green: 0x2f8a4a, crane: 0xd9a32b, ochre: 0xb5654a, sage: 0x8d9a8c, sand: 0xc9b38a });
function paint(geometry, hex) {
  const color = new THREE.Color(hex), count = geometry.attributes.position.count, colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// The Abbaye de Verdance, in its own frame with the church's apse toward its
// heading (east, local -z): the church with a west tower and spire, transepts
// and a rounded apse; the cloister garth south of the nave within its four
// ranges; and the precinct wall round the lot.
function abbey(parts, m, s) {
  const base = lowest(s.x, s.z, 70), origin = { x: s.x, y: base, z: s.z }, lift = groundHeight(s.x, s.z) - base;
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  const wall = (w, h, d, x, z, mat = m.stone) => add(new THREE.BoxGeometry(w, h + lift + FOOTING, d), mat, x, (h + lift - FOOTING) / 2, z);
  // A gabled roof `span` wide and `length` long, its ridge along z (or along x).
  const roof = (span, rise, length, x, y, z, mat = m.tile, alongX = false) => {
    const g = new THREE.CylinderGeometry(1, 1, length, 3).rotateX(-Math.PI / 2).scale(span / Math.sqrt(3), rise / 1.5, 1).translate(0, rise / 3, 0);
    add(alongX ? g.rotateY(Math.PI / 2) : g, mat, x, lift + y, z);
  };
  // Church: nave along z from the west front (+z) to the crossing, transepts, apse.
  wall(14, 15, 52, 0, 6); roof(15.5, 7, 53, 0, 15, 6);
  wall(34, 13, 12, 0, -24); roof(12.5, 6, 35, 0, 13, -24, m.tile, true);
  add(new THREE.CylinderGeometry(7, 7, 13 + lift + FOOTING, 16, 1, false, Math.PI / 2, Math.PI), m.stone, 0, (13 + lift - FOOTING) / 2, -30);
  add(new THREE.ConeGeometry(7.4, 5, 16, 1, false, Math.PI / 2, Math.PI), m.tile, 0, lift + 15.5, -30);
  wall(10, 30, 10, 0, 37); add(new THREE.ConeGeometry(7.2, 12, 4).rotateY(Math.PI / 4), m.slate, 0, lift + 36, 37);
  // Cloister: the garth (a lawn) within four ranges south of the nave (local +x).
  add(paint(new THREE.BoxGeometry(30, .4, 30), 0x6f8a46), m.painted, 24, lift + .2, 6);
  for (const [w, d, x, z] of [[12, 52, 45, 6], [54, 12, 24, 27], [54, 12, 24, -15], [12, 30, 9, 6]]) {
    // The fourth side, along the nave, is the low cloister walk under a lean-to roof.
    if (x === 9) { wall(4, 5, d, 11, z); add(new THREE.BoxGeometry(5, .6, d + 1), m.tile, 11, lift + 5.3, z); continue; }
    wall(w, 10, d, x, z); roof(Math.min(w, d) + 1.5, 5, Math.max(w, d) + .5, x, 10, z, m.tile, w > d);
  }
  // The precinct wall: 150 by 120 m, with a gate on the west.
  for (const [w, d, x, z] of [[150, 1.6, 10, -60], [1.6, 120, 85, 0], [1.6, 120, -65, 0], [65, 1.6, -32.5, 60], [65, 1.6, 52.5, 60]]) wall(w, 3.5, d, x, z);
}

// The Tour de Brume: a square keep broken off at uneven heights, a stub of its
// curtain wall and tumbled blocks below, all in weathered stone.
function tower(parts, m, s) {
  const base = lowest(s.x, s.z, 12), origin = { x: s.x, y: base, z: s.z }, lift = groundHeight(s.x, s.z) - base;
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  // Four walls 1.6 m thick, each broken off at its own height, with a doorway's gap in one.
  for (const [w, d, x, z, h] of [[10, 1.6, 0, -4.2, 18], [10, 1.6, 0, 4.2, 12], [1.6, 7, -4.2, 0, 15.5], [1.6, 7, 4.2, 0, 9]]) {
    add(new THREE.BoxGeometry(w, h + lift + FOOTING, d), m.stone, x, (h + lift - FOOTING) / 2, z);
  }
  for (const [x, y, z, h] of [[-3.5, 18, -4.2, 2], [2.5, 12, 4.2, 1.5], [-4.2, 15.5, 2, 2.5]]) add(new THREE.BoxGeometry(2.2, h, 1.6), m.stone, x, lift + y + h / 2, z);
  add(new THREE.BoxGeometry(14, 3.5 + lift + FOOTING, 1.4), m.stone, 10, (3.5 + lift - FOOTING) / 2, -6);
  for (const [x, z, r] of [[7, 4, .4], [9, 1, 1.1], [-7, -7, .7], [5, 8, 1.9]]) add(new THREE.BoxGeometry(1.8, 1.2, 1.4), m.stone, x, lift + .3, z, new THREE.Euler(r, r * 2, r / 2));
}

// The Observatoire de Rochenoire: a long white building on a stone plinth, two
// silver domes on drums, and a slender mast.
function observatory(parts, m, s) {
  const base = lowest(s.x, s.z, 22), origin = { x: s.x, y: base, z: s.z }, lift = groundHeight(s.x, s.z) - base;
  const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, s.heading, x, y, z, r);
  add(new THREE.BoxGeometry(30, 2 + lift + FOOTING, 14), m.stone, 0, (2 + lift - FOOTING) / 2, 0);
  add(new THREE.BoxGeometry(24, 7, 10), m.white, -2, lift + 5.5, 0);
  add(new THREE.BoxGeometry(24.6, .6, 10.6), m.slate, -2, lift + 9.3, 0);
  for (const [x, r, drum] of [[9, 5.5, 6], [-9, 3.6, 4]]) {
    add(new THREE.CylinderGeometry(r, r, drum, 20), m.white, x, lift + 9.6 + drum / 2, 0);
    add(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.dome, x, lift + 9.6 + drum, 0);
  }
  add(new THREE.CylinderGeometry(.15, .25, 14, 6), m.iron, -13, lift + 16.6, 3);
}

// Harbour layout in metres from the structure's point: `out` toward the sea
// (along its heading), `across` to the side. The quay stands at the shore; the
// pontoons and moorings lie where the beach has shelved to a boat's depth.
export const HARBOUR = Object.freeze({ quay: [-36, 80], half: 230, pontoons: [-150, -75, 0, 75, 150], moorings: [136, 296], reach: [420, 380], deck: 3 });

// Vieux-Port d'Aurin: a quay with warehouses, a harbour master's office under a
// clock tower and a gantry crane; two breakwaters armoured with blocks, their
// heads lit green and red; three pontoons with boats moored along both sides.
function harbour(parts, m, s) {
  const origin = { x: s.x, y: WATER_LEVEL, z: s.z }, { quay, half, deck } = HARBOUR;
  // Local -z points out to sea, so `out` metres seaward is z = -out.
  const add = (g, mat, x, y, out, r) => typeof mat === 'number' ? parts.add(paint(g, mat), m.painted, origin, s.heading, x, y, -out, r)
    : parts.add(g, mat, origin, s.heading, x, y, -out, r);
  const bed = -14;
  add(new THREE.BoxGeometry(half * 2, deck - bed, quay[1] - quay[0]), m.stone, 0, (deck + bed) / 2, (quay[0] + quay[1]) / 2);
  add(new THREE.BoxGeometry(half * 2 - 4, .3, quay[1] - quay[0] - 4), PAINT.paving, 0, deck + .15, (quay[0] + quay[1]) / 2);
  // Breakwaters: out from each end of the quay, then turning in to leave a staggered mouth.
  const [west, east] = HARBOUR.reach, arm = 16;
  const mole = (x0, o0, x1, o1) => {
    const length = Math.hypot(x1 - x0, o1 - o0), along = x1 === x0;
    add(new THREE.BoxGeometry(along ? arm : length + arm, deck + .5 - bed, along ? length : arm), m.stone, (x0 + x1) / 2, (deck + .5 + bed) / 2, (o0 + o1) / 2);
    // Armour blocks along both faces, tipped this way and that.
    for (let d = 4; d < length; d += 7) for (const side of [-1, 1]) {
      const t = d / length, x = x0 + (x1 - x0) * t + (along ? side * (arm / 2 + 1.5) : 0), o = o0 + (o1 - o0) * t + (along ? 0 : side * (arm / 2 + 1.5));
      add(new THREE.BoxGeometry(3.4, 3.4, 3.4), PAINT.block, x, 1 + (d * 7 % 3) * .3, o, new THREE.Euler(d * .37, d * .71, d * .53));
    }
  };
  mole(-half, quay[1], -half, west); mole(-half, west, -60, west);
  mole(half, quay[1], half, east); mole(half, east, 20, east);
  // Entrance lights on the breakwater heads: green to port coming in, red to starboard.
  for (const [x, o, mat] of [[-68, west, PAINT.green], [28, east, m.red]]) {
    add(new THREE.CylinderGeometry(1.6, 2, 6, 10), m.white, x, deck + 3.5, o);
    add(new THREE.CylinderGeometry(1.7, 1.7, 2.2, 10), mat, x, deck + 7.6, o);
    add(new THREE.ConeGeometry(1.9, 1.4, 10), m.iron, x, deck + 9.4, o);
  }
  // Pontoons and their boats: sailing yachts and motor launches, bows to the pontoon.
  const hull = new THREE.SphereGeometry(1, 10, 6).scale(2.2, .9, 6), cabin = new THREE.BoxGeometry(2.6, 1.6, 4), mast = new THREE.CylinderGeometry(.12, .12, 13, 4);
  let n = 0;
  for (const x of HARBOUR.pontoons) {
    add(new THREE.BoxGeometry(3, .6, HARBOUR.moorings[1] - quay[1] + 8), PAINT.timber, x, 1.1, (quay[1] + HARBOUR.moorings[1] + 8) / 2);
    for (let o = HARBOUR.moorings[0]; o <= HARBOUR.moorings[1]; o += 16) for (const side of [-1, 1]) {
      const bx = x + side * 9, sail = n % 3 !== 1, paint = [PAINT.hull, PAINT.hull, PAINT.navy, PAINT.hull, PAINT.scarlet][n % 5], yaw = new THREE.Euler(0, Math.PI / 2 + (n % 4 - 1.5) * .04, 0);
      add(hull.clone(), paint, bx, .8, o, yaw);
      add(cabin.clone(), PAINT.hull, bx + side * (sail ? 1.2 : .6), 2.1, o, yaw);
      if (sail) add(mast.clone(), m.iron, bx - side * .6, 7.8, o);
      n++;
    }
  }
  [hull, cabin, mast].forEach(g => g.dispose());
  // Warehouses along the back of the quay, the harbour master's office with its clock tower between.
  for (const [x, wall] of [[-170, PAINT.ochre], [-80, PAINT.sage], [110, PAINT.sand]]) {
    add(new THREE.BoxGeometry(44, 11, 30), wall, x, deck + 5.5, -18);
    add(new THREE.CylinderGeometry(1, 1, 45, 3).rotateX(-Math.PI / 2).scale(32 / Math.sqrt(3), 3, 1).translate(0, 1.5, 0).rotateY(Math.PI / 2), m.tile, x, deck + 11, -18);
  }
  add(new THREE.BoxGeometry(26, 9, 16), m.white, 0, deck + 4.5, -14);
  add(new THREE.BoxGeometry(27, 1, 17), m.slate, 0, deck + 9.5, -14);
  add(new THREE.BoxGeometry(6, 21, 6), m.white, 0, deck + 10.5, -26);
  add(new THREE.ConeGeometry(4.6, 6, 4).rotateY(Math.PI / 4), m.slate, 0, deck + 24, -26);
  // The gantry crane at the quay's edge, its jib out over the water.
  for (const x of [192, 208]) for (const o of [50, 70]) add(new THREE.BoxGeometry(1.2, 20, 1.2), PAINT.crane, x, deck + 10, o);
  add(new THREE.BoxGeometry(20, 3, 24), PAINT.crane, 200, deck + 21.5, 60);
  add(new THREE.BoxGeometry(2.4, 1.6, 34), PAINT.crane, 200, deck + 21, 88);
  add(new THREE.BoxGeometry(4, 3, 4), m.iron, 200, deck + 18.5, 98);
}

// A cable line (the Vauclair cable car, the Mont Argent gondola): a station at each
// end, its cable housing facing along the line, and its pylons. The cabins and
// cables are added in buildLandmarks because the cabins move.
function cablecar(parts, m, way) {
  const { structure: s, supports, spec } = way, [top, bottom] = [supports.at(-1), supports[0]], gondola = s.type === 'gondola';
  const yaw = Math.atan2(top.x - bottom.x, -(top.z - bottom.z));
  for (const [p, facing] of [[bottom, yaw], [top, yaw + Math.PI]]) {
    const base = lowest(p.x, p.z, 14), origin = { x: p.x, y: base, z: p.z }, lift = p.ground - base;
    const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, facing, x, y, z, r);
    // The cable housing where the cables end, the docked cabin inside it, open toward
    // the line; the hall behind, set into the slope.
    const roof = lift + spec.station + 2.5;
    add(new THREE.BoxGeometry(18, roof + FOOTING, 14), m.white, 0, (roof - FOOTING) / 2, 2);
    add(new THREE.BoxGeometry(19, 1, 15), m.slate, 0, roof + .5, 2);
    add(new THREE.BoxGeometry(12, spec.station - 3, .4), m.iron, 0, lift + spec.station / 2 + 1, -5.1);
    add(new THREE.BoxGeometry(20, lift + 10 + FOOTING, 22), m.stone, 0, (lift + 10 - FOOTING) / 2, 20);
    add(new THREE.CylinderGeometry(1, 1, 22.4, 3).rotateX(-Math.PI / 2).scale(21.5 / Math.sqrt(3), 2, 1).translate(0, 1, 0), m.slate, 0, lift + 10, 20);
    add(new THREE.BoxGeometry(14, 3, .4), m.glass, 0, lift + 4, 8.8);
  }
  // Pylons: a gondola's are single steel masts with a crossarm; a cable car's a
  // tapering lattice of four legs braced every 8 m.
  for (const p of supports.slice(1, -1)) {
    const origin = { x: p.x, y: p.ground, z: p.z }, height = p.y - p.ground;
    const add = (g, mat, x, y, z, r) => parts.add(g, mat, origin, yaw, x, y, z, r);
    if (gondola) {
      add(new THREE.CylinderGeometry(.7, 1, height + 3, 8), m.iron, 0, height / 2 - 1.5, 0);
      add(new THREE.BoxGeometry(spec.gauge * 2 + 2, .8, 1.2), m.iron, 0, height, 0);
      for (const k of [-1, 1]) add(new THREE.BoxGeometry(.6, .6, 6), m.iron, k * spec.gauge, height + .2, 0);
      continue;
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.CylinderGeometry(.35, .45, height + 4, 5), m.iron, sx * 2.2, height / 2 - 2, sz * 2.2);
    for (let h = 6; h < height; h += 8) for (const r of [0, Math.PI / 2]) add(new THREE.BoxGeometry(4.8, .3, .3), m.iron, 0, h, 0, new THREE.Euler(0, r, 0));
    add(new THREE.BoxGeometry(12, 1.2, 2), m.iron, 0, height, 0);
  }
  return yaw;
}

/** One cabin: a red body with a glazed band, its carriage on the cable and the hanger between, in one geometry. */
function cabinGeometry() {
  const parts = [
    paint(new THREE.BoxGeometry(.4, CABLE.hang, .4).translate(0, -CABLE.hang / 2, 0), 0x2f3436),
    paint(new THREE.BoxGeometry(1.4, .9, 5).translate(0, .2, 0), 0x2f3436),
    paint(new THREE.BoxGeometry(4.2, 3.4, 7.4).translate(0, -CABLE.hang - 1.7, 0), PAINT.scarlet),
    paint(new THREE.BoxGeometry(4.3, 1.1, 7.5).translate(0, -CABLE.hang - 1.1, 0), 0x9fc3cc),
    paint(new THREE.BoxGeometry(4.6, .4, 7.8).translate(0, -CABLE.hang + .1, 0), 0xd9d6cc),
  ];
  const geometry = mergeGeometries(parts); parts.forEach(g => g.dispose());
  return geometry;
}

/** A gondola cabin for six: a yellow body with a glazed band on a short hanger, in one geometry. */
function gondolaGeometry(hang) {
  const parts = [
    paint(new THREE.BoxGeometry(.25, hang, .25).translate(0, -hang / 2, 0), 0x2f3436),
    paint(new THREE.BoxGeometry(.6, .5, 1.6).translate(0, .1, 0), 0x2f3436),
    paint(new THREE.BoxGeometry(2.2, 2.3, 2.2).translate(0, -hang - 1.15, 0), 0xe0b12f),
    paint(new THREE.BoxGeometry(2.25, .8, 2.25).translate(0, -hang - .75, 0), 0x9fc3cc),
    paint(new THREE.BoxGeometry(2.4, .25, 2.4).translate(0, -hang + .1, 0), 0xd9d6cc),
  ];
  const geometry = mergeGeometries(parts); parts.forEach(g => g.dispose());
  return geometry;
}

// The track's thousands of boxes and earth banks, written straight into one
// vertex-coloured geometry as BoxGeometry and an extruded bank would draw them.
// Building, painting, moving and merging a three.js geometry for each piece took
// most of the landmarks' build at startup.
export function trackGeometry() {
  const position = [], normal = [], uv = [], color = [], index = [], p = new THREE.Vector3(), n = new THREE.Vector3(), normals = new THREE.Matrix3(), tint = new THREE.Color();
  const unit = new THREE.BoxGeometry(1, 1, 1), up = unit.attributes.position.array, un = unit.attributes.normal.array, uu = unit.attributes.uv.array, ui = unit.index.array;
  const vertex = (matrix, x, y, z, nx, ny, nz, u, v) => {
    p.set(x, y, z).applyMatrix4(matrix); n.set(nx, ny, nz).applyMatrix3(normals).normalize();
    position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uv.push(u, v); color.push(tint.r, tint.g, tint.b);
  };
  const start = (matrix, hex) => { normals.getNormalMatrix(matrix); tint.setHex(hex); return position.length / 3; };
  return {
    // A w × h × d box centred on (x, y, 0) in the frame `matrix` places.
    box(w, h, d, x, y, matrix, hex) {
      const base = start(matrix, hex);
      for (let i = 0; i < 24; i++) vertex(matrix, up[i * 3] * w + x, up[i * 3 + 1] * h + y, up[i * 3 + 2] * d, un[i * 3], un[i * 3 + 1], un[i * 3 + 2], uu[i * 2], uu[i * 2 + 1]);
      for (let i = 0; i < ui.length; i++) index.push(base + ui[i]);
    },
    // An earth bank h tall, 2.4 m either side on top and 2.4 + h at its foot on
    // y = 0, `length` long and centred on z = 0: two end caps and four flat sides.
    bank(h, length, matrix, hex) {
      const outline = [[-2.4 - h, 0], [2.4 + h, 0], [2.4, h], [-2.4, h]], z0 = -length / 2, z1 = length / 2;
      let base = start(matrix, hex);
      for (const [z, nz] of [[z0, -1], [z1, 1]]) {
        for (const [x, y] of outline) vertex(matrix, x, y, z, 0, 0, nz, x, y);
        index.push(...(nz < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(i => base + i)); base += 4;
      }
      for (let k = 0; k < 4; k++) {
        const [ax, ay] = outline[k], [bx, by] = outline[(k + 1) % 4], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), across = Math.abs(dy) < Math.abs(dx);
        for (const [x, y, z] of [[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]]) vertex(matrix, x, y, z, dy / l, -dx / l, 0, across ? x : y, 1 - (z - z0));
        index.push(base, base + 1, base + 3, base + 1, base + 2, base + 3); base += 4;
      }
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      geometry.setIndex(index); unit.dispose();
      return geometry;
    },
  };
}

// A railway: ballast and two rails along the track in 50 m pieces, an earth
// embankment under them wherever the bed stands above the land, stone piers and a
// deck where it crosses the gorge on a viaduct, and a station with a platform at
// each end. All painted into the shared vertex-coloured draw.
function railway(parts, m, route) {
  const origin = { x: 0, y: 0, z: 0 }, dummy = new THREE.Object3D(), samples = route.samples, track = trackGeometry();
  const aim = (a, b, lift = 0) => {
    dummy.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + lift, (a.z + b.z) / 2); dummy.lookAt(b.x, b.y + lift, b.z); dummy.updateMatrix();
    return dummy.matrix;
  };
  const piece = (geometry, hex, a, b, lift = 0) => parts.add(paint(geometry.applyMatrix4(aim(a, b, lift)), hex), m.painted, origin, 0, 0, 0, 0);
  for (let i = 0; i < samples.length - 1; i += 5) {
    const a = samples[i], b = samples[Math.min(i + 5, samples.length - 1)], length = Math.hypot(b.x - a.x, b.z - a.z) + .4;
    const high = Math.max(a.y - a.ground, b.y - b.ground), viaduct = high >= RAIL.bridge || samples.slice(i, i + 6).some(p => p.river);
    // Double track: the ballast under both, the second track FREIGHT.offset to the left (local +x), away from the platforms.
    const o = FREIGHT.offset, matrix = aim(a, b, -.7);
    track.box(4.4 + o, .6, length, o / 2, 0, matrix, 0x8a8478);
    for (const x of [0, o]) for (const k of [-1, 1]) track.box(.18, .18, length, x + k * RAIL.gauge / 2, 0, aim(a, b, -.09), 0x4a4440);
    if (viaduct) {
      track.box(6 + o, 1.6, length, o / 2, 0, aim(a, b, -1.8), 0xa49d8c);
      const g = Math.min(a.ground, b.ground);
      dummy.position.set((a.x + b.x) / 2, g - 2, (a.z + b.z) / 2); dummy.lookAt(b.x, g - 2, b.z); dummy.updateMatrix();
      const tall = (a.y + b.y) / 2 - 2.6 - (g - 2);
      track.box(5.4 + o, tall, 4, o / 2, tall / 2, dummy.matrix, 0xa49d8c);
    } else if (high > .9) {
      // An earth bank, as wide at the foot as it is tall either side of the ballast.
      const low = Math.min(a.ground, b.ground) - 1, top = Math.min(a.y, b.y) - 1;
      dummy.position.set((a.x + b.x) / 2, low, (a.z + b.z) / 2); dummy.lookAt(b.x, low, b.z); dummy.updateMatrix();
      track.bank(top - low, length, dummy.matrix, 0x7a8450);
    }
  }
  parts.add(track.geometry(), m.painted, origin, 0, 0, 0, 0);
  // Stations, at each end and at every halt: a 120 m platform beside where the train
  // stands (behind its front at the stop) and a building behind it.
  for (const stop of route.stops) {
    const d = Math.min(route.length - 120, Math.max(0, stop - RAIL.train - 5)), p = route.at(d), q = route.at(d + 120), side = 6.5;
    const nx = Math.cos(p.heading) * side, nz = Math.sin(p.heading) * side;
    const a = { x: p.x + nx, y: p.y, z: p.z + nz }, b = { x: q.x + nx, y: q.y, z: q.z + nz };
    piece(new THREE.BoxGeometry(5, 1.1 + 6, 120), 0xb3ae9f, a, b, -3);
    const c = { x: (a.x + b.x) / 2 + nx, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 + nz }, e = { x: c.x + (b.x - a.x) / 10, y: c.y, z: c.z + (b.z - a.z) / 10 };
    piece(new THREE.BoxGeometry(10, 7 + 6, 26), 0xd9c9a8, c, e, .5);
    piece(new THREE.CylinderGeometry(1, 1, 27, 3).rotateX(-Math.PI / 2).scale(11.5 / Math.sqrt(3), 4.5 / 1.5, 1).translate(0, 1.5, 0), 0x8a4a35, c, e, 7);
  }
}

/** A railway car, its length along z: white body (tinted per car), dark window band, grey roof and bogies. */
/**
 * The freight stock, noses along +z, rails at y 0: a locomotive with its cab windows and
 * roof gear, and container, tank and hopper wagons on their bogies. White parts take the
 * instance colour; frames, bogies and glass are dark.
 */
export function freightGeometries() {
  const W = 0xffffff, DARK = 0x2a2a2c, GLASS = 0x1c2228, GREY = 0x6a6c70;
  const part = (g, hex) => paint(g.toNonIndexed(), hex);
  const bogies = len => [-1, 1].map(s => part(new THREE.BoxGeometry(2.4, .9, 2.8).translate(0, .55, s * (len / 2 - 2.6)), DARK));
  const frame = len => part(new THREE.BoxGeometry(2.7, .45, len).translate(0, 1.25, 0), DARK);
  const merge = parts => { parts.forEach(g => g.deleteAttribute('uv')); return mergeGeometries(parts); };
  const loco = merge([...bogies(19), frame(19), part(new THREE.BoxGeometry(2.9, 2.7, 18.4).translate(0, 2.85, 0), W),
    part(new THREE.BoxGeometry(2.95, .8, 1.4).translate(0, 3.5, 8.6), GLASS), part(new THREE.BoxGeometry(2.95, .8, 1.4).translate(0, 3.5, -8.6), GLASS),
    part(new THREE.BoxGeometry(2.2, .5, 12).translate(0, 4.45, 0), GREY), part(new THREE.BoxGeometry(2.92, .3, 18.5).translate(0, 1.7, 0), 0xe8c020)]);
  const container = merge([...bogies(15), frame(15), part(new THREE.BoxGeometry(2.5, 2.6, 6.9).translate(0, 2.8, 3.6), W), part(new THREE.BoxGeometry(2.5, 2.6, 6.9).translate(0, 2.8, -3.6), W)]);
  const tank = merge([...bogies(14), frame(14), part(new THREE.CylinderGeometry(1.45, 1.45, 12.5, 14).rotateX(Math.PI / 2).translate(0, 3, 0), W),
    part(new THREE.CylinderGeometry(.5, .5, .4, 8).translate(0, 4.5, 0), GREY)]);
  const hopper = merge([...bogies(14), frame(14), part(new THREE.BoxGeometry(2.9, 2.9, 13).translate(0, 3.05, 0), W),
    ...[-4, 0, 4].map(z => part(new THREE.CylinderGeometry(.2, 1.1, 1, 4).rotateY(Math.PI / 4).translate(0, 1.2, z), DARK))]);
  return { loco, container, tank, hopper };
}

function railCarGeometry() {
  const parts = [
    paint(new THREE.BoxGeometry(2.9, 3, 19.5).translate(0, 2.6, 0), 0xffffff),
    paint(new THREE.BoxGeometry(2.95, .8, 17).translate(0, 3, 0), 0x384048),
    paint(new THREE.BoxGeometry(2.7, .4, 19.3).translate(0, 4.3, 0), 0xb8bcbf),
    paint(new THREE.BoxGeometry(2.4, .9, 3).translate(0, .6, 6.5), 0x2a2a2a),
    paint(new THREE.BoxGeometry(2.4, .9, 3).translate(0, .6, -6.5), 0x2a2a2a),
  ];
  const geometry = mergeGeometries(parts); parts.forEach(g => g.dispose());
  return geometry;
}

// Churches as five instanced parts: nave, its roof, tower, belfry and spire, in
// each church's own frame (the tower at its west end, -z).
function churches(m) {
  const count = CHURCHES.length;
  const nave = new THREE.BoxGeometry(16, 1, 34).translate(0, .5, 0);
  const roof = new THREE.CylinderGeometry(1, 1, 34.8, 3).rotateX(-Math.PI / 2).scale(18 / Math.sqrt(3), 8 / 1.5, 1).translate(0, 4, 0);
  const tower = new THREE.BoxGeometry(8.6, 1, 8.6).translate(0, .5, 0);
  const belfry = new THREE.BoxGeometry(7.6, 3.6, 7.6).translate(0, 1.8, 0);
  const spire = new THREE.ConeGeometry(5.8, 15, 4).rotateY(Math.PI / 4).translate(0, 7.5, 0);
  const walls = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 });
  const meshes = [[nave, walls], [roof, m.slate], [tower, walls], [belfry, m.slate], [spire, m.slate]].map(([g, mat]) => new THREE.InstancedMesh(g, mat, count));
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  CHURCHES.forEach((c, i) => {
    const base = lowest(c.x, c.z, 20) - FOOTING, eaves = c.y + 13, belfryAt = c.y + 28;
    const place = (mesh, x, y, z, height = 1) => {
      dummy.position.set(c.x, y, c.z); dummy.rotation.set(0, -c.heading, 0); dummy.translateX(x); dummy.translateZ(z);
      dummy.scale.set(1, height, 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    };
    place(meshes[0], 0, base, 5, eaves - base);
    place(meshes[1], 0, eaves, 5);
    place(meshes[2], 0, base, -16, belfryAt - base);
    place(meshes[3], 0, belfryAt, -16);
    place(meshes[4], 0, belfryAt + 3.6, -16);
    // Limewash in the valleys, grey stone beyond the Divide.
    color.setHSL(.11, c.outer ? .06 : .16, c.outer ? .66 : .84);
    meshes[0].setColorAt(i, color); meshes[2].setColorAt(i, color);
  });
  return meshes;
}

// A round glow fading from a white centre, made in memory so it needs no asset.
function glowTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const r = Math.hypot(i + .5 - size / 2, j + .5 - size / 2) / (size / 2), k = (j * size + i) * 4;
    data[k] = data[k + 1] = data[k + 2] = 255; data[k + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2.2);
  }
  const texture = new THREE.DataTexture(data, size, size); texture.needsUpdate = true;
  return texture;
}

/**
 * Adds every landmark to `scene`. Returns `update(time)`, which flashes the
 * lighthouse lamps, and `lamps`, their world positions.
 */
export function buildLandmarks(scene) {
  const m = materials(), parts = batch(), lamps = [];
  for (const s of STRUCTURES) {
    if (s.type === 'lighthouse') lamps.push(lighthouse(parts, m, s));
    else if (s.type === 'castle') castle(parts, m, s);
    else if (s.type === 'harbour') harbour(parts, m, s);
    else if (s.type === 'abbey') abbey(parts, m, s);
    else if (s.type === 'tower') tower(parts, m, s);
    else if (s.type === 'observatory') observatory(parts, m, s);
  }
  const ways = CABLEWAYS.map(way => ({ way, yaw: cablecar(parts, m, way) }));
  for (const route of RAIL_ROUTES) railway(parts, m, route);
  const group = new THREE.Group(); group.name = 'landmarks';
  group.add(...parts.meshes(), ...churches(m));
  // Each lamp: a bright core and a soft glow that swells with every flash.
  const lampGeometry = new THREE.SphereGeometry(1, 10, 8), glow = glowTexture();
  const lights = lamps.map(p => {
    const core = new THREE.Mesh(lampGeometry, new THREE.MeshBasicMaterial({ color: 0xfff4d6 }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe7a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    core.position.set(p.x, p.y, p.z); halo.position.copy(core.position); core.scale.setScalar(1.1);
    group.add(core, halo);
    return { core, halo };
  });
  // Each line's two cables, 2 × gauge apart. A cable car has a cabin on each; a
  // gondola's many cabins circle the loop, one instanced draw for all of them.
  const cabinShape = cabinGeometry(), cabins = [], gondolas = [], spot = new THREE.Vector3(), unit = new THREE.Vector3(1, 1, 1), place = new THREE.Matrix4();
  for (const { way, yaw } of ways) {
    const gauge = way.spec.gauge, side = [Math.cos(yaw) * gauge, Math.sin(yaw) * gauge], points = [];
    for (const k of [-1, 1]) for (let i = 0; i < 160; i++) for (const u of [i / 160, (i + 1) / 160]) {
      const p = way.at(u); points.push(p.x + side[0] * k, p.y, p.z + side[1] * k);
    }
    const cables = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), new THREE.LineBasicMaterial({ color: 0x2a2d2e }));
    group.add(cables);
    if (way.structure.type === 'gondola') {
      const fleet = new THREE.InstancedMesh(gondolaGeometry(way.spec.hang), m.painted, way.spec.cabins);
      fleet.frustumCulled = false; fleet.name = 'gondola cabins'; group.add(fleet);
      gondolas.push({ fleet, way, side, rotation: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw) });
      continue;
    }
    for (const k of [-1, 1]) {
      const cabin = new THREE.Mesh(cabinShape, m.painted); cabin.rotation.y = -yaw; group.add(cabin);
      cabins.push({ cabin, way, offset: [side[0] * k, side[1] * k], k });
    }
  }
  // Each railway's train: a power car and four coaches in the line's own livery.
  // Every train is in one instanced draw, CARS instances apiece.
  const CARS = 5, CAR = 21, cars = new THREE.InstancedMesh(railCarGeometry(), m.painted, CARS * RAIL_ROUTES.length), color = new THREE.Color();
  cars.name = 'trains'; cars.frustumCulled = false;
  RAIL_ROUTES.forEach(({ line }, t) => { for (let k = 0; k < CARS; k++) cars.setColorAt(t * CARS + k, color.set(k ? line.livery[1] : line.livery[0])); });
  group.add(cars);
  // The freight trains: a locomotive in the line's livery and its wagons, containers, tanks and hoppers in their own colours.
  const F = FREIGHT, freightKinds = freightGeometries(), wagonMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .15 });
  const freight = Object.fromEntries(Object.entries(freightKinds).map(([kind, g]) => {
    const mesh = new THREE.InstancedMesh(g, wagonMaterial, RAIL_ROUTES.length * (kind === 'loco' ? 1 : F.wagons));
    mesh.name = 'freight'; mesh.frustumCulled = false; mesh.count = 0; group.add(mesh);
    return [kind, mesh];
  }));
  // Each line's consist: the wagon kinds in blocks, as a mixed freight runs, the same every time.
  const consists = RAIL_ROUTES.map((r, t) => Array.from({ length: F.wagons }, (_, k) => ['container', 'container', 'tank', 'hopper'][(Math.floor(k / 4) + t) % 4]));
  const CONTAINERS = [0xb03a2e, 0x2e6fa8, 0x3d8b4a, 0xd98a1e, 0x7d8085, 0xc9c2b2], TANKS = [0xe8e6e0, 0x2b2b2e, 0xa8adb3], HOPPERS = [0x7a4a32, 0x8f8a80];
  scene.add(group);
  const dim = new THREE.Color(0x8a7f62), bright = new THREE.Color(0xfffbef), yAxis = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
  function update(time) {
    lights.forEach(({ core, halo }, i) => {
      const level = lampLevel(time, i * 1.37);
      core.material.color.copy(dim).lerp(bright, level);
      halo.material.opacity = level * .9; halo.scale.setScalar(4 + level * 22); halo.visible = level > 0;
    });
    const [up, down] = cabinPositions(time);
    for (const { cabin, way, offset, k } of cabins) {
      const p = way.at(k < 0 ? up : down);
      cabin.position.set(p.x + offset[0], p.y, p.z + offset[1]);
    }
    RAIL_ROUTES.forEach((route, t) => {
      const front = trainDistance(route, time);
      for (let k = 0; k < CARS; k++) {
        const p = route.at(Math.min(route.length, Math.max(0, front - (k + .5) * CAR)));
        place.compose(spot.set(p.x, p.y, p.z), turn.setFromAxisAngle(yAxis, -p.heading + Math.PI), unit);
        cars.setMatrixAt(t * CARS + k, place);
      }
    });
    cars.instanceMatrix.needsUpdate = true;
    const counts = { loco: 0, container: 0, tank: 0, hopper: 0 };
    RAIL_ROUTES.forEach((route, t) => {
      const { head, sign } = freightPosition(route, t, time), [locoColour] = route.line.livery;
      [['loco', F.loco], ...consists[t].map(kind => [kind, F.wagon])].reduce((back, [kind, len], k) => {
        const mid = head - sign * (back + len / 2), p = route.at(Math.min(route.length, Math.max(0, mid))), q = route.at(Math.min(route.length, Math.max(0, mid + 1)));
        const fx = q.x - p.x, fz = q.z - p.z, f = Math.hypot(fx, fz) || 1;
        // Local +x of the track's frame is (fz, -fx): the second track's side.
        spot.set(p.x + fz / f * F.offset, p.y, p.z - fx / f * F.offset);
        place.compose(spot, turn.setFromAxisAngle(yAxis, -p.heading + Math.PI + (sign < 0 ? Math.PI : 0)), unit);
        const mesh = freight[kind], n = counts[kind]++;
        mesh.setMatrixAt(n, place);
        const palette = kind === 'loco' ? [locoColour] : kind === 'container' ? CONTAINERS : kind === 'tank' ? TANKS : HOPPERS;
        mesh.setColorAt(n, color.set(palette[(k * 7 + t * 3) % palette.length]));
        return back + len;
      }, 0);
    });
    for (const [kind, mesh] of Object.entries(freight)) { mesh.count = counts[kind]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    for (const { fleet, way, side, rotation } of gondolas) {
      gondolaPositions(way, time).forEach(({ u, side: k }, i) => {
        const p = way.at(u);
        place.compose(spot.set(p.x + side[0] * k, p.y, p.z + side[1] * k), rotation, unit);
        fleet.setMatrixAt(i, place);
      });
      fleet.instanceMatrix.needsUpdate = true;
    }
  }
  update(0);
  return { group, lamps, cabins: cabins.map(c => c.cabin), gondolas: gondolas.map(g => g.fleet), trains: cars, update };
}
