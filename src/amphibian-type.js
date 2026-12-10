// Ondine A6: an original single-turboprop amphibian on twin floats with wheels that retract into them. It lands on
// runways with the wheels down and on the lakes with them up (src/flight.js: water takes an amphibian's hull, wheels
// up). Every value is arcade tuning for Alpine Field and Lake Azure, not operating data.
const flight = {
  cruiseSpeed: 60.32,    // ~117 kt: the big floats cost the turboprop some 30 kt
  cruiseThrottle: 0.72, throttleRate: 0.26, spoolUp: 0.8, spoolCruise: 1.3,
  idleSpeed: 20, thrustSpeed: 56, afterburnerFrom: null, afterburnerSpeed: 0,
  minSpeed: 14, maxSpeed: 96, speedRate: 0.24, maxAcceleration: 4,
  flapDrag: 5, gearDrag: 2.5, bankDrag: 5, climbDrag: 36, diveGain: 25,
  stallSpeed: 29, flapStallGain: 4, pitchRate: 0.22, pitchResponse: 3.4,
  rollRate: 0.55, rollResponse: 3.8, yawRate: 0.18, pitchLimits: [-0.5, 0.44], bankLimit: 1,
  aerobatic: false, autopilotGain: 1, groundThrust: 60, groundRate: 0.26, rotateSpeed: 31,
  maxTouchdownSpeed: 44, maxTouchdownSink: 3.2,
  amphibian: true,       // a gentle touchdown on water is a landing when the wheels are up
};
const kt = v => Math.round(v * 1.94384), fpm = v => Math.round(v * 196.85 / 10) * 10;

export const amphibian = {
  id: 'amphibian', name: 'Ondine A6', type: 'Amphibious floatplane', registration: 'A-ON06', badge: 'AMPH',
  engine: 'turboprop', landing: { speed: 36 },
  summary: 'Ondine A6 · amphibious floatplane',
  choice: `High wing, big twin floats with wheels inside. Lands on runways and on the lakes. ${kt(flight.cruiseSpeed)} kt.`,
  help: `An original turboprop on amphibious floats. On a runway fly it with the wheels down; to land on a lake, raise them with G first: water takes the floats only with the wheels up, and wheels down in the water flip it. Use 15° flaps and rotate near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt; on water it rises onto the step as it accelerates. Approach at ${kt(36)} kt and touch down below ${kt(flight.maxTouchdownSpeed)} kt and ${fpm(flight.maxTouchdownSink)} ft/min. All performance is fictional arcade tuning.`,
  runwayHint: `Runway 36 · F for 15° flaps, full power, hold S near ${kt(flight.rotateSpeed - flight.flapStallGain)} kt · G raises the wheels for a lake landing`,
  speedScale: 200, groundClearance: 3.575, cameraScale: 1.1, cockpitOffset: [-0.35, 0.6, -2.2],
  flight,
};
