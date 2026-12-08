// Proposal-only roll mapping. No simulator input or settings dependency.
export function bounded(value) {
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) || 0 : 0;
}

export function positionAt(clientX, { left, width }) {
  if (![clientX, left, width].every(Number.isFinite) || width <= 0) return 0;
  return bounded((clientX - left - width / 2) / (width * 0.3));
}

export function targetAt(value, mode = 'default') {
  const input = bounded(value);
  return mode === 'fine' ? input * Math.abs(input) : input;
}

export function percent(value) {
  const rounded = Math.round(bounded(value) * 100);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
}
