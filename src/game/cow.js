import { Animal } from './animal.js';

const HEAD = ['cow_head', 'cow_mask', 'cow_muzzle', 'cow_nostrils', 'cow_eyes', 'cow_glint', 'cow_horns', 'cow_ear_L', 'cow_ear_R', 'cow_bell'];
const LEGS = [['FL', 0], ['BR', 0], ['FR', Math.PI], ['BL', Math.PI]];

/** In the way, and perfectly calm about it. */
export class Cow extends Animal {
  constructor(model) {
    super(model, HEAD, { happy: 0, walk: 0 });
    this.mooing = 0;
  }

  moo() {
    this.mooing = 1.5;
  }

  update(dt) {
    this.tick(dt);
    const { now, parts, time: t } = this;
    this.mooing = Math.max(0, this.mooing - dt);
    const moo = Math.sin(Math.min(1, this.mooing / 1.5) * Math.PI);
    this.body.position.y = 0.03 * Math.abs(Math.sin(this.step * 0.6)) * now.walk;
    for (const [leg, phase] of LEGS) {
      const swing = 0.36 * Math.sin(this.step * 0.6 + phase) * now.walk;
      parts[`cow_leg_${leg}`].rotation.z = parts[`cow_hoof_${leg}`].rotation.z = swing;
    }
    parts.cow_tail.rotation.x = 0.35 * Math.sin(t * 1.6) + 0.5 * Math.max(0, Math.sin(t * 0.8)) ** 8 * Math.sin(t * 11);
    this.head.rotation.z = 0.3 * moo + 0.04 * Math.sin(t * 1.2);
    this.head.rotation.x = 0.05 * Math.sin(t * 3.6) * (1 - moo);
    this.head.rotation.y = 0.25 * Math.sin(t * 0.45) * (1 - moo) + 0.12 * Math.sin(t * 3) * now.happy;
    for (const [name, side] of [['cow_ear_L', -1], ['cow_ear_R', 1]]) parts[name].rotation.x = side * (0.12 + 0.4 * Math.max(0, Math.sin(t * 1.3)) ** 10 * Math.sin(t * 24));
    parts.cow_glint.visible = Math.sin(t * 0.9) < 0.985;
  }
}
