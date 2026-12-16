import { Animal } from './animal.js';

const HEAD = ['lamb_head', 'lamb_cap', 'lamb_eyes', 'lamb_glint', 'lamb_nose', 'lamb_ear_L', 'lamb_ear_R'];
const LEGS = [['lamb_leg_FL', 0], ['lamb_leg_BR', 0], ['lamb_leg_FR', Math.PI], ['lamb_leg_BL', Math.PI]];

/**
 * A lost lamb. Anything woolly will do for a mother.
 * state: 'hidden', 'stuck', 'following', 'going' or 'home'
 */
export class Lamb extends Animal {
  constructor(model, spot) {
    super(model, HEAD, { happy: 0, walk: 0, stuck: 0 });
    this.spot = spot;
    this.state = 'hidden';
    this.scale.setScalar(1.2);
    this.time = spot.length * 1.7;
  }

  /** Keep up with a point, hurrying if it's far. */
  follow(x, z, dt) {
    const dx = x - this.position.x, dz = z - this.position.z, left = Math.hypot(dx, dz);
    const moving = left > 0.12;
    this.want.walk = moving ? 1 : 0;
    if (!moving) return;
    const step = Math.min(left, Math.min(3.4, 0.8 + left * 2.2) * dt);
    this.position.x += (dx / left) * step;
    this.position.z += (dz / left) * step;
    this.turn(dx, dz, dt);
  }

  update(dt) {
    this.tick(dt);
    const { now, parts, time: t } = this;
    // Lambs don't walk, they bounce
    const bounce = Math.abs(Math.sin(this.step * 0.75));
    this.body.position.y = 0.13 * bounce * now.walk + 0.22 * Math.abs(Math.sin(t * 7)) * now.happy - 0.17 * now.stuck;
    this.body.rotation.z = 0.12 * Math.cos(this.step * 1.5) * now.walk;
    this.body.rotation.x = 0.1 * Math.sin(t * 9) * now.stuck;
    for (const [name, phase] of LEGS) parts[name].rotation.z = 0.7 * Math.sin(this.step * 0.75 + phase) * now.walk;
    parts.lamb_tail.rotation.y = Math.sin(t * (6 + 16 * now.happy)) * (0.35 + 0.5 * now.walk);
    this.head.rotation.x = 0.2 * Math.sin(t * 1.4);
    this.head.rotation.z = 0.25 * now.stuck + 0.08 * Math.sin(t * 2);
    for (const [name, side] of [['lamb_ear_L', -1], ['lamb_ear_R', 1]]) parts[name].rotation.x = side * (0.2 + 0.6 * bounce * now.walk);
    parts.lamb_glint.visible = Math.sin(t * 1.1) < 0.98;
  }
}
