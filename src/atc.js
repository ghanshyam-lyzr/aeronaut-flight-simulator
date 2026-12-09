// Air traffic control in text: the tower at every field talks the pilot through departure, arrival and landing, warns
// of the circuit and hub traffic nearby, and the other aircraft's clearances are overheard on frequency. A phase
// machine over the flight state and the field geometry; no DOM, wall clock or audio. main.js draws the radio log.
import { AIRPORTS, localCoordinates } from './airports.js';
import { routeLegs } from './hub-airport.js';
import { windText } from './wind.js';

const KNOT = 0.514444, FT = 3.28084, NM = 1852;
const degrees = r => ((r * 180 / Math.PI) % 360 + 360) % 360;
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Tower and ground frequencies per field, from its identifier, so every chart agrees. */
export function frequencies(field) {
  let h = 7;
  for (const ch of field.ident ?? field.id) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const tower = 118 + (h % 180) / 20 + 0.025 * (h % 2 ? 1 : 0), ground = 121.6 + (h % 8) / 20;
  return { tower: tower.toFixed(3).replace(/0$/, ''), ground: ground.toFixed(2), departure: (124 + (h % 60) / 20).toFixed(2) };
}

const PHONETIC = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliet', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
  0: 'Zero', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Niner' };
export const phonetic = text => [...String(text).toUpperCase()].map(ch => PHONETIC[ch] ?? ch).join(' ');

/** A callsign from the aircraft: its name's first word and the last three characters of its registration, spoken. */
export function callsign(type) {
  const tail = (type.registration ?? 'A-AAA').replace(/^A-/, ''), short = tail.slice(-3);
  return { full: `${type.name.split(' ')[0]} ${phonetic(short)}`, short: phonetic(short), tail };
}

/** A field's runway nearer the aircraft's heading, with the designator ATC would use. */
export function runwayFor(field, heading) {
  return [...field.runways].sort((a, b) => Math.abs(turn(a.heading, heading)) - Math.abs(turn(b.heading, heading)))[0];
}

/** Which way the field lies from the aircraft, and how far, as a position report. */
export function positionReport(field, position) {
  const dx = position.x - field.x, dz = position.z - field.z, d = Math.hypot(dx, dz), b = degrees(Math.atan2(dx, -dz));
  const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(b / 45) % 8];
  return { miles: Math.max(1, Math.round(d / NM)), direction: dir };
}

/** The wind as the tower reads it. */
export const windCall = config => { const t = windText(config); return t === 'Calm' ? 'wind calm' : `wind ${t.replace('° at ', ' at ').replace('°', '')}`; };
const feet = m => `${(Math.round(m * FT / 100) * 100).toLocaleString('en')} ft`;
const clock = (bearingRel) => { const h = Math.round(degrees(bearingRel) / 30) % 12; return `${h || 12} o'clock`; };

/**
 * The phase of a circuit or hub aircraft from its route and the time: taxiing, rolling, climbing out, crosswind,
 * downwind, base, final, landing or parked, with the runway it uses; and whether a leg just began.
 */
export function routePhase(route, time, timing = routeLegs(route), centre = 0) {
  const t = ((time + route.offset) % timing.period + timing.period) % timing.period, legs = timing.legs;
  let i = legs.findIndex(l => t < l.start + l.duration); if (i === -1) i = legs.length - 1;
  const leg = legs[i], a = leg.from, b = leg.to, moving = a !== b && (a.cross !== b.cross || a.along !== b.along || a.y !== b.y);
  const airborne = a.y > 1 || b.y > 1, dc = b.cross - a.cross, da = b.along - a.along, dir = route.dir ?? 1;
  const onAxis = Math.abs((a.cross + b.cross) / 2 - centre) < 120, withRunway = Math.sign(da) === dir;
  let phase = 'parked';
  if (!moving) phase = airborne ? 'holding' : 'parked';
  else if (!airborne) phase = onAxis && Math.abs(da) > 300 && (b.v ?? 0) + (a.v ?? 0) > 40 ? ((b.v ?? 0) > (a.v ?? 0) ? 'rolling' : 'landing') : 'taxiing';
  else if (Math.abs(da) >= Math.abs(dc)) phase = withRunway ? (b.y < a.y && onAxis ? 'final' : 'climbing out') : 'downwind';
  else phase = Math.abs(b.cross - centre) > Math.abs(a.cross - centre) ? 'crosswind' : 'base';
  return { phase, leg: i, since: t - leg.start, airborne: airborne && moving };
}

