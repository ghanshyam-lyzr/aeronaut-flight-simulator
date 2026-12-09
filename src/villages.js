// The villages' character, as pure data (no three.js) like regions.js: each
// village's square, with its fountain or memorial and its trees, beside the
// church; and the quays of Lake Azure's two lakeside villages, with their
// bollards, lamps and moored boats. village-scenery.js draws them; world.js
// keeps houses off the squares; the tests read the same numbers.
import { groundHeight, hash } from './terrain.js';
import { VILLAGES, WATER_LEVEL, LANDMARKS } from './regions.js';
import { CHURCHES } from './landmarks.js';
import { inCity } from './city.js';

// A square: a paved circle `radius` metres across the middle, `offset` metres
// from the church (or at the village's centre), on ground within `flat` metres.
export const SQUARE = Object.freeze({ radius: 24, offset: 50, flat: 3.5, trees: 6, lamps: 4 });

/** Ground within `flat` metres over a disc of `radius` at (x, z), dry: its mean height, or null. */
function level(x, z, radius, flat) {
  const heights = [groundHeight(x, z)];
  for (let a = 0; a < 8; a++) heights.push(groundHeight(x + Math.cos(a * Math.PI / 4) * radius, z + Math.sin(a * Math.PI / 4) * radius));
  const lo = Math.min(...heights), hi = Math.max(...heights);
  return lo < 28 || hi - lo > flat ? null : heights.reduce((s, h) => s + h, 0) / heights.length;
}

let squareList = null;
/**
 * Each village's square (none in the city): { village, x, z, y, radius, kind
 * ('fountain' or 'memorial'), church, trees: [[x, z]], lamps: [[x, z]] }, the
 * same on every call. Beside the church where there is one, on the first side
 * clockwise from its front with level ground; at the centre otherwise.
 */
export function villageSquares() {
  if (squareList) return squareList;
  squareList = [];
  VILLAGES.forEach(([cx, cz], v) => {
    if (inCity(cx, cz)) return;
    const church = CHURCHES.find(c => c.village === v) ?? null, k = q => hash(v * 53 + q, 911 + q * 17);
    // Beside the church at `offset`, then further out, then at the village's centre; level ground first, then merely gentle.
    const ring = (ox, oz, r, flat, radius) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = (church ? church.heading : k(1) * 6) + i * Math.PI / 4; return [ox + Math.sin(a) * r, oz - Math.cos(a) * r, flat, radius]; });
    const [ox, oz] = church ? [church.x, church.z] : [cx, cz], R = SQUARE.radius, F = SQUARE.flat;
    const tries = [...(church ? [] : [[cx, cz, F, R]]), ...ring(ox, oz, SQUARE.offset, F, R), ...ring(ox, oz, SQUARE.offset + 25, F, R), ...ring(ox, oz, SQUARE.offset, F * 2, R),
      ...ring(ox, oz, SQUARE.offset + 50, F * 2, R), [cx, cz, F * 2, R], ...ring(ox, oz, SQUARE.offset, F * 2, 16), ...ring(ox, oz, SQUARE.offset + 40, F * 2.5, 16), ...ring(cx, cz, 90, F * 2.5, 16), ...ring(cx, cz, 160, F * 2.5, 16), ...ring(cx, cz, 240, F * 2.5, 16)];
    for (const [x, z, flat, radius] of tries) {
      if (church && Math.hypot(x - church.x, z - church.z) < radius + 22) continue;
      const y = level(x, z, radius, flat);
      if (y === null) continue;
      const away = church ? Math.atan2(z - church.z, x - church.x) : k(1) * Math.PI * 2, trees = [], lamps = [];
      // Trees round the rim, none between the square and the church; lamps at the quarters.
      for (let i = 0; i < SQUARE.trees; i++) {
        const a = away + Math.PI + (i + .5 - SQUARE.trees / 2) * (Math.PI * 1.4 / SQUARE.trees), r = radius + 4;
        trees.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
      }
      for (let i = 0; i < SQUARE.lamps; i++) { const a = away + Math.PI / 4 + i * Math.PI / 2, r = radius - 3; lamps.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
      squareList.push({ village: v, x, z, y, radius, kind: k(2) < .6 ? 'fountain' : 'memorial', church, trees, lamps });
      break;
    }
  });
  return squareList;
}

/** True within `margin` metres of a square's paving: no house stands there. */
export function onSquare(x, z, margin = 6) {
  return villageSquares().some(s => Math.hypot(s.x - x, s.z - z) < s.radius + margin);
}

