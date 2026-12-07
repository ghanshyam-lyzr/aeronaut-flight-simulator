import { defaultSettings, bounded, VOLUME } from '../../../src/settings.js';

// This proposal has no storage or audio dependencies. Percentages are control
// settings, not gain, decibels, perceived loudness or guaranteed audibility.
export function defaults() {
  const current = defaultSettings();
  return { master: current.volume, continuous: 1, muted: current.muted };
}
export const percent = value => `${Math.round(value * 100)}%`;
export function change(state, key, value) {
  if (key === 'muted') return typeof value === 'boolean' ? { ...state, muted: value } : state;
  if (!['master', 'continuous'].includes(key)) return state;
  return { ...state, [key]: bounded(value, VOLUME, state[key]) };
}
export function scope(state) {
  if (state.muted) return { title: 'All sound off', note: 'Your levels are kept. Turn Flight sound on when you are ready.', continuous: 'Silent · Flight sound off', cues: 'Silent · Flight sound off' };
  if (state.master === 0) return { title: 'All sound silent', note: 'Master volume is at 0%. Raise it to hear any sound.', continuous: 'Silent · Master at 0%', cues: 'Silent · Master at 0%' };
  return {
    title: state.continuous === 0 ? 'Background sound off' : 'Sound on',
    note: 'Master volume affects every sound. Engine and wind adjusts sustained sound only.',
    continuous: state.continuous === 0 ? 'Silent · Engine and wind at 0%' : `${percent(state.continuous)} setting · Follows master`,
    cues: 'Follows master · Unchanged by Engine and wind',
  };
}