const LOG = 14;

export class AirTraffic {
  constructor({ fields = AIRPORTS, heightAt = () => 10 } = {}) {
    this.fields = fields; this.heightAt = heightAt; this.log = []; this.phase = 'none'; this.field = null; this.station = null;
    this.still = 0; this.calledReady = false; this.landed = false; this.lastAdvisory = -1e9; this.lastOverheard = new Map(); this.seen = new Set();
    this.lowest = Infinity; this.pending = []; this.noFinalUntil = 0; this.leftField = null;
  }

  reset() { this.phase = 'none'; this.field = null; this.still = 0; this.calledReady = false; this.landed = false; this.pending = []; this.lowest = Infinity; this.noFinalUntil = 0; this.leftField = null; }

  /** The nearest field within `within` metres, with the aircraft's runway-frame coordinates there. */
  nearest(position, within = 15000) {
    let best = null;
    for (const f of this.fields) { const d = Math.hypot(position.x - f.x, position.z - f.z); if (d < within && (!best || d < best.distance)) best = { field: f, distance: d }; }
    if (best) best.local = localCoordinates(best.field, position.x, position.z);
    return best;
  }

  say(from, station, text, time, delay = 0) { this.pending.push({ at: time + delay, from, station, text }); }
  flush(time) {
    const due = this.pending.filter(m => m.at <= time).sort((a, b) => a.at - b.at); this.pending = this.pending.filter(m => m.at > time);
    for (const m of due) { this.log.push({ time: m.at, from: m.from, station: m.station, text: m.text }); if (this.log.length > LOG) this.log.shift(); }
    return due;
  }

