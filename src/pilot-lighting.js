// Pilot-activated lighting at the small strips. A field with no lights of its own
// (airports.js `lit` false) keeps them switched off until an aircraft comes close:
// within PAL.range and below PAL.ceiling over the field, its runway edge lights, its
// green thresholds and red ends and the lamp over its windsock come on, and they go off
// again once it has left (a little further, PAL.release, so they never flicker on the
// boundary). As a pilot clicks the radio on the field's frequency to light a dark strip.
import { glowPoints } from './runway-glow.js';

/** Range (m), height over the field (m) and the extra range before they go off again. */
export const PAL = Object.freeze({ range: 5 * 1852, ceiling: 3000 * .3048, release: 1852 });

const strips = [];

/**
 * The lights for `airport` (a field without lights) in its group's frame (z = half the runway minus
 * `along`): a points draw, hidden until updatePilotLighting finds an aircraft near. `sock` is the
 * windsock's [x, z] in that frame.
 */
export function pilotLights(airport, material, sock) {
  const L = airport.runwayLength, W = airport.runwayWidth, half = L / 2, lights = [];
  for (let d = 0; d <= L + 1e-9; d += 60) for (const s of [-1, 1]) lights.push({ position: [s * (W / 2 + 2), .7, half - d], color: 'edge' });
  for (const end of [1, -1]) {
    const across = Math.max(3, Math.round(W / 6));
    for (let i = 0; i <= across; i++) {
      const x = -W / 2 + 1.5 + (W - 3) * i / across;
      lights.push({ position: [x, .7, end * (half + 2)], color: 'threshold', facing: [0, 0, end] });
      lights.push({ position: [x, .7, end * (half + 2)], color: 'end', facing: [0, 0, -end] });
    }
  }
  if (sock) lights.push({ position: [sock[0], 7.5, sock[1]], color: 'sock' });
  const points = glowPoints(lights, material);
  points.name = 'pilot-activated lighting'; points.visible = false;
  strips.push({ airport, points, on: false });
  return points;
}

/** Switches each strip's lights by where the aircraft is (world metres). */
export function updatePilotLighting(position) {
  for (const s of strips) {
    const a = s.airport, distance = Math.hypot(position.x - a.x, position.z - a.z), height = position.y - a.elevation;
    const reach = s.on ? PAL.range + PAL.release : PAL.range, ceiling = s.on ? PAL.ceiling + 150 : PAL.ceiling;
    s.on = distance < reach && height < ceiling;
    s.points.visible = s.on;
  }
}

/** The ids of the strips lit now. */
export const pilotLit = () => strips.filter(s => s.on).map(s => s.airport.id);
