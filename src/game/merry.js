import * as THREE from 'three';
import { repaint } from './place.js';
import { wrap } from './skating.js';

const { lerp, smoothstep } = THREE.MathUtils;
const DECK = 0.19;
const SEAT = 0.2; // the swan's floor, above the deck
const OUT = 0.93; // how far from the middle everyone rides
const FAST = 1.75; // radians a second
const LAPS = 11; // seconds of going round
const IDLE = 0.13; // it's never quite still
const PONIES = [
  { pony: '#fff7ee', pony_mane: '#f08aa8', pony_tack: '#5c99cc' },
  { pony: '#f6c5d3', pony_mane: '#fff3da', pony_tack: '#f0c04e' },
  { pony: '#b7d9ee', pony_mane: '#5a7fc0', pony_tack: '#e6665e' },
];

/** The merry-go-round: three ponies, and a swan just the size for a pug. */
export class Merry extends THREE.Group {
  riding = false;
  speed = IDLE;
  jobs = [];

  constructor(kit, game) {
    super();
    this.game = game;
    const get = (name) => kit.getObjectByName(name).clone();
    this.add(get('merrybase'));
    this.rotor = new THREE.Group();
    this.rotor.add(get('merry'));
    this.add(this.rotor);
    const seat = (i) => {
      const a = (i * Math.PI) / 2, g = new THREE.Group();
      g.position.set(OUT * Math.cos(a), DECK, -OUT * Math.sin(a));
      g.rotation.y = a + Math.PI / 2;
      this.rotor.add(g);
      return g;
    };
    this.swan = seat(0);
    this.swan.add(get('swan'));
    this.ponies = PONIES.map((colors, i) => {
      const g = seat(i + 1), pony = get('pony');
      repaint(pony, colors);
      g.add(pony, get('ponyrod'));
      return pony;
    });
  }

  get turn() {
    return this.rotor.rotation.y;
  }

  #job(seconds, tick) {
    let t = 0;
    return new Promise((done) => this.jobs.push({
      done,
      step: (dt) => {
        t = Math.min(1, t + dt / seconds);
        tick(t, dt);
        return t >= 1;
      },
    }));
  }

  /** Where the pug sits, in the world. */
  #seat(out = new THREE.Vector3()) {
    return this.swan.localToWorld(out.set(-0.06, SEAT, 0));
  }

  /** The whole ride, from hopping on to hopping off. */
  async ride() {
    const { pug, sound, fx } = this.game;
    this.riding = true;
    // The swan comes round to wherever the pug is waiting
    const start = this.turn, to = start + THREE.MathUtils.euclideanModulo(Math.atan2(-(pug.position.z - this.position.z), pug.position.x - this.position.x) - start, Math.PI * 2);
    this.held = true;
    sound.play('creak');
    await this.#job(0.4 + (to - start) / 2.6, (u) => { this.rotor.rotation.y = lerp(start, to, smoothstep(u, 0, 1)); });

    const ground = pug.position.clone(), yaw = pug.rotation.y, round = wrap(to + Math.PI / 2 - yaw);
    const leap = async (from, at, a, by) => {
      sound.play('boing');
      await this.#job(0.5, (u) => {
        pug.position.lerpVectors(from, at, u);
        pug.position.y += 2.6 * u * (1 - u);
        pug.rotation.y = a + by * u;
      });
    };
    this.rotor.updateWorldMatrix(true, true);
    await leap(ground, this.#seat(), yaw, round);
    sound.play('step');

    sound.music('merry');
    sound.play('yip');
    pug.surfing = 0.8;
    this.aboard = true;
    this.held = false;
    await this.#job(LAPS, (u) => {
      this.speed = FAST * smoothstep(u, 0, 0.16) * (1 - smoothstep(u, 0.84, 1));
      pug.wind = 0.75 * (this.speed / FAST);
      if (Math.random() < 0.06 * pug.wind) {
        const p = pug.position;
        fx.hearts.emit(1, new THREE.Vector3(p.x, p.y + 1, p.z), new THREE.Vector3(0, 0.8, 0), { wild: 0.8, life: 1.1 });
      }
    });
    this.aboard = false;
    this.held = true;
    pug.surfing = pug.wind = 0;
    sound.music('park');

    // Off on the side it got on
    const out = pug.position.clone().sub(this.position).setY(0).normalize();
    const spot = this.exit(Math.atan2(-out.z, out.x));
    await leap(pug.position.clone(), new THREE.Vector3(spot.x, 0, spot.z), pug.rotation.y, 0);
    sound.play('step');
    this.held = false;
    this.speed = 0;
    this.riding = false;
  }

  reset() {
    this.jobs = [];
    this.riding = this.aboard = this.held = false;
    this.speed = IDLE;
    Object.assign(this.game.pug, { surfing: 0, wind: 0 });
  }

  update(dt) {
    const { pug } = this.game;
    this.time = (this.time ?? 0) + dt;
    if (!this.riding) this.speed = THREE.MathUtils.damp(this.speed, IDLE, 1.2, dt);
    if (!this.held) this.rotor.rotation.y += this.speed * dt;
    const going = this.rotor.rotation.y * 2.2;
    this.ponies.forEach((pony, i) => { pony.position.y = 0.11 * Math.sin(going + i * 2.1); });

    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt, dt)) job.done();
      else this.jobs.push(job);
    }
    if (!this.aboard) return;
    this.rotor.updateWorldMatrix(true, true);
    this.#seat(pug.position);
    pug.rotation.y = this.turn + Math.PI / 2;
  }
}
