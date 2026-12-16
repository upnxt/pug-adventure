// A page for listening to every sound on its own. Not part of the game.
import { ACTIONS } from '../pug/motions.js';
import { SAMPLES } from './samples.js';
import { Sound } from './sound.js';
import { LOOPS, SOUNDS } from './synth.js';
import { SONGS } from './music.js';

const sound = new Sound();
sound.setMuted(false);
sound.setMusicOff(false);
const main = document.querySelector('main');

function section(title, names, press) {
  const h = document.createElement('h2'), row = document.createElement('div');
  h.textContent = title;
  for (const name of names) {
    const b = document.createElement('button');
    b.textContent = name;
    b.addEventListener('click', () => press(name, b));
    row.append(b);
  }
  main.append(h, row);
}

let playing = null;
section('Music', Object.keys(SONGS), (name, b) => {
  playing?.setAttribute('aria-pressed', false);
  const stop = playing === b;
  playing = stop ? null : b;
  if (!stop) b.setAttribute('aria-pressed', true);
  sound.music(stop ? null : name);
});
setInterval(() => sound.update(0), 100);
section('Whole actions, timed as in the game', Object.keys(ACTIONS), (name) => {
  for (const [at, cue] of ACTIONS[name].cues) setTimeout(() => sound.play(cue), at * 1000);
});
section('Real recordings', Object.keys(SAMPLES).filter((n) => !SAMPLES[n].loop), (name) => sound.play(name));
section('Made in code', Object.keys(SOUNDS), (name) => sound.play(name));
section('Long sounds', ['purr', ...Object.keys(LOOPS)], (name, b) => {
  const on = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', on);
  sound.loop(name, on ? 0.8 : 0);
});
