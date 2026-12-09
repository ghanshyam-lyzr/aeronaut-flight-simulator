// The autopilot's glareshield panel: a mode annunciator line and an FCU-style strip of selectors (AP master, HDG,
// NAV, ALT, V/S, A/T SPD). It only reads and writes the Autopilot (src/autopilot.js); main.js feeds it the flight.
import './autopilot-panel.css';
import { FEET, KNOT, FPM, autopilotAvailable, approachGeometry, LOC_FULL_SCALE, GS_FULL_SCALE } from './autopilot.js';

const DEG = Math.PI / 180;
const wrapDeg = d => ((Math.round(d) % 360) + 360) % 360;
const pad3 = d => String(wrapDeg(d)).padStart(3, '0');

const EVENTS = {
  engaged: 'Autopilot on · holding heading and altitude',
  off: 'Autopilot off',
  override: 'Autopilot disconnected · you have control',
  throttle: 'Autothrottle off · you have the throttle',
  stall: 'Autopilot disconnected · stall',
  captured: 'Altitude captured',
  approach: 'Approach armed · tracking the localizer, glide slope armed',
  glideslope: 'Glide slope captured',
  minimums: 'Minimums · autopilot off, you have control',
  unavailable: 'Autopilot unavailable',
};

/**
 * Builds the panel. `flight()` returns the FlightController; `destination()` the selected airport point
 * ({ x, z, name }) or null; `toast(text)` shows a message. Returns { element, update(), toggle() }.
 */
