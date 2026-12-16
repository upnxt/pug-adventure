import * as THREE from 'three';
import { Animal } from './animal.js';

const { smoothstep } = THREE.MathUtils;
const HEAD = ['cat_head', 'cat_muzzle', 'cat_nose', 'cat_eyes', 'cat_pupils', 'cat_lids', 'cat_ear_L', 'cat_ear_R'];
const LEGS = [['cat_leg_FL', 0], ['cat_leg_BR', 0], ['cat_leg_FR', Math.PI], ['cat_leg_BL', Math.PI]];

/** The neighborhood cat: from furious to purring. */
export class Cat extends Animal {
  constructor(model) {
    super(model, HEAD, { loaf: 1, happy: 0, hiss: 0, eat: 0, walk: 0 });
    this.head.scale.setScalar(1.16);
  }

  /** Back up, ears flat, then settle again. */
  hiss() {
    this.onSound('hiss');
    this.want.hiss = 1;
    this.hissing = 0.9;
  }

  update(dt) {
    this.tick(dt, { hiss: 16 });
    const { now, want, parts, time: t } = this;
    if (this.hissing > 0) {
      this.hissing -= dt;
      if (this.hissing <= 0) want.hiss = 0;
    }

    // A loaf is a cat with its legs put away
    const tremble = now.hiss * 0.012 * Math.sin(t * 70);
    this.body.position.y = -0.235 * now.loaf + 0.07 * now.hiss + 0.012 * Math.abs(Math.sin(this.step)) * now.walk + tremble;
    this.body.position.z = tremble;
    this.body.scale.set(1, 1 + 0.012 * Math.sin(t * 2.2) + 0.12 * now.hiss, 1);
    for (const [name, phase] of LEGS) {
      parts[name].scale.y = 1 - 0.75 * now.loaf + 0.2 * now.hiss;
      parts[name].rotation.z = 0.55 * Math.sin(this.step + phase) * now.walk;
    }

    const flick = Math.max(0, Math.sin(t * 0.9)) ** 6;
    parts.cat_tail.rotation.x = 0.25 * Math.sin(t * 1.7) + 0.5 * flick * Math.sin(t * 9);
    parts.cat_tail.rotation.z = 0.9 * now.loaf * (1 - now.hiss) - 0.5 * now.hiss - 0.25 * now.happy;
    parts.cat_tail.scale.setScalar(1 + 0.45 * now.hiss);

    this.head.rotation.z = -0.95 * now.eat + 0.07 * Math.sin(t * 16) * now.eat - 0.18 * now.hiss + 0.04 * Math.sin(t * 1.1);
    this.head.rotation.y = 0.22 * Math.sin(t * 0.5) * (1 - now.hiss) * (1 - now.eat);
    this.head.rotation.x = 0.25 * Math.sin(t * 2.4) * now.happy * (1 - now.eat);
    for (const [name, side] of [['cat_ear_L', -1], ['cat_ear_R', 1]]) {
      parts[name].rotation.x = side * (0.95 * now.hiss - 0.1 * flick);
      parts[name].rotation.z = 0.7 * now.hiss;
    }
    // Grumpy lids lift in a hiss and go for good once it's a friend
    const lidded = 1 - smoothstep(Math.max(now.hiss, now.happy), 0.3, 0.7);
    parts.cat_lids.visible = lidded > 0.4;
    const open = 1 - 0.8 * now.happy * (0.5 + 0.5 * Math.sin(t * 1.3)) * (now.walk > 0.3 ? 0 : 1);
    this.#squash(parts.cat_eyes, open);
    this.#squash(parts.cat_pupils, open);
  }

  /** Close the eyes in place, whatever the head is doing. */
  #squash(part, open) {
    this.eyeLine ??= parts0(part);
    part.scale.y = open;
    part.position.y = (part.userData.y ??= part.position.y) + this.eyeLine * (1 - open);
  }
}

/** Height of the eyes above their pivot. */
function parts0(part) {
  part.geometry.computeBoundingBox();
  return (part.geometry.boundingBox.min.y + part.geometry.boundingBox.max.y) / 2;
}
