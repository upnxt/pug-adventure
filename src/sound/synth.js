// Sounds made from scratch, with no audio files. Real recordings are in samples.js.
// A sound is (s, t, vary) => seconds. s is { ctx, out }, t is when to start, and
// vary is a pitch multiplier close to 1, so repeats never sound identical.

const noiseBuffers = new WeakMap();

function noiseBuffer(ctx) {
  if (!noiseBuffers.has(ctx)) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let n = 12345;
    for (let i = 0; i < data.length; i++) {
      n = (n * 16807) % 2147483647;
      data[i] = (n / 2147483647) * 2 - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return noiseBuffers.get(ctx);
}

/** Run a setting through [seconds, value] points. A plain number just stays put. */
function follow(param, t, points) {
  if (typeof points === 'number') return param.setValueAtTime(points, t);
  points.forEach(([at, v], i) => (i ? param.linearRampToValueAtTime(v, t + at) : param.setValueAtTime(v, t + at)));
}

/** Loudness over time: quick in, hold, smooth out. */
function shape(s, t, { gain, attack = 0.005, hold = 0, length }) {
  const g = s.ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, t + attack + hold);
  g.gain.setTargetAtTime(0, t + attack + hold, Math.max(0.005, (length - attack - hold) / 4));
  g.connect(s.out);
  return g;
}

function filter(s, t, type, freq, q = 1) {
  const f = s.ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  follow(f.frequency, t, freq);
  return f;
}

function noise(s, t, { length, type = 'bandpass', freq, q = 1, ...loud }) {
  const src = s.ctx.createBufferSource();
  src.buffer = noiseBuffer(s.ctx);
  src.loop = true;
  src.connect(filter(s, t, type, freq, q)).connect(shape(s, t, { length, ...loud }));
  src.start(t, (t * 7.3) % 1.9);
  src.stop(t + length + 0.15);
  return length;
}

function tone(s, t, { length, wave = 'sine', freq, ...loud }) {
  const osc = s.ctx.createOscillator();
  osc.type = wave;
  follow(osc.frequency, t, freq);
  osc.connect(shape(s, t, { length, ...loud }));
  osc.start(t);
  osc.stop(t + length + 0.15);
  return length;
}

/**
 * Something with a throat: a buzz (plus breath) through mouth-shaped filters.
 * mouth: [frequency or points, loudness, sharpness] for each resonance
 */
function voice(s, t, { length, pitch, mouth, breath = 0.15, wobble = 0, gain, attack = 0.02, hold = length * 0.4 }) {
  const loud = shape(s, t, { gain, attack, hold, length });
  const osc = s.ctx.createOscillator();
  osc.type = 'sawtooth';
  follow(osc.frequency, t, pitch);
  if (wobble) {
    const lfo = s.ctx.createOscillator(), depth = s.ctx.createGain();
    lfo.frequency.value = 27;
    depth.gain.value = wobble;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + length + 0.15);
  }
  const air = s.ctx.createBufferSource(), airy = s.ctx.createGain();
  air.buffer = noiseBuffer(s.ctx);
  air.loop = true;
  airy.gain.value = breath;
  air.connect(airy);
  for (const [freq, amount, q = 6] of mouth) {
    const f = filter(s, t, 'bandpass', freq, q), g = s.ctx.createGain();
    g.gain.value = amount;
    osc.connect(f);
    airy.connect(f);
    f.connect(g).connect(loud);
  }
  osc.start(t);
  air.start(t, (t * 3.1) % 1.9);
  osc.stop(t + length + 0.15);
  air.stop(t + length + 0.15);
  return length;
}

const scale = (points, by) => (typeof points === 'number' ? points * by : points.map(([t, v]) => [t, v * by]));

/** A struck, ringing note, like a toy xylophone. */
function ding(s, t, freq, gain = 0.16, length = 0.7) {
  tone(s, t, { length, freq, gain, attack: 0.003 });
  tone(s, t, { length: length * 0.4, freq: freq * 3.01, gain: gain * 0.28, attack: 0.002 });
  return length;
}

