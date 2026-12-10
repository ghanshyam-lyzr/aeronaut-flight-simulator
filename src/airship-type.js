// Velaro Z12: an original semi-rigid airship. It flies on the shared rotorcraft model: the collective trims its lift
// (gas, ballast and vectored thrust together), and the cyclic swivels its three ducted propellers, so the envelope
// itself stays nearly level (src/velaro-z12.js). Every value is arcade tuning for Alpine Field, not operating data.
const flight = {
  rotorcraft: true,
  cruiseSpeed: 0,
  cruiseThrottle: 0.5,
  throttleRate: 0.2,
  hoverCollective: 0.5,
  collectiveResponse: 2.4,
  rotorSpinUp: 0.75,
  rotorSpinDown: 0.26,
  pitchRate: 0.42,
  pitchResponse: 4.6,
  rollRate: 0.42,
  rollResponse: 4.6,
  yawRate: 0.36,
  yawResponse: 4,
  levelRate: 1.3,
  pitchLimits: [-0.36, 0.2], // the propellers swivel only so far: the fleet's slowest flier, near 60 kt
  bankLimit: 0.3,
  groundClearance: 9.1,      // gondola wheel contact below the envelope's centre line
  footprint: [1.6, 4],
  maxTouchdownSpeed: 4,
  maxTouchdownSink: 1.5,
  aerobatic: false,
};
const pct = v => Math.round(v * 100), knots = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const airship = {
  id: 'airship', name: 'Velaro Z12', type: 'Semi-rigid airship', registration: 'A-VZ12', badge: 'SHIP',
  engine: 'rotor', landing: { speed: 0 }, landingGear: 'wheels',
  // Three slow, broad ducted propellers: a low, soft beat.
  rotor: { blades: 4, rate: 14, turbine: 260 },
  summary: 'Velaro Z12 · semi-rigid airship',
  choice: 'A 62 m airship with swivelling propellers. Floats, hovers and cruises near 60 kt.',
  help: `An original semi-rigid airship flown like a slow helicopter. ${pct(flight.hoverCollective)}% collective trims it to float level; Shift and Ctrl make it rise and sink. Push W and the side and stern propellers swivel forward while the envelope stays nearly level, for a cruise near 60 kt. A / D bank a little, Q / E turn, Space holds position, altitude and heading. Touch down below ${knots(flight.maxTouchdownSpeed)} knots and ${fpm(flight.maxTouchdownSink)} ft/min on the gondola wheels. All performance is fictional arcade tuning.`,
  runwayHint: `Raise collective with Shift to float off · ${pct(flight.hoverCollective)}% trims it level · wheels fixed`,
  speedScale: 70, cameraScale: 4.2, cockpitOffset: [-0.4, -7.2, -6.6],
  flight,
};
