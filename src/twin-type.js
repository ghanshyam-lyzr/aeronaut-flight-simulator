// Merla D4: an original low-wing piston twin. Every value is arcade tuning for Alpine Field, not operating data.
const flight = {
  cruiseSpeed: 97.12,    // ~189 kt: 28 + 0.72 × 96 with the gear tucked away
  cruiseThrottle: 0.72, throttleRate: 0.3, spoolUp: 2.6, spoolCruise: 3.4,
  idleSpeed: 28, thrustSpeed: 96, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 20, maxSpeed: 150, speedRate: 0.25, maxAcceleration: 5,
  flapDrag: 5, gearDrag: 4, bankDrag: 6, climbDrag: 44, diveGain: 32,
  stallSpeed: 36,        // ~70 kt clean; each flap stage lowers it by 4 m/s
  flapStallGain: 4, pitchRate: 0.3, pitchResponse: 4,
  rollRate: 0.85, rollResponse: 4.5, yawRate: 0.22, pitchLimits: [-0.5, 0.42], bankLimit: 1.05,
  aerobatic: false, autopilotGain: 1, groundThrust: 92, groundRate: 0.22,
  rotateSpeed: 42,       // ~74 kt with 15° flaps
  maxTouchdownSpeed: 58, // ~113 kt
  maxTouchdownSink: 3.2, // ~630 ft/min
};
const kt = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const twin = {
  id: 'twin', name: 'Merla D4', type: 'Light piston twin', registration: 'A-MD04', badge: 'TWIN',
  engine: 'piston', landing: { speed: 45 },
  // Two flat-six engines turning counter-rotating props: a fuller, slightly lower note than the singles.
  propVoice: { pitch: 0.92, level: 1.25 },
  summary: 'Merla D4 · light piston twin',
  choice: `Low wing, two counter-rotating props, six seats, retractable gear. Brisk ${kt(flight.cruiseSpeed)} kt touring.`,
  help: `An original six-seat touring twin with two piston engines turning counter-rotating three-blade props. Both engines answer together on one throttle. Use 15° flaps and rotate near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt, then raise the tricycle gear with G once climbing. Approach at ${kt(45)} kt with gear down and full flaps, and touch down below ${kt(flight.maxTouchdownSpeed)} kt and ${fpm(flight.maxTouchdownSink)} ft/min. All performance is fictional arcade tuning.`,
  runwayHint: `Runway 36 · F for 15° flaps, Shift for power, hold S near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt · G raises the gear`,
  speedScale: 270, groundClearance: 2.475, cameraScale: 0.95, cockpitOffset: [-0.3, 0.6, -2.2],
  flight,
};