// A quay: a stone wall `length` metres along the shore, its deck `deck` metres
// up, paving `width` metres deep behind it, bollards every `bollard` metres,
// lamps every `lamp`, a tree row behind, and boats moored `out` metres off it.
export const QUAY = Object.freeze({ length: 200, width: 9, deck: WATER_LEVEL + 1.7, bollard: 12, lamp: 25, out: 9, boat: [16, 9], villages: Object.freeze([1, 2]) });

let quayList = null;
/**
 * The lakeside villages' quays: { village, x, z, dir: [dx, dz] (toward the
 * land), along: [ax, az], length, deck, bollards: [[x, z]], lamps: [[x, z]],
 * boats: [{ x, z, rot, look }], trees: [[x, z]] }, the same on every call.
 * The shore is found from the village's centre toward the highest ground
 * 200 m out; the quay runs across that line where the ground first rises
 * above the water.
 */
export function quays() {
  if (quayList) return quayList;
  quayList = [];
  for (const v of QUAY.villages) {
    const [cx, cz] = VILLAGES[v];
    let land = null;
    for (let a = 0; a < 72; a++) {
      const dx = Math.cos(a / 72 * Math.PI * 2), dz = Math.sin(a / 72 * Math.PI * 2), h = groundHeight(cx + dx * 200, cz + dz * 200);
      if (!land || h > land.h) land = { h, dx, dz };
    }
    const { dx, dz } = land;
    let s = 0;
    while (s < 600 && groundHeight(cx + dx * s, cz + dz * s) < WATER_LEVEL + 1.5) s += 2;
    if (s >= 600) continue;
    const x = cx + dx * s, z = cz + dz * s, ax = -dz, az = dx, k = q => hash(v * 97 + q, 313 + q * 7);
    // The deck stands a little proud of the ground along the back of the apron, so the paving is never buried.
    let deck = QUAY.deck;
    for (let t = -QUAY.length / 2; t <= QUAY.length / 2; t += 20) deck = Math.max(deck, groundHeight(x + ax * t + dx * QUAY.width, z + az * t + dz * QUAY.width) + .3);
    deck = Math.min(WATER_LEVEL + 5, deck);
    const bollards = [], lamps = [], boats = [], trees = [];
    for (let t = -QUAY.length / 2 + 6; t <= QUAY.length / 2 - 6; t += QUAY.bollard) bollards.push([x + ax * t - dx * .9, z + az * t - dz * .9]);
    for (let t = -QUAY.length / 2 + 12; t <= QUAY.length / 2 - 12; t += QUAY.lamp) lamps.push([x + ax * t + dx * (QUAY.width - 1.2), z + az * t + dz * (QUAY.width - 1.2)]);
    for (let t = -QUAY.length / 2 + 10, n = 0; t <= QUAY.length / 2 - 10; t += QUAY.boat[0] + k(10 + n) * QUAY.boat[1], n++) {
      if (k(40 + n) < .25) continue;
      // Moored off the wall at the first water deep enough to float: the shallows run further out in places.
      let out = QUAY.out;
      while (out < 40 && groundHeight(x + ax * t - dx * out, z + az * t - dz * out) > WATER_LEVEL - 1.2) out += 2;
      if (out >= 40) continue;
      boats.push({ x: x + ax * t - dx * out, z: z + az * t - dz * out, rot: Math.atan2(ax, az) + (k(70 + n) - .5) * .25, look: k(100 + n) });
    }
    for (let t = -QUAY.length / 2 + 8; t <= QUAY.length / 2 - 8; t += 16) { const tx = x + ax * t + dx * (QUAY.width + 4), tz = z + az * t + dz * (QUAY.width + 4); if (groundHeight(tx, tz) >= WATER_LEVEL + 1) trees.push([tx, tz]); }
    quayList.push({ village: v, x, z, dir: [dx, dz], along: [ax, az], length: QUAY.length, deck, bollards, lamps, boats, trees });
  }
  return quayList;
}

// Names for the villages no landmark names (an original fictional world).
const NAMES = Object.freeze(['Lanzac', 'Brisette', 'Azure-le-Haut', 'Serein-Plage', 'Haut-Verdance', 'Col-Vert', 'Beaurive', 'Rochenoire', 'Les Tables', 'Saules', 'Pré-Long',
  'Val-Blanc', 'Prés-Hauts', 'Calme-Amont', 'Les Prés', 'Aurin-Plage', 'Côte-Rousse', 'Lisse-Haut', 'Écueils', 'Sorre-Bas', 'Puy-Rouge', 'Cendre-Haut', 'Fontvieille', 'Montreval', 'Clairmont', 'Saint-Loup']);
