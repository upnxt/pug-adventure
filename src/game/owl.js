import * as THREE from 'three';
import { Animal } from './animal.js';

const HEAD = ['owl_head', 'owl_mask', 'owl_eyes', 'owl_pupils', 'owl_beak'];
const { smoothstep } = THREE.MathUtils;

/** An owl on a branch, half asleep until there's something worth looking at. */
export class Owl extends Animal {
  constructor(model) {
    super(model, HEAD, { awake: 0 });
    this.spun = 1; // how far through a whole turn of its head, 0 to 1
  }

  /** All the way round. Owls can, nearly. */
  spin() {
    if (this.spun >= 1) this.spun = 0;
  }

  update(dt) {
    this.tick(dt, { awake: 10 });
    const { now, parts, time: t } = this;
    this.spun = Math.min(1, this.spun + dt / 1.7);
    const glance = Math.sign(Math.sin(t * 0.5)) * smoothstep(Math.abs(Math.sin(t * 0.5)), 0.5, 0.62);
    this.head.rotation.y = Math.PI * 2 * smoothstep(this.spun, 0, 1) + 0.5 * glance * (this.spun < 1 ? 0 : 1);
    this.head.rotation.x = 0.28 * Math.sin(t * 1.1) * now.awake;
    this.body.scale.set(1 + 0.012 * Math.sin(t * 1.8), 1, 1 + 0.012 * Math.sin(t * 1.8));
    const blink = Math.sin(t * 1.4) > 0.975;
    const open = blink ? 0.08 : 0.42 + 0.58 * now.awake;
    parts.owl_eyes.scale.y = open;
    parts.owl_pupils.scale.y = Math.min(1, open * 1.3);
    for (const [name, side] of [['owl_wing_L', -1], ['owl_wing_R', 1]]) {
      parts[name].rotation.x = side * (0.06 * Math.sin(t * 1.8) + (0.75 + 0.4 * Math.sin(t * 24)) * Math.max(0, 1 - this.spun * 3.5));
    }
  }
}
