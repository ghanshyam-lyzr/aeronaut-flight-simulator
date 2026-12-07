import * as THREE from 'three';
import { aircraftType } from './fleet.js';

const type = aircraftType('jet');
const clamp = THREE.MathUtils.clamp;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const rounded = (value, scale = 1) => finite(value) ? Math.round(value * scale) : null;
const percent = value => finite(value) ? Math.round(clamp(value, 0, 1) * 100) : null;
const shown = value => value === null ? '—' : String(value);

/** Display-only conversion. Airspeed includes wind on the runway; unavailable values stay unavailable. */
export function velaReadout(state = {}) {
  const heading = rounded(state.heading, 180 / Math.PI);
  return {
    airspeed: rounded(state.airspeed ?? state.speed, 1.94384),
    altitude: rounded(state.position?.y, 3.28084),
    verticalSpeed: finite(state.verticalSpeed) ? Math.round(state.verticalSpeed * 19.685) * 10 : null,
    heading: heading === null ? null : ((heading % 360) + 360) % 360,
    bank: finite(state.bank) ? Math.round(state.bank * 200) / 200 : null,
    pitch: finite(state.pitch) ? Math.round(state.pitch * 200) / 200 : null,
    spool: percent(state.spool), throttle: percent(state.throttle),
    gear: typeof state.gearDown === 'boolean' ? state.gearDown ? 'Down' : 'Up' : '—',
    flaps: [0, 1, 2].includes(state.flaps) ? state.flaps * 15 : null,
    mode: state.crashed ? 'Crashed' : state.grounded ? 'On ground' : state.autopilot ? state.headingHold ? 'Heading hold' : 'Flight assist' : 'Manual',
    stalled: !!state.stalled, crashed: !!state.crashed,
  };
}

// Keep the fixed-size panels in the same HUD gaps as the transport/interceptor decks.
export const VELA_COCKPIT = {
  z: -1.835,
  wide: { width: 2.1, height: 0.44, x: 0, y: -0.43, pixels: [1260, 264] },
  compact: { width: 0.92, height: 0.2, x: -0.05, y: 0.12, pixels: [832, 180] },
};

const colors = {
  background: 'hsl(210 8% 9%)', surface: 'hsl(210 6% 14%)', line: 'hsl(205 12% 30%)',
  ink: 'hsl(60 9% 96%)', muted: 'hsl(200 10% 65%)', signal: 'hsl(77 88% 67%)',
  sky: 'hsl(201 32% 31%)', earth: 'hsl(39 24% 30%)', warn: 'hsl(0 78% 52%)',
};

