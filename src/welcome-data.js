// The first-run welcome (src/welcome.js draws it): whether to show it, the three ways in, and the stretch of world it
// shows behind them. Pure, with storage passed in.
import { browserStorage } from './settings.js';

export const WELCOME_KEY = 'aeronaut-welcome';

/** Show the welcome on a first visit, or when the URL asks (?welcome); never when a flight starts from the URL. */
export function shouldWelcome(search = '', storage = browserStorage()) {
  const q = new URLSearchParams(search);
  if (q.get('welcome') === 'off' || q.has('start') || q.has('mission') || q.get('menu') === 'off') return false;
  if (q.has('welcome')) return true;
  try { return storage?.getItem(WELCOME_KEY) !== 'done'; } catch { return false; }
}
export function markWelcomed(storage = browserStorage()) { if (!storage) return false; try { storage.setItem(WELCOME_KEY, 'done'); return true; } catch { return false; } }

/** The three ways in, in the order they are offered. */
export const WELCOME_PATHS = Object.freeze([
  Object.freeze({ id: 'learn', key: '1', title: 'Learn to fly', line: 'The flight school, lesson 1: taxi out and take off in the Mira T2, with an instructor at your side.', tag: '12 lessons · about 5 min each' }),
  Object.freeze({ id: 'fly', key: '2', title: 'Just fly', line: 'Pick an aircraft in the showroom, then where to take off on the world map.', tag: '30 aircraft · 15 airfields' }),
  Object.freeze({ id: 'explore', key: '3', title: 'Explore the world', line: 'Open the world map and start in the air anywhere: over a glacier, a lake, a town.', tag: '140 km of alpine country' }),
]);

/** A pilot name as the career keeps it: trimmed, at most 24 characters, or null when blank. */
export const pilotName = value => { const v = typeof value === 'string' ? value.trim().slice(0, 24) : ''; return v || null; };

/** The world behind the welcome: a block round Lake Azure and Alpine Field. */
export const WELCOME_VIEW = Object.freeze({ centre: Object.freeze({ x: 600, z: 1500 }), size: 21000, grid: 129, texture: 1024 });
