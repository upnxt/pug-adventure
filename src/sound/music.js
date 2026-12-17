// Plays the tunes very softly, on instruments made here: plucked strings, a felt
// piano, a music box and something between a flute and a whistle.
import { cached, hz, random, string } from './instruments.js';
import { METAL } from './metal.js';
import { TUNES } from './tunes.js';

/** Every tune there is: one for each place, and one for the skateboard. */
export const SONGS = { ...TUNES, skate: METAL };

const AHEAD = 0.4; // seconds of music to have ready
/** Sound dying away in a small warm room. */
const room = (ctx) => cached(ctx, 'room', () => {
  const length = Math.floor(ctx.sampleRate * 2.2), buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c), roll = random(c + 5);
    let low = 0;
    for (let i = 0; i < length; i++) {
      low += (roll() * 2 - 1 - low) * 0.22;
      out[i] = low * Math.exp((-5.2 * i) / length) * Math.min(1, i / 400);
    }
  }
  return buffer;
});

function pluck(s, t, note, loud, kind) {
  const src = s.ctx.createBufferSource(), g = s.ctx.createGain();
  src.buffer = string(s.ctx, note, kind);
  g.gain.value = loud;
  src.connect(g).connect(s.out);
  src.start(t);
}

function partials(s, t, note, loud, length, attack, parts, cutoff = 3000) {
  const warm = s.ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = cutoff;
  warm.connect(s.out);
  for (const [times, amount, fades, wave = 'sine'] of parts) {
    const o = s.ctx.createOscillator(), g = s.ctx.createGain();
    o.type = wave;
    o.frequency.value = hz(note) * times;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud * amount, t + attack);
    g.gain.setTargetAtTime(0, t + attack, (length * fades) / 4);
    o.connect(g).connect(warm);
    o.start(t);
    o.stop(t + attack + length * fades * 1.6);
  }
}

const INSTRUMENTS = {
  guitar: (s, t, n, loud) => pluck(s, t, n, loud * 0.5, { soft: 0.35, ring: 3.2 }),
  ukulele: (s, t, n, loud) => pluck(s, t, n + 12, loud * 0.4, { soft: 0.45, ring: 1.6 }),
  felt: (s, t, n, loud, length) => partials(s, t, n, loud * 0.42, Math.max(1.6, length * 1.5), 0.014, [[1, 1, 1], [2.002, 0.26, 0.6], [3.01, 0.08, 0.35], [4.03, 0.03, 0.2]], 1900),
  box: (s, t, n, loud) => partials(s, t, n, loud * 0.24, 2.4, 0.004, [[1, 1, 1], [3.93, 0.16, 0.22], [2.01, 0.12, 0.6]], 5200),
  flute: (s, t, n, loud, length) => {
    const o = s.ctx.createOscillator(), second = s.ctx.createOscillator(), g = s.ctx.createGain(), half = s.ctx.createGain(), wave = s.ctx.createOscillator(), depth = s.ctx.createGain();
    const end = t + length;
    o.frequency.value = hz(n);
    second.frequency.value = hz(n) * 2;
    half.gain.value = 0.1;
    // Vibrato that only arrives once the note has settled
    wave.frequency.value = 4.6;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(hz(n) * 0.0045, t + Math.min(0.9, length));
    wave.connect(depth);
    depth.connect(o.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud * 0.2, t + 0.13);
    g.gain.setValueAtTime(loud * 0.2, Math.max(t + 0.14, end - 0.2));
    g.gain.linearRampToValueAtTime(0, end + 0.22);
    o.connect(g);
    second.connect(half).connect(g);
    g.connect(s.out);
    for (const x of [o, second, wave]) {
      x.start(t);
      x.stop(end + 0.3);
    }
  },
};