/** A village's name: its landmark's, or one of the kit's. */
export function villageName(v) {
  const [x, z] = VILLAGES[v], landmark = LANDMARKS.find(l => ['village', 'town', 'island'].includes(l.type) && Math.hypot(l.x - x, l.z - z) < 300);
  return landmark ? landmark.name : NAMES[v % NAMES.length];
}

// What makes a village its own: a market hall by the square, a walled churchyard
// with yews and a lychgate, or (by the lake) a boathouse and a bathing jetty;
// every village with a square gets benches round its fountain and a bus shelter.
export const CHARACTER = Object.freeze({ hall: Object.freeze([18, 10]), yard: 22, yews: 6, benches: 4, jetty: 40, jettyOff: 60 });

let characterList = null;
/**
 * Each village's character (none in the city): { village, name, kind ('market',
 * 'churchyard', 'lakeside' or 'plain'), hall, yard, boathouse, jetty, benches,
 * shelter }, the same on every call.
 */
export function villageCharacter() {
  if (characterList) return characterList;
  characterList = [];
  const squares = villageSquares(), quayList = quays();
  VILLAGES.forEach(([cx, cz], v) => {
    if (inCity(cx, cz)) return;
    const k = q => hash(v * 131 + q, 2203 + q * 5), square = squares.find(s => s.village === v) ?? null, quay = quayList.find(q => q.village === v) ?? null;
    const church = CHURCHES.find(c => c.village === v) ?? null;
    const kind = quay ? 'lakeside' : k(1) < .42 ? 'market' : k(1) < .78 && church ? 'churchyard' : 'plain';
    const out = { village: v, name: villageName(v), kind, hall: null, yard: null, boathouse: null, jetty: null, benches: [], shelter: null };
    if (square) {
      const away = church ? Math.atan2(square.z - church.z, square.x - church.x) : k(2) * Math.PI * 2;
      // Benches face the fountain from four sides; the shelter stands at the rim, off to one side.
      for (let i = 0; i < CHARACTER.benches; i++) { const a = away + Math.PI / 4 + i * Math.PI / 2; out.benches.push({ x: square.x + Math.cos(a) * 7, z: square.z + Math.sin(a) * 7, rot: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }
      const sa = away + .95, sx = square.x + Math.cos(sa) * (square.radius + 4), sz = square.z + Math.sin(sa) * (square.radius + 4);
      if (groundHeight(sx, sz) >= 28) out.shelter = { x: sx, z: sz, rot: Math.atan2(-Math.cos(sa), -Math.sin(sa)), y: groundHeight(sx, sz) };
      if (kind === 'market') {
        const hx = square.x + Math.cos(away) * (square.radius + 14), hz = square.z + Math.sin(away) * (square.radius + 14), y = level(hx, hz, 11, 3);
        if (y !== null) out.hall = { x: hx, z: hz, y, rot: Math.atan2(-Math.cos(away), -Math.sin(away)), w: CHARACTER.hall[0], d: CHARACTER.hall[1] };
      }
    }
    if (kind === 'churchyard' && church) {
      // Yews along either side of the nave, the lychgate toward the square.
      const yews = [];
      for (let i = 0; i < CHARACTER.yews; i++) { const side = i % 2 ? 1 : -1, a = church.heading + side * Math.PI / 2 + (Math.floor(i / 2) - 1) * .55; yews.push([church.x + Math.sin(a) * 17, church.z - Math.cos(a) * 17]); }
      out.yard = { x: church.x, z: church.z, y: church.y, radius: CHARACTER.yard, gate: square ? Math.atan2(square.z - church.z, square.x - church.x) : church.heading, yews };
    }
    if (quay) {
      const [dx, dz] = quay.dir, [ax, az] = quay.along, end = quay.length / 2 + 9;
      out.boathouse = { x: quay.x + ax * end + dx * 7, z: quay.z + az * end + dz * 7, y: quay.deck, rot: Math.atan2(dx, dz), w: 8, d: 12 };
      // The bathing jetty: from the shore beyond the quay's other end, straight out over the water.
      const t = -quay.length / 2 - CHARACTER.jettyOff;
      let u = 40;
      while (u > -40 && groundHeight(quay.x + ax * t + dx * u, quay.z + az * t + dz * u) >= WATER_LEVEL + 1) u -= 2;
      if (u > -40) out.jetty = { x: quay.x + ax * t + dx * (u + 4), z: quay.z + az * t + dz * (u + 4), dir: [-dx, -dz], length: CHARACTER.jetty, deck: WATER_LEVEL + 1.1 };
    }
    characterList.push(out);
  });
  return characterList;
}
