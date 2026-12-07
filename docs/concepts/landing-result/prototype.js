import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/barlow-condensed/500.css';
import { samples, comparisons } from './samples.js';

const $ = id => document.getElementById(id);
for (const [value, sample] of Object.entries(samples)) $('scenario').add(new Option(sample.label, value));
const format = (value, row) => `${(value * row.factor).toFixed(row.decimals)}${row.unit === '°' ? '' : ' '}${row.unit}`;
function render() {
  const sample = samples[$('scenario').value];
  $('outcome').textContent = sample.outcome === 'success' ? 'Mission complete' : 'Attempt ended';
  $('title').textContent = sample.outcome === 'success' ? 'Welcome to Alpine Field.' : 'Landing not completed.';
  $('reason').textContent = sample.reason;
  $('interpretation-title').textContent = sample.heading;
  $('explanation').textContent = sample.explanation;
  $('phases').innerHTML = ['Approach', 'Touchdown', 'Rollout'].map((label, index) => {
    const text = sample.outcome === 'success' || index < sample.phase ? 'Complete' : index === sample.phase ? 'Attempt ended' : 'Not reached';
    return `<li data-current="${index === sample.phase}"><span>${label}</span><small>${text}</small></li>`;
  }).join('');
  $('readings').innerHTML = comparisons(sample.touchdown).map(row => `<tr data-reading="${row.id}" data-comparison="${row.status}"><th scope="row">${row.label}</th><td class="reading">${row.status === 'unknown' ? '<span class="missing">Not recorded</span>' : format(row.value, row)}</td><td class="requirement">${row.inclusive ? 'At most' : 'Below'} ${format(row.limit, row)}</td><td><span class="comparison">${{ unknown: 'No reading', within: 'Within limit', outside: 'Outside limit' }[row.status]}</span></td></tr>`).join('');
  $('requirements').open = false;
}
$('scenario').addEventListener('change', () => { render(); $('action-state').textContent = 'Sample result changed. No flight was changed.'; });
for (const id of ['retry', 'exit']) $(id).addEventListener('click', () => {
  const sample = samples[$('scenario').value];
  $('action-state').textContent = `${id === 'retry' ? 'Retry landing' : 'Return to free flight'} selected for “${sample.label}”. This proposal did not start or change a flight.`;
});
render();
