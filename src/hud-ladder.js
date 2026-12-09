// The glass HUD's pitch ladder (lines of constant pitch every 5°, about the view's centre, rolled with the bank) and
// the HUD modes H cycles through. Pure; src/glass-hud.js draws the result.

/** What H shows with the glass HUD: everything, the instruments alone, or nothing (for screenshots). */
export const HUD_MODES = Object.freeze(['full', 'minimal', 'clean']);
export const HUD_MODE_LABELS = Object.freeze({ full: 'Full HUD', minimal: 'Minimal HUD', clean: 'Clean view' });
/** The mode after `mode` in the H cycle. */
export const nextHudMode = mode => HUD_MODES[(HUD_MODES.indexOf(mode) + 1) % HUD_MODES.length];

/** Pitch lines drawn, in degrees: the horizon and every 5° to ±30°. */
export const LADDER_PITCHES = Object.freeze(Array.from({ length: 13 }, (_, i) => -30 + i * 5));

/**
 * An aircraft-referenced ladder about the view's centre (the nose): each pitch line within `span` degrees of the
 * nose's `pitch`, `offset` pixels above the centre (negative: below) in the ladder's own frame, the whole frame
 * turned `angle` radians on screen against the bank (positive bank, right wing down, tips the horizon
 * anticlockwise). With `pixelsPerDegree` = view height / vertical field of view it lies on the real horizon from the
 * cockpit; in the chase camera it reads as an attitude indicator. Returns { lines: [{ pitch, offset }], angle }.
 */
export function attitudeLadder(pitch, bank, pixelsPerDegree, span = 12) {
  const nose = pitch * 180 / Math.PI, lines = [];
  for (const p of LADDER_PITCHES) if (Math.abs(p - nose) <= span) lines.push({ pitch: p, offset: (p - nose) * pixelsPerDegree });
  return { lines, angle: -bank };
}

/** Bank scale marks, degrees either side of wings-level: long at 0, 30 and 60. */
export const BANK_MARKS = Object.freeze([0, 10, 20, 30, 45, 60]);
