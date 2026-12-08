// Strale W4: an original radial-engine warbird. Every value is arcade tuning for Alpine Field, not operating data.
const flight = {
  cruiseSpeed: 123.6,    // ~240 kt: 30 + 0.72 × 130 with the gear tucked away
  cruiseThrottle: 0.72, throttleRate: 0.4, spoolUp: 3, spoolCruise: 3.8,
  idleSpeed: 30, thrustSpeed: 130, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 22, maxSpeed: 185, speedRate: 0.3, maxAcceleration: 6.5,
  flapDrag: 5, gearDrag: 5, bankDrag: 7, climbDrag: 60, diveGain: 40,
  stallSpeed: 42,        // ~82 kt clean; each flap stage lowers it by 4 m/s
  flapStallGain: 4, pitchRate: 0.75, pitchResponse: 6,
  rollRate: 2.2, rollResponse: 6.5, yawRate: 0.35,
  pitchLimits: null, bankLimit: null,
  aerobatic: true,       // free body-axis attitude once airborne: loops, rolls and inverted flight
  autopilotGain: 0.6, groundThrust: 105, groundRate: 0.2,
  rotateSpeed: 48,       // ~86 kt with 15° flaps
  maxTouchdownSpeed: 62, // ~121 kt
  maxTouchdownSink: 3.3, // ~650 ft/min
};
const kt = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const warbird = {
  id: 'warbird', name: 'Strale W4', type: 'Radial-engine warbird', registration: 'A-SW04', badge: 'WARB',
  engine: 'piston', landing: { speed: 50 },
  // A big nine-cylinder radial: a lower, heavier beat than any other piston in the fleet.
  propVoice: { pitch: 0.78, level: 1.35 },
  summary: 'Strale W4 · radial-engine warbird',
  choice: `Big radial cowl, four-blade prop, bubble canopy, retractable tailwheel gear. Free loops and rolls at ${kt(flight.cruiseSpeed)} kt.`,
  help: `An original single-seat piston fighter in the classic mould, with free loops, rolls and inverted flight once airborne; release the controls to hold the attitude, Space recovers to level flight. The big radial answers power changes quickly. Use 15° flaps and rotate near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt; raise the wide-track tailwheel gear with G once climbing. Approach at ${kt(50)} kt with gear down and full flaps, and touch down below ${kt(flight.maxTouchdownSpeed)} kt and ${fpm(flight.maxTouchdownSink)} ft/min. The tall nose hides the runway on the ground and in the flare, so look along its side. All performance is fictional arcade tuning.`,
  runwayHint: `Runway 36 · F for 15° flaps, Shift for power, hold S near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt · G raises the gear`,
  speedScale: 360, groundClearance: 2.875, cameraScale: 0.78, cockpitOffset: [0, 0.95, 0.1],
  flight,
};