  /**
   * One update from the flight state. `time` is the flight clock (seconds); `type` the aircraft; `wind` its
   * configuration; `traffic` the other aircraft nearby as [{ name, x, y, z, phase, runway, field }]. Returns the
   * messages spoken this call (also appended to `log`).
   */
  update(state, { time, dt = 0, type, wind = 'calm', traffic = [] } = {}) {
    if (!type || !state?.position) return [];
    const cs = callsign(type), pos = state.position, near = this.nearest(pos), agl = pos.y - Math.max(10, this.heightAt(pos.x, pos.z));
    const tower = f => `${f.name.replace(/ (Regional|International|Lakeside|Meadow|Field|Côte|Estuary)$/, '')} Tower`;
    // An external reset or an aircraft change starts the radio afresh.
    if (state.flightTime < (this.lastTime ?? 0) || state.aircraft !== this.aircraft) this.reset();
    this.lastTime = state.flightTime; this.aircraft = state.aircraft;
    if (state.crashed) { this.pending = []; this.flush(time); return []; }
    const stationary = state.grounded && Math.abs(state.speed) < 0.5;
    this.still = stationary ? this.still + dt : 0;
    const f = near?.field ?? null, L = f?.runwayLength ?? 0, onField = !!near && near.local.along > -400 && near.local.along < L + 400 && Math.abs(near.local.cross) < 500;
    if (f) this.station = { field: f.id, name: tower(f), freq: frequencies(f).tower };

    switch (this.phase) {
      case 'none':
        if (state.grounded && onField) { this.phase = 'parked'; this.field = f; this.calledReady = false; }
        else if (!state.grounded) this.phase = agl > 40 && near && near.distance < 12000 && !this.landed ? 'arrival-pending' : 'enroute';
        break;
      case 'parked': {
        if (state.grounded && !onField) { this.phase = 'none'; break; }
        const rolling = state.grounded && (state.throttle > 0.4 || Math.abs(state.speed) > 3);
        if (!this.calledReady && ((this.still > 2 && !this.landed) || rolling)) {
          const rwy = runwayFor(f, state.heading);
          this.calledReady = true; this.landed = false;
          this.say('pilot', tower(f), `${tower(f)}, ${cs.full}, ${type.type.toLowerCase()}, ready for departure runway ${rwy.designator}.`, time);
          this.say('tower', tower(f), `${cs.short}, ${tower(f)}, ${windCall(wind)}, runway ${rwy.designator}, cleared for take-off.`, time, 2.5);
        }
        if (!state.grounded && agl > 40) { this.phase = 'departure'; this.field = f; this.lowest = Infinity;
          const fq = frequencies(f); this.say('tower', tower(f), `${cs.short}, airborne, contact Departure ${fq.departure}, good day.`, time, 1);
          this.say('pilot', `${f.name.split(' ')[0]} Departure`, `Departure, ${cs.full}, climbing through ${feet(pos.y)}.`, time, 4); }
        break; }
      case 'departure': {
        const d = Math.hypot(pos.x - this.field.x, pos.z - this.field.z);
        if (state.grounded) { this.phase = 'none'; break; }
        if (d > 8000) { this.phase = 'enroute'; this.say('tower', `${this.field.name.split(' ')[0]} Departure`, `${cs.short}, leaving the zone, radar service terminated, squawk VFR, frequency change approved.`, time); }
        break; }
      case 'enroute': case 'arrival-pending': {
        if (state.grounded) { this.phase = onField ? 'parked' : 'none'; this.calledReady = true; break; }
        if (near && near.distance < 12000 && agl < 1500 && (this.phase === 'arrival-pending' || !this.leftField || this.leftField !== f.id || near.distance < 6000)) {
          const rwy = runwayFor(f, state.heading), report = positionReport(f, pos), side = turn(rwy.heading, Math.atan2(pos.x - f.x, -(pos.z - f.z))) > 0 ? 'left' : 'right';
          this.phase = 'arrival'; this.field = f; this.leftField = null;
          this.say('pilot', tower(f), `${tower(f)}, ${cs.full}, ${report.miles} mile${report.miles === 1 ? '' : 's'} ${report.direction}, ${feet(pos.y)}, inbound for landing.`, time);
          this.say('tower', tower(f), `${cs.short}, ${tower(f)}, ${windCall(wind)}, runway ${rwy.designator}, join ${side} downwind, report final.`, time, 3);
        }
        break; }
      case 'arrival': {
        const d = Math.hypot(pos.x - this.field.x, pos.z - this.field.z);
        if (state.grounded) { this.phase = 'landed'; this.landed = true; this.say('tower', tower(this.field), `${cs.short}, welcome to ${this.field.name}. Taxi to the apron, monitor ground ${frequencies(this.field).ground}.`, time, 1); break; }
        if (d > 15000) { this.phase = 'enroute'; this.leftField = this.field.id; this.say('tower', tower(this.field), `${cs.short}, leaving the zone, frequency change approved.`, time); break; }
        const rwy = runwayFor(this.field, state.heading), at = localCoordinates({ ...this.field, heading: rwy.heading, x: this.field.x, z: this.field.z }, pos.x, pos.z);
        const along = rwy.designator === this.field.runway ? near.local.along : this.field.runwayLength - near.local.along;
        if (time >= (this.noFinalUntil ?? 0) && Math.abs(turn(rwy.heading, state.heading)) < 20 * Math.PI / 180 && along > -6000 && along < 200 && Math.abs(near.local.cross) < 400 && agl < 600) {
          this.phase = 'final'; this.lowest = agl;
          // A join instruction still waiting is overtaken by the final call.
          this.pending = this.pending.filter(m => !/report final\.$/.test(m.text));
          this.say('pilot', tower(this.field), `Tower, ${cs.full}, final runway ${rwy.designator}.`, time);
          this.say('tower', tower(this.field), `${cs.short}, runway ${rwy.designator}, cleared to land, ${windCall(wind)}.`, time, 2);
        }
        void at;
        break; }
      case 'final': {
        this.lowest = Math.min(this.lowest, agl);
        if (state.grounded) { this.phase = 'landed'; this.landed = true; this.say('tower', tower(this.field), `${cs.short}, welcome to ${this.field.name}. Taxi to the apron, monitor ground ${frequencies(this.field).ground}.`, time, 1.5); break; }
        if (agl > this.lowest + 60 && state.verticalSpeed > 1.5) { this.phase = 'arrival'; this.noFinalUntil = time + 45;
          this.say('pilot', tower(this.field), `${cs.full}, going around.`, time); this.say('tower', tower(this.field), `${cs.short}, roger, climb runway heading, report downwind.`, time, 2); }
        break; }
      case 'landed':
        if (!state.grounded && agl > 40) { this.phase = 'departure'; this.calledReady = true; this.say('tower', tower(this.field), `${cs.short}, airborne again, contact Departure ${frequencies(this.field).departure}.`, time, 1); break; }
        if (stationary && this.still > 1.5) { this.phase = 'parked'; this.calledReady = false; }
        break;
    }

    // Traffic advisories: the nearest other aircraft within 2.5 km and 300 m, at most one every 25 s.
    if (!state.grounded && time - this.lastAdvisory > 25) {
      const close = traffic.map(a => ({ ...a, d: Math.hypot(a.x - pos.x, a.z - pos.z), dy: a.y - pos.y })).filter(a => a.d < 2500 && Math.abs(a.dy) < 300).sort((a, b) => a.d - b.d)[0];
      if (close) { this.lastAdvisory = time;
        const rel = Math.atan2(close.x - pos.x, -(close.z - pos.z)) - state.heading, vert = Math.abs(close.dy) < 60 ? 'same altitude' : close.dy > 0 ? `${feet(Math.abs(close.dy))} above` : `${feet(Math.abs(close.dy))} below`;
        const station = this.station?.name ?? 'Tower';
        const miles = Math.max(0.5, Math.round(close.d / NM * 2) / 2);
        this.say('tower', station, `${cs.short}, traffic, ${close.name} ${close.phase}${close.runway ? ` runway ${close.runway}` : ''}, ${clock(rel)}, ${miles === 1 ? 'one mile' : `${miles} miles`}, ${vert}.`, time);
        this.say('pilot', station, `Traffic in sight, ${cs.short}.`, time, 3); }
    }
    // Overheard: the other aircraft's own clearances at the fields within earshot, once per leg each.
    for (const a of traffic) {
      if (!a.call) continue;
      const key = `${a.name}|${a.phase}`;
      if (this.lastOverheard.get(a.name) === key) continue;
      this.lastOverheard.set(a.name, key);
      this.say('traffic', `${a.station}`, a.call, time, 0.5);
    }
    return this.flush(time);
  }

  snapshot() { return { phase: this.phase, field: this.field?.id ?? null, station: this.station ? { ...this.station } : null, log: this.log.map(m => ({ ...m })) }; }
}

/** The call another aircraft makes (or hears) as it enters a phase, for the overheard channel; null when it says nothing. */
export function overheardCall(name, phase, runway, towerName, since) {
  if (since > 6) return null;
  if (phase === 'rolling') return `${towerName}: ${name}, runway ${runway}, cleared for take-off.`;
  if (phase === 'final') return `${name}: final runway ${runway}.`;
  if (phase === 'landing') return `${towerName}: ${name}, runway ${runway}, cleared to land.`;
  if (phase === 'downwind') return `${name}: downwind runway ${runway}.`;
  return null;
}
