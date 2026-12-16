import * as THREE from 'three';
import { Particles } from '../pug/spray.js';
import { matte } from './place.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const RATTLE = 0.9; // seconds of something building up
const GUSH = 8; // seconds flat out
const DRIBBLE = 1.4; // and running dry
const REACH = 2.65; // how far out the water lands
const DRY = 14; // seconds for the puddle to go

/**
 * The fire hydrant. It shudders, the cap shoots off across the road and out
 * comes the water. When it has run dry the cap hops back on, ready to go again.
 */
export class Hydrant extends THREE.Group {
  time = null; // since it started, or null when it's shut
  flow = 0; // 0 to 1
  puddle = 0;
  wet = 0;

  constructor({ object, x, z }, place, game) {
    super();
    Object.assign(this, { object, x, z, place, game });
    this.cap = object.getObjectByName('hydrant_plug');
    this.home = this.cap.position.clone();
    this.water = new Particles(620, { color: '#a5dcf5', size: 0.062, gravity: 9, drag: 0.15, floor: -0.12, sticky: true });
    this.foam = new Particles(160, { color: '#f4fcff', size: 0.05, gravity: 7, drag: 1.2, floor: -0.12 });
    this.pool = new THREE.Mesh(new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2), matte('#a9cfe0'));
    this.pool.position.set(x, -0.118, z + REACH);
    this.pool.receiveShadow = true;
    this.pool.visible = false;
    this.add(this.water, this.foam, this.pool);
  }

  get running() {
    return this.time !== null;
  }

  /** Resolves when the cap goes. */
  burst() {
    if (this.running) return Promise.resolve();
    this.time = 0;
    this.game.sound.play('creak', { pitch: 1.3 });
    return new Promise((r) => { this.popped = r; });
  }

  /** Shut off and dry, for when the pug comes back later. */
  reset() {
    this.time = null;
    this.flow = this.puddle = this.wet = 0;
    this.cap.position.copy(this.home);
    this.cap.rotation.set(0, 0, 0);
    this.object.rotation.x = this.object.rotation.z = 0;
    this.pool.visible = false;
  }

  update(dt) {
    this.water.update(dt);
    this.foam.update(dt);
    if (this.running) this.#run(dt);
    const { sound } = this.game;
    sound.loop('gush', this.flow * Math.max(0.12, this.place.loudness(this.x, this.z + 1, 13)));

    this.puddle = clamp(this.puddle + (this.flow > 0.4 ? dt / 4 : -dt / DRY), 0, 1);
    this.pool.visible = this.puddle > 0.01;
    const size = 1.75 * Math.sqrt(this.puddle);
    this.pool.scale.set(Math.max(0.01, size * 1.3), 1, Math.max(0.01, Math.min(1.5, size))); // not up the curb
    this.#soak(dt);
  }

  #run(dt) {
    const { object, cap, home, x, z } = this;
    const { sound } = this.game;
    const before = this.time;
    this.time += dt;
    const t = this.time - RATTLE, at = (s) => before - RATTLE < s && t >= s;
    const shaking = t < 0 ? smoothstep(this.time, 0, RATTLE) : 0.25 * this.flow;
    object.rotation.x = 0.07 * shaking * Math.sin(this.time * 47);
    object.rotation.z = 0.07 * shaking * Math.sin(this.time * 39);
    if (t < 0) {
      if (Math.random() < dt * 30 * shaking) this.water.emit(1, new THREE.Vector3(x, 0.5, z + 0.28), new THREE.Vector3(0, 0.6, 0.8), { wild: 1.2, life: 0.5 });
      return;
    }
    if (at(0)) {
      sound.play('boing', { pitch: 0.8 });
      sound.play('crash', { volume: 0.25, pitch: 1.5 });
      this.popped?.();
      this.popped = null;
    }

    const over = GUSH + DRIBBLE;
    this.flow = t < GUSH ? smoothstep(t, 0, 0.25) : 1 - smoothstep(t, GUSH, over);
    if (this.flow > 0.02) this.#pour(dt, t);

    // The cap: across the road, two bounces, and a spin to finish. Later, back it hops
    const out = 1.15, far = 3.0, back = t - over - 0.3;
    if (back < 0) {
      const u = Math.min(1, t / out), after = t - out;
      const bounce = after > 0 ? 0.3 * Math.abs(Math.sin(after * 8)) * Math.exp(-after * 3) : 0;
      cap.position.set(lerp(home.x, far, u), lerp(home.y, -0.02, u) + 3.4 * u * (1 - u) + bounce, 0.75 * u);
      cap.rotation.z = -u * Math.PI * 4.5;
      cap.rotation.y = 5 * (1 - Math.exp(-Math.max(0, after) * 1.5));
      if (at(out)) sound.play('lid', { volume: 0.4, pitch: 1.5 });
    } else {
      const u = Math.min(1, back / 0.8);
      cap.position.set(lerp(far, home.x, u), lerp(-0.02, home.y, u) + 4 * u * (1 - u), 0.75 * (1 - u));
      cap.rotation.set(0, 0, -Math.PI * 4.5 * (1 - u));
      if (u < 1) return;
      sound.play('pop');
      this.time = null;
      this.flow = 0;
      object.rotation.x = object.rotation.z = 0;
      cap.rotation.set(0, 0, 0);
    }
  }

  #pour(dt, t) {
    const { flow, x, z } = this;
    const count = (rate) => Math.floor(rate * dt + Math.random());
    const sway = 0.35 * Math.sin(t * 2.1) + 0.15 * Math.sin(t * 5.3);
    // Particles throws things at 0.55 to 1.45 times the speed asked for; this is steadier
    for (let i = count(480 * flow); i > 0; i--) {
      const push = (0.9 + 0.2 * Math.random()) * (0.35 + 0.65 * flow);
      this.water.emit(1, new THREE.Vector3(x, 0.5, z + 0.27), new THREE.Vector3(sway, 1.9, 4.1).multiplyScalar(push), { wild: 0.55, life: 1.0, steady: true });
    }
    const lands = new THREE.Vector3(x + sway * 0.6, -0.08, z + 0.27 + (REACH - 0.27) * (0.25 + 0.75 * flow));
    this.foam.emit(count(130 * flow), lands, new THREE.Vector3(0, 1.5, 0.5), { wild: 2.2, life: 0.55 });
    this.foam.emit(count(25 * flow), new THREE.Vector3(x, 0.5, z + 0.3), new THREE.Vector3(0, 0.4, 1), { wild: 1.6, life: 0.35 });
    if (Math.random() < dt * 5 * flow) this.game.sound.play('splash', { volume: 0.6 * this.place.loudness(x, z + 2, 10) });
  }

  // A pug who's been through it has to shake it all off
  #soak(dt) {
    const { pug, walker, sound } = this.game, p = pug.position;
    const under = this.flow > 0.4 && Math.abs(p.x - this.x) < 0.75 && p.z > this.z + 0.2 && p.z < this.z + REACH + 0.7;
    if (under) {
      this.wet = 1;
      if (Math.random() < dt * 40) this.foam.emit(2, new THREE.Vector3(p.x, p.y + 0.75, p.z), new THREE.Vector3(0, 1.2, 0), { wild: 2.6, life: 0.5 });
    } else if (this.wet && !pug.busy && !walker.walking && !this.place.surfing) {
      this.wet = 0;
      pug.perform('shake', {
        onProgress: (t) => {
          if (t > 0.65) return;
          if (Math.random() < 0.2) sound.play('splash');
          this.foam.emit(2, pug.localToWorld(new THREE.Vector3(0.1, 0.6, 0)), new THREE.Vector3(0, 0.8, 0), { wild: 4.5, life: 0.5 });
        },
      });
    }
  }
}
