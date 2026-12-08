import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/barlow-condensed/400.css';

const $ = s => document.querySelector(s);
const fixtures = {
  jet: { speed:'194', altitude:'5,500', agl:'2,001 ft AGL', vertical:'−850', trend:'Descending', heading:'359', cardinal:'North', force:'1.0', power:'Throttle' },
  helicopter: { speed:'85', altitude:'4,250', agl:'752 ft AGL', vertical:'+450', trend:'Climbing', heading:'018', cardinal:'North-northeast', force:'0.8', power:'Collective' },
  stress: { speed:'320', altitude:'60,000', agl:'−1,234 ft AGL', vertical:'−12,345', trend:'Descending rapidly', heading:'359', cardinal:'North-northwest', force:'−2.5', power:'Collective' },
};
let targets = { heading:null, altitude:null }, editing = null, opener = null;
for (const radio of document.querySelectorAll('[name=text-size]')) radio.addEventListener('change', () => {
  $('.deck').dataset.size = radio.value;
  $('#announcement').textContent = `${radio.value === 'larger' ? 'Larger' : 'Default'} instrument text. Sample readings and targets unchanged.`;
});
$('#fixture').addEventListener('change', event => {
  const fixture = fixtures[event.target.value];
  for (const element of document.querySelectorAll('[data-value]')) element.textContent = fixture[element.dataset.value];
  $('#power-label').textContent = fixture.power;
  $('#announcement').textContent = `${event.target.selectedOptions[0].textContent} fixture. Frozen readings only.`;
});
for (const button of document.querySelectorAll('[data-target]')) button.addEventListener('click', () => {
  opener = button; editing = button.dataset.target;
  const altitude = editing === 'altitude';
  $('#target-title').textContent = altitude ? 'Sample altitude target' : 'Sample heading target';
  $('#target-label').textContent = altitude ? 'Altitude in feet MSL (0–60,000)' : 'Heading in degrees (0–359)';
  $('#target-input').max = altitude ? 60000 : 359;
  $('#target-input').value = targets[editing] ?? (altitude ? 5500 : 359);
  $('#target-dialog').showModal(); $('#target-input').focus(); $('#target-input').select();
});
$('#target-cancel').addEventListener('click', () => $('#target-dialog').close());
$('#target-form').addEventListener('submit', event => {
  event.preventDefault();
  const value = Number($('#target-input').value);
  targets[editing] = value;
  opener.textContent = editing === 'altitude' ? `Target ${value.toLocaleString('en-US')} ft` : `Target ${String(value).padStart(3,'0')}°`;
  $('#target-dialog').close();
});
$('#target-dialog').addEventListener('close', () => { opener?.focus(); editing = null; });
$('#sample-power').addEventListener('input', event => { $('#power-value').textContent = event.target.value; });
$('#sample-pause').addEventListener('click', () => {
  const paused = $('#sample-pause').getAttribute('aria-pressed') !== 'true';
  $('#sample-pause').setAttribute('aria-pressed',String(paused));
  $('#sample-pause').textContent = paused ? 'Resume sample' : 'Pause sample';
  $('#sample-status').textContent = paused ? 'Sample · Paused' : 'Sample · Flying';
});
await document.fonts.ready;
// Read-only snapshot for the isolated proposal's browser evidence.
window.instrumentTextSample = () => ({ size:$('.deck').dataset.size, fixture:$('#fixture').value, targets:{...targets}, paused:$('#sample-pause').getAttribute('aria-pressed')==='true', power:Number($('#sample-power').value) });
