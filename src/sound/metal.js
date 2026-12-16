// The skateboarding song: an original heavy metal instrumental. Everything else in
// the game is calm. This is not.
import { cached, random, string } from './instruments.js';

const BPM = 148;
const STEP = 60 / BPM / 4; // a sixteenth note

// Guitar riffs, a sixteenth at a time. x: palm-muted chug on the low string.
// A number is a power chord let ring, that many semitones above it. ~: keep ringing. .: rest
const E = 40;
const RIFFS = {
  verse: [
    'x . x x . x . x 3 ~ ~ ~ 5 ~ ~ .',
    'x . x x . x . x 6 ~ 5 ~ 3 ~ ~ .',
    'x . x x . x . x 3 ~ ~ ~ 5 ~ ~ .',
    'x x . x 8 ~ ~ ~ 7 ~ ~ ~ 10 ~ 7 .',
  ],
  // Big open chords, flat out
  chorus: [
    '0 ~ ~ ~ ~ ~ 0 ~ 0 ~ ~ ~ 3 ~ ~ ~',
    '8 ~ ~ ~ ~ ~ 8 ~ 8 ~ ~ ~ 7 ~ ~ ~',
    '3 ~ ~ ~ ~ ~ 3 ~ 3 ~ ~ ~ 5 ~ ~ ~',
    '10 ~ ~ ~ ~ ~ 10 ~ 7 ~ ~ ~ x x x x',
  ],
  // Half speed, twice as heavy
  breakdown: [
    'x . . x . . x . . . 1 ~ ~ ~ . .',
    'x . . x . . x . . . 3 ~ 1 ~ . .',
    'x . . x . . x . . . 1 ~ ~ ~ . .',
    'x . x . x . x . 6 ~ ~ ~ 5 ~ ~ ~',
  ],
};
const BEATS = {
  verse: { kick: 'x..x..x.x.x...x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  chorus: { kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x..x', hat: 'x...x...x...x...' },
  breakdown: { kick: 'x..x..x...x.....', snare: '........x.......', hat: 'x...x...x...x...' },
};
// A tune on top of the chorus: [step, semitones above the low string, steps long]
const LEAD = [
  [[0, 31, 6], [6, 34, 2], [8, 36, 4], [12, 34, 4]],
  [[0, 32, 6], [6, 31, 2], [8, 27, 8]],
  [[0, 31, 4], [4, 34, 4], [8, 39, 6], [14, 38, 2]],
  [[0, 34, 8], [8, 35, 6]],
];
const ORDER = ['verse', 'verse', 'chorus', 'chorus', 'verse', 'breakdown', 'chorus', 'chorus'];

/** Two amps, one each side, with a bass and drums in the middle. */
function stage(ctx, out) {
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(((i / 1023) * 2 - 1) * 9) * 0.9;
  const amp = (side) => {
    const input = ctx.createGain(), tight = ctx.createBiquadFilter(), fuzz = ctx.createWaveShaper(), body = ctx.createBiquadFilter(), box = ctx.createBiquadFilter(), box2 = ctx.createBiquadFilter(), level = ctx.createGain(), pan = ctx.createStereoPanner();
    tight.type = 'highpass';
    tight.frequency.value = 110;
    fuzz.curve = curve;
    fuzz.oversample = '4x';
    body.type = 'peaking';
    body.frequency.value = 650;
    body.Q.value = 0.8;
    body.gain.value = -4; // scooped, as is traditional
    // A speaker cabinet takes the fizz off
    for (const b of [box, box2]) {
      b.type = 'lowpass';
      b.frequency.value = 3600;
    }
    level.gain.value = 0.27;
    pan.pan.value = side * 0.75;
    input.connect(tight).connect(fuzz).connect(body).connect(box).connect(box2).connect(level).connect(pan).connect(out);
    return input;
  };
  const low = ctx.createBiquadFilter(), lead = ctx.createGain();
  low.type = 'lowpass';
  low.frequency.value = 700;
  low.connect(out);
  lead.gain.value = 0.5;
  lead.connect(amp(0.25));
  return { left: amp(-1), right: amp(1), bass: low, lead, drums: out };
}

