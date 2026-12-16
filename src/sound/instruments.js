// Bits shared by everything that plays a tune.
export const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const caches = new WeakMap();

export const cached = (ctx, key, make) => {
  if (!caches.has(ctx)) caches.set(ctx, new Map());
  const store = caches.get(ctx);
  if (!store.has(key)) store.set(key, make());
  return store.get(key);
};

export const random = (seed) => {
  let n = (seed * 7919 + 13) % 2147483647;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
};

/** A string plucked and left to ring, the way a real one loses its brightness. */
export function string(ctx, note, { soft, ring }, seed = 0) {
  return cached(ctx, `string${note}/${soft}/${ring}/${seed}`, () => {
    const rate = ctx.sampleRate, length = Math.floor(rate * ring), period = rate / hz(note);
    // The loop is a whole number of samples long; `part` makes up the difference,
    // counting the half sample the smoothing adds, so every string is in tune
    const whole = Math.ceil(period - 0.5) - 1, part = whole + 1.5 - period;
    const buffer = ctx.createBuffer(1, length, rate), out = buffer.getChannelData(0), line = new Float32Array(whole + 1);
    const roll = random(note + seed * 131);
    let smooth = 0;
    for (let i = 0; i <= whole; i++) {
      smooth += (roll() * 2 - 1 - smooth) * soft; // a fingertip, not a plectrum
      line[i] = smooth;
    }
    const mean = line.reduce((a, b) => a + b, 0) / line.length;
    for (let i = 0; i <= whole; i++) line[i] -= mean;
    const keep = 0.001 ** (period / rate / ring);
    let at = 0, before = 0, peak = 0;
    for (let i = 0; i < length; i++) {
      const a = line[at], b = line[(at + 1) % line.length];
      const now = a * (1 - part) + b * part;
      line[at] = (now * 0.5 + before * 0.5) * keep;
      before = now;
      at = (at + 1) % line.length;
      out[i] = now;
      peak = Math.max(peak, Math.abs(now));
    }
    const fade = Math.floor(rate * 0.15);
    for (let i = 0; i < length; i++) out[i] *= (i < 60 ? i / 60 : 1) * (i > length - fade ? (length - i) / fade : 1) / peak;
    return buffer;
  });
}
