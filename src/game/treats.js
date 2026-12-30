import * as THREE from 'three';

const STAY = 45; // seconds on the ground before they fade
const BOOST = 10; // seconds of zoomies in each treat
const MOST = 25; // however many it eats
export const ZOOM = 1.85; // how much faster

/**
 * Dog biscuits from the sky (and other snacks, popping out of things). Tap one and it
 * goes in the backpack, for a trick later (and the zoomies after a biscuit).
 * `models` has one for each kind.
 */
export class Treats extends THREE.Group {
  left = 0; // seconds of speed still to go
  #bits = [];

  constructor(models, { pug, sound, fx, onCollect }) {
    super();
    Object.assign(this, { models, pug, sound, fx, onCollect });
  }

  get zooming() {
    return this.left > 0;
  }

  /** What a finger can hit. */
  get hits() {
    return this.#bits.map((b) => b.hit);
  }

  /** Let one go from the sky, to land somewhere the pug can get to. */
  drop(from, place) {
    const { pug } = this;
    let to = null;
    for (let i = 0; i < 40 && !to; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 3.2;
      const x = from.x - 0.6 + Math.cos(a) * r, z = from.z - 0.6 + Math.sin(a) * r * 0.8;
      const crowded = this.#bits.some((b) => Math.hypot(b.to.x - x, b.to.z - z) < 0.8);
      if (!crowded && place.paths.free(x, z) && place.paths.find(pug.position, { x, z })) to = new THREE.Vector3(x, place.surfaceAt(x, z) + 0.02, z);
    }
    if (!to) return;
    this.#add(from, to);
    this.sound.play('pop', { pitch: 1.3 });
  }

  /** Out of a bush it hops, to land close by on the pug's side. */
  pop(from, place, kind = 'treat', clear = 0) {
    const { pug } = this;
    const toward = Math.atan2(pug.position.z - from.z, pug.position.x - from.x);
    let to = null;
    for (let i = 0; i < 30 && !to; i++) {
      const a = toward + (Math.random() - 0.5) * (1 + i * 0.12), r = Math.max(0.9, clear + 0.55) + Math.random() * 0.5; // out past the leaves
      const x = from.x + Math.cos(a) * r, z = from.z + Math.sin(a) * r;
      const clearOfPug = i > 20 || Math.hypot(x - pug.position.x, z - pug.position.z) > 0.8; // not under his feet
      if (clearOfPug && place.paths.free(x, z)) to = new THREE.Vector3(x, place.surfaceAt(x, z) + 0.02, z);
    }
    to ??= pug.position.clone().setY(place.surfaceAt(pug.position.x, pug.position.z) + 0.02);
    this.#add(from, to, 0.9, kind);
    this.sound.play('pop', { pitch: 1.5 });
  }

  #add(from, to, arc = 0, kind = 'treat') {
    const object = this.models[kind].clone();
    for (const part of object.children) if (/_bite\d$/.test(part.name)) part.visible = /_bite0$/.test(part.name);
    object.scale.setScalar(1.35);
    object.position.copy(from);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    object.add(hit);
    this.add(object);
    const bit = { object, hit, kind, from: from.clone(), to, t: 0, age: 0, spin: 4 + Math.random() * 5, landed: false, arc };
    hit.userData.onTap = () => this.#bits.includes(bit) && this.#pickUp(bit); // even on its way down
    this.#bits.push(bit);
  }

  #pickUp(bit) {
    const { pug, fx } = this;
    this.#drop(bit);
    fx.sparks.emit(10, bit.to.clone().setY(bit.to.y + 0.3), new THREE.Vector3(0, 1.4, 0), { wild: 2, life: 0.6 });
    pug.excite(0.12);
    this.onCollect?.(bit.kind, bit.object.position.clone());
  }

  /** Eaten after a trick: off it goes, faster than ever. */
  boost() {
    const { pug, sound, fx } = this;
    this.left = Math.min(MOST, this.left + BOOST);
    sound.play('sticker');
    fx.sparks.emit(16, pug.position.clone().setY(0.8), new THREE.Vector3(0, 1.4, 0), { wild: 2.6, life: 0.7 });
  }

  #drop(bit) {
    this.remove(bit.object);
    this.#bits = this.#bits.filter((b) => b !== bit);
  }

  /** New place: leave the biscuits, keep the zoomies. */
  clear() {
    for (const b of [...this.#bits]) this.#drop(b);
  }

  update(dt) {
    const { pug } = this;
    this.left = Math.max(0, this.left - dt);
    for (const b of [...this.#bits]) {
      if (!b.landed) {
        b.t += dt;
        // Down it tumbles, then two small bounces
        const fall = 0.95, u = Math.min(1, b.t / fall);
        const after = b.t - fall, bounce = after > 0 ? Math.abs(Math.sin(after * 9)) * 0.45 * Math.exp(-after * 5) : 0;
        b.object.position.set(THREE.MathUtils.lerp(b.from.x, b.to.x, u), THREE.MathUtils.lerp(b.from.y, b.to.y, u * u) + b.arc * 4 * u * (1 - u) + bounce, THREE.MathUtils.lerp(b.from.z, b.to.z, u));
        b.object.rotation.set(u < 1 ? b.spin * b.t : 0, b.spin * 0.6 * Math.min(b.t, fall), 0);
        if (u === 1 && !b.knocked) {
          b.knocked = true;
          this.sound.play('step', { pitch: 1.5 });
        }
        b.landed = after > 0.7;
      } else {
        b.age += dt;
        // A small hop now and then: over here!
        const hop = Math.max(0, Math.sin(b.age * 3 + b.spin)) ** 12;
        b.object.position.y = b.to.y + 0.16 * hop;
        if (b.age > STAY) b.object.scale.setScalar(Math.max(0.001, 1.35 * (1 - (b.age - STAY) * 2)));
        if (b.age > STAY + 0.5) {
          this.#drop(b);
          continue;
        }
      }
    }

    // Golden dust behind a pug in a hurry
    if (this.zooming && pug.speed > 1 && Math.random() < 0.6) {
      const back = new THREE.Vector3(-0.5, 0.25 + Math.random() * 0.35, (Math.random() - 0.5) * 0.4);
      this.fx.sparks.emit(1, pug.localToWorld(back), new THREE.Vector3(0, 0.4, 0), { wild: 0.8, life: 0.6 });
    }
  }
}
