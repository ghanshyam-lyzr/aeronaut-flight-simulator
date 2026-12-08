// Ardea G2 is an original tandem two-seat autogyro. All numbers are arcade tuning, not operating data.
const flight = {
  cruiseSpeed: 35.42, // 69 kt: 12 + 0.72 × 36 − 2.5 fixed-gear/rotor drag
  cruiseThrottle: 0.72, throttleRate: 0.36, spoolUp: 3.2, spoolCruise: 3.8,
  idleSpeed: 12, thrustSpeed: 36, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 8, maxSpeed: 56, speedRate: 0.3, maxAcceleration: 3,
  flapDrag: 0, gearDrag: 2.5, bankDrag: 4.5, climbDrag: 26, diveGain: 18,
  stallSpeed: 12,     // ~23 kt: the free rotor keeps lifting far below a wing's stall
  flapStallGain: 0, pitchRate: 0.3, pitchResponse: 4.2,
  rollRate: 0.8, rollResponse: 4.6, yawRate: 0.3, pitchLimits: [-0.5, 0.45], bankLimit: 1,
  aerobatic: false, autopilotGain: 1.1, groundThrust: 32, groundRate: 0.1,
  rotateSpeed: 15,    // ~29 kt once the rotor has spun up on the roll
  maxTouchdownSpeed: 32, maxTouchdownSink: 2.8,
};
const kt = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const gyro = {
  id: 'gyro', name: 'Ardea G2', type: 'Tandem autogyro', registration: 'A-AG02', badge: 'GYRO',
  engine: 'piston', fixedGear: true, noFlaps: true, landing: { speed: 26 },
  // A small boxer engine behind the seats: a busier, lighter note than the touring singles.
  propVoice: { pitch: 1.45, level: 0.8 },
  summary: 'Ardea G2 · tandem autogyro',
  choice: `Free-spinning rotor, pusher prop, open tandem seats. Slow, steady sightseeing at ${kt(flight.cruiseSpeed)} kt.`,
  help: `An original two-seat gyroplane: the engine only pushes, while airflow keeps the two-blade rotor turning and lifting. Fixed tricycle gear stays down and there are no flaps. Full power, rotate near ${kt(flight.rotateSpeed)} kt for a very short roll; approach at ${kt(26)} kt and touch down below ${kt(flight.maxTouchdownSpeed)} kt and ${fpm(flight.maxTouchdownSink)} ft/min. The rotor keeps lifting down to about ${kt(flight.stallSpeed)} kt, but steep turns still cost height. All performance is fictional arcade tuning.`,
  runwayHint: `Runway 36 · Shift for full power, hold S near ${kt(flight.rotateSpeed)} kt · fixed gear, no flaps`,
  speedScale: 120, groundClearance: 2.275, cameraScale: 0.75, cockpitOffset: [0, 0.55, -0.95],
  flight,
};
