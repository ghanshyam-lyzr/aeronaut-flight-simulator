import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/barlow-condensed/500.css';
import { defaults, change, percent, scope } from './model.js';

const $ = selector => document.querySelector(selector);
let state = defaults();
function render(announce = false) {
  const mix = scope(state);
  $('#flight-sound').checked = !state.muted;
  for (const key of ['master', 'continuous']) {
    $(`#${key}`).value = Math.round(state[key] * 100);
    $(`#${key}`).setAttribute('aria-valuetext', `${percent(state[key])} setting`);
    $(`#${key}-value`).textContent = percent(state[key]);
  }
  $('#mute-note').textContent = state.muted ? 'Off · You can adjust levels before turning sound on.' : 'On · Turn off to silence every sound.';
  $('#scope-title').textContent = mix.title;
  $('#scope-note').textContent = mix.note;
  $('#continuous-scope').textContent = mix.continuous;
  $('#cues-scope').textContent = mix.cues;
  if (announce) $('#announcement').textContent = `${mix.title}. Master volume ${percent(state.master)}. Engine and wind ${percent(state.continuous)}. ${mix.cues}.`;
}
$('#flight-sound').addEventListener('change', event => { state = change(state, 'muted', !event.target.checked); render(true); });
for (const key of ['master', 'continuous']) {
  $(`#${key}`).addEventListener('input', event => { state = change(state, key, Number(event.target.value) / 100); render(); });
  $(`#${key}`).addEventListener('change', () => render(true));
}
$('#restore').addEventListener('click', () => { state = defaults(); render(true); });
render();
