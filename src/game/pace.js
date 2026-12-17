// Keeps the game smooth on slow computers and enormous screens by drawing a little
// less sharply. Nothing in here touches the screen, so it can be tested.

/** The most pixels to draw, best first. A laptop's own screen fits in the first. */
export const BUDGETS = [6e6, 3.6e6, 2.1e6, 1.2e6];
const SLOW = 1 / 48; // seconds a frame, on average, that count as chugging
const FRAMES = 75; // how many to judge by
const AWAY = 0.25; // a gap this long is a hidden tab or a new world, not a slow computer

/** How many real pixels to draw for each one on the page. */
export const ratioFor = (budget, width, height, most) => Math.min(most, Math.sqrt(budget / Math.max(1, width * height)));

/**
 * Watches how long frames take. Tell it about every one: it answers true when
 * `level` (an index into BUDGETS) has changed.
 */
export class Pace {
  level = 0;
  #spent = 0;
  #frames = 0;
  #slow = 0; // how many times running it's been too slow
  #before = null; // the average that made us step down
  #settled = false;

  frame(seconds) {
    if (this.#settled || seconds > AWAY) return false;
    this.#spent += seconds;
    if (++this.#frames < FRAMES) return false;
    const average = this.#spent / this.#frames;
    this.#spent = this.#frames = 0;

    if (this.#before !== null) {
      const helped = average < this.#before * 0.92;
      this.#before = null;
      if (!helped) { // so it wasn't the drawing: a screen that only does 30, say
        this.#settled = true;
        this.level--;
        return true;
      }
    }
    this.#slow = average > SLOW ? this.#slow + 1 : 0;
    if (this.#slow < 2) return false;
    this.#slow = 0;
    if (this.level === BUDGETS.length - 1) {
      this.#settled = true;
      return false;
    }
    this.#before = average;
    this.level++;
    return true;
  }
}
