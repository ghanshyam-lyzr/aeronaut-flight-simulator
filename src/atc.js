// Air traffic control in text: the tower at every field talks the pilot through departure, arrival and landing, warns
// of the circuit and hub traffic nearby, and the other aircraft's clearances are overheard on frequency. A phase
// machine over the flight state and the field geometry; no DOM, wall clock or audio. main.js draws the radio log.
import { AIRPORTS, localCoordinates } from './airports.js';
import { routeLegs } from './hub-airport.js';
import { circuitRoute, fieldToWorld } from './circuit-traffic.js';
import { parkingSpots } from './airfield-dressing.js';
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
const towerName = f => `${f.name.replace(/ (Regional|International|Lakeside|Meadow|Field|Côte|Estuary)$/, '')} Tower`;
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

/**
 * The taxi route from a stand of the field to the holding point of the runway its circuit aircraft uses, in the
 * field's frame: the stand (not the circuit aircraft's own), the taxi lane as that aircraft taxis it, the holding
 * point just short of the runway and the line-up point on the centreline. Null where the field has no circuit.
 */
export function taxiRoute(airport) {
  const route = circuitRoute(airport);
  if (!route) return null;
  const spots = parkingSpots(airport), stand = spots.find(s => s !== route.stand && Math.abs(s.along - route.stand.along) > 1) ?? spots[0] ?? route.stand;
  const pts = route.points, lineUp = pts.findIndex((p, i) => i > 0 && Math.abs(p.cross) < 1 && p.hold > 0);
  if (lineUp < 2) return null;
  let hold = lineUp - 1;
  while (hold > 1 && Math.abs(pts[hold].cross) < 5) hold--;
  const lane = pts[1];
  const points = [{ cross: stand.cross, along: stand.along }, { cross: lane.cross, along: stand.along }, ...pts.slice(2, hold + 1).map(p => ({ cross: p.cross, along: p.along }))];
  const runway = route.dir === 1 ? airport.runway : airport.reciprocal;
  return { stand: { cross: stand.cross, along: stand.along, yaw: stand.yaw }, points, hold: { cross: pts[hold].cross, along: pts[hold].along },
    lineUp: { cross: pts[lineUp].cross, along: pts[lineUp].along }, runway, dir: route.dir,
    /** The same route in world [x, z] pairs. */
    world: p => fieldToWorld(airport, p.cross, p.along) };
}

/** A traffic phase that keeps a runway busy for a departure waiting at the holding point. */
const BUSY = new Set(['final', 'landing', 'rolling']);

export class AirTraffic {
  constructor({ fields = AIRPORTS, heightAt = () => 10 } = {}) {
    this.fields = fields; this.heightAt = heightAt; this.log = []; this.phase = 'none'; this.field = null; this.station = null;
    this.still = 0; this.calledReady = false; this.landed = false; this.lastAdvisory = -1e9; this.lastOverheard = new Map(); this.seen = new Set();
    this.lowest = Infinity; this.pending = []; this.noFinalUntil = 0; this.leftField = null;
    // Manual radio: the pilot's calls wait as a prompt until transmit(); `auto` sends them at once.
    this.auto = false; this.prompt = null; this.holding = null; this.taxi = null; this.clearedTakeoff = false; this.clearedLand = false; this.warned = new Set();
  }

  reset() { this.mayday = false; this.emergency = null; this.phase = 'none'; this.field = null; this.still = 0; this.calledReady = false; this.landed = false; this.pending = []; this.lowest = Infinity; this.noFinalUntil = 0; this.leftField = null;
    this.prompt = null; this.holding = null; this.taxi = null; this.clearedTakeoff = false; this.clearedLand = false; this.warned = new Set(); }

  /** The pilot is parked at a stand of `field` with a taxi route: the first call is for taxi, and the route is kept for the guide. */
  parkAtStand(field, route = taxiRoute(field)) {
    this.reset(); this.lastTime = 0; this.aircraft = undefined; this.phase = 'stand'; this.field = field; this.taxi = route; this.calledReady = true; this.landed = false;
    this.station = { field: field.id, name: `${field.name.split(' ')[0]} Ground`, freq: frequencies(field).ground };
  }

