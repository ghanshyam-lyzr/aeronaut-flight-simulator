// The variometer: a pill under the autopilot strip that shows the air the aircraft is in — the climb or sink of the
// air mass (thermal, ridge, wave, rotor, sink, shear) on a ±5 m/s bar, and how rough it is. It reads src/atmosphere.js.
import './air-panel.css';
import { turbulenceLabel } from './atmosphere.js';

const NAMES = { still: 'Still air', thermal: 'Thermal', sink: 'Sink', ridge: 'Ridge lift', wave: 'Mountain wave', rotor: 'Rotor', shear: 'Wind shear', microburst: 'Microburst' };
const RANGE = 5;

export function createAirPanel({ atmosphere }) {
  const root = document.createElement('section');
  root.className = 'air-panel';
  root.setAttribute('aria-label', 'Variometer: the air you are flying through');
  root.innerHTML = `<span class="air-kind" data-air="kind">Still air</span>
    <div class="air-bar"><i data-air="fill"></i><b></b></div>
    <span class="air-value" data-air="value">0.0</span><span class="air-turb" data-air="turb">Smooth</span>`;
  const q = sel => root.querySelector(`[data-air="${sel}"]`);
  let shown = 0;

  function update() {
    const air = atmosphere.last, on = atmosphere.enabled;
    root.hidden = !on;
    if (!on) return;
    // The needle is damped like a real variometer's.
    shown += ((air.lift ?? 0) - shown) * 0.25;
    const v = Math.max(-RANGE, Math.min(RANGE, shown)), fill = q('fill');
    fill.style.left = `${50 + Math.min(0, v) / RANGE * 50}%`;
    fill.style.width = `${Math.abs(v) / RANGE * 50}%`;
    fill.className = v >= 0 ? 'up' : 'down';
    q('value').textContent = `${shown >= 0 ? '+' : '−'}${Math.abs(shown).toFixed(1)} m/s`;
    q('kind').textContent = atmosphere.windshear ? 'WINDSHEAR' : NAMES[air.kind] ?? 'Still air';
    root.dataset.kind = atmosphere.windshear ? 'windshear' : air.kind;
    const label = turbulenceLabel(air.turbulence ?? 0);
    q('turb').textContent = label === 'Smooth' ? 'Smooth' : `${label} turbulence`;
    q('turb').dataset.level = label.toLowerCase();
  }

  return { element: root, update };
}
