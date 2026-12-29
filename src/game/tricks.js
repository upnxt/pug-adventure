// Snacks teach tricks. Every snack from the backpack is a lesson, and the pug shows
// off for it. Sitting takes one snack to learn, shaking a paw two, standing on its
// hind legs three, and so on: each new trick takes one snack more than the last.

/** In the order it learns them, with how many snacks each takes. */
export const LESSONS = [['sit', 1], ['paw', 2], ['stand', 3], ['wave', 4], ['down', 5], ['spin', 6], ['playDead', 7]];
export const TRICKS = LESSONS.map(([name]) => name);

export class School {
  learned = 0; // how many of LESSONS it knows
  lessons = 0; // snacks so far towards the next one
  last = null;

  constructor(random = Math.random) {
    this.random = random;
  }

  get known() {
    return TRICKS.slice(0, this.learned);
  }

  knows(trick) {
    return this.known.includes(trick);
  }

  /** The one it's learning now, and how many snacks it takes, or null once it knows them all. */
  get next() {
    const [trick, snacks] = LESSONS[this.learned] ?? [];
    return trick ? { trick, snacks, had: this.lessons } : null;
  }

  /**
   * A snack. Returns the trick to do for it, and whether that's one it has only just
   * learned. Otherwise it's any it knows, never the same twice running.
   */
  feed() {
    const next = this.next;
    if (next && ++this.lessons >= next.snacks) {
      this.learned++;
      this.lessons = 0;
      return { trick: (this.last = next.trick), learned: true };
    }
    const others = this.known.filter((t) => t !== this.last);
    this.last = others[Math.floor(this.random() * others.length)] ?? this.known[0] ?? null;
    return { trick: this.last, learned: false };
  }

  save() {
    return { learned: this.learned, lessons: this.lessons };
  }

  /** From a save. Anything odd is ignored. */
  restore(data) {
    const whole = (n, most) => (Number.isInteger(n) && n >= 0 && n <= most ? n : 0);
    this.learned = whole(data?.learned, LESSONS.length);
    this.lessons = this.next ? Math.min(whole(data?.lessons, 99), this.next.snacks - 1) : 0;
  }
}