/** A struck bit of metal: rings at pitches that don't belong together. */
function clang(s, t, base, gain, length) {
  [1, 1.51, 2.32, 3.17, 4.4].forEach((r, i) => tone(s, t, { length: length / (1 + i * 0.35), wave: i % 2 ? 'sine' : 'triangle', freq: base * r, gain: gain / (1.4 + i), attack: 0.002 }));
  noise(s, t, { length: 0.07, type: 'highpass', freq: 2500, gain: gain * 0.6 });
  return length;
}

const C = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568 };

const MADE = {
  // --- The pug ---
  step: (s, t, v) => {
    noise(s, t, { length: 0.045, freq: 900 * v, q: 1.2, gain: 0.05, attack: 0.002 });
    return tone(s, t, { length: 0.04, freq: [[0, 190 * v], [0.04, 110]], gain: 0.05, attack: 0.002 });
  },
  flap: (s, t, v) => {
    noise(s, t, { length: 0.085, type: 'lowpass', freq: 900 * v, gain: 0.2, attack: 0.008 });
    return noise(s, t, { length: 0.07, freq: 1700 * v, q: 1, gain: 0.08, attack: 0.008 });
  },
  pant: (s, t, v) => noise(s, t, { length: 0.22, freq: 1500 * v, q: 1.1, gain: 0.055, attack: 0.07 }),
  dig: (s, t, v) => {
    noise(s, t, { length: 0.17, freq: [[0, 1600 * v], [0.15, 550 * v]], q: 0.8, gain: 0.2, attack: 0.025, hold: 0.03 });
    return noise(s, t + 0.1, { length: 0.11, type: 'highpass', freq: 3200, gain: 0.035, attack: 0.015 });
  },
  gulp: (s, t, v) => tone(s, t, { length: 0.26, freq: scale([[0, 230], [0.1, 125], [0.25, 310]], v), gain: 0.28, attack: 0.025, hold: 0.11 }),
  nom: (s, t, v) => {
    noise(s, t, { length: 0.04, freq: 900, q: 1.5, gain: 0.18, attack: 0.003 });
    return tone(s, t, { length: 0.09, freq: scale([[0, 300], [0.08, 170]], v), gain: 0.22, attack: 0.005 });
  },
  boing: (s, t, v) => tone(s, t, { length: 0.3, wave: 'triangle', freq: scale([[0, 190], [0.2, 520], [0.3, 480]], v), gain: 0.2, attack: 0.01, hold: 0.1 }),
  thud: (s, t, v) => {
    noise(s, t, { length: 0.09, type: 'lowpass', freq: 700, gain: 0.25, attack: 0.003 });
    return tone(s, t, { length: 0.16, freq: scale([[0, 170], [0.12, 60]], v), gain: 0.42, attack: 0.004 });
  },
  splash: (s, t, v) => noise(s, t, { length: 0.12, freq: [[0, 2600 * v], [0.1, 4200 * v]], q: 0.9, gain: 0.06, attack: 0.02 }),

  mole: (s, t, v) => voice(s, t, { length: 0.3, pitch: scale([[0, 600], [0.12, 950], [0.28, 780]], v), mouth: [[900, 1, 4], [2600, 0.5]], breath: 0.1, gain: 0.24, attack: 0.02, hold: 0.12 }),

  // --- Things ---
  plop: (s, t, v) => {
    noise(s, t, { length: 0.22, freq: [[0, 900 * v], [0.18, 2600 * v]], q: 0.8, gain: 0.13, attack: 0.012, hold: 0.03 });
    return tone(s, t, { length: 0.2, freq: scale([[0, 260], [0.07, 150], [0.18, 520]], v), gain: 0.22, attack: 0.008, hold: 0.07 });
  },
  rustle: (s, t, v) => {
    for (let i = 0; i < 6; i++) noise(s, t + i * 0.085, { length: 0.11, freq: (2400 + 900 * Math.sin(i * 2.3)) * v, q: 0.8, gain: 0.13 - i * 0.012, attack: 0.02 });
    return 0.62;
  },
  // The tractor's horn
  toot: (s, t, v) => {
    for (const f of [311, 392]) tone(s, t, { length: 0.45, wave: 'triangle', freq: f * v, gain: 0.13, attack: 0.02, hold: 0.3 });
    return 0.45;
  },
  // Something sticky hitting the ground
  splat: (s, t, v) => {
    noise(s, t, { length: 0.16, type: 'lowpass', freq: [[0, 1800 * v], [0.14, 300]], gain: 0.3, attack: 0.004, hold: 0.02 });
    return tone(s, t, { length: 0.18, freq: scale([[0, 210], [0.15, 70]], v), gain: 0.3, attack: 0.005 });
  },
  squelch: (s, t, v) => {
    noise(s, t, { length: 0.2, freq: [[0, 350 * v], [0.1, 1100 * v], [0.2, 420 * v]], q: 3, gain: 0.2, attack: 0.03, hold: 0.05 });
    return tone(s, t, { length: 0.16, freq: scale([[0, 130], [0.08, 240], [0.15, 120]], v), gain: 0.1, attack: 0.02 });
  },
  // Wings, all at once
  flutter: (s, t, v) => {
    for (let i = 0; i < 13; i++) noise(s, t + i * 0.065, { length: 0.06, type: 'lowpass', freq: (900 + 260 * Math.sin(i * 1.9)) * v, gain: 0.2 * (1 - i / 15), attack: 0.012 });
    return 0.9;
  },
  // Down the slide
  wheee: (s, t, v) => {
    noise(s, t, { length: 1.1, freq: [[0, 500 * v], [1, 1900 * v]], q: 0.9, gain: 0.13, attack: 0.15, hold: 0.7 });
    return tone(s, t, { length: 1.1, wave: 'triangle', freq: scale([[0, 1150], [1, 480]], v), gain: 0.07, attack: 0.08, hold: 0.8 });
  },
  squeak: (s, t, v) => {
    tone(s, t, { length: 0.24, wave: 'square', freq: scale([[0, 900], [0.1, 1650], [0.22, 1400]], v), gain: 0.07, attack: 0.012, hold: 0.11 });
    return 0.3 + tone(s, t + 0.3, { length: 0.2, wave: 'square', freq: scale([[0, 1400], [0.18, 850]], v), gain: 0.05, attack: 0.012, hold: 0.08 });
  },
  creak: (s, t, v) => voice(s, t, { length: 0.6, pitch: scale([[0, 62], [0.3, 105], [0.6, 80]], v), mouth: [[720, 1, 9], [1500, 0.8, 9], [2700, 0.3, 8]], breath: 0.05, gain: 0.34, attack: 0.05, hold: 0.35 }),
  crash: (s, t, v) => {
    noise(s, t, { length: 0.35, type: 'lowpass', freq: [[0, 3800], [0.3, 500]], gain: 0.36, attack: 0.003, hold: 0.03 });
    tone(s, t, { length: 0.25, freq: [[0, 150], [0.2, 55]], gain: 0.4, attack: 0.003 });
    clang(s, t + 0.02, 310 * v, 0.2, 0.8);
    clang(s, t + 0.16, 420 * v, 0.14, 0.6);
    clang(s, t + 0.55, 360 * v, 0.1, 0.5);
    return 1.1;
  },
  // A dustbin lid settling: faster and faster, then still
  lid: (s, t, v) => {
    let at = 0;
    for (let gap = 0.2, g = 0.13; gap > 0.028; gap *= 0.82, g *= 0.9) {
      clang(s, t + at, 640 * v * (1 + 0.04 * Math.sin(at * 40)), g, 0.14);
      at += gap;
    }
    return at + 0.15;
  },
  bird: (s, t, v) => {
    const notes = 2 + Math.floor((v * 100) % 3);
    for (let i = 0; i < notes; i++) tone(s, t + i * 0.13, { length: 0.1, freq: scale([[0, 2900], [0.04, 3900], [0.09, 3200]], v * (1 + 0.06 * (i % 2))), gain: 0.035, attack: 0.012, hold: 0.03 });
    return notes * 0.13;
  },

  // --- Telling you things ---
  tap: (s, t, v) => tone(s, t, { length: 0.06, freq: scale([[0, 520], [0.05, 760]], v), gain: 0.1, attack: 0.004 }),
  pop: (s, t, v) => tone(s, t, { length: 0.13, freq: scale([[0, 320], [0.1, 800]], v), gain: 0.15, attack: 0.01, hold: 0.04 }),
  page: (s, t, v) => noise(s, t, { length: 0.2, freq: [[0, 1500 * v], [0.08, 4200 * v], [0.2, 2400 * v]], q: 0.7, gain: 0.1, attack: 0.04, hold: 0.04 }),
  // A new smell!
  found: (s, t) => {
    [C.C5, C.E5, C.G5, C.C6].forEach((f, i) => ding(s, t + i * 0.085, f, 0.17, i === 3 ? 0.9 : 0.4));
    return 1.15;
  },
  // ...and into the book it goes
  sticker: (s, t) => {
    ding(s, t, C.G6, 0.1, 0.35);
    return 0.08 + ding(s, t + 0.08, C.E6 * 1.587, 0.1, 0.5);
  },
  scent: (s, t) => {
    [C.E5, C.A5, C.D6, C.E6, C.A5 * 2].forEach((f, i) => tone(s, t + i * 0.11, { length: 0.9, freq: f, gain: 0.05, attack: 0.09 }));
    return 1.4;
  },
  // A paw pulling through water
  paddle: (s, t, v) => noise(s, t, { length: 0.2, freq: [[0, 500 * v], [0.12, 1100 * v], [0.2, 600 * v]], q: 0.8, gain: 0.07, attack: 0.05 }),
  // Fireflies waking up, one after another
  twinkle: (s, t, v) => {
    [C.E6, C.G6, C.C6 * 2, C.D6 * 2, C.G6 * 2].forEach((f, i) => ding(s, t + i * 0.09 + 0.02 * Math.sin(i * 5), f * v, 0.055 - i * 0.005, 0.8));
    return 1.3;
  },
  // The bell on a buoy
  bell: (s, t, v) => {
    tone(s, t, { length: 1.5, freq: [[0, 1290 * v]], gain: 0.035, attack: 0.002, hold: 0.02 });
    return tone(s, t, { length: 1.9, freq: [[0, 640 * v]], gain: 0.11, attack: 0.003, hold: 0.03 });
  },
  love: (s, t) => {
    ding(s, t, C.G5, 0.13, 0.5);
    ding(s, t + 0.14, C.C6, 0.13, 0.5);
    return 0.28 + ding(s, t + 0.28, C.E6, 0.14, 0.9);
  },
  hooray: (s, t) => {
    [[0, C.C5], [0.14, C.E5], [0.28, C.G5], [0.42, C.C6], [0.63, C.A5], [0.77, C.C6], [0.95, C.E6]].forEach(([at, f], i) => {
      ding(s, t + at, f, 0.17, i === 6 ? 1.4 : 0.45);
      if (i % 2 === 0) ding(s, t + at, f / 2, 0.09, 0.6);
    });
    return 2.35;
  },
};

