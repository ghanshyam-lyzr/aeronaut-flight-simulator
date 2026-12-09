// Wind farms: rows of tall white turbines on open, even high ground, their
// rotors turning into the prevailing westerly. Sites are found from the terrain
// alone and kept well clear of airfields, their approaches, villages and named
// landmarks. Pure data: world.js draws and turns them.
import { groundHeight, hash } from './terrain.js';
import { WORLD, WATER_LEVEL, VILLAGES, LANDMARKS, AIRPORT_SITES, regionAt } from './regions.js';
import { AIRPORTS } from './airports.js';

export const WIND = Object.freeze({
  farms: 8,
  perRegion: 2,           // so the farms spread across the regions
  attempts: 4000,
  hub: 86,                // metres from the ground to the rotor's hub
  blade: 44,              // blade length
  spacing: 340,           // metres between turbines in a row
  turbines: [5, 7],       // a row's length: least, plus up to
  height: [380, 1500],    // the ground a farm stands on
  relief: 110,            // most rise or fall within a farm's reach
  clear: { airport: 7000, site: 5000, village: 1800, landmark: 2500, farm: 11000 },
  facing: Math.PI * .93,  // rotors face west-north-west, into the prevailing wind (radians from +x towards +z)
});

const far = (x, z, points, reach) => points.every(([px, pz]) => Math.hypot(x - px, z - pz) > reach);

/** The wind farms: { x, z, region, turbines: [{ x, z, ground, phase, speed }] } each, the same on every call. */
export function windFarms() {
  const farms = [];
  const airports = AIRPORTS.map(a => [a.x, a.z]), sites = AIRPORT_SITES.map(s => [s.x, s.z]);
  const villages = VILLAGES.map(([x, z]) => [x, z]), landmarks = LANDMARKS.map(l => [l.x, l.z]);
  for (let n = 0; n < WIND.attempts && farms.length < WIND.farms; n++) {
    const r = k => hash(n * 17 + k, 6151 + k * 29);
    const x = WORLD.minX + 6000 + r(1) * (WORLD.size - 12000), z = WORLD.minZ + 6000 + r(2) * (WORLD.size - 12000);
    const { clear } = WIND;
    if (!far(x, z, airports, clear.airport) || !far(x, z, sites, clear.site) || !far(x, z, villages, clear.village)
      || !far(x, z, landmarks, clear.landmark) || !far(x, z, farms.map(f => [f.x, f.z]), clear.farm)) continue;
    const region = regionAt(x, z)?.id;
    if (farms.filter(f => f.region === region).length >= WIND.perRegion) continue;
    const h = groundHeight(x, z);
    if (h < WIND.height[0] || h > WIND.height[1]) continue;
    const count = WIND.turbines[0] + Math.floor(r(3) * (WIND.turbines[1] + 1)), angle = r(4) * Math.PI;
    const turbines = [];
    for (let k = 0; k < count; k++) {
      // A gently bowed row, so it reads as laid out on the land rather than ruled.
      const along = (k - (count - 1) / 2) * WIND.spacing, bow = Math.sin(k / Math.max(1, count - 1) * Math.PI) * (r(5) - .5) * 260;
      const tx = x + Math.cos(angle) * along - Math.sin(angle) * bow, tz = z + Math.sin(angle) * along + Math.cos(angle) * bow, ground = groundHeight(tx, tz);
      if (ground < WATER_LEVEL + 20 || Math.abs(ground - h) > WIND.relief) { turbines.length = 0; break; }
      turbines.push({ x: tx, z: tz, ground, phase: r(10 + k) * Math.PI * 2, speed: 1.35 + r(30 + k) * .35 });
    }
    if (turbines.length) farms.push({ x, z, region, turbines });
  }
  return farms;
}

/** A rotor's angle at `time` seconds, radians. */
export const rotorAngle = (turbine, time) => turbine.phase + turbine.speed * time;
