// Why the pug sneezes. Smells and excitement build up a tickle in the nose;
// past a threshold that moves a little each time, out it comes. Usually one
// sneeze, now and then two, never more, and then a good long rest.

const EXCITEMENT_HALF_LIFE = 4; // seconds
const TICKLE_PER_SECOND = 0.38; // at full excitement
const TICKLE_FADE = 0.03; // per second, so old tickles don't linger
const REST = 15; // seconds after sneezing before excitement can tickle again
const TWICE = 0.15; // how often it's two

export class Tickle {
  constructor(random = Math.random) {
    this.random = random;
    this.excitement = 0;
    this.amount = 0;
    this.rest = 0;
    this.#pickThreshold();
  }

  #pickThreshold() {
    this.threshold = 0.8 + this.random() * 0.4;
  }

  /** Something good happened: a pat, a treat, a friend. 0 to 1. */
  excite(amount) {
    this.excitement = Math.min(1, this.excitement + amount);
  }

  /** Finished sniffing something. Strength 0 to 1; a strong one always sets it off. */
  smell(strength) {
    this.amount += 1.3 * strength * strength;
  }

  /**
   * Returns how many sneezes to do now: usually 0, otherwise 1 or 2.
   * While busy (sneezing included) nothing builds up and the rest doesn't run down.
   */
  update(dt, busy = false) {
    const tickling = busy || this.rest > 0 ? 0 : this.excitement * TICKLE_PER_SECOND;
    this.amount = Math.max(0, this.amount + (tickling - (1 - this.excitement) * TICKLE_FADE) * dt);
    this.excitement *= 0.5 ** (dt / EXCITEMENT_HALF_LIFE);
    if (busy) return 0;
    this.rest = Math.max(0, this.rest - dt);
    if (this.amount < this.threshold) return 0;

    this.amount = 0;
    this.rest = REST;
    this.#pickThreshold();
    return this.random() < TWICE ? 2 : 1;
  }
}