  /** A pilot call: sent at once in auto mode, otherwise held as the prompt until transmit(). `replies` may be a function of the time. */
  offer(id, station, text, time, replies, then = null) {
    if (this.auto) { this.prompt = null; this.send({ id, station, text, replies, then }, time); return; }
    if (this.prompt?.id !== id) this.prompt = { id, station, text, replies, then, since: time };
  }
  send(p, time) {
    this.say('pilot', p.station, p.text, time);
    for (const [from, station, text, delay] of (typeof p.replies === 'function' ? p.replies(time) : p.replies) ?? []) this.say(from, station, text, time, delay ?? 2.5);
    p.then?.(time);
  }
  /** Transmit the prompted call; false when nothing is waiting. */
  transmit(time) { const p = this.prompt; if (!p) return false; this.prompt = null; this.send(p, time); return true; }
  warn(key, from, station, text, time, delay = 0) { if (this.warned.has(key)) return; this.warned.add(key); this.say(from, station, text, time, delay); }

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
    const tower = towerName;
    // An external reset or an aircraft change starts the radio afresh.
    if (state.flightTime < (this.lastTime ?? 0) || (this.aircraft !== undefined && state.aircraft !== this.aircraft)) this.reset();
    this.lastTime = state.flightTime; this.aircraft = state.aircraft;
    if (state.crashed) { this.pending = []; this.flush(time); return []; }
    const stationary = state.grounded && Math.abs(state.speed) < 0.5;
    this.still = stationary ? this.still + dt : 0;
    const f = near?.field ?? null, L = f?.runwayLength ?? 0, onField = !!near && near.local.along > -400 && near.local.along < L + 400 && Math.abs(near.local.cross) < 500;
    const onRunway = !!near && near.local.along > -30 && near.local.along < L + 30 && Math.abs(near.local.cross) < f.runwayWidth / 2 + 2;
    if (f && this.phase !== 'stand' && this.phase !== 'taxi') this.station = { field: f.id, name: tower(f), freq: frequencies(f).tower };
    const ground = f ? `${f.name.split(' ')[0]} Ground` : 'Ground';
    const busy = () => traffic.find(a => a.field === this.field?.id && BUSY.has(a.phase)) ?? null;
    const departed = (field, cleared) => { this.phase = 'departure'; this.field = field; this.lowest = Infinity; this.prompt = null; this.holding = null; this.taxi = null; const fq = frequencies(field);
      if (cleared) this.say('tower', tower(field), `${cs.short}, airborne, contact Departure ${fq.departure}, good day.`, time, 1);
      else this.say('tower', tower(field), `${cs.short}, you departed without a clearance! Call ready for departure next time. Contact Departure ${fq.departure}.`, time, 1);
      this.say('pilot', `${field.name.split(' ')[0]} Departure`, `Departure, ${cs.full}, climbing through ${feet(pos.y)}.`, time, 4); };

