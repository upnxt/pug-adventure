import * as THREE from 'three';
import { Animal } from './animal.js';

const HEAD = ['big_head', 'big_muzzle', 'big_nose', 'big_eyes', 'big_glint', 'big_brows', 'big_tongue', 'big_ear_L', 'big_ear_R'];
const LEGS = [['big_leg_FL', 0], ['big_leg_BR', 0], ['big_leg_FR', Math.PI], ['big_leg_BL', Math.PI]];
const BACK = 1.57; // height of its back when standing
const DOWN = 0.745; // how far it sinks to lie down

/** A very big dog with a very big heart. */
export class BigDog extends Animal {
  constructor(model) {
    super(model, HEAD, { lie: 1, sad: 1, happy: 0, walk: 0 });
    this.bounce = 0;
    this.woof = 0;
    this.wagged = 0;
  }

  bark() {
    this.woof = 0.4;
    this.onSound('bigBark');
  }

  /** How high someone standing on its back would be. */
  get backHeight() {
    return BACK - DOWN * this.now.lie;
  }

  update(dt) {
    this.tick(dt, { lie: 5 });
    const { now, parts, time: t } = this;
    this.wagged += dt * (3 + 7 * now.happy);
    this.woof = Math.max(0, this.woof - dt);
    const woof = Math.sin(Math.min(1, this.woof / 0.4) * Math.PI);
    const jump = this.bounce > 0 ? Math.abs(Math.sin(this.bounce * Math.PI * 2)) * 0.35 : 0;
    this.bounce = Math.max(0, this.bounce - dt);

    this.body.position.y = -DOWN * now.lie + jump + 0.03 * Math.abs(Math.sin(this.step * 0.7)) * now.walk;
    this.body.rotation.z = 0.12 * jump;
    parts.big_body.scale.set(1, 1 + 0.012 * Math.sin(t * 1.5), 1 + 0.015 * Math.sin(t * 1.5));
    for (const [name, phase] of LEGS) {
      parts[name].scale.y = 1 - 0.76 * now.lie;
      parts[name].rotation.z = 0.42 * Math.sin(this.step * 0.7 + phase) * now.walk;
    }

    // The tail tells you everything
    parts.big_tail.rotation.y = Math.sin(this.wagged) * (0.08 + 0.75 * now.happy);
    parts.big_tail.rotation.z = 0.75 * now.sad;

    this.head.rotation.z = -0.42 * now.sad * now.lie + 0.03 * Math.sin(t * 1.5) + 0.22 * woof;
    this.head.rotation.x = 0.14 * Math.sin(t * 2.2) * now.happy;
    this.head.rotation.y = 0.12 * Math.sin(t * 0.6) * (1 - now.happy);
    this.head.position.x = 0.8 + 0.06 * woof;
    for (const [name, side] of [['big_ear_L', -1], ['big_ear_R', 1]]) {
      parts[name].rotation.x = side * (0.06 + 1.1 * jump + 0.35 * woof + 0.06 * Math.sin(t * 12) * now.happy);
    }
    parts.big_tongue.visible = now.happy > 0.5 || woof > 0.2;
    parts.big_tongue.position.y = (parts.big_tongue.userData.y ??= parts.big_tongue.position.y) + 0.015 * Math.sin(t * 14) * now.happy;

    const shut = Math.sin(t * 0.8) > 0.985 ? 0.1 : 1;
    parts.big_glint.visible = shut === 1;
  }
}
