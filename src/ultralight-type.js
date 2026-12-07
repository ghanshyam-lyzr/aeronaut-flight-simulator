// Sova U1 is an original open-frame pusher ultralight. All numbers are arcade tuning, not operating data.
const flight = {
  cruiseSpeed: 30.54, // 59 kt: 10 + 0.72 × 32 − 2.5 fixed-gear/frame drag
  cruiseThrottle: 0.72, throttleRate: 0.36, spoolUp: 3.4, spoolCruise: 4,
  idleSpeed: 10, thrustSpeed: 32, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 9, maxSpeed: 48, speedRate: 0.34, maxAcceleration: 2.6,
  flapDrag: 0, gearDrag: 2.5, bankDrag: 3.5, climbDrag: 22, diveGain: 16,
  stallSpeed: 16.5, flapStallGain: 0, pitchRate: 0.25, pitchResponse: 4,
  rollRate: 0.62, rollResponse: 4.2, yawRate: 0.25, pitchLimits: [-0.5, 0.45], bankLimit: 1,
  aerobatic: false, autopilotGain: 1.1, groundThrust: 36, groundRate: 0.32,
  rotateSpeed: 20, maxTouchdownSpeed: 34, maxTouchdownSink: 2.7,
};
const kt = v => Math.round(v * 1.94384);

export const ultralight = {
  id: 'ultralight', name: 'Sova U1', type: 'Open-frame ultralight', registration: 'A-SU01', badge: 'ULTR',
  engine: 'piston', fixedGear: true, noFlaps: true, landing: { speed: 26 },
  propVoice: { pitch: 1.65, level: 0.6 },
  summary: 'Sova U1 · open-frame ultralight',
  choice: `Open seat, braced parasol wing, rear pusher prop. Gentle sightseeing at ${kt(flight.cruiseSpeed)} kt.`,
  help: `An original single-seat ultralight for slow sightseeing, with a rear pusher prop and open twin-boom frame. Fixed tricycle gear is always down and there are no flaps. Full power, rotate near ${kt(flight.rotateSpeed)} kt; approach at ${kt(26)} kt and touch down below ${kt(flight.maxTouchdownSpeed)} kt and 530 ft/min. Its clean stall is near ${kt(flight.stallSpeed)} kt, so keep power in turns. Pitch and bank are limited and ease towards level when released. All performance is fictional arcade tuning.`,
  runwayHint: `Runway 36 · Shift for full power, hold S near ${kt(flight.rotateSpeed)} kt · fixed gear, no flaps`,
  speedScale: 100, groundClearance: 1.725, cameraScale: 0.65, cockpitOffset: [0, 0.42, -0.65],
  flight,
};