/** A long soft chord underneath everything. */
function pad(s, t, notes, loud, length) {
  const warm = s.ctx.createBiquadFilter(), g = s.ctx.createGain();
  warm.type = 'lowpass';
  warm.frequency.value = 620;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud * 0.085, t + length * 0.4);
  g.gain.setValueAtTime(loud * 0.085, t + length * 0.75);
  g.gain.linearRampToValueAtTime(0, t + length * 1.3);
  warm.connect(g).connect(s.out);
  for (const n of notes) {
    for (const off of [-3, 3]) {
      const o = s.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz(n < 52 ? n + 12 : n);
      o.detune.value = off;
      o.connect(warm);
      o.start(t);
      o.stop(t + length * 1.35);
    }
  }
}

/**
 * Write one bar at time t. `count` is how many bars have gone by: the tune takes
 * turns between melody and just the chords, so there is always room to breathe.
 * Returns how long the bar lasts.
 */
export function playBar(s, tune, count, t, sleepy = false) {
  const { bpm, beats, chords, arp, melody, loud = 1 } = tune;
  const beat = 60 / (sleepy ? bpm * 0.9 : bpm), length = beats * beat;
  const bar = count % chords.length, round = Math.floor(count / chords.length) % 4;
  const notes = chords[bar], roll = random(count + 1);
  const human = () => (roll() - 0.5) * 0.02; // nobody plays exactly in time
  const ladder = [...notes, ...notes.map((n) => n + 12)];

  pad(s, t, notes, (sleepy ? 1.1 : 0.9) * loud, length);
  arp.forEach((step, i) => {
    if (step === null || (round % 2 === 1 && i % 2 === 1) || (sleepy && i % 4)) return;
    INSTRUMENTS[tune.picks](s, t + (i * beat) / 2 + 0.02 + human(), ladder[Math.min(step, ladder.length - 1)], ((i === 0 ? 0.62 : 0.4) + roll() * 0.12) * loud, beat);
  });
  if ((round % 2 === 0 || tune.always) && !sleepy) {
    for (const [at, note, lasts] of melody[bar]) {
      INSTRUMENTS[tune.sings](s, t + at * beat + 0.02 + human(), note, (0.62 + roll() * 0.14) * loud, lasts * beat);
    }
  }
  return length;
}

/** Somewhere for a tune to play: dry sound plus a little of the room. */
export function stageFor(ctx, out) {
  const bus = ctx.createGain(), wet = ctx.createGain(), echo = ctx.createConvolver();
  echo.buffer = room(ctx);
  wet.gain.value = 0.5;
  bus.connect(out);
  bus.connect(echo).connect(wet).connect(out);
  return bus;
}

export class Music {
  #now = null; // { name, bus, count, next }
  sleepy = false;

  constructor(ctx, out) {
    this.ctx = ctx;
    this.volume = ctx.createGain();
    this.volume.connect(out);
  }

  setVolume(level) {
    this.volume.gain.setTargetAtTime(level, this.ctx.currentTime, 0.25);
  }

  /** Change tune, letting the old one drift away. */
  play(name) {
    if (this.#now?.name === name) return;
    const t = this.ctx.currentTime;
    if (this.#now) {
      const { bus } = this.#now;
      bus.gain.setTargetAtTime(0, t, SONGS[name]?.quick ? 0.06 : 0.35);
      setTimeout(() => bus.disconnect(), 6000);
    }
    this.#now = null;
    const song = SONGS[name];
    if (!song) return;
    if (song.stage) {
      const bus = this.ctx.createGain();
      bus.gain.value = song.loud ?? 1;
      bus.connect(this.volume);
      this.#now = { name, bus, rig: song.stage(this.ctx, bus), count: 0, next: t + 0.25 }; // time to string the guitars
    } else this.#now = { name, bus: stageFor(this.ctx, this.volume), count: 0, next: t + (song.soon ?? 1.2) };
  }

  /** Call often: keeps a little music written ahead. */
  update() {
    const now = this.#now;
    if (!now || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (now.next < t) now.next = t + 0.1; // been away
    while (now.next < t + AHEAD) {
      const song = SONGS[now.name];
      now.next += song.write
        ? song.write({ ctx: this.ctx, rig: now.rig }, now.count, now.next)
        : playBar({ ctx: this.ctx, out: now.bus }, song, now.count, now.next, this.sleepy);
      now.count++;
    }
  }
}
