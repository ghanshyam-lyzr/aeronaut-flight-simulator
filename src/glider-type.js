// Sylph S15: an original pure sailplane with no engine of its own. It leaves the runway on an aerotow behind a tug and
// glides after the release. Every value is arcade tuning for Alpine Field, not operating data.
const flight = {
  // On tow the throttle stands for the rope's pull: src/aerotow.js sets it from the tug and pins it to 0 after the
  // release (the pilot has no power lever). The model itself stays the shared fixed-wing one.
  cruiseSpeed: 32,       // ~62 kt: the tow speed at the tow's cruise pull
  cruiseThrottle: 0.36, throttleRate: 0.3, spoolUp: 2.6, spoolCruise: 3.4,
  idleSpeed: 24, thrustSpeed: 22, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 10, maxSpeed: 70, speedRate: 0.28, maxAcceleration: 2,
  flapDrag: 3, gearDrag: 1, bankDrag: 3, climbDrag: 90, diveGain: 200,
  stallSpeed: 17,        // ~33 kt clean, ~31 kt with the landing flap
  flapStallGain: 1, pitchRate: 0.2, pitchResponse: 3.2, rollRate: 0.42, rollResponse: 2.6, yawRate: 0.16,
  pitchLimits: [-0.5, 0.42], bankLimit: 0.95, aerobatic: false, autopilotGain: 1.1,
  groundThrust: 40, groundRate: 0.28, rotateSpeed: 21,
  maxTouchdownSpeed: 30, maxTouchdownSink: 2.4,
  // A clean 15 m wing: off tow it trims 0.7° nose-down for a ~52 kt glide sinking near 120 ft/min (about 40:1).
  idleSink: 0.95, glidePitch: 0.012,
};
const kt = v => Math.round(v * 1.94384);

export const glider = {
  id: 'glider', name: 'Sylph S15', type: 'Sailplane on aerotow', registration: 'A-SY15', badge: 'SAIL',
  engine: 'piston', fixedGear: true, noEngine: true, landing: { speed: 25 },
  // There is no engine: on tow the sound is the tug ahead (quieter and lower); released, only the airflow is left.
  propVoice: { pitch: 0.85, level: 0.55, stopBelow: 0.05 },
  summary: 'Sylph S15 · sailplane, aerotow',
  choice: `Pure sailplane: a tug tows you up at ${kt(flight.cruiseSpeed)} kt, then you glide at about 52 kt, near 40:1.`,
  help: `An original 15 m sailplane with no engine. A take-off is an aerotow: the tug ahead pulls you down the runway and up; keep the nose just above the tug and press Y to release, or stay on until the tug waves you off about 400 m above the field. Released, the nose trims slightly low for a 52 kt glide sinking near 120 ft/min, about 40:1. There is no lift or thermal model, so every glide descends: plan the circuit from height and land with full flap at ${kt(25)} kt.`,
  runwayHint: 'Runway 36 · the tug pulls you up: hold the stick back near 41 kt · Y releases the rope',
  speedScale: 120, groundClearance: 1.395, cameraScale: 0.95, cockpitOffset: [0, 0.38, -1.5],
  flight,
};
