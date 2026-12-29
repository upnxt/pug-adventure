import * as THREE from 'three';

const SECONDS = 5.6; // to cross the view
const REACH = 12; // how far off to each side it starts and ends
const FIRST = [25, 40];
const AFTER = [45, 80];
const ORDINARY = 3; // planes before each golden one
const TREATS = 3;
const pick = ([a, b]) => a + Math.random() * (b - a);

/**
 * Now and then a plane goes over. The pug hates planes: everything stops for
 * spinning in circles and barking until it has gone. Except that after every
 * three comes a golden one, and that one drops dog treats.
 */
export class Planes {
  passed = 0;

  constructor({ plain, golden }, { sound, onPlane, onGolden, onDrop }) {
    Object.assign(this, { plain, golden, sound, onPlane, onGolden, onDrop, next: pick(FIRST), t: null, model: plain });
    for (const m of [plain, golden]) {
      m.scale.setScalar(0.95);
      m.visible = false;
    }
  }

  /** Gone, wherever it had got to: there's a roof in the way now. */
  away() {
    if (this.t === null) return;
    this.t = null;
    this.model.visible = false;
    this.sound.loop('plane', 0);
  }

  /** Right now, please. For testing. */
  summon() {
    this.next = 0;
  }

  get isGolden() {
    return this.model === this.golden;
  }

  /** free: whether the pug can drop everything. over: the middle of the view. */
  update(dt, free, over) {
    if (this.t === null) {
      this.next -= dt;
      if (this.next > 0 || !free) return; // it waits for a good moment
      this.t = 0;
      this.next = pick(AFTER);
      this.from = over.clone();
      this.way = Math.random() < 0.5 ? 1 : -1;
      this.model = this.passed % (ORDINARY + 1) === ORDINARY ? this.golden : this.plain;
      this.passed++;
      this.model.visible = true;
      this.warned = false;
      this.dropped = 0;
    }
    this.t += dt;
    const u = this.t / SECONDS;
    const along = (u * 2 - 1) * REACH * this.way;
    const { position, rotation } = this.model;
    // Straight across the screen, low enough to see and too high to bite
    position.set(this.from.x + along * 0.707 + 0.6, 4.3 + 0.12 * Math.sin(this.t * 2), this.from.z - along * 0.707 + 0.6);
    rotation.set(0.05 * Math.sin(this.t * 1.7), this.way > 0 ? Math.PI / 4 : (-3 * Math.PI) / 4, 0);
    this.sound.loop('plane', Math.max(0, 1 - Math.abs(u * 2 - 1)) ** 1.3 * (this.isGolden ? 0.6 : 1));
    if (!this.warned && u > 0.12) {
      this.warned = true;
      if (this.isGolden) this.onGolden();
      else this.onPlane();
    }
    // Bombs away, as it crosses the middle
    if (this.isGolden && this.dropped < TREATS && u > 0.32 + (this.dropped * 0.36) / TREATS) {
      this.dropped++;
      this.onDrop(position);
    }
    if (u >= 1) {
      this.t = null;
      this.model.visible = false;
      this.sound.loop('plane', 0);
    }
  }
}
