import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/barlow-condensed/500.css';

// Fictional snapshots for reviewing the interaction. No simulator, storage or scoring imports.
const samples = {
  landing: {
    mode: 'Landing mission', aircraft: 'Mira T2', destination: 'Alpine Field · runway 36',
    progress: 'Final approach', start: 'Final approach', time: '00:23', clock: 'Attempt time',
    intro: 'Your approach is right where you left it.', resume: 'Resume approach', restart: 'Restart landing attempt',
    question: 'Restart this landing attempt?',
    consequence: 'Return to the start of this approach at Alpine Field, runway 36, in the Mira T2. Attempt time and progress reset. This attempt ends.',
  },
  course: {
    mode: 'Checkpoint course', aircraft: 'Mira T2', destination: 'Lake Azure gates',
    progress: 'Gate 3 of 6', start: 'Gate 1 of 6', time: '00:41.2', clock: 'Course time',
    intro: 'Your next gate is still ahead of you.', resume: 'Resume course', restart: 'Restart course',
    question: 'Restart this course attempt?',
    consequence: 'Return to gate 1 of the Lake Azure gates in the Mira T2. Course time and gate progress reset. This attempt ends.',
  },
  free: {
    mode: 'Free flight', aircraft: 'Vela J8', destination: 'Alpine Valley',
    progress: 'Exploring the valley', start: 'Fresh start in the air', time: '07:42', clock: 'Flight time',
    intro: 'Take a breath. The valley can wait.', resume: 'Resume flight', restart: 'Restart flight',
    question: 'Restart this free flight?',
    consequence: 'Start again in the air with the Vela J8. Current flight time and distance reset. Flights lasting at least 10 seconds are added to this browser’s flight log.',
  },
};
const $ = id => document.getElementById(id);
const dialog = $('confirmation');
let sample = samples.landing;
let paused = true;
let restarted = false;
let returnFocus = null;
function render() {
  $('flight-card').dataset.state = paused ? 'paused' : restarted ? 'restarted' : 'resumed';
  $('mode-label').textContent = sample.mode;
  $('card-title').textContent = paused ? 'Flight paused.' : restarted ? 'A fresh start.' : 'Back to your flight.';
  $('card-intro').textContent = paused ? sample.intro : 'You can pause again whenever you need.';
  $('clock-label').textContent = sample.clock;
  $('clock').textContent = restarted ? '00:00' : sample.time;
  $('state-label').textContent = paused ? 'Paused' : 'In flight';
  $('context').innerHTML = [['Aircraft', sample.aircraft], ['Location / activity', sample.destination], ['Progress', restarted ? sample.start : sample.progress]].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  $('resume-note').hidden = !paused;
  $('paused-actions').hidden = !paused;
  $('pause-again').hidden = paused;
  $('resume').innerHTML = `${sample.resume} <kbd>P</kbd>`;
  $('restart').innerHTML = `${sample.restart}… <kbd>R</kbd>`;
  $('confirm-title').textContent = sample.question;
  $('consequence').textContent = sample.consequence;
  $('confirm-restart').textContent = sample.restart;
  dialog.querySelector('[value="cancel"]').textContent = $('scenario').value === 'free' ? 'Keep this flight' : 'Keep this attempt';
}
function resume() {
  paused = false;
  render();
  $('status').textContent = `${sample.resume} selected. Sample progress is unchanged.`;
  $('pause-again').focus();
}
function pause() {
  paused = true;
  render();
  $('status').textContent = 'Flight paused on this page.';
  $('resume').focus();
}
function requestRestart() {
  if (!paused || dialog.open) return;
  returnFocus = document.activeElement;
  dialog.returnValue = '';
  dialog.showModal();
}
$('resume').addEventListener('click', resume);
$('pause-again').addEventListener('click', pause);
$('restart').addEventListener('click', requestRestart);
// Keep the confirmation's two actions in one keyboard loop, including at the
// native dialog boundary where Chromium otherwise moves focus to browser chrome.
dialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) return;
  const first = dialog.querySelector('[value="cancel"]');
  const last = $('confirm-restart');
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'restart') {
    restarted = true;
    paused = false;
    render();
    $('status').textContent = `${sample.restart} confirmed. Sample progress reset.`;
    $('pause-again').focus();
  } else {
    $('status').textContent = 'Restart cancelled. Your sample flight stays paused.';
    returnFocus?.focus();
  }
});
$('scenario').addEventListener('change', event => {
  sample = samples[event.target.value];
  restarted = false;
  paused = true;
  $('status').textContent = 'Sample scenario changed. No real flight was changed.';
  render();
});
window.addEventListener('keydown', event => {
  if (dialog.open || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target.closest('input,select,textarea,[contenteditable]')) return;
  if (event.code === 'KeyR' && paused) {
    event.preventDefault();
    requestRestart();
  } else if (event.code === 'KeyP') {
    event.preventDefault();
    paused ? resume() : pause();
  }
});
render();
