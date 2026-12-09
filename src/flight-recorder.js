// The flight recorder behind replays (src/replay-mode.js): the last five minutes of a flight, sampled 15 times a
// second from the flight state while flying, in a ring of typed arrays. It keeps only what draws the aircraft and
// its readouts (position, attitude, gear, flaps, power, speeds, heading), never inputs: a replay shows the flight, it
// does not re-fly it. A flight that restarts (its clock running backwards) starts a new recording. Pure.

export const RECORDER = Object.freeze({ rate: 15, seconds: 300 });
const FIELDS = ['t', 'px', 'py', 'pz', 'qx', 'qy', 'qz', 'qw', 'gear', 'flaps', 'throttle', 'airspeed', 'vs', 'heading', 'grounded'];

export class FlightRecorder {
  constructor({ rate = RECORDER.rate, seconds = RECORDER.seconds } = {}) {
    this.interval = 1 / rate; this.capacity = Math.ceil(rate * seconds) + 1;
    this.data = Object.fromEntries(FIELDS.map(f => [f, new Float64Array(this.capacity)]));
    this.clear();
  }

  clear() { this.head = 0; this.count = 0; this.aircraft = null; this.last = -Infinity; }

  /** Physical index of the i-th oldest sample. */
  #at(i) { return (this.head - this.count + i + this.capacity) % this.capacity; }

  /** Record a flight state at its own clock (state.flightTime); returns true when a sample was kept. */
  record(state, aircraft = state.aircraft) {
    const t = state.flightTime ?? 0;
    if (t < this.last - 1e-6 || aircraft !== this.aircraft) { this.clear(); this.aircraft = aircraft; }
    if (this.count && t - this.last < this.interval - 1e-9) return false;
    const d = this.data, k = this.head, p = state.position, q = state.quaternion;
    d.t[k] = t; d.px[k] = p.x; d.py[k] = p.y; d.pz[k] = p.z; d.qx[k] = q.x; d.qy[k] = q.y; d.qz[k] = q.z; d.qw[k] = q.w;
    d.gear[k] = state.gearDown ? 1 : 0; d.flaps[k] = state.flaps ?? 0; d.throttle[k] = state.throttle ?? 0;
    d.airspeed[k] = state.airspeed ?? state.speed ?? 0; d.vs[k] = state.verticalSpeed ?? 0; d.heading[k] = state.heading ?? 0; d.grounded[k] = state.grounded ? 1 : 0;
    this.head = (this.head + 1) % this.capacity; this.count = Math.min(this.capacity, this.count + 1); this.last = t;
    return true;
  }

  /** First and last recorded times, and the length in seconds (0 with fewer than two samples). */
  get start() { return this.count ? this.data.t[this.#at(0)] : 0; }
  get end() { return this.count ? this.data.t[this.#at(this.count - 1)] : 0; }
  get duration() { return this.count > 1 ? this.end - this.start : 0; }

  /**
   * The aircraft at time `t` (clamped to the recording), interpolated between samples: position lerped, attitude
   * slerped, gear and grounded from the nearer sample. Writes into `out` ({ position, quaternion, ... }) and returns it.
   */
  sample(t, out = { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }) {
    if (!this.count) return null;
    const d = this.data, time = Math.min(this.end, Math.max(this.start, t));
    let lo = 0, hi = this.count - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (d.t[this.#at(mid)] <= time) lo = mid; else hi = mid; }
    const a = this.#at(lo), b = this.#at(hi), span = d.t[b] - d.t[a], f = span > 0 ? Math.min(1, Math.max(0, (time - d.t[a]) / span)) : 0;
    const lerp = key => d[key][a] + (d[key][b] - d[key][a]) * f, near = f < .5 ? a : b;
    out.time = time;
    out.position.x = lerp('px'); out.position.y = lerp('py'); out.position.z = lerp('pz');
    slerp(d, a, b, f, out.quaternion);
    out.gearDown = d.gear[near] > .5; out.grounded = d.grounded[near] > .5; out.flaps = lerp('flaps'); out.throttle = lerp('throttle');
    out.airspeed = lerp('airspeed'); out.verticalSpeed = lerp('vs');
    const h0 = d.heading[a], dh = Math.atan2(Math.sin(d.heading[b] - h0), Math.cos(d.heading[b] - h0));
    out.heading = ((h0 + dh * f) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    return out;
  }

  /** The recorded route, every `step` seconds: [{ t, x, y, z }] (for drawing the path). */
  route(step = 1) {
    const out = [], d = this.data;
    let next = -Infinity;
    for (let i = 0; i < this.count; i++) { const k = this.#at(i); if (d.t[k] >= next || i === this.count - 1) { out.push({ t: d.t[k], x: d.px[k], y: d.py[k], z: d.pz[k] }); next = d.t[k] + step; } }
    return out;
  }
}

function slerp(d, a, b, f, out) {
  let bx = d.qx[b], by = d.qy[b], bz = d.qz[b], bw = d.qw[b];
  const ax = d.qx[a], ay = d.qy[a], az = d.qz[a], aw = d.qw[a];
  let cos = ax * bx + ay * by + az * bz + aw * bw;
  if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; } // the short way round
  let s0 = 1 - f, s1 = f;
  if (cos < .9995) { const angle = Math.acos(cos), sin = Math.sin(angle); s0 = Math.sin((1 - f) * angle) / sin; s1 = Math.sin(f * angle) / sin; }
  const x = s0 * ax + s1 * bx, y = s0 * ay + s1 * by, z = s0 * az + s1 * bz, w = s0 * aw + s1 * bw, n = Math.hypot(x, y, z, w) || 1;
  out.x = x / n; out.y = y / n; out.z = z / n; out.w = w / n;
  return out;
}