// The mix: how much to turn each one up or down so they sit well together.
const MIX = { step: 1.2, flap: 2.6, pant: 2.2, dig: 1.6, gulp: 0.8, splash: 2, creak: 2, crash: 0.6, bird: 1.2, page: 1.5, scent: 1.3 };

export const SOUNDS = Object.fromEntries(Object.entries(MADE).map(([name, make]) => [name, (s, t, vary) => {
  const level = s.ctx.createGain();
  level.gain.value = MIX[name] ?? 1;
  level.connect(s.out);
  return make({ ctx: s.ctx, out: level }, t, vary);
}]));

/** Sounds that keep going. Each returns { level, set(amount) }, silent until set. */
export const LOOPS = {
  // Skateboard wheels: higher as they go faster
  roll(s) {
    const { ctx } = s, src = ctx.createBufferSource(), low = filter(s, 0, 'bandpass', 220, 0.9), high = filter(s, 0, 'bandpass', 1400, 2), g = ctx.createGain(), h = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    h.gain.value = 0.3;
    src.connect(low).connect(g);
    src.connect(high).connect(h).connect(g);
    return started(s, src, g, (x, now) => {
      low.frequency.setTargetAtTime(170 + 260 * x, now, 0.05);
      high.frequency.setTargetAtTime(900 + 1300 * x, now, 0.05);
    }, 0.42);
  },
  // Chug chug chug, quicker as it goes faster
  tractor(s) {
    const { ctx } = s, src = ctx.createBufferSource(), low = filter(s, 0, 'lowpass', 330, 0.8), chop = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    lfo.type = 'sawtooth';
    lfo.frequency.value = 7;
    depth.gain.value = -0.5;
    chop.gain.value = 0.55;
    lfo.connect(depth).connect(chop.gain);
    lfo.start();
    src.connect(low).connect(chop).connect(g);
    return started(s, src, g, (x, now) => lfo.frequency.setTargetAtTime(5 + 7 * x, now, 0.1), 0.85);
  },
  // Engines: a deep roar with a drone in it, rising as it comes over
  plane(s) {
    const { ctx } = s, src = ctx.createBufferSource(), low = filter(s, 0, 'lowpass', 300, 0.6), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    src.connect(low).connect(g);
    const drones = [74, 111.5, 149].map((f, i) => {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = f;
      a.gain.value = 0.11 / (i + 1);
      o.connect(filter(s, 0, 'lowpass', 520, 0.5)).connect(a).connect(g);
      o.start();
      return [o, f];
    });
    return started(s, src, g, (x, now) => {
      low.frequency.setTargetAtTime(260 + 620 * x, now, 0.1);
      for (const [o, f] of drones) o.frequency.setTargetAtTime(f * (0.92 + 0.12 * x), now, 0.1);
    }, 0.4);
  },
  // Waves coming in and going out again
  waves(s) {
    const { ctx } = s, src = ctx.createBufferSource(), low = filter(s, 0, 'lowpass', 620, 0.4), swell = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    lfo.frequency.value = 0.14;
    depth.gain.value = 0.36;
    swell.gain.value = 0.55;
    lfo.connect(depth).connect(swell.gain);
    lfo.start();
    src.connect(low).connect(swell).connect(g);
    return started(s, src, g, (x, now) => low.frequency.setTargetAtTime(420 + 500 * x, now, 0.3), 0.16);
  },
  // Wind in a lot of leaves
  breeze(s) {
    const { ctx } = s, src = ctx.createBufferSource(), band = filter(s, 0, 'bandpass', 700, 0.35), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    src.connect(band).connect(g);
    return started(s, src, g, (x, now) => band.frequency.setTargetAtTime(450 + 750 * x, now, 0.6), 0.075);
  },
  // A burst pipe: a low rush with a hiss on top
  gush(s) {
    const { ctx } = s, src = ctx.createBufferSource(), low = filter(s, 0, 'bandpass', 420, 0.5), high = filter(s, 0, 'highpass', 2600, 0.5), g = ctx.createGain(), h = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    h.gain.value = 0.16;
    src.connect(low).connect(g);
    src.connect(high).connect(h).connect(g);
    return started(s, src, g, (x, now) => low.frequency.setTargetAtTime(300 + 260 * x, now, 0.1), 0.3);
  },
  sprinkler(s) {
    const { ctx } = s, src = ctx.createBufferSource(), f = filter(s, 0, 'bandpass', 4600, 0.8), chop = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), g = ctx.createGain();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    lfo.type = 'sawtooth';
    lfo.frequency.value = 5.5;
    depth.gain.value = -0.35;
    chop.gain.value = 0.45;
    lfo.connect(depth).connect(chop.gain);
    lfo.start();
    src.connect(f).connect(chop).connect(g);
    return started(s, src, g, () => {}, 0.075);
  },
};

function started(s, src, g, change, loudest) {
  g.gain.value = 0;
  g.connect(s.out);
  src.start();
  return {
    level: 0,
    set(amount) {
      if (Math.abs(amount - this.level) < 0.005 && (amount > 0 || this.level === 0)) return;
      this.level = amount;
      const now = s.ctx.currentTime;
      g.gain.setTargetAtTime(amount * loudest, now, 0.08);
      change(amount, now);
    },
  };
}
