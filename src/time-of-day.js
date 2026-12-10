import * as THREE from 'three';

/**
 * Day and night. The sun follows the hour across an Alpine autumn day (46° N, the sun 5° south of the equator: up at
 * about 06:50, down at about 18:10), and a full moon rises opposite it. From the sun's height come the phases the
 * world is lit by: full daylight, the warm low sun, the twilight after sunset and the moonlit night.
 *
 * The world's compass: the sun's azimuth is turned so that it stands where the clear-sky preset always had it at
 * 14:32, so the valleys, the runways and the views keep their familiar afternoon light.
 */

export const SOLAR = Object.freeze({ latitude: 46, declination: -5, noon: 12.5 });
/** The hour each weather preset shows when the pilot has not picked one. */
export const PRESET_HOURS = Object.freeze({ clear: 14 + 32 / 60, golden: 17 + 10 / 60, overcast: 11 + 20 / 60 });
/** The time-of-day slider: hours, in quarter-hour steps. */
export const HOURS = Object.freeze({ min: 0, max: 24, step: .25 });

const rad = THREE.MathUtils.degToRad, deg = THREE.MathUtils.radToDeg;

/** The sun's elevation and azimuth (degrees; azimuth from north, clockwise) at `hours`. */
export function solarAngles(hours, { latitude, declination, noon } = SOLAR) {
  const h = rad((hours - noon) * 15), lat = rad(latitude), dec = rad(declination);
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h);
  const el = Math.asin(Math.max(-1, Math.min(1, sinEl)));
  // Azimuth from north, clockwise: east in the morning, south at noon, west in the evening.
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) + Math.PI;
  return { elevation: deg(el), azimuth: (deg(az) + 360) % 360 };
}

// The clear preset's old sun, (-.62, .57, -.78): the world turns so that 14:32's sun keeps its bearing.
const COMPASS = Math.atan2(-.62, -.78) - rad(solarAngles(PRESET_HOURS.clear).azimuth);

/** The unit vector towards a body at `elevation` and `azimuth` (degrees), in world axes. */
export function skyDirection(elevation, azimuth, target = new THREE.Vector3()) {
  const el = rad(elevation), a = rad(azimuth) + COMPASS;
  return target.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Everything the world needs of the hour: where the sun and the moon are, and how much of each phase there is.
 * `sunUp` 0–1 is the direct sunlight, `day` 0–1 the sky's light (it lingers through twilight), `night` 0–1 the dark
 * (stars, moonlight), `low` 0–1 how low and warm the sun is, `glow` 0–1 the alpenglow on high snow near sunset.
 */
export function timeOfDay(hours) {
  const h = ((hours % 24) + 24) % 24;
  const sun = solarAngles(h), moon = solarAngles(h + 12);
  const el = sun.elevation;
  return {
    hours: h,
    sun: skyDirection(sun.elevation, sun.azimuth), sunElevation: el,
    moon: skyDirection(moon.elevation, moon.azimuth), moonElevation: moon.elevation,
    sunUp: smooth(-1, 7, el),
    day: smooth(-11, 5, el),
    night: 1 - smooth(-13, -3, el),
    low: 1 - smooth(3, 24, el),
    glow: smooth(-5, 0, el) * (1 - smooth(7, 17, el)),
  };
}

/** The hour as the panels show it: "06:45". */
export function clockText(hours) {
  const minutes = Math.round((((hours % 24) + 24) % 24) * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
