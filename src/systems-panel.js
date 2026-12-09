// The systems card: fuel and endurance, failure triggers, and on a failure a master caution with a live checklist
// whose items tick themselves as the pilot does them. It reads the flight and Systems (src/systems.js).
import './systems-panel.css';
import { burnRate, glideRange, engineCount } from './systems.js';
import { KNOT } from './autopilot.js';

const MESSAGES = {
  fuel: 'Engine failure · fuel exhausted',
  random: 'Engine failure',
  failure: 'Engine failure',
  'restart-started': 'Restart in progress',
  restarted: 'Engine restarted',
  'restart-failed': 'Restart failed · no fuel',
  'engine-1': 'Engine 1 failure', 'engine-2': 'Engine 2 failure', 'engine-3': 'Engine 3 failure', 'engine-4': 'Engine 4 failure',
  flaps: 'Flaps jammed · the lever no longer moves',
};

/**
 * `flight()` returns the FlightController, `airfields()` the airports in reach ({ ident, x, z }), `groundAt(x, z)` the
 * terrain height and `toast(text)` shows a message. Returns { element, update }.
 */
export function createSystemsPanel({ systems, flight, airfields = () => [], groundAt = () => 0, toast = () => {} }) {
  const root = document.createElement('section');
  root.className = 'sys-panel';
  root.setAttribute('aria-label', 'Aircraft systems');
  root.innerHTML = `
    <div class="sys-caution" data-sys="caution" hidden><span class="sys-caution-light"></span><strong data-sys="title">ENGINE FAILURE</strong></div>
    <div class="sys-fuel"><span class="sys-label">Fuel</span><div class="sys-bar"><i data-sys="bar"></i></div><span class="sys-value" data-sys="fuel">100%</span></div>
    <div class="sys-endurance" data-sys="endurance">—</div>
    <div class="sys-engines" data-sys="engines"></div>
    <div class="sys-fail" data-sys="triggers"><span class="sys-label">Failures</span>
      <span data-sys="engine-buttons"></span><button data-fail="engine" title="Fail the engine now">Engine</button><button data-fail="flaps" title="Jam the flaps">Flaps</button><button data-fail="random" title="A surprise failure within two minutes">Random</button></div>
    <ol class="sys-checklist" data-sys="checklist" hidden></ol>
    <div class="sys-actions" data-sys="actions" hidden><button data-act="restart">Restart engine</button><button data-act="repair">Clear failure</button></div>`;
  const q = sel => root.querySelector(`[data-sys="${sel}"]`);
  let seen = 0, engineKey = '', landed = null;

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const f = flight();
    if (b.dataset.fail === 'engine') systems.fail('engine', 'failure');
    if (b.dataset.failEngine) systems.configure(f.type).failEngine(Number(b.dataset.failEngine), 'failure');
    if (b.dataset.fail === 'flaps') { if (f.type.flight.rotorcraft || f.type.noFlaps) toast('This aircraft has no flaps'); else systems.fail('flaps', 'flaps'); }
    if (b.dataset.fail === 'random') { systems.armRandom(); toast('A failure will happen within two minutes · be ready'); }
    if (b.dataset.act === 'restart') systems.beginRestart();
    if (b.dataset.act === 'repair') { systems.repair(); toast('Failure cleared'); }
    b.blur();
    update();
  });

  function checklist(f) {
    const s = f.state, type = f.type, items = [];
    if (systems.failures.engine) {
      const best = (type.landing?.speed || type.flight.rotateSpeed * 1.1 || 30) * 1.3;
      const height = s.position.y - groundAt(s.position.x, s.position.z) - (type.groundClearance ?? 2.8);
      const range = glideRange(type, height);
      const reachable = airfields().filter(a => Math.hypot(a.x - s.position.x, a.z - s.position.z) < range);
      items.push([`Pitch for best glide · ${Math.round(best / KNOT)} kt`, Math.abs(s.speed - best) < 4 * KNOT]);
      items.push([reachable.length ? `Turn towards ${reachable[0].ident} · inside the green ring` : 'No field in gliding range · pick a flat field', reachable.length > 0]);
      items.push(['Throttle idle · fuel and ignition checked', s.throttle < 0.05]);
      items.push([systems.restart ? 'Restart in progress…' : 'Attempt a restart', !!systems.restart]);
      items.push(['Gear down and flaps for landing when it is made', s.gearDown && (type.noFlaps || s.flaps > 0)]);
    }
    if (systems.partialFailure) {
      // One engine out: identify it, hold the yaw with rudder, power up the live ones and fly the best single-engine speed.
      const dead = systems.dead.map((d, i) => d ? i + 1 : 0).filter(Boolean).join(' and ');
      const blue = (type.landing?.speed || type.flight.rotateSpeed * 1.1 || 30) * 1.4;
      const needsRudder = Math.abs(systems.asymmetry) > 0.01;
      items.push([`Identify · engine ${dead} dead (dead foot, dead engine)`, true]);
      if (needsRudder) items.push([`Rudder ${systems.asymmetry < 0 ? 'right' : 'left'} · toward the live engine`, systems.pilotYaw * systems.asymmetry < 0 && Math.abs(systems.pilotYaw) > Math.abs(systems.asymmetry) * 0.5]);
      items.push(['Power up · live engines to full', (systems.lever ?? 0) > 0.9]);
      items.push([`Fly blue line · ${Math.round(blue / KNOT)} kt`, Math.abs(s.speed - blue) < 6 * KNOT]);
      items.push([systems.restart ? 'Restart in progress…' : `Attempt a restart of engine ${dead}`, !!systems.restart]);
      items.push(['Land at the nearest suitable field', false]);
    }
    if (systems.failures.flaps) {
      items.push(['Flaps jammed · plan a flapless landing', true]);
      items.push([`Approach about 10 kt faster than normal`, false]);
      items.push(['Expect a longer landing roll · brake firmly', false]);
    }
    return items;
  }

  function update() {
    const f = flight(), s = f.state, snap = systems.snapshot();
    // Messages for new events (failures, restarts).
    for (; seen < systems.events.length; seen++) { const ev = systems.events[seen]; const m = MESSAGES[ev.cause] ?? MESSAGES[ev.system]; if (m) toast(m); }
    const pct = Math.round(snap.fuel * 100);
    q('fuel').textContent = `${pct}%`;
    q('bar').style.width = `${Math.max(0, Math.min(100, snap.fuel * 100))}%`;
    q('bar').classList.toggle('low', snap.fuel < 0.15);
    const rate = burnRate(f.type, s.spool);
    const minutes = snap.failures.engine ? 0 : Math.round(snap.fuel / rate / 60);
    q('endurance').textContent = snap.failures.engine ? 'Engine not running' : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min at this power`;
    const partial = systems.partialFailure, failed = snap.failures.engine || snap.failures.flaps || partial;
    // Engine bars: one per engine, its spool, red when it has failed.
    const n = engineCount(f.type), key = `${f.type.id}:${n}`;
    if (key !== engineKey) {
      engineKey = key;
      q('engine-buttons').innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => `<button data-fail-engine="${i}" title="Fail engine ${i + 1}">Eng ${i + 1}</button>`).join('') : '';
      root.querySelector('[data-fail="engine"]').textContent = n > 1 ? 'All' : 'Engine';
      q('engines').innerHTML = Array.from({ length: n }, (_, i) => `<div class="sys-engine"><span>${n > 1 ? `ENG ${i + 1}` : 'ENG'}</span><div class="sys-bar"><i></i></div><b>—</b></div>`).join('');
    }
    q('engines').querySelectorAll('.sys-engine').forEach((row, i) => {
      const dead = snap.failures.engine || systems.dead[i];
      const level = dead ? 0 : Math.round(Math.max(0, s.spool) * 100);
      row.classList.toggle('dead', !!dead);
      row.querySelector('i').style.width = `${level}%`;
      row.querySelector('b').textContent = dead ? 'FAIL' : `${level}%`;
    });
    // A landing made without (full) power gets its verdict once the wheels are down.
    if (!s.grounded) landed = null;
    else if ((snap.failures.engine || partial) && landed === null && !s.crashed) {
      const field = airfields().find(a => Math.hypot(a.x - s.position.x, a.z - s.position.z) < 2500);
      landed = field ? field.ident : '';
      toast(field ? `${snap.failures.engine ? 'Dead-stick' : 'Engine-out'} landing made at ${field.ident} · well flown` : `${snap.failures.engine ? 'Dead-stick' : 'Engine-out'} landing made off-field`);
    }
    q('caution').hidden = !failed;
    q('title').textContent = snap.failures.engine ? (snap.restarting ? `RESTARTING ${Math.round(snap.restartProgress * 100)}%` : snap.cause === 'fuel' ? 'ENGINE FAILURE · FUEL' : 'ENGINE FAILURE')
      : partial ? (snap.restarting ? `RESTARTING ${Math.round(snap.restartProgress * 100)}%` : `ENGINE ${systems.dead.map((d, i) => d ? i + 1 : 0).filter(Boolean).join(' + ')} FAILURE`) : 'FLAPS JAMMED';
    root.classList.toggle('alert', failed);
    document.body.classList.toggle('sys-alert', failed);
    q('triggers').hidden = failed;
    q('actions').hidden = !failed;
    root.querySelector('[data-act="restart"]').hidden = !(snap.failures.engine || partial);
    const list = q('checklist'), items = failed ? checklist(f) : [];
    list.hidden = !failed;
    const html = items.map(([text, done]) => `<li class="${done ? 'done' : ''}">${text}</li>`).join('');
    if (list.innerHTML !== html) list.innerHTML = html;
  }

  return { element: root, update };
}
