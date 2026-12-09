// Birds: buzzards circling on thermals over the slopes, gulls wheeling over the
// lakes and the sea, and flocks of starlings swirling low over the farmland.
// Flocks are found a terrain tile at a time (the same flocks every visit) and
// every bird's place follows from the time alone. Pure data: world.js draws them.
import { groundHeight, hash } from './terrain.js';
import { WORLD, WATER_LEVEL } from './regions.js';

export const BIRDS = Object.freeze({
  tries: 120,             // candidate flocks per tile
  kinds: {
    // Wingspans are drawn about 1.7 times life size, so a bird reads at the distances it is seen from.
    // birds [least, plus up to], wingspan m, circle radius [least, plus], height above ground [least, plus], speed m/s, flap [rate rad/s, amplitude]
    buzzard: { birds: [1, 3], span: 3.4, radius: [60, 90], height: [120, 280], speed: 9, flap: [5, .08] },
    gull: { birds: [5, 9], span: 2.2, radius: [35, 70], height: [12, 45], speed: 11, flap: [9, .3] },
    starling: { birds: [18, 22], span: .8, radius: [25, 35], height: [25, 60], speed: 13, flap: [22, .45] },
  },
});

const slopeAt = (x, z, h) => Math.hypot(groundHeight(x + 30, z) - h, groundHeight(x, z + 30) - h) / 30;

/** The flocks over terrain tile (i, j): { kind, x, z, y, radius, birds: [{ phase, radius, lift, speed }] } each. */
export function tileFlocks(i, j) {
  const flocks = [], x0 = WORLD.minX + i * WORLD.tileSize, z0 = WORLD.minZ + j * WORLD.tileSize;
  for (let n = 0; n < BIRDS.tries; n++) {
    const r = q => hash(i * 4049 + n * 31 + q, j * 3571 + n * 17 + q * 7);
    const x = x0 + r(1) * WORLD.tileSize, z = z0 + r(2) * WORLD.tileSize, h = groundHeight(x, z);
    // What the ground below calls for: gulls over water, buzzards over slopes and high ground, starlings over the low flats.
    let kind;
    if (h < WATER_LEVEL) kind = r(3) < .35 ? 'gull' : null;
    else if (h > 2200) kind = null;
    else {
      const slope = slopeAt(x, z, h);
      kind = slope > .25 || h > 900 ? (r(3) < .3 ? 'buzzard' : null) : h < 700 ? (r(3) < .25 ? 'starling' : r(3) < .33 ? 'buzzard' : null) : null;
    }
    if (!kind) continue;
    const k = BIRDS.kinds[kind], radius = k.radius[0] + r(4) * k.radius[1], count = k.birds[0] + Math.floor(r(5) * (k.birds[1] + 1));
    const birds = [];
    for (let b = 0; b < count; b++) {
      const q = c => hash(i * 977 + n * 131 + b * 7 + c, j * 613 + c * 11);
      birds.push({ phase: q(1) * Math.PI * 2, radius: radius * (.55 + q(2) * .45), lift: (q(3) - .5) * (kind === 'starling' ? 14 : 10), speed: k.speed * (.85 + q(4) * .3), flap: q(5) * Math.PI * 2 });
    }
    // Flying height is above the highest ground under the whole circle, with room for the starlings' sway.
    let top = Math.max(h, WATER_LEVEL);
    const reach = radius * (kind === 'starling' ? 1.9 : 1.1) + 20;
    for (const ring of [reach, reach * .55]) for (let q = 0; q < 12; q++) top = Math.max(top, groundHeight(x + Math.cos(q * Math.PI / 6) * ring, z + Math.sin(q * Math.PI / 6) * ring));
    flocks.push({ kind, x, z, y: top + k.height[0] + r(6) * k.height[1], radius, turn: r(7) < .5 ? 1 : -1, birds });
  }
  return flocks;
}

/**
 * A bird of a flock at `time` seconds: { x, y, z, heading, bank } (heading:
 * radians from +x towards +z; bank: radians, into the turn).
 */
export function birdPose(flock, bird, time) {
  const w = bird.speed / bird.radius * flock.turn, a = bird.phase + w * time;
  let x = flock.x + Math.cos(a) * bird.radius, z = flock.z + Math.sin(a) * bird.radius, y = flock.y + bird.lift + Math.sin(time * .4 + bird.phase) * 4;
  if (flock.kind === 'starling') {
    // A murmuration: each bird's circle breathes and the whole flock sways.
    const sway = Math.sin(time * .31 + flock.radius) * flock.radius * .6;
    x += Math.cos(time * .9 + bird.phase * 3) * 6 + sway; z += Math.sin(time * .7 + bird.phase * 2) * 6; y += Math.sin(time * 1.3 + bird.phase) * 5;
  }
  const heading = a + Math.PI / 2 * flock.turn;
  return { x, y, z, heading, bank: Math.atan(bird.speed ** 2 / (bird.radius * 9.81)) * flock.turn };
}