export function createAutopilotPanel({ autopilot, flight, destination, runway = () => null, toast = () => {} }) {
  const root = document.createElement('section');
  root.className = 'ap-panel';
  root.setAttribute('aria-label', 'Autopilot');
  root.innerHTML = `
    <div class="ap-fma" aria-live="polite"><span data-fma="ap">AP</span><span data-fma="lat">HDG</span><span data-fma="vert">ALT</span><span data-fma="armed"></span><span data-fma="at"></span></div>
    <div class="ap-strip">
      <button class="ap-master" data-ap="master" title="Autopilot on/off (Z)"><span class="ap-led"></span>AP</button>
      <div class="ap-cell" data-cell="hdg"><button class="ap-mode" data-ap="hdg" title="Heading select">HDG</button>
        <button class="ap-step" data-ap="hdg-" aria-label="Heading left 10°">‹</button><span class="ap-value" data-value="hdg">000</span><span class="ap-unit">°</span><button class="ap-step" data-ap="hdg+" aria-label="Heading right 10°">›</button></div>
      <div class="ap-cell" data-cell="nav"><button class="ap-mode" data-ap="nav" title="Fly direct to the selected airport">NAV</button><span class="ap-dest" data-value="dest">—</span></div>
      <div class="ap-cell" data-cell="apr"><button class="ap-mode" data-ap="apr" title="Approach: fly the selected runway's localizer and 3° glide slope down to 200 ft">APR</button><span class="ap-dest" data-value="rwy">—</span></div>
      <div class="ap-cell" data-cell="alt"><button class="ap-mode" data-ap="alt" title="Altitude hold">ALT</button>
        <button class="ap-step" data-ap="alt-" aria-label="Altitude down 500 ft">▾</button><span class="ap-value wide" data-value="alt">0</span><span class="ap-unit">ft</span><button class="ap-step" data-ap="alt+" aria-label="Altitude up 500 ft">▴</button></div>
      <div class="ap-cell" data-cell="vs"><button class="ap-mode" data-ap="vs" title="Vertical speed">V/S</button>
        <button class="ap-step" data-ap="vs-" aria-label="Vertical speed down 100 ft/min">▾</button><span class="ap-value wide" data-value="vs">0</span><span class="ap-unit">fpm</span><button class="ap-step" data-ap="vs+" aria-label="Vertical speed up 100 ft/min">▴</button></div>
      <div class="ap-cell" data-cell="spd"><button class="ap-mode" data-ap="at" title="Autothrottle: hold the selected speed">A/T</button>
        <button class="ap-step" data-ap="spd-" aria-label="Speed down 5 kt">▾</button><span class="ap-value" data-value="spd">0</span><span class="ap-unit">kt</span><button class="ap-step" data-ap="spd+" aria-label="Speed up 5 kt">▴</button></div>
    </div>`;
  // ILS deviation scales: localizer along the bottom, glide slope down the side, diamonds as on a PFD.
  const ils = document.createElement('div');
  ils.className = 'ap-ils';
  ils.setAttribute('aria-hidden', 'true');
  ils.innerHTML = `<div class="ap-ils-loc"><i></i><i></i><i></i><i></i><i></i><b data-ils="loc"></b><span>LOC</span></div>
    <div class="ap-ils-gs"><i></i><i></i><i></i><i></i><i></i><b data-ils="gs"></b><span>G/S</span></div>`;
  const q = sel => root.querySelector(sel), qi = sel => ils.querySelector(sel);
  const say = event => { if (event && EVENTS[event]) toast(EVENTS[event]); };
  let lastEvent = '';

  const actions = {
    master: () => { autopilot.toggle(flight()); },
    hdg: () => { autopilot.setLateral('HDG'); if (!autopilot.engaged) autopilot.engage(flight()); },
    nav: () => { if (!autopilot.setLateral('NAV')) toast('Select a destination airport for NAV'); else if (!autopilot.engaged) autopilot.engage(flight()), autopilot.setLateral('NAV'); },
    alt: () => { autopilot.setVertical('ALT'); if (!autopilot.engaged) autopilot.engage(flight()); },
    vs: () => { if (!autopilot.engaged) autopilot.engage(flight()); autopilot.setVertical('VS', flight()); },
    at: () => { autopilot.toggleAutothrottle(flight()); toast(autopilot.autothrottle ? 'Autothrottle on' : 'Autothrottle off'); },
    apr: () => { if (!autopilot.setApproach(flight())) toast('Select a runway for the approach'); },
  };
  const step = (key, big) => {
    const t = autopilot.targets;
    if (key === 'hdg-' || key === 'hdg+') { t.heading = (Math.round(t.heading / DEG / (big ? 1 : 10)) * (big ? 1 : 10) + (key === 'hdg+' ? 1 : -1) * (big ? 1 : 10)) * DEG; if (autopilot.lateral === 'NAV') autopilot.setLateral('HDG'); }
    if (key === 'alt-' || key === 'alt+') t.altitude = Math.max(0, (Math.round(t.altitude / FEET / 100) * 100 + (key === 'alt+' ? 1 : -1) * (big ? 100 : 500)) * FEET);
    if (key === 'vs-' || key === 'vs+') { t.verticalSpeed = (Math.round(t.verticalSpeed / FPM / 100) * 100 + (key === 'vs+' ? 100 : -100)) * FPM; if (autopilot.vertical !== 'VS') autopilot.setVertical('VS'); }
    if (key === 'spd-' || key === 'spd+') t.speed = Math.max(0, (Math.round(t.speed / KNOT) + (key === 'spd+' ? 1 : -1) * (big ? 1 : 5)) * KNOT);
  };
  root.addEventListener('click', e => {
    const button = e.target.closest('button[data-ap]');
    if (!button) return;
    const key = button.dataset.ap;
    if (actions[key]) actions[key](); else step(key, e.shiftKey);
    button.blur();
    update();
  });

  function update() {
    const f = flight(), s = f.state, available = autopilotAvailable(f.type);
    // The needles live beside the panel in the HUD, outside its transformed box, centred on the view.
    if (!ils.isConnected && root.parentElement) root.parentElement.append(ils);
    root.hidden = !available;
    if (!available) { ils.hidden = true; return; }
    autopilot.setDestination(destination());
    autopilot.setRunway(runway());
    if (autopilot.lastEvent !== lastEvent) { lastEvent = autopilot.lastEvent; say(lastEvent); }
    const a = autopilot, t = a.targets;
    // Disengaged, the selectors preview the current values so engaging changes nothing.
    const heading = a.engaged ? (a.lateral === 'NAV' ? a.steering(s) : t.heading) : s.heading;
    q('[data-value="hdg"]').textContent = pad3(heading / DEG);
    q('[data-value="alt"]').textContent = Math.round((a.engaged ? t.altitude : s.position.y) / FEET / 100 * 100).toLocaleString('en-US');
    const vs = Math.round((a.engaged && a.vertical === 'VS' ? t.verticalSpeed : s.verticalSpeed) / FPM / 100) * 100;
    q('[data-value="vs"]').textContent = `${vs > 0 ? '+' : ''}${vs}`;
    q('[data-value="spd"]').textContent = Math.round((a.autothrottle ? t.speed : s.speed) / KNOT);
    q('[data-value="dest"]').textContent = a.destination?.name || '—';
    q('[data-value="rwy"]').textContent = a.runway?.name || '—';
    q('[data-cell="apr"]').classList.toggle('active', a.engaged && a.lateral === 'LOC');
    q('[data-cell="apr"]').classList.toggle('disabled', !a.runway);
    // The needles show while an approach is armed or flown, or whenever the selected runway is ahead within 20 km.
    const g = a.runway ? approachGeometry(s.position, a.runway, f.type.groundClearance ?? 2.8) : null;
    const showIls = !!g && g.along < 0 && g.distance < 20000 && Math.abs(g.localizer) < 0.6 && !s.grounded;
    ils.hidden = !showIls;
    if (showIls) {
      const loc = Math.max(-1, Math.min(1, g.localizer / LOC_FULL_SCALE)), gs = Math.max(-1, Math.min(1, g.glideslope / GS_FULL_SCALE));
      // Fly towards the needle: right of the centreline puts the localizer diamond left; above the path, the G/S diamond low.
      qi('[data-ils="loc"]').style.left = `${50 - loc * 50}%`;
      qi('[data-ils="gs"]').style.top = `${50 + gs * 50}%`;
      ils.classList.toggle('captured', a.engaged && a.lateral === 'LOC');
    }
    root.classList.toggle('engaged', a.engaged);
    q('[data-ap="master"]').classList.toggle('on', a.engaged);
    q('[data-cell="hdg"]').classList.toggle('active', a.engaged && a.lateral === 'HDG');
    q('[data-cell="nav"]').classList.toggle('active', a.engaged && a.lateral === 'NAV');
    q('[data-cell="nav"]').classList.toggle('disabled', !a.destination);
    q('[data-cell="alt"]').classList.toggle('active', a.engaged && a.vertical === 'ALT');
    q('[data-cell="alt"]').classList.toggle('armed', a.engaged && a.vertical === 'VS');
    q('[data-cell="vs"]').classList.toggle('active', a.engaged && a.vertical === 'VS');
    q('[data-cell="spd"]').classList.toggle('active', a.autothrottle);
    // Flight mode annunciator, as on an airliner's primary flight display.
    q('[data-fma="ap"]').textContent = a.engaged ? 'AP' : 'AP OFF';
    q('[data-fma="lat"]').textContent = a.engaged ? (a.lateral === 'LOC' ? 'LOC' : a.lateral === 'NAV' ? `NAV ${a.destination?.name ?? ''}`.trim() : `HDG ${pad3(t.heading / DEG)}`) : '';
    q('[data-fma="vert"]').textContent = a.engaged ? (a.vertical === 'GS' ? 'G/S' : a.vertical === 'VS' ? `V/S ${vs > 0 ? '+' : ''}${vs}` : `ALT ${Math.round(t.altitude / FEET).toLocaleString('en-US')}`) : '';
    q('[data-fma="armed"]').textContent = a.engaged ? [a.glideslopeArmed ? 'G/S' : '', a.vertical === 'VS' ? 'ALT' : ''].filter(Boolean).join(' ') : '';
    q('[data-fma="at"]').textContent = a.autothrottle ? `SPD ${Math.round(t.speed / KNOT)}` : '';
  }

  return { element: root, update, toggle: () => { actions.master(); update(); } };
}