    switch (this.phase) {
      case 'none':
        if (state.grounded && onField) { this.phase = 'parked'; this.field = f; this.calledReady = false; this.clearedTakeoff = false; }
        else if (!state.grounded) this.phase = agl > 40 && near && near.distance < 12000 && !this.landed ? 'arrival-pending' : 'enroute';
        break;
      case 'stand': {
        if (!state.grounded) { departed(this.field, false); break; }
        const rwy = this.taxi?.runway ?? runwayFor(this.field, state.heading).designator;
        this.offer('taxi', ground, `${ground}, ${cs.full}, ${type.type.toLowerCase()}, at the stand, request taxi for departure.`, time,
          [['tower', ground, `${cs.short}, ${ground}, taxi to holding point runway ${rwy}, hold short. Contact Tower ${frequencies(this.field).tower} when ready.`, 2.5]],
          () => { this.phase = 'taxi'; this.station = { field: this.field.id, name: tower(this.field), freq: frequencies(this.field).tower }; });
        if (Math.abs(state.speed) > 2) this.warn('taxi-without', 'tower', ground, `${cs.short}, you are taxiing without a clearance. Call ${ground} for taxi first.`, time);
        break; }
      case 'taxi': {
        if (!state.grounded && agl > 40) { departed(this.field, false); break; }
        const h = this.taxi?.hold, atHold = !h || (Math.hypot(near.local.along - h.along, near.local.cross - h.cross) < 60);
        if (onRunway && !this.clearedTakeoff) this.warn('runway-without', 'tower', tower(this.field), `${cs.short}, hold short! You are not cleared to enter runway ${this.taxi?.runway ?? ''}.`.replace(' .', '.'), time);
        if (atHold || onRunway) { this.phase = 'parked'; this.calledReady = false; }
        break; }
      case 'parked': {
        if (state.grounded && !onField) { this.phase = 'none'; break; }
        const rolling = state.grounded && (state.throttle > 0.4 || Math.abs(state.speed) > 3);
        if (!this.calledReady && ((this.still > 2 && !this.landed) || rolling)) {
          const rwy = this.taxi?.runway ?? runwayFor(f, state.heading).designator;
          this.calledReady = true; this.landed = false;
          this.offer('ready', tower(f), `${tower(f)}, ${cs.full}, ${type.type.toLowerCase()}, ready for departure runway ${rwy}.`, time, () => {
            const other = busy();
            if (other) { this.holding = { runway: rwy, since: time }; return [['tower', tower(f), `${cs.short}, ${tower(f)}, hold position, traffic ${other.phase} runway ${other.runway ?? rwy}.`, 2.5]]; }
            this.clearedTakeoff = true; return [['tower', tower(f), `${cs.short}, ${tower(f)}, ${windCall(wind)}, runway ${rwy}, cleared for take-off.`, 2.5]];
          });
        }
        if (this.holding && !busy() && time - this.holding.since > 4) { this.clearedTakeoff = true; this.say('tower', tower(f), `${cs.short}, runway ${this.holding.runway}, ${windCall(wind)}, cleared for take-off.`, time); this.holding = null; }
        if (this.holding && rolling && Math.abs(state.speed) > 8) this.warn('rolled-holding', 'tower', tower(f), `${cs.short}, hold position! Traffic on the runway.`, time);
        if (!state.grounded && agl > 40) departed(f, this.clearedTakeoff);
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
          this.phase = 'arrival'; this.field = f; this.leftField = null; this.clearedLand = false; this.calledInbound = false;
          this.offer('inbound', tower(f), `${tower(f)}, ${cs.full}, ${report.miles} mile${report.miles === 1 ? '' : 's'} ${report.direction}, ${feet(pos.y)}, inbound for landing.`, time,
            [['tower', tower(f), `${cs.short}, ${tower(f)}, ${windCall(wind)}, runway ${rwy.designator}, join ${side} downwind, report final.`, 3]], () => { this.calledInbound = true; });
        }
        break; }
      case 'arrival': {
        const d = Math.hypot(pos.x - this.field.x, pos.z - this.field.z);
        if (state.grounded) { this.phase = 'landed'; this.landed = true; this.prompt = null; this.say('tower', tower(this.field), `${cs.short}, you landed without a clearance! Call final next time. Taxi to the apron, monitor ground ${frequencies(this.field).ground}.`, time, 1); break; }
        if (d > 15000) { this.phase = 'enroute'; this.leftField = this.field.id; this.prompt = null; this.say('tower', tower(this.field), `${cs.short}, leaving the zone, frequency change approved.`, time); break; }
        const rwy = runwayFor(this.field, state.heading), at = localCoordinates({ ...this.field, heading: rwy.heading, x: this.field.x, z: this.field.z }, pos.x, pos.z);
        const along = rwy.designator === this.field.runway ? near.local.along : this.field.runwayLength - near.local.along;
        if (time >= (this.noFinalUntil ?? 0) && Math.abs(turn(rwy.heading, state.heading)) < 20 * Math.PI / 180 && along > -6000 && along < 200 && Math.abs(near.local.cross) < 400 && agl < 600) {
          this.phase = 'final'; this.lowest = agl;
          // A join instruction still waiting is overtaken by the final call.
          this.pending = this.pending.filter(m => !/report final\.$/.test(m.text));
          this.offer('final', tower(this.field), `Tower, ${cs.full}, final runway ${rwy.designator}.`, time,
            [['tower', tower(this.field), `${cs.short}, runway ${rwy.designator}, cleared to land, ${windCall(wind)}.`, 2]], () => { this.clearedLand = true; this.calledInbound = true; });
        }
        void at;
        break; }
      case 'final': {
        this.lowest = Math.min(this.lowest, agl);
        if (state.grounded) { this.phase = 'landed'; this.landed = true; this.prompt = null;
          this.say('tower', tower(this.field), this.clearedLand ? `${cs.short}, welcome to ${this.field.name}. Taxi to the apron, monitor ground ${frequencies(this.field).ground}.` : `${cs.short}, you landed without a clearance! Call final next time. Taxi to the apron, monitor ground ${frequencies(this.field).ground}.`, time, 1.5); break; }
        if (agl > this.lowest + 60 && state.verticalSpeed > 1.5) { this.phase = 'arrival'; this.noFinalUntil = time + 45; this.prompt = null; this.clearedLand = false;
          this.say('pilot', tower(this.field), `${cs.full}, going around.`, time); this.say('tower', tower(this.field), `${cs.short}, roger, climb runway heading, report downwind.`, time, 2); }
        break; }
      case 'emergency': {
        if (state.grounded) { this.phase = 'landed'; this.landed = true; this.prompt = null; this.say('tower', tower(this.field), `${cs.short}, you are down. The fire service is with you; stop where you are, and well done.`, time, 1); break; }
        if (this.mayday && !this.vectored && this.field) { const d = Math.hypot(pos.x - this.field.x, pos.z - this.field.z); if (d < 3000) { this.vectored = true; this.say('tower', tower(this.field), `${cs.short}, field at your twelve o'clock, ${Math.max(1, Math.round(d / 100) / 10)} kilometres. Any runway. You are cleared to land.`, time); } }
        break; }
      case 'landed':
        if (!state.grounded && agl > 40) { this.phase = 'departure'; this.calledReady = true; this.say('tower', tower(this.field), `${cs.short}, airborne again, contact Departure ${frequencies(this.field).departure}.`, time, 1); break; }
        if (stationary && this.still > 1.5) { this.phase = 'parked'; this.calledReady = false; this.clearedTakeoff = false; }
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