function strum(ctx, input, t, notes, length, { muted, seed }) {
  const g = ctx.createGain();
  const loud = muted ? 0.85 : 0.6;
  g.gain.setValueAtTime(loud, t);
  g.gain.setValueAtTime(loud, t + length * (muted ? 0.45 : 0.9));
  g.gain.linearRampToValueAtTime(0, t + length * (muted ? 0.75 : 1));
  g.connect(input);
  for (const n of notes) {
    const src = ctx.createBufferSource();
    src.buffer = string(ctx, n, muted ? { soft: 0.3, ring: 0.5 } : { soft: 0.6, ring: 2.6 }, seed);
    src.detune.value = seed ? 5 : -5; // two guitarists, not quite identical
    src.connect(g);
    src.start(t);
    src.stop(t + length + 0.02);
  }
}

function hiss(ctx, out, t, { gain, length, type, freq }) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = cached(ctx, 'hiss', () => {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0), roll = random(77);
    for (let i = 0; i < data.length; i++) data[i] = roll() * 2 - 1;
    return buffer;
  });
  f.type = type;
  f.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.setTargetAtTime(0, t, length / 4);
  src.connect(f).connect(g).connect(out);
  src.start(t, (t * 3.7) % 0.4);
  src.stop(t + Math.min(1.55, length * 1.3));
}

function thump(ctx, out, t, from, to, gain, length) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length * 0.5);
  g.gain.setValueAtTime(gain, t);
  g.gain.setTargetAtTime(0, t + 0.01, length / 4);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length * 1.6);
}

const DRUMS = {
  kick(ctx, out, t) {
    thump(ctx, out, t, 165, 50, 0.52, 0.17);
    hiss(ctx, out, t, { gain: 0.3, length: 0.018, type: 'highpass', freq: 2500 });
  },
  snare(ctx, out, t) {
    thump(ctx, out, t, 240, 170, 0.28, 0.12);
    hiss(ctx, out, t, { gain: 0.85, length: 0.19, type: 'bandpass', freq: 2100 });
  },
  hat: (ctx, out, t) => hiss(ctx, out, t, { gain: 0.12, length: 0.05, type: 'highpass', freq: 7500 }),
  crash: (ctx, out, t) => hiss(ctx, out, t, { gain: 0.26, length: 1.15, type: 'highpass', freq: 4200 }),
};

/** Write one bar at time t. Returns how long it lasts. */
function write({ ctx, rig }, count, t) {
  const part = ORDER[Math.floor(count / 4) % ORDER.length], bar = count % 4;
  const steps = RIFFS[part][bar].split(' ');
  steps.forEach((s, i) => {
    if (s === '.' || s === '~') return;
    let long = 1;
    while (steps[i + long] === '~') long++;
    const muted = s === 'x', root = E + (muted ? 0 : Number(s)), at = t + i * STEP, length = long * STEP;
    const notes = muted ? [root, root + 7] : [root, root + 7, root + 12];
    strum(ctx, rig.left, at, notes, length, { muted, seed: 0 });
    strum(ctx, rig.right, at + 0.004, notes, length, { muted, seed: 1 });
    const bass = ctx.createBufferSource(), g = ctx.createGain();
    bass.buffer = string(ctx, root - 12, { soft: 0.5, ring: 1.6 }, 0);
    g.gain.setValueAtTime(0.42, at);
    g.gain.setTargetAtTime(0, at + length * 0.8, 0.02);
    bass.connect(g).connect(rig.bass);
    bass.start(at);
    bass.stop(at + length + 0.15);
  });
  for (const [drum, hits] of Object.entries(BEATS[part])) [...hits].forEach((h, i) => { if (h === 'x') DRUMS[drum](ctx, rig.drums, t + i * STEP); });
  if (bar === 0 || part === 'chorus' && bar === 2) DRUMS.crash(ctx, rig.drums, t);
  // Round the kit into the next part
  if (bar === 3) for (const i of [12, 13, 14, 15]) DRUMS.snare(ctx, rig.drums, t + i * STEP);
  if (part === 'chorus') {
    for (const [i, n, long] of LEAD[bar]) strum(ctx, rig.lead, t + i * STEP, [E + n], long * STEP, { muted: false, seed: 0 });
  }
  return 16 * STEP;
}

export const METAL = { stage, write, quick: true, loud: 1.4 };
