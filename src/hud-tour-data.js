// The flight-deck tour (src/hud-tour.js draws it): the steps that introduce the glass HUD on a first flight, and where
// each step's callout sits beside its spotlight. Pure, with storage passed in.
import { browserStorage } from './settings.js';

export const TOUR_KEY = 'aeronaut-hud-tour';
export const tourDone = (storage = browserStorage()) => { try { return storage?.getItem(TOUR_KEY) === 'done'; } catch { return true; } };
export const markTourDone = (storage = browserStorage()) => { if (!storage) return false; try { storage.setItem(TOUR_KEY, 'done'); return true; } catch { return false; } };

/**
 * The steps. `target` is a selector to spotlight ('centre' is the middle of the view, null a centred card), `side` the
 * preferred side for the callout. Text may depend on { heli, touch }.
 */
export const TOUR_STEPS = Object.freeze([
  { id: 'intro', target: null, title: 'Your flight deck', text: () => 'The instruments are glass over the world now. A 30-second look at what each one tells you, then the aircraft is yours.' },
  { id: 'speed', target: '.ghud-speed', side: 'right', title: 'Airspeed',
    text: ({ heli }) => heli ? 'Your speed through the air. Under it, GS is your speed over the ground: watch it settle to zero in a hover.'
      : 'Your speed through the air. Red and amber bands mark the stall and the red line for this aircraft; the green line is where your speed will be in six seconds.' },
  { id: 'altitude', target: '.ghud-alt', side: 'left', title: 'Altitude',
    text: () => 'Height above sea level. R under it is your height above the ground right below you, and the dot beside the tape is your climb or descent. Click the readout to set an altitude reminder.' },
  { id: 'attitude', target: 'centre', side: 'below', title: 'Attitude',
    text: ({ heli }) => `The chartreuse line is the horizon and the ladder marks every 5° of pitch; the arc above shows your bank.${heli ? ' Keep it level for a steady hover.' : ' Wings level and the nose a little above the horizon is straight and level.'}` },
  { id: 'heading', target: '.ghud-heading', side: 'above', title: 'Heading',
    text: () => 'The direction you are flying. Click it to choose a heading: the chartreuse caret marks it, and the autopilot can hold it for you (Z).' },
  { id: 'systems', target: '.ghud-bar', side: 'above', title: 'Systems',
    text: ({ heli, touch }) => heli ? `Collective, rotor speed and drift, G and wind, the clock, pause and photo.${touch ? '' : ' The buttons work with a click too.'}`
      : `Power, gear (G) with its three lights, flaps (F), trim, G-load, wind, the clock, pause and photo.${touch ? '' : ' Every one is a button too.'}` },
  { id: 'map', target: '.map-panel', side: 'left', title: 'Map',
    text: () => 'Where you are, the route to the selected airfield and its runway. M hides it; click it for the full chart.' },
  { id: 'keys', target: null, title: 'You have the aircraft',
    text: () => 'A few keys worth knowing, any time in flight:', keys: [['H', 'HUD: full, minimal or clean'], ['O', 'Photo mode'], ['L', 'Replay the last five minutes'], ['I', 'Primary flight display'], ['C', 'Camera'], ['P', 'Pause']] },
]);

/** The steps to show: those whose target is on screen (visible(selector) says so), in order. */
export const tourSteps = (visible = () => true) => TOUR_STEPS.filter(s => !s.target || s.target === 'centre' || visible(s.target));

/**
 * Where the callout card (w × h) goes beside a spotlight `rect` { x, y, w, h } in a view vw × vh: on its preferred side
 * when it fits, else the opposite side, else below or above, kept `margin` px inside the view. A missing rect centres it.
 * Returns { x, y, side } (side is where the card ended up relative to the spotlight).
 */
export function calloutPosition(rect, w, h, vw, vh, preferred = 'right', margin = 16, gap = 18) {
  const clampX = x => Math.max(margin, Math.min(vw - w - margin, x)), clampY = y => Math.max(margin, Math.min(vh - h - margin, y));
  if (!rect) return { x: clampX((vw - w) / 2), y: clampY((vh - h) / 2), side: 'centre' };
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const spots = {
    right: { x: rect.x + rect.w + gap, y: clampY(cy - h / 2), fits: rect.x + rect.w + gap + w <= vw - margin },
    left: { x: rect.x - gap - w, y: clampY(cy - h / 2), fits: rect.x - gap - w >= margin },
    below: { x: clampX(cx - w / 2), y: rect.y + rect.h + gap, fits: rect.y + rect.h + gap + h <= vh - margin },
    above: { x: clampX(cx - w / 2), y: rect.y - gap - h, fits: rect.y - gap - h >= margin },
  };
  const opposite = { right: 'left', left: 'right', below: 'above', above: 'below' };
  for (const side of [preferred, opposite[preferred], 'below', 'above', 'right', 'left']) if (spots[side].fits) return { x: spots[side].x, y: spots[side].y, side };
  return { x: clampX((vw - w) / 2), y: clampY((vh - h) / 2), side: 'centre' };
}

/** The attitude spotlight: a box round the view's centre, smaller on phones. */
export const centreRect = (vw, vh) => { const w = Math.min(420, vw * .6), h = Math.min(300, vh * .36); return { x: (vw - w) / 2, y: vh * .5 - h * .55, w, h }; };
