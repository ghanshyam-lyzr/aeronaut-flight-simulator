// Exterior paint only. Factory is intentionally not a color triplet: each model keeps its own materials.
export const PAINT_ROLES = Object.freeze(['body', 'accent', 'stripe']);
export const AIRCRAFT_THEME_PRESETS = Object.freeze([
  Object.freeze({ id: 'factory', label: 'Factory', colors: null }),
  Object.freeze({ id: 'alpine-rescue', label: 'Alpine rescue', colors: Object.freeze({ body: '#eeeae0', accent: '#d5442e', stripe: '#f4c65b' }) }),
  Object.freeze({ id: 'glacier', label: 'Glacier', colors: Object.freeze({ body: '#e4edef', accent: '#245963', stripe: '#86c5cb' }) }),
  Object.freeze({ id: 'midnight', label: 'Midnight', colors: Object.freeze({ body: '#26343f', accent: '#111d27', stripe: '#c49a60' }) }),
]);

// Paint schemes a pilot can pick over any finish (src/livery-schemes.js paints them); 'plain' is no scheme at all.
// A theme without `scheme` wears the type's factory scheme.
export const LIVERY_SCHEME_CHOICES = Object.freeze([
  Object.freeze({ id: 'sweep', label: 'Airline sweep', note: 'Belly colour rising into the tail' }),
  Object.freeze({ id: 'band', label: 'Window band', note: 'A broad band along the cabin' }),
  Object.freeze({ id: 'executive', label: 'Executive', note: 'Dark lower fuselage, pinstripe' }),
  Object.freeze({ id: 'sport', label: 'Speed stripes', note: 'Twin stripes, coloured tips' }),
  Object.freeze({ id: 'workhorse', label: 'High-vis', note: 'Bold belly and tail' }),
  Object.freeze({ id: 'plain', label: 'Plain', note: 'Body colour only' }),
]);
// How worn the paint looks: panel-to-panel shading, belly grime and tail soot. A theme without `wear` is 'used'.
export const LIVERY_WEAR_CHOICES = Object.freeze([
  Object.freeze({ id: 'new', label: 'Factory fresh' }),
  Object.freeze({ id: 'used', label: 'In service' }),
  Object.freeze({ id: 'weathered', label: 'Weathered' }),
]);
const withScheme = (theme, value) => {
  const scheme = isObject(value) ? value.scheme : undefined, wear = isObject(value) ? value.wear : undefined;
  const out = LIVERY_SCHEME_CHOICES.some(c => c.id === scheme) ? { ...theme, scheme } : theme;
  return LIVERY_WEAR_CHOICES.some(c => c.id === wear) && wear !== 'used' ? { ...out, wear } : out;
};

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const factoryAircraftTheme = () => ({ preset: 'factory', colors: null });

/** Accept CSS #RGB / #RRGGBB only; canonical values always use six lowercase digits. */
export function normalizePaintHex(value) {
  if (typeof value !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim())) return null;
  const hex = value.trim().slice(1).toLowerCase();
  return `#${hex.length === 3 ? [...hex].map(c => c + c).join('') : hex}`;
}

/** Invalid/partial custom input restores Factory; presets always use their authoritative palette. A valid `scheme` is kept. */
export function normalizeAircraftTheme(value) {
  const preset = typeof value === 'string' ? value : isObject(value) ? value.preset : null;
  const known = AIRCRAFT_THEME_PRESETS.find(p => p.id === preset);
  if (known) return withScheme({ preset: known.id, colors: known.colors ? { ...known.colors } : null }, value);
  if (preset !== 'custom' || !isObject(value.colors)) return factoryAircraftTheme();
  const colors = Object.fromEntries(PAINT_ROLES.map(role => [role, normalizePaintHex(value.colors[role])]));
  return PAINT_ROLES.every(role => colors[role]) ? withScheme({ preset: 'custom', colors }, value) : factoryAircraftTheme();
}
