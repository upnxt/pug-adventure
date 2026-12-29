// Pat the pug five times and it shows off a trick: any of them, never the same twice running.

export const TAPS = 5;
export const PAUSE = 6; // seconds: stop patting for longer and the count starts again
export const TRICKS = ['sit', 'paw', 'stand', 'wave', 'down', 'playDead', 'spin'];

export class Tricks {
  constructor(random = Math.random) {
    Object.assign(this, { random, taps: 0, last: null, at: -Infinity });
  }

  /** A pat at this many seconds. Returns the trick to do now, if this was the fifth. */
  tap(now) {
    if (now - this.at > PAUSE) this.taps = 0;
    this.at = now;
    if (++this.taps < TAPS) return null;
    this.taps = 0;
    const others = TRICKS.filter((t) => t !== this.last);
    this.last = others[Math.floor(this.random() * others.length)];
    return this.last;
  }
}
