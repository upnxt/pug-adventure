import { Animal } from './animal.js';

const HEAD = ['hog_head', 'hog_nose', 'hog_eyes', 'hog_glint', 'hog_cheeks', 'hog_ears', 'hog_flower', 'hog_flower_eye'];
const FEET = [['hog_foot_FL', 0], ['hog_foot_BR', 0], ['hog_foot_FR', Math.PI], ['hog_foot_BL', Math.PI]];

/** A hedgehog. Rolls up into a ball when it's frightened, and trembles. */
export class Hedgehog extends Animal {
  constructor(model, ball) {
    super(model, HEAD.filter((name) => model.getObjectByName(name)), { walk: 0, curl: 0, happy: 0 });
    this.ball = ball;
    ball.position.set(0, 0, 0);
    this.add(ball);
    this.roll = 0; // how far the ball has rolled
  }

  update(dt) {
    this.tick(dt, { curl: 9 });
    const { now, parts, ball, body, time: t } = this;
    const curled = now.curl > 0.5;
    ball.visible = curled;
    body.visible = !curled;
    // Squashes down small, then pops out as the other one
    const size = 0.72 + 0.28 * Math.abs(now.curl * 2 - 1);
    ball.scale.setScalar(size * (1 + 0.02 * Math.sin(t * 2.4)));
    body.scale.setScalar(size);
    const shiver = Math.max(0, Math.sin(t * 1.1)) ** 2;
    ball.rotation.set(0.05 * Math.sin(t * 42) * shiver, 0, 0);

    body.position.y = 0.05 * Math.abs(Math.sin(this.step)) * now.walk + 0.17 * Math.abs(Math.sin(t * 8)) * now.happy;
    body.rotation.x = 0.09 * Math.sin(this.step) * now.walk;
    for (const [name, phase] of FEET) parts[name].rotation.z = 0.85 * Math.sin(this.step * 1.3 + phase) * now.walk;
    // Always sniffing at something
    const sniff = Math.max(0, Math.sin(t * 0.8)) * Math.sin(t * 15);
    this.head.rotation.z = 0.07 * Math.sin(t * 1.7) + 0.045 * sniff + 0.15 * now.happy;
    this.head.rotation.y = 0.28 * Math.sin(t * 0.9) * (1 - now.walk);
    const shut = Math.sin(t * 1.3 + 1) > 0.985;
    parts.hog_eyes.scale.y = shut ? 0.12 : 1;
    parts.hog_glint.visible = !shut;
  }
}