  /**
   * Declare an emergency: the Mayday call is offered (or sent, on auto), the field is the one named, and the radio
   * stays with it until the aircraft is down. `info`: { field, failure (words), pob, type, state, wind }.
   */
  declare({ field, failure, pob = 1, type, state, wind = 'calm' }, time) {
    if (!field || !type || !state?.position) return false;
    const cs = callsign(type), pos = state.position, report = positionReport(field, pos), fq = frequencies(field), rwy = runwayFor(field, Math.atan2(field.x - pos.x, -(field.z - pos.z)));
    const km = Math.max(1, Math.round(Math.hypot(pos.x - field.x, pos.z - field.z) / 100) / 10), hdg = String(Math.round((((Math.atan2(field.x - pos.x, -(field.z - pos.z)) * 180 / Math.PI) % 360) + 360) % 360) || 360).padStart(3, '0');
    this.phase = 'emergency'; this.field = field; this.emergency = { failure, field: field.id }; this.mayday = false; this.vectored = false; this.holding = null; this.taxi = null; this.clearedTakeoff = false;
    this.station = { field: field.id, name: towerName(field), freq: fq.tower };
    this.offer('mayday', towerName(field), `Mayday, Mayday, Mayday, ${towerName(field)}, ${cs.full}, ${failure}, ${report.miles} mile${report.miles === 1 ? '' : 's'} ${report.direction} of ${field.name}, ${feet(pos.y)}, ${pob} on board.`, time,
      [['tower', towerName(field), `${cs.full}, ${towerName(field)}, roger Mayday. Nearest field ${field.name}, ${km} kilometres, heading ${hdg}. Runway ${rwy.designator}, or any runway you need, ${windCall(wind)}. Traffic is clear, you are cleared to land. Squawk 7700.`, 2.5]],
      () => { this.mayday = true; this.clearedLand = true; this.calledInbound = true; });
    return true;
  }
  snapshot() { return { phase: this.phase, mayday: this.mayday, emergency: this.emergency && { ...this.emergency }, field: this.field?.id ?? null, station: this.station ? { ...this.station } : null, log: this.log.map(m => ({ ...m })),
    prompt: this.prompt ? { id: this.prompt.id, station: this.prompt.station, text: this.prompt.text } : null, holding: !!this.holding, clearedTakeoff: this.clearedTakeoff, clearedLand: this.clearedLand,
    taxi: this.taxi ? { runway: this.taxi.runway, hold: { ...this.taxi.hold } } : null, auto: this.auto }; }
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
