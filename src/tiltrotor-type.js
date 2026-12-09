// Corvara V2: an original light tiltrotor. It flies on the shared rotorcraft model, with nacelles that tilt forward as the
// cyclic does so the fuselage stays near level. Every value is arcade tuning for Alpine Field, not operating data.
const flight = {
  rotorcraft: true,
  cruiseSpeed: 0,
  cruiseThrottle: 0.6,
  throttleRate: 0.2,
  hoverCollective: 0.6,
  collectiveResponse: 2.4,
  rotorSpinUp: 0.75,        // two large proprotors spin up between the Laret H4 and the Sorna H8
  rotorSpinDown: 0.26,
  pitchRate: 0.42,
  pitchResponse: 4.6,
  rollRate: 0.42,
  rollResponse: 4.6,
  yawRate: 0.42,
  yawResponse: 4,
  levelRate: 1.3,
  pitchLimits: [-0.75, 0.38], // the nacelles tilt far forward: the fleet's fastest rotorcraft, about 115 kt
  bankLimit: 0.5,
  groundClearance: 1.62,    // tyre contact below the model origin
  footprint: [1.35, 2.3],
  maxTouchdownSpeed: 5,
  maxTouchdownSink: 2,
  aerobatic: false,
};
const pct = v => Math.round(v * 100), knots = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const tiltrotor = {
  id: 'tiltrotor', name: 'Corvara V2', type: 'Light tiltrotor', registration: 'A-CV02', badge: 'TILT',
  engine: 'rotor', landing: { speed: 0 }, landingGear: 'wheels',
  // Two big three-blade proprotors at the wingtips: a quicker, higher beat than the heavy tandem.
  rotor: { blades: 3, rate: 30, turbine: 520 },
  summary: 'Corvara V2 · light tiltrotor',
  choice: 'Wingtip proprotors that tilt forward as you fly. Hovers, then flies near 115 kt.',
  help: `An original light tiltrotor flown like a helicopter. ${pct(flight.hoverCollective)}% collective holds a level hover; let both proprotors spin up from a ground start. Push W and the wingtip nacelles tilt forward while the cabin stays nearly level, so it accelerates well past the other helicopters, to about 115 kt at full forward tilt. A / D bank, Q / E turn, Space brakes to a hover and holds position, altitude and heading. Touch down level below ${knots(flight.maxTouchdownSpeed)} knots and ${fpm(flight.maxTouchdownSink)} ft/min on the fixed wheels. It flies in helicopter and conversion mode only; all performance is fictional arcade tuning.`,
  runwayHint: `Raise collective with Shift and let both proprotors spin up · ${pct(flight.hoverCollective)}% hovers · wheels fixed`,
  speedScale: 140, cameraScale: 1.25, cockpitOffset: [-0.35, 0.6, -4.3],
  flight,
};
