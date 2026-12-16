import * as THREE from 'three';

const { clamp, damp, euclideanModulo, lerp, smoothstep } = THREE.MathUtils;
const STAYS = 300; // seconds on the pug's back, if the pug stays in the yard
const DODGES = 3; // gets away at least this often
const TOUCH = 0.9; // close enough to count as caught
const SHY = 2.3; // runs when the pug is nearer than this
const SEAT = new THREE.Vector3(0.1, 0.235, 0); // on the spine

/**
 * Lives in the tree, and peeks out of it. Sniff the tree and it makes a run for
 * it; catch it and it rides on the pug's back for five minutes. It never leaves
 * the yard: when the pug does, it says goodbye and goes home.
 *
 * state: 'tree', 'loose', 'riding' or 'leaving'
 */
export class Squirrel extends THREE.Group {
  constructor(model, { pug, sound, fx, onTap }) {
    super();
    Object.assign(this, { pug, sound, fx });
    this.model = model;
    this.add(model);
    this.scale.setScalar(1.15);
    this.state = 'tree';
    this.time = 0;
    this.left = 0;
    this.aside = 0; // 1 when it has hopped off for a moment
    this.leap = null;
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.y = 0.35;
    this.hit.userData.onTap = onTap;
    this.add(this.hit);
    this.visible = false;
  }

  get riding() {
    return this.state === 'riding';
  }

  /** Tell it where it lives. `paths` finds it places to run to. */
  settle(tree, place) {
    Object.assign(this, { tree, place });
  }

  /** The tree has been sniffed: out it comes. */
  bolt() {
    if (this.state !== 'tree') return;
    this.state = 'loose';
    this.dashes = 0;
    this.rest = 0;
    this.goal = null;
    this.visible = true;
    const { x, z } = this.tree;
    this.#jump(new THREE.Vector3(x + 2.2, 0, z + 1.5), 0.75, 0.8);
    this.sound.play('rustle');
    this.sound.play('chirp');
    this.fx.leaves.emit(16, new THREE.Vector3(x + 0.9, 2.7, z + 0.7), new THREE.Vector3(0.4, 0.5, 0.4), { wild: 2, life: 1.6, color: '#73b061' });
    if (!this.place.tappable.includes(this.hit)) this.place.tappable.push(this.hit);
  }

