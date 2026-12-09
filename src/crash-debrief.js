// Crash debrief: turns the recorded impact into a plain-language cause, one or two tips and the
// measured touchdown values against the aircraft's own landing limits, for the free-flight crash card.
// Limits mirror the contact checks in flight.js / helicopter-flight.js (and native/engine.cpp).
const KT = 1.94384, FPM = 196.85, DEG = 180 / Math.PI;
export const FIXED_BANK_LIMIT = 0.3, ROTOR_ATTITUDE_LIMIT = 0.22;
// Far beyond the landing limits the aircraft was flying, not landing: call it terrain, not a hard landing.
const SEVERE_SINK = 2.5, SEVERE_SPEED = 1.6, SEVERE_BANK = 60 / DEG, SEVERE_DIVE = -20 / DEG;

const TERRAIN_TIP = 'Keep an eye on the ft AGL readout under Altitude and pull up or turn as soon as the terrain caution shows.';
const TIPS = {
  gear: (rotor, type, touch) => `Lower the gear (${touch ? 'the Gear button' : 'G'}) on final and check it reads DOWN before you touch down.`,
  sink: (rotor, type, touch) => rotor ? 'Near the ground, lower collective in short taps so the descent slows before contact.'
    : `Around 25 ft, raise the nose gently${touch ? '' : ' with S'} and ease the power off to flare.`,
  speed: (rotor, type, touch) => rotor ? `Come to a near hover before you set down; tilt back${touch ? '' : ' with S'} to slow.`
    : `Slow to approach speed before the flare${type.noFlaps ? '' : `; full flaps (${touch ? 'the Flaps button' : 'F'}) let you touch down slower`}.`,
  attitude: (rotor, type, touch) => rotor ? 'Centre the cyclic so the cabin sits level as the skids meet the ground.'
    : `Level the wings ${touch ? 'with the yoke' : 'with A / D'} before touchdown; a dipped wing catches the ground.`,
};

/**
 * @param touchdown flight.state.touchdown (speed m/s, sink m/s, bank/pitch rad, gearDown)
 * @param type aircraft type (flight limits, fixedGear, noFlaps)
 * @param water whether the impact point is lake or sea
 * @returns {{kind:string,title:string,advice:string,metrics:{id:string,label:string,value:number,unit:string,limit:number,over:boolean}[]}}
 */
export function crashDebrief(touchdown, type, { water = false, touch = false, units = 'aviation' } = {}) {
  const f = type.flight, rotor = !!f.rotorcraft;
  if (!touchdown) return { kind: 'unknown', title: 'Flight ended', advice: 'Restart to fly again.', metrics: [] };
  const t = touchdown, attitudeLimit = rotor ? ROTOR_ATTITUDE_LIMIT : FIXED_BANK_LIMIT;
  const over = {
    gear: !rotor && !type.fixedGear && !t.gearDown,
    sink: t.sink >= f.maxTouchdownSink,
    speed: t.speed >= f.maxTouchdownSpeed,
    attitude: Math.abs(t.bank) >= attitudeLimit || (rotor && Math.abs(t.pitch ?? 0) >= ROTOR_ATTITUDE_LIMIT),
  };
  // Metric shows sink in m/s to a tenth and speed in km/h; aviation keeps whole fpm and kt.
  const metric = units === 'metric', sinkIn = v => metric ? Math.round(v * 10) / 10 : Math.round(v * FPM);
  const metrics = [
    { id: 'sink', label: 'Sink rate', value: sinkIn(t.sink), unit: metric ? 'm/s' : 'fpm', limit: sinkIn(f.maxTouchdownSink), over: over.sink },
    { id: 'speed', label: rotor ? 'Ground speed' : 'Airspeed', value: Math.round(t.speed * (metric ? 3.6 : KT)), unit: metric ? 'km/h' : 'kt', limit: Math.round(f.maxTouchdownSpeed * (metric ? 3.6 : KT)), over: over.speed },
    { id: 'bank', label: 'Bank', value: Math.round(Math.abs(t.bank) * DEG), unit: '°', limit: Math.round(attitudeLimit * DEG), over: Math.abs(t.bank) >= attitudeLimit },
  ];
  const severe = t.sink >= f.maxTouchdownSink * SEVERE_SINK || t.speed >= f.maxTouchdownSpeed * SEVERE_SPEED
    || Math.abs(t.bank) >= SEVERE_BANK || (t.pitch ?? 0) <= SEVERE_DIVE;
  if (water && severe) return { kind: 'terrain', title: 'Flew into the water', metrics, advice: TERRAIN_TIP };
  if (water) return { kind: 'water', title: 'Into the water', metrics,
    advice: rotor ? 'Water ends the flight. Set down on dry, level ground; the navigation chart (N) shows the airfields.'
      : 'Water ends the flight. Land on a runway or strip; the navigation chart (N) shows the nearest airfield.' };
  if (severe) return { kind: 'terrain', title: 'Flew into terrain', metrics,
    advice: TERRAIN_TIP };
  const faults = ['gear', 'sink', 'speed', 'attitude'].filter(k => over[k]);
  if (!faults.length) return rotor
    ? { kind: 'slope', title: 'Uneven ground', metrics, advice: 'Slopes and rocks tip the skids over. Set down on flat ground such as an airfield or a meadow.' }
    : { kind: 'terrain', title: 'Flew into terrain', metrics, advice: TERRAIN_TIP };
  const titles = { gear: 'Landed with the gear up', sink: 'Hard landing', speed: 'Too fast to land', attitude: rotor ? 'Not level at touchdown' : 'Wingtip caught the ground' };
  return { kind: 'landing', title: titles[faults[0]], metrics,
    advice: faults.slice(0, 2).map(k => TIPS[k](rotor, type, touch)).join(' ') };
}