/** Original Vela J8 deck. The simulator supplies flight state through the existing cockpit update hook. */
export function createVelaCockpit() {
  const root = new THREE.Group(); root.name = `${type.name} — cockpit`;
  const dark = new THREE.MeshStandardMaterial({ color: colors.surface, roughness: 0.8 });
  const trim = new THREE.MeshStandardMaterial({ color: colors.line, roughness: 0.4, metalness: 0.5 });
  function part(geometry, material, parent, name) {
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.frustumCulled = false; parent.add(mesh); return mesh;
  }
  // Slim side posts and roof arch preserve the Vela's uninterrupted centre windshield.
  for (const side of [-1, 1]) {
    const points = [[side * 1.56, -1.15, -1.5], [side * 1.34, -0.36, -1.8], [side * 1.12, 0.58, -2.1], [side * 0.91, 1.28, -2.2]];
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 24, 0.035, 6), dark, root, 'windshield post');
  }
  const roof = [[-0.94, 1.27, -2.2], [0, 1.4, -2.2], [0.94, 1.27, -2.2]];
  part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(roof.map(p => new THREE.Vector3(...p))), 24, 0.04, 6), dark, root, 'roof arch');

  const panels = {};
  for (const [name, p] of Object.entries(VELA_COCKPIT)) {
    if (name === 'z') continue;
    const group = new THREE.Group(); group.name = `${name} panel`; group.position.set(p.x, p.y, 0); root.add(group);
    part(new THREE.BoxGeometry(p.width + 0.06, p.height + 0.06, 0.06), dark, group, 'panel shell').position.z = VELA_COCKPIT.z - 0.04;
    part(new THREE.BoxGeometry(p.width + 0.06, 0.03, 0.2), trim, group, 'glare shield').position.set(0, p.height / 2 + 0.045, VELA_COCKPIT.z - 0.1);
    panels[name] = { ...p, group };
  }
  let layout = 'wide', lastKey = '', currentState;
  root.userData.panels = panels;
  root.userData.fit = aspect => {
    const next = aspect < 0.8 ? 'compact' : 'wide', changed = layout !== next;
    layout = next;
    panels.wide.group.visible = layout === 'wide'; panels.compact.group.visible = layout === 'compact';
    // main.js fits the camera after its update hook. Populate a newly visible panel before that frame renders,
    // including while paused, when the scene may render only this one frame.
    if (changed && currentState) root.userData.update(currentState);
  };
  root.userData.fit(16 / 9);
  root.userData.update = () => {};
  if (typeof document === 'undefined') return root;

  for (const p of Object.values(panels)) {
    const canvas = document.createElement('canvas'); [canvas.width, canvas.height] = p.pixels;
    p.ctx = canvas.getContext('2d'); p.texture = new THREE.CanvasTexture(canvas); p.texture.colorSpace = THREE.SRGBColorSpace; p.texture.anisotropy = 8;
    part(new THREE.PlaneGeometry(p.width, p.height), new THREE.MeshBasicMaterial({ map: p.texture, toneMapped: false }), p.group, 'panel screen').position.z = VELA_COCKPIT.z;
  }
  function text(ctx, value, x, y, size = 26, color = colors.muted, align = 'left', numeric = false) {
    ctx.font = `500 ${size}px "${numeric ? 'Barlow Condensed' : 'DM Sans'}", sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y);
  }
  function bar(ctx, x, y, width, value) {
    ctx.fillStyle = colors.line; ctx.fillRect(x, y, width, 12);
    ctx.fillStyle = colors.signal; ctx.fillRect(x, y, width * (value ?? 0) / 100, 12);
  }
  function attitude(ctx, v) {
    ctx.fillStyle = colors.surface; ctx.fillRect(24, 58, 288, 180);
    if (v.bank === null || v.pitch === null) { text(ctx, 'Attitude unavailable', 168, 148, 22, colors.muted, 'center'); return; }
    ctx.save(); ctx.beginPath(); ctx.rect(24, 58, 288, 180); ctx.clip(); ctx.translate(168, 148);
    ctx.rotate(-v.bank); ctx.translate(0, v.pitch * 190);
    ctx.fillStyle = colors.sky; ctx.fillRect(-600, -600, 1200, 600);
    ctx.fillStyle = colors.earth; ctx.fillRect(-600, 0, 1200, 600);
    ctx.strokeStyle = colors.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-600, 0); ctx.lineTo(600, 0); ctx.stroke();
    for (const deg of [-20, -10, 10, 20]) {
      const y = -deg * Math.PI / 180 * 190;
      ctx.beginPath(); ctx.moveTo(-32, y); ctx.lineTo(32, y); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = colors.signal; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(100, 148); ctx.lineTo(145, 148); ctx.lineTo(168, 158); ctx.lineTo(191, 148); ctx.lineTo(236, 148); ctx.stroke();
  }
  root.userData.update = state => {
    currentState = state;
    // main's tick also updates hidden decks in chase/orbit view. Keep the state
    // for layout changes, and paint the latest values when the deck is visible.
    if (!root.visible) return;
    const v = velaReadout(state), key = `${layout}|${JSON.stringify(v)}`;
    // Values, not flight time: switches, resets and assist/gear changes still refresh while paused.
    if (key === lastKey) return;
    lastKey = key;
    const p = panels[layout], ctx = p.ctx, [w, h] = p.pixels;
    ctx.fillStyle = colors.background; ctx.fillRect(0, 0, w, h);
    const warning = v.crashed ? 'Crashed' : v.stalled ? 'Stall' : v.mode;
    text(ctx, layout === 'wide' ? `${type.name}  /  ${type.registration}` : type.name, 24, 28, 26);
    text(ctx, warning, w - 24, 28, 26, v.stalled || v.crashed ? colors.warn : colors.signal, 'right');
    if (layout === 'compact') {
      // Flight numbers remain on the HTML instruments; use the phone's limited gap for power and configuration.
      text(ctx, 'Thrust lever', 24, 64, 28);
      text(ctx, `${shown(v.throttle)}%`, 24, 96, 40, colors.ink, 'left', true);
      bar(ctx, 24, 120, 250, v.throttle);
      text(ctx, 'Spool · L/R shared', 342, 64, 28);
      text(ctx, `${shown(v.spool)}%`, w - 24, 96, 40, colors.ink, 'right', true);
      bar(ctx, 342, 120, w - 366, v.spool);
      text(ctx, `Gear sel. ${v.gear}`, 24, 158, 28, colors.ink);
      text(ctx, `Flaps sel. ${shown(v.flaps)}°`, w - 24, 158, 28, colors.ink, 'right');
    } else {
      attitude(ctx, v);
      const rows = [['Airspeed / kt', shown(v.airspeed)], ['Altitude / ft', shown(v.altitude)], ['VSI / fpm', `${v.verticalSpeed > 0 ? '+' : ''}${shown(v.verticalSpeed)}`]];
      rows.forEach(([label, value], i) => {
        text(ctx, label, 336, 82 + i * 62, 24);
        text(ctx, value, 620, 105 + i * 62, 42, colors.ink, 'right', true);
      });
      const heading = v.heading === null ? '—' : String(v.heading).padStart(3, '0');
      text(ctx, `Heading ${heading}°`, 168, 218, 25, colors.ink, 'center');
      ctx.fillStyle = colors.line; ctx.fillRect(640, 58, 2, 180); ctx.fillRect(940, 58, 2, 180);
      text(ctx, 'Engine spool %', 664, 74, 24);
      for (const [i, name] of ['L', 'R'].entries()) {
        const x = 690 + i * 128;
        text(ctx, shown(v.spool), x + 25, 115, 40, colors.ink, 'center', true);
        ctx.fillStyle = colors.line; ctx.fillRect(x, 144, 50, 50);
        ctx.fillStyle = colors.signal; ctx.fillRect(x, 194 - (v.spool ?? 0) / 2, 50, (v.spool ?? 0) / 2);
        text(ctx, name, x + 25, 214, 22, colors.muted, 'center');
      }
      text(ctx, 'One shared simulated spool', 790, 244, 20, colors.muted, 'center');
      text(ctx, 'Thrust lever', 964, 74, 24);
      text(ctx, `${shown(v.throttle)}%`, 1236, 111, 42, colors.ink, 'right', true);
      bar(ctx, 964, 142, 272, v.throttle);
      text(ctx, `Gear selected: ${v.gear}`, 964, 186, 25, colors.ink);
      text(ctx, `Flaps selected: ${shown(v.flaps)}°`, 964, 224, 25, colors.ink);
    }
    p.texture.needsUpdate = true;
  };
  return root;
}
