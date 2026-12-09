// Photo mode's arithmetic (src/photo-mode.js draws and captures): the looks (exposure, contrast, saturation, warmth,
// vignette, focus blur) and their one-click presets, the lens in millimetres, the camera's orbit around the aircraft,
// and the frames a photo is cropped to. Pure, so the preview and the saved PNG read the same numbers.

/** The neutral look; every slider's range and step. Exposure multiplies the renderer's own tone-mapping exposure. */
export const LOOK_SLIDERS = Object.freeze([
  Object.freeze({ key: 'exposure', label: 'Exposure', min: -1.5, max: 1.5, step: .05, neutral: 0, unit: 'EV' }),
  Object.freeze({ key: 'contrast', label: 'Contrast', min: -50, max: 50, step: 1, neutral: 0, unit: '' }),
  Object.freeze({ key: 'saturation', label: 'Saturation', min: -100, max: 60, step: 1, neutral: 0, unit: '' }),
  Object.freeze({ key: 'warmth', label: 'Warmth', min: -50, max: 50, step: 1, neutral: 0, unit: '' }),
  Object.freeze({ key: 'vignette', label: 'Vignette', min: 0, max: 100, step: 1, neutral: 0, unit: '' }),
  Object.freeze({ key: 'blur', label: 'Focus blur', min: 0, max: 100, step: 1, neutral: 0, unit: '' }),
]);
export const NEUTRAL_LOOK = Object.freeze(Object.fromEntries(LOOK_SLIDERS.map(s => [s.key, s.neutral])));

/** One-click looks. */
export const LOOK_PRESETS = Object.freeze([
  Object.freeze({ id: 'natural', label: 'Natural', look: NEUTRAL_LOOK }),
  Object.freeze({ id: 'vivid', label: 'Vivid', look: Object.freeze({ ...NEUTRAL_LOOK, exposure: .1, contrast: 18, saturation: 35, vignette: 25 }) }),
  Object.freeze({ id: 'golden', label: 'Golden', look: Object.freeze({ ...NEUTRAL_LOOK, exposure: .15, contrast: 10, saturation: 12, warmth: 40, vignette: 35 }) }),
  Object.freeze({ id: 'cinema', label: 'Cinema', look: Object.freeze({ ...NEUTRAL_LOOK, exposure: -.15, contrast: 22, saturation: -18, warmth: -12, vignette: 55, blur: 35 }) }),
  Object.freeze({ id: 'noir', label: 'Noir', look: Object.freeze({ ...NEUTRAL_LOOK, contrast: 35, saturation: -100, vignette: 60 }) }),
  Object.freeze({ id: 'faded', label: 'Faded', look: Object.freeze({ ...NEUTRAL_LOOK, exposure: .2, contrast: -28, saturation: -30, warmth: 15, vignette: 15 }) }),
]);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** A look with every value in range (unknown keys dropped, missing ones neutral). */
export function normalizeLook(look = {}) {
  return Object.fromEntries(LOOK_SLIDERS.map(s => { const v = Number(look[s.key]); return [s.key, Number.isFinite(v) ? clamp(v, s.min, s.max) : s.neutral]; }));
}

/** The CSS / canvas filter for the colour part of a look (exposure is the renderer's; warmth and vignette are overlays). */
export function lookFilter(look) {
  const l = normalizeLook(look);
  return `contrast(${(1 + l.contrast / 100).toFixed(3)}) saturate(${(1 + l.saturation / 100).toFixed(3)})`;
}
/** Tone-mapping exposure for a base exposure and the look's EV. */
export const lookExposure = (base, look) => base * 2 ** normalizeLook(look).exposure;
/** Warmth as an overlay colour (soft-light) and its strength: amber when warm, blue when cool, none at 0. */
export function warmthOverlay(look) {
  const w = normalizeLook(look).warmth;
  return w === 0 ? null : { color: w > 0 ? 'rgb(255, 150, 40)' : 'rgb(60, 140, 255)', alpha: Math.abs(w) / 50 * .55 };
}
/** Vignette darkness at the corners, 0–0.85. */
export const vignetteStrength = look => normalizeLook(look).vignette / 100 * .85;
/** Focus blur radius in pixels for a view `height` tall (the sharp centre stays sharp). */
export const blurRadius = (look, height) => normalizeLook(look).blur / 100 * height / 90;

// ---- Lens and orbit -----------------------------------------------------------------------------------------------

/** Focal lengths offered (35 mm equivalent). */
export const LENS = Object.freeze({ min: 14, max: 200, neutral: 35 });
/** Vertical field of view (degrees) for a focal length on a 24 mm tall full frame. */
export const lensFov = mm => 2 * Math.atan(12 / clamp(mm, LENS.min, LENS.max)) * 180 / Math.PI;

/**
 * The photo camera: orbiting a point at `distance` metres, `yaw` radians round from behind the aircraft (heading),
 * `pitch` radians above the horizon. Returns the camera position as an offset from the point.
 */
export function orbitOffset(heading, yaw, pitch, distance) {
  const a = heading + Math.PI + yaw, p = clamp(pitch, -1.2, 1.45);
  return { x: Math.sin(a) * Math.cos(p) * distance, y: Math.sin(p) * distance, z: -Math.cos(a) * Math.cos(p) * distance };
}

// ---- Frames -------------------------------------------------------------------------------------------------------

/** Crops a photo can be framed to: width per unit height (null keeps the screen's own). */
export const FRAMES = Object.freeze([
  Object.freeze({ id: 'free', label: 'Screen', aspect: null }), Object.freeze({ id: 'wide', label: '16:9', aspect: 16 / 9 }),
  Object.freeze({ id: 'cinema', label: '2.39:1', aspect: 2.39 }), Object.freeze({ id: 'portrait', label: '4:5', aspect: .8 }),
  Object.freeze({ id: 'square', label: '1:1', aspect: 1 }),
]);
/** The largest centred rectangle of `aspect` inside w × h: { x, y, w, h } (the whole view for a free frame). */
export function frameRect(aspect, w, h) {
  if (!aspect) return { x: 0, y: 0, w, h };
  const fw = Math.min(w, h * aspect), fh = fw / aspect;
  return { x: (w - fw) / 2, y: (h - fh) / 2, w: fw, h: fh };
}