  #untappable() {
    this.place.tappable = this.place.tappable.filter((h) => h !== this.hit);
  }

  #jump(to, seconds, height) {
    this.leap = { from: this.position.clone(), to, t: 0, seconds, height };
  }

  #face(dx, dz, dt, speed = 14) {
    if (Math.hypot(dx, dz) < 0.01) return;
    const off = euclideanModulo(Math.atan2(-dz, dx) - this.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    this.rotation.y += off * (1 - Math.exp(-speed * dt));
  }

  /** Somewhere open, well away from the pug. */
  #runTo() {
    const { pug, place } = this;
    const { minX, maxX, minZ, maxZ } = place.bounds;
    let best = null;
    for (let i = 0; i < 24; i++) {
      const p = { x: lerp(minX + 0.7, maxX - 0.7, Math.random()), z: lerp(minZ + 0.7, maxZ - 0.7, Math.random()) };
      const far = Math.hypot(p.x - pug.position.x, p.z - pug.position.z), step = Math.hypot(p.x - this.position.x, p.z - this.position.z);
      if (!place.paths.free(p.x, p.z) || step < 2 || step > 6) continue;
      const score = far - 0.3 * step;
      if (!best || score > best.score) best = { ...p, score };
    }
    return best && place.paths.find(this.position, best);
  }

  #loose(dt) {
    const { pug } = this;
    const dx = pug.position.x - this.position.x, dz = pug.position.z - this.position.z, near = Math.hypot(dx, dz);
    if (near < TOUCH && this.dashes >= DODGES) return this.#caught();
    if (near < 1.4 && this.dashes < DODGES) this.rest = 0; // too close!
    if (!this.goal?.length) {
      // Stops to look back, flicking its tail. A little longer every time
      this.rest -= dt;
      this.#face(dx, dz, dt, 8);
      if (this.rest <= 0 && near < SHY) {
        this.goal = this.#runTo();
        this.dashes++;
        this.rest = 0.5 + this.dashes * 0.45;
        this.sound.play('chirp');
      }
      return;
    }
    // Quick at first, then more and more puffed, so everyone catches it in the end
    const speed = Math.max(1.5, 4.2 - this.dashes * 0.55);
    const [next] = this.goal, gx = next.x - this.position.x, gz = next.z - this.position.z, left = Math.hypot(gx, gz);
    const step = Math.min(left, speed * dt);
    if (left > 0.001) {
      this.position.x += (gx / left) * step;
      this.position.z += (gz / left) * step;
    }
    this.#face(gx, gz, dt);
    this.bound = (this.bound ?? 0) + dt * 11;
    if (left - step < 0.08) this.goal.shift();
  }

  #caught() {
    this.state = 'riding';
    this.left = STAYS;
    this.aside = 0;
    this.goal = null;
    this.#untappable();
    this.leap = { from: this.position.clone(), to: null, t: 0, seconds: 0.5, height: 0.7 };
    this.sound.play('boing', { pitch: 1.4 });
    this.sound.play('love');
    this.sound.play('chirp', { pitch: 1.1 });
    this.fx.hearts.emit(12, this.pug.position.clone().setY(1.2), new THREE.Vector3(0, 1.2, 0), { wild: 1, life: 1.2 });
    this.onCaught?.();
  }

  /** Where it sits: on the pug's back, on top of whatever the pug is wearing. */
  #seat(out) {
    out.copy(SEAT);
    if (this.pug.wearing === 'wool') out.y += 0.12;
    return this.pug.joints.spine.localToWorld(out);
  }

  #ride(dt) {
    const { pug } = this;
    this.left -= dt;
    // Off it hops while the pug rolls over, then back on again
    const rolling = pug.rig.rotation.x > 0.15 || pug.action?.name === 'wallow';
    this.aside = damp(this.aside, rolling ? 1 : 0, 7, dt);
    const seat = this.#seat(new THREE.Vector3());
    const beside = pug.localToWorld(new THREE.Vector3(-0.1, 0, -1.15));
    this.position.lerpVectors(seat, beside, this.aside);
    this.position.y += 1.6 * this.aside * (1 - this.aside);
    const turn = pug.rotation.y + 0.5 * Math.sin(this.time * 0.8);
    this.rotation.y = turn;
    if (this.left <= 0 && !pug.busy && !rolling) this.#leave();
  }

  /** Off the pug and away home, if it was riding. True if it was. */
  goodbye() {
    if (this.state !== 'riding') return false;
    this.#leave();
    return true;
  }

  /** Time to go: down, and off towards the tree. */
  #leave() {
    this.state = 'leaving';
    this.away = 0;
    this.sound.play('chirp');
    this.off = new THREE.Vector3(this.tree.x - this.pug.position.x, 0, this.tree.z + 1.4 - this.pug.position.z).normalize();
    this.#jump(this.pug.position.clone().addScaledVector(this.off, 1.1), 0.5, 0.5);
    this.onLeave?.();
  }

  /** Straight back to the tree, however things were. For when the pug is elsewhere. */
  home() {
    if (this.state === 'loose') this.#untappable();
    this.state = 'tree';
    this.leap = null;
    this.goal = null;
    this.model.scale.setScalar(1);
  }

  /** inYard: whether its tree is in view */
  update(dt, inYard) {
    this.time += dt;
    const t = this.time;
    this.model.position.y = 0;
    this.model.rotation.set(0, 0, 0);

    if (this.state === 'tree') {
      // Nothing... nothing... a small face leans out from behind the trunk,
      // on one side and then the other
      const u = t % 6.5, out = smoothstep(u, 2.2, 2.55) * (1 - smoothstep(u, 4.9, 5.2));
      const side = Math.floor(t / 6.5) % 2 ? -1 : 1;
      const { x, z } = this.tree, slide = side * lerp(0.02, 0.27, out) * 0.707;
      this.visible = inYard && out > 0.02;
      this.position.set(x - 0.24 + slide, 1.3, z - 0.24 - slide);
      this.rotation.y = -Math.PI / 4;
      this.model.rotation.x = -side * (0.15 + 0.5 * out + 0.06 * Math.sin(t * 3.2));
      return;
    }

    this.visible = true;
    if (this.leap) {
      const l = this.leap;
      l.t = Math.min(1, l.t + dt / l.seconds);
      const to = l.to ?? this.#seat(new THREE.Vector3());
      this.position.lerpVectors(l.from, to, l.t);
      this.position.y += 4 * l.height * l.t * (1 - l.t);
      this.#face(to.x - l.from.x, to.z - l.from.z, dt);
      this.model.rotation.z = 0.7 * (0.5 - l.t);
      if (l.t >= 1) this.leap = null;
      return;
    }
    if (this.state === 'loose') this.#loose(dt);
    else if (this.state === 'riding') this.#ride(dt);
    else {
      this.away += dt;
      this.position.addScaledVector(this.off, 3.6 * dt);
      this.#face(this.off.x, this.off.z, dt);
      this.model.scale.setScalar(clamp((1.7 - this.away) * 3, 0.001, 1));
      if (this.away > 1.7) {
        this.state = 'tree';
        this.model.scale.setScalar(1);
      }
    }

    const running = (this.state === 'loose' && this.goal?.length) || this.state === 'leaving';
    if (running) {
      const b = this.state === 'leaving' ? t * 11 : this.bound;
      this.model.position.y = 0.16 * Math.abs(Math.sin(b));
      this.model.rotation.z = -0.35 + 0.3 * Math.cos(b * 2);
    } else {
      // A flick of the tail shakes the whole squirrel
      const flick = Math.max(0, Math.sin(t * 1.7)) ** 10;
      this.model.rotation.z = 0.08 * flick * Math.sin(t * 40);
      this.model.position.y = 0.012 * Math.abs(Math.sin(t * 6));
    }
  }
}
