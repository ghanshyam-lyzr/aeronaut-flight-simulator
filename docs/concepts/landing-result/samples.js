import { aircraftType } from '../../../src/fleet.js';
import { AIRFIELD } from '../../../src/airfield.js';
import { landingProfile, TOUCHDOWN_ATTITUDE } from '../../../src/landing-mission.js';

export const aircraft = aircraftType('trainer');
export const field = AIRFIELD;
export const profile = landingProfile(aircraft);
const snapshot = (sink, alignment = 3.2) => ({ sink, speed: 32, alignment, cross: 1.4, along: 220, gearDown: true, flaps: 2, stalled: false, bank: 0, pitch: 0 });
export const samples = {
  hard: { label: 'Hard touchdown', outcome: 'failed', phase: 1,
    reason: 'Unsafe touchdown speed or sink rate',
    heading: 'The sink rate was outside its limit.',
    explanation: 'Touchdown speed was within its limit. The recorded sink rate was not. This attempt ended at touchdown.',
    touchdown: snapshot(4) },
  rollout: { label: 'Rollout failure', outcome: 'failed', phase: 2,
    reason: 'Left the runway during rollout',
    heading: 'Touchdown is only the first part.',
    explanation: 'All four shown readings were within their limits. This attempt ended after touchdown when the aircraft left the runway.',
    touchdown: snapshot(2.1, 4.1) },
  none: { label: 'No touchdown', outcome: 'failed', phase: 0,
    reason: 'Runway passed · retry the approach',
    heading: 'No touchdown was recorded.',
    explanation: 'The aircraft passed the runway before a touchdown was recorded. There are no touchdown readings to compare.',
    touchdown: null },
  complete: { label: 'Landing complete', outcome: 'success', phase: 2,
    reason: 'Safe touchdown and controlled rollout on runway 36.',
    heading: 'Touchdown and rollout complete.',
    explanation: 'The recorded result includes the rollout. These readings describe the touchdown; they are not a separate grade.',
    touchdown: snapshot(1.7, 2.1) },
  boundary: { label: 'At the sink limit', outcome: 'failed', phase: 1,
    reason: 'Unsafe touchdown speed or sink rate',
    heading: 'At the sink limit is outside the target.',
    explanation: 'Sink must be strictly below its limit. Rounded readings can look equal; that does not mean the requirement was met.',
    touchdown: snapshot(profile.maxSink) },
};
export function comparisons(touchdown) {
  return [
    { id: 'sink', label: 'Touchdown sink', value: touchdown?.sink, limit: profile.maxSink, factor: 196.85, unit: 'fpm', decimals: 0, inclusive: false },
    { id: 'speed', label: 'Touchdown speed', value: touchdown?.speed, limit: profile.maxSpeed, factor: 1.94384, unit: 'kt', decimals: 0, inclusive: false },
    { id: 'alignment', label: 'Runway alignment', value: touchdown?.alignment, limit: TOUCHDOWN_ATTITUDE.alignment, factor: 1, unit: '°', decimals: 1, inclusive: true },
    { id: 'cross', label: 'Centreline offset', value: Number.isFinite(touchdown?.cross) ? Math.abs(touchdown.cross) : null, limit: field.runwayWidth / 2 - 3, factor: 1, unit: 'm', decimals: 1, inclusive: true },
  ].map(row => ({ ...row, status: !Number.isFinite(row.value) ? 'unknown' : (row.inclusive ? row.value <= row.limit : row.value < row.limit) ? 'within' : 'outside' }));
}
