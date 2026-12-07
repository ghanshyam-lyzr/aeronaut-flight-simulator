import assert from 'node:assert/strict';
import { defaultSettings } from '../../../src/settings.js';
import { defaults, change, scope } from './model.js';

const checks = [];
const check = (name, verify) => { verify(); checks.push({ name, passed: true }); };
check('Uses existing master defaults and unchanged sustained mix', () => assert.deepEqual(defaults(), { master: defaultSettings().volume, muted: defaultSettings().muted, continuous: 1 }));
let mix = change(change(defaults(), 'master', .75), 'continuous', .3);
check('Preparing a muted mix retains both independent settings', () => assert.deepEqual(mix, { master: .75, continuous: .3, muted: true }));
mix = change(mix, 'muted', false);
check('Enabling sound retains the prepared mix and warning scope', () => { assert.equal(mix.master, .75); assert.equal(mix.continuous, .3); assert.match(scope(mix).cues, /^Follows master/); });
check('Continuous zero retains warning route; master zero silences it', () => { assert.match(scope(change(mix, 'continuous', 0)).cues, /^Follows master/); assert.match(scope(change(mix, 'master', 0)).cues, /^Silent/); });
check('Master mute silences both routes without altering settings', () => { const muted = change(mix, 'muted', true); assert.match(scope(muted).continuous, /^Silent/); assert.match(scope(muted).cues, /^Silent/); assert.equal(muted.master, .75); assert.equal(muted.continuous, .3); });
check('Bounds, steps and invalid changes cannot corrupt the model', () => { assert.equal(change(mix, 'master', 9).master, 1); assert.equal(change(mix, 'continuous', -2).continuous, 0); assert.equal(change(mix, 'continuous', .324).continuous, .3); for (const bad of [NaN, Infinity, null, {}, '']) assert.equal(change(mix, 'master', bad).master, .75); assert.equal(change(mix, 'muted', 'false'), mix); assert.equal(change(mix, 'unknown', 1), mix); });
check('Defaults are fresh and restoring cannot mutate a prior mix', () => { const restored = defaults(); restored.master = 0; assert.equal(defaults().master, defaultSettings().volume); assert.equal(mix.master, .75); });
console.log(JSON.stringify({ command: 'node docs/concepts/sound-balance/verify-model.mjs', checks, passed: true }, null, 2));
