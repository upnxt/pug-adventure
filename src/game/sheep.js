import { Animal } from './animal.js';

const HEAD = ['sheep_head', 'sheep_cap', 'sheep_whites', 'sheep_pupils', 'sheep_nose', 'sheep_ear_L', 'sheep_ear_R'];
const LEGS = [['sheep_leg_FL', 0], ['sheep_leg_BR', 0], ['sheep_leg_FR', Math.PI], ['sheep_leg_BL', Math.PI]];

/** Knows exactly who is a sheep and who isn't. Or thinks so. */
export class Sheep extends Animal {
  constructor(model) {
    super(model, HEAD, { happy: 0, no: 0, walk: 0 });
  }

  /** Absolutely not. */
  refuse() {
    this.onSound('baa');
    this.want.no = 1;
    this.refusing = 1.4;
  }

  update(dt) {
    this.tick(dt);
    const { now, parts, time: t } = this;
    if (this.refusing > 0) {
      this.refusing -= dt;
      if (this.refusing <= 0) this.want.no = 0;
    }
    this.body.position.y = 0.05 * Math.abs(Math.sin(t * 9)) * now.happy + 0.02 * Math.abs(Math.sin(this.step)) * now.walk;
    const breath = 1 + 0.012 * Math.sin(t * 2);
    parts.sheep_wool.scale.set(1, breath, breath);
    for (const [name, phase] of LEGS) parts[name].rotation.z = 0.5 * Math.sin(this.step + phase) * now.walk;

    // Chewing, always chewing
    this.head.rotation.x = 0.07 * Math.sin(t * 5.5) * (1 - now.no) + 0.18 * Math.sin(t * 4) * now.happy;
    this.head.rotation.y = 0.2 * Math.sin(t * 0.7) * (1 - now.no) + 0.55 * Math.sin(t * 13) * now.no;
    this.head.rotation.z = 0.18 * now.no + 0.03 * Math.sin(t * 1.3);
    for (const [name, side] of [['sheep_ear_L', -1], ['sheep_ear_R', 1]]) {
      parts[name].rotation.x = side * (0.25 * Math.max(0, Math.sin(t * 1.1)) ** 8 * Math.sin(t * 22) + 0.35 * now.happy);
    }
  }
}
