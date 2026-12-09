// Alcyon T5: an original tandem-seat jet trainer. Every value is arcade tuning for Alpine Field, not operating data.
const flight = {
  cruiseSpeed: 144.4,    // ~281 kt: 40 + 0.72 × 145
  cruiseThrottle: 0.72, throttleRate: 0.3, spoolUp: 0.6, spoolCruise: 1.4,
  idleSpeed: 40, thrustSpeed: 145, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 26, maxSpeed: 220, speedRate: 0.25, maxAcceleration: 8,
  flapDrag: 5, gearDrag: 5, bankDrag: 8, climbDrag: 85, diveGain: 45,
  stallSpeed: 46,        // ~89 kt clean; each flap stage lowers it by 4 m/s
  flapStallGain: 4, pitchRate: 0.7, pitchResponse: 6,
  rollRate: 2.4, rollResponse: 6.5, yawRate: 0.3,
  pitchLimits: null, bankLimit: null,
  aerobatic: true,       // free loops and rolls, gentler than the fighters
  autopilotGain: 0.5, groundThrust: 110, groundRate: 0.12,
  rotateSpeed: 52,       // ~93 kt with 15° flaps
  maxTouchdownSpeed: 70, // ~136 kt
  maxTouchdownSink: 3.5, // ~690 ft/min
};
const kt = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const jettrainer = {
  id: 'jettrainer', name: 'Alcyon T5', type: 'Tandem jet trainer', registration: 'A-AT05', badge: 'JTRN',
  engine: 'turbofan', landing: { speed: 58 },
  summary: 'Alcyon T5 · tandem jet trainer',
  choice: `Tandem bubble canopy, cheek intakes, one turbofan. Free loops and rolls at ${kt(flight.cruiseSpeed)} kt.`,
  help: `An original two-seat jet trainer: the step between the props and the fighters. Its single turbofan spools over a few seconds, so lead power changes. Free loops, rolls and inverted flight once airborne; release the controls to hold the attitude, Space recovers to level flight. Use 15° flaps and rotate near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt, then raise the gear with G. Approach near ${kt(58)} kt with gear down and full flaps, and touch down below ${kt(flight.maxTouchdownSpeed)} kt and ${fpm(flight.maxTouchdownSink)} ft/min. All performance is fictional arcade tuning.`,
  runwayHint: `Runway 36 · F for 15° flaps, full power with Shift, hold S near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt`,
  speedScale: 440, groundClearance: 2.375, cameraScale: 0.9, cockpitOffset: [0, 0.85, -2.3],
  flight,
};
