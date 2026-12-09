// Replay cameras (src/replay-mode.js): chase behind the aircraft, a flyby that waits beside the track ahead and
// watches it pass, a tower at the nearest airport that zooms with distance, and a free orbit. Pure: positions in
// metres (+x east, +z south), headings in radians clockwise from north, field of view in degrees.

export const REPLAY_CAMERAS = Object.freeze([
  Object.freeze({ id: 'chase', label: 'Chase', key: '1' }), Object.freeze({ id: 'flyby', label: 'Flyby', key: '2' }),
  Object.freeze({ id: 'tower', label: 'Tower', key: '3' }), Object.freeze({ id: 'orbit', label: 'Orbit', key: '4' }),
]);
export const REPLAY_SPEEDS = Object.freeze([.25, .5, 1, 2, 4]);

const forward = h => ({ x: Math.sin(h), z: -Math.cos(h) }), right = h => ({ x: Math.cos(h), z: Math.sin(h) });

/** Behind and a little above, along the heading: { position, target, fov }. */
export function chasePose(p, heading, r) {
  const f = forward(heading);
  return { position: { x: p.x - f.x * r * 2.8, y: p.y + r * .7, z: p.z - f.z * r * 2.8 }, target: { x: p.x, y: p.y, z: p.z }, fov: 55 };
}

/** Where a flyby camera waits: beside the track `ahead` (a sample a few seconds on), off to `side` (±1), a little up. */
export function flybyAnchor(ahead, r, side = 1) {
  const s = right(ahead.heading);
  return { x: ahead.position.x + s.x * side * r * 2.5, y: ahead.position.y + r * .5, z: ahead.position.z + s.z * side * r * 2.5 };
}

/** True once the aircraft at `p` heading `heading` has gone well past the flyby camera (or drifted far from it). */
export function flybyPassed(anchor, p, heading, r) {
  const f = forward(heading), dx = p.x - anchor.x, dz = p.z - anchor.z;
  return dx * f.x + dz * f.z > r * 7 || Math.hypot(dx, p.y - anchor.y, dz) > r * 45;
}

/**
 * The tower camera for an aircraft at `p`: the nearest airport's tower, 260 m beside the runway's middle, 28 m above
 * the field. `airports` are { x, z, elevation, heading }.
 */
export function towerSpot(airports, p) {
  let best = null, d2 = Infinity;
  for (const a of airports) { const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < d2) { d2 = d; best = a; } }
  if (!best) return null;
  const s = right(best.heading ?? 0);
  return { x: best.x + s.x * 260, y: (best.elevation ?? 0) + 28, z: best.z + s.z * 260, airport: best };
}

/** A spotter's zoom: the aircraft (radius `r`) about `share` of the frame at any distance, between 2° and 55°. */
export function towerFov(distance, r, share = .25) {
  return Math.min(55, Math.max(2, 2 * Math.atan(r / (share * 4) * 2 / Math.max(1, distance)) * 180 / Math.PI));
}

/** Minutes and seconds for the timeline: "2:05". */
export const clockText = seconds => { const s = Math.max(0, Math.floor(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
