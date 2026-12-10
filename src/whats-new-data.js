// "What's new" for returning pilots (src/whats-new.js draws it): the big changes since they last looked, once per
// edition, each with a way to try it. Pure, with storage passed in.
import { browserStorage } from './settings.js';
import { WELCOME_KEY } from './welcome-data.js';

export const WHATS_NEW_KEY = 'aeronaut-whats-new';
/** The edition: bump it, and every returning pilot sees the screen once more. */
export const WHATS_NEW_EDITION = '2026-12-10';

/**
 * The tiles. `action` is what the button opens (main.js knows each), `keys` the keys that reach it in flight, `hue`
 * the tile's colour.
 */
export const WHATS_NEW = Object.freeze([
  { id: 'glass', title: 'A glass flight deck', text: 'Speed and altitude tapes, a pitch ladder and a systems bar over the world. H cycles full, minimal and clean.', action: 'tour', label: 'Fly with a tour', keys: ['H'], hue: 77 },
  { id: 'map', title: 'The world map', text: 'Fifteen airfields on a painted relief, a 3D preview of each, and air starts anywhere you click.', action: 'map', label: 'Open the map', keys: ['M'], hue: 199 },
  { id: 'showroom', title: 'The showroom', text: 'Thirty aircraft in a studio: walk round them, compare two at true scale, hear the engines.', action: 'showroom', label: 'Open the showroom', keys: ['S'], hue: 38 },
  { id: 'photo', title: 'Photo mode and replays', text: 'Freeze the moment, frame it with looks and lenses, or watch your last five minutes under cinematic cameras.', action: null, label: null, keys: ['O', 'L'], hue: 268 },
  { id: 'school', title: 'Flight school', text: 'Twelve graded lessons, from taxi and take-off to the radio and an instrument approach.', action: 'school', label: 'Start a lesson', keys: [], hue: 178 },
  { id: 'career', title: 'Career and ghost runs', text: 'A jobs board that pays, aircraft to buy, and your best run of every mission flying beside you.', action: 'missions', label: 'See the missions', keys: [], hue: 8 },
  { id: 'sky', title: 'A living sky', text: 'Volumetric clouds, day and night, thermals and ridge lift you can feel, and mountains casting shadows at dusk.', action: 'environment', label: 'Change the sky', keys: [], hue: 28 },
  { id: 'world', title: 'A busier world', text: 'Real airports with lit runways, towns with streets and squares, a ski resort, an archipelago and a lake district.', action: 'explore', label: 'Explore', keys: [], hue: 140 },
]);

/** Show it to a pilot who has been here before (the welcome is done) and has not seen this edition; never for URL flights. */
export function shouldShowWhatsNew(search = '', storage = browserStorage()) {
  const q = new URLSearchParams(search);
  if (q.has('start') || q.has('mission') || q.get('menu') === 'off') return false;
  if (q.has('whatsnew')) return true;
  try { return storage?.getItem(WELCOME_KEY) === 'done' && storage.getItem(WHATS_NEW_KEY) !== WHATS_NEW_EDITION; } catch { return false; }
}
export function markWhatsNewSeen(storage = browserStorage()) { if (!storage) return false; try { storage.setItem(WHATS_NEW_KEY, WHATS_NEW_EDITION); return true; } catch { return false; } }
