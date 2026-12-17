import { Animal } from './animal.js';

const HEAD = ['turtle_head', 'turtle_eyes', 'turtle_glint', 'turtle_cheeks', 'turtle_smile'];

/** A sea turtle, dozing in the evening sun. Her origin is at the waterline. */
export class Turtle extends Animal {
  constructor(model) {
    super(model, HEAD, { walk: 0, sleep: 1, happy: 0, swim: 0 });
    this.strokes = 0;
  }

  /** How high someone on her back would be. */
  get backHeight() {
    return this.position.y + this.body.position.y + 0.47;
  }

  update(dt) {
    this.tick(dt, { sleep: 3, swim: 2.5 });
    const { now, parts, time: t } = this;
    this.body.position.y = 0.04 * Math.sin(t * 1.3) + 0.06 * Math.abs(Math.sin(t * 5)) * now.happy;
    this.body.rotation.x = 0.035 * Math.sin(t * 0.9);
    this.body.rotation.z = 0.03 * Math.sin(t * 1.1 + 1) + 0.05 * now.swim;
    // Big slow strokes
    this.strokes += dt * (1.2 + 2.2 * now.swim + 5 * now.happy);
    const stroke = Math.sin(this.strokes), reach = 0.12 + 0.4 * now.swim + 0.2 * now.happy;
    for (const [name, side] of [['turtle_fin_FL', -1], ['turtle_fin_FR', 1]]) {
      parts[name].rotation.x = side * stroke * reach;
      parts[name].rotation.y = side * 0.35 * Math.cos(this.strokes) * now.swim;
    }
    for (const [name, side] of [['turtle_fin_BL', -1], ['turtle_fin_BR', 1]]) parts[name].rotation.y = side * 0.2 * stroke * (0.4 + now.swim);
    this.head.rotation.z = -0.3 * now.sleep + 0.06 * Math.sin(t * 1.1) + 0.12 * now.swim + 0.18 * now.happy;
    this.head.rotation.y = 0.18 * Math.sin(t * 0.7) * (1 - now.sleep);
    const shut = now.sleep > 0.5 || Math.sin(t * 0.9) > 0.985;
    parts.turtle_eyes.scale.y = shut ? 0.14 : 1;
    parts.turtle_glint.visible = !shut;
  }
}
