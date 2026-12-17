import * as THREE from 'three';
import { Animal } from './animal.js';

const HEAD = ['skunk_head', 'skunk_blaze', 'skunk_nose', 'skunk_whites', 'skunk_eyes'];
const LEGS = [['skunk_leg_FL', 0], ['skunk_leg_BR', 0], ['skunk_leg_FR', Math.PI], ['skunk_leg_BL', Math.PI]];

/** A skunk who'd rather not be sniffed. The only warning is the tail. */
export class Skunk extends Animal {
  constructor(model) {
    super(model, HEAD, { walk: 0, up: 0, sorry: 0 });
  }

  /** Where it comes from. */
  get puff() {
    return this.localToWorld(new THREE.Vector3(-0.42, 0.42, 0));
  }

  update(dt) {
    this.tick(dt, { up: 7 });
    const { now, parts, time: t } = this;
    this.body.position.y = 0.03 * Math.abs(Math.sin(this.step)) * now.walk;
    this.body.rotation.z = -0.16 * now.up;
    for (const [name, phase] of LEGS) parts[name].rotation.z = 0.6 * Math.sin(this.step + phase) * now.walk;
    for (const name of ['skunk_tail', 'skunk_plume']) {
      parts[name].rotation.z = 0.5 - 0.75 * now.up + 0.06 * Math.sin(t * 1.5);
      parts[name].rotation.x = 0.13 * Math.sin(t * 1.9) + 0.14 * Math.sin(t * 26) * now.up;
    }
    this.head.rotation.z = 0.06 * Math.sin(t * 1.6) - 0.3 * now.sorry;
    this.head.rotation.y = 0.3 * Math.sin(t * 0.7) * (1 - now.walk) * (1 - now.sorry);
    const shut = Math.sin(t * 1.2) > 0.98;
    for (const name of ['skunk_whites', 'skunk_eyes']) parts[name].scale.y = shut ? 0.12 : 1;
  }
}
