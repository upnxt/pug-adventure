import * as THREE from 'three';

const { lerp } = THREE.MathUtils;
const TIP = new THREE.Vector3(1.62, 1.95, 0); // of the rod
const LINE = 14; // points along it
const PATIENCE = 2.6; // seconds to tap once something bites
const TRIES = 4; // bites before it's time for a break
const between = (a, b) => a + Math.random() * (b - a);

/**
 * The rod at the end of the dock. cast() plays out one go: the float lands, bobs,
 * gets nibbled, and then goes under. Tap while it's under and something comes up.
 */
export class Fishing extends THREE.Group {
  active = false;
  bend = 0;
  jobs = [];

  /** at: where the rod stands. out: where the float lands. sea: for ripples and waves */
  constructor(kit, game, { at, out, sea }) {
    super();
    Object.assign(this, { game, out, sea });
    const get = (name) => kit.getObjectByName(name).clone();
    this.holder = get('rodholder');
    this.rod = get('rod');
    this.float = get('bobber');
    this.float.visible = false;
    this.float.scale.setScalar(1.35);
    for (const part of [this.holder, this.rod]) {
      part.position.copy(at);
      part.rotation.y = Math.atan2(-(out.z - at.z), out.x - at.x);
    }
    this.line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(LINE * 3), 3)), new THREE.LineBasicMaterial({ color: '#fffaf0' }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.add(this.holder, this.rod, this.float, this.line);
  }

  #run(step) {
    return new Promise((done) => this.jobs.push({ step, done }));
  }

  #job(seconds, tick) {
    let t = 0;
    return this.#run((dt) => {
      t = Math.min(1, t + dt / seconds);
      tick(t);
      return t >= 1;
    });
  }

  get tip() {
    return this.rod.localToWorld(TIP.clone());
  }

  /** Where a finger should point, while something's on the hook. */
  get pointing() {
    return this.biting ? () => this.float.position : null;
  }

  /** A tap anywhere. True if fishing is what it was for. */
  tap() {
    if (!this.active) return false;
    if (this.biting) this.hooked = true;
    else if (this.waiting) this.twitch = 0.35; // not yet!
    return true;
  }

  /** Resolves with where the catch comes out of the water, or null if it all got away. */
  async cast() {
    const { sound } = this.game, { float, out, sea } = this;
    this.active = true;
    await this.#job(0.4, (u) => { this.bend = 0.5 * Math.sin((u * Math.PI) / 2); });
    sound.play('flutter', { volume: 0.5, pitch: 1.6 });
    const from = this.tip;
    float.visible = this.line.visible = true;
    await this.#job(0.75, (u) => {
      this.bend = lerp(0.5, 0, Math.min(1, u * 3)) - 0.12 * Math.sin(u * 14) * (1 - u);
      float.position.set(lerp(from.x, out.x, u), lerp(from.y, sea.heightAt(out.x, out.z), u) + 5 * u * (1 - u), lerp(from.z, out.z, u));
    });
    this.#plop(0.9);

    this.afloat = true;
    this.hooked = false;
    for (let i = 0; i < TRIES && !this.hooked; i++) {
      this.waiting = true;
      for (let n = Math.floor(between(1, 3)); n > 0; n--) { // just a nibble
        await this.#job(between(0.8, 1.6), () => {});
        this.dip = 0.07;
        sea.ripple(out.x, out.z, 0.5, 0.9);
        sound.play('plop', { volume: 0.25, pitch: 1.7 });
      }
      await this.#job(between(0.7, 1.5), () => {});
      this.waiting = false;
      this.biting = true;
      this.#plop(1.2);
      sound.play('yip', { volume: 0.5 });
      let left = PATIENCE, next = 0;
      await this.#run((dt) => {
        left -= dt;
        this.dip = 0.2 + 0.06 * Math.sin(left * 22);
        this.bend = -0.16 - 0.05 * Math.sin(left * 26);
        if ((next -= dt) < 0) {
          next = 0.35;
          this.#plop(1, 0.35);
        }
        return this.hooked || left <= 0;
      });
      this.biting = false;
      this.bend = 0;
    }
    this.waiting = this.afloat = false;
    const caught = this.hooked;
    sound.play(caught ? 'boing' : 'plop');
    if (caught) this.#plop(1.6);
    const start = float.position.clone();
    this.#job(0.5, (u) => { // reel it in
      this.bend = 0.45 * Math.sin(u * Math.PI);
      float.position.lerpVectors(start, this.tip, u);
    }).then(() => { float.visible = this.line.visible = false; });
    return caught ? start : null;
  }

  stop() {
    this.active = false;
  }

  /** Everything away, for when the pug comes back later. */
  reset() {
    this.jobs = [];
    this.active = this.biting = this.waiting = this.afloat = this.float.visible = this.line.visible = false;
    this.bend = this.dip = 0;
  }

  #plop(size, volume = 0.8) {
    const { sound, fx } = this.game, { x, z } = this.out;
    sound.play('plop', { volume });
    this.sea.ripple(x, z, size);
    fx.water.emit(Math.round(9 * size), new THREE.Vector3(x, this.sea.heightAt(x, z) + 0.03, z), new THREE.Vector3(0, 1.7, 0), { wild: 1.2, life: 0.5 });
  }

  update(dt) {
    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
    this.twitch = Math.max(0, (this.twitch ?? 0) - dt);
    this.rod.rotation.z = this.bend + 0.12 * Math.sin(this.twitch * 30) * this.twitch;
    if (!this.line.visible) return;
    const { float, out, sea } = this;
    if (this.afloat) {
      if (!this.biting) this.dip = Math.max(0, (this.dip ?? 0) - dt * 0.25);
      float.position.set(out.x, sea.heightAt(out.x, out.z) - this.dip, out.z);
      float.rotation.set(0.12 * Math.sin(sea.time * 1.7), 0, 0.12 * Math.sin(sea.time * 2.1));
    }
    // A line hangs in a curve, until something pulls on it
    this.rod.updateWorldMatrix(true, false);
    const a = this.tip, b = float.position, sag = this.biting || !this.afloat ? 0.05 : 0.5, p = this.line.geometry.attributes.position;
    for (let i = 0; i < LINE; i++) {
      const u = i / (LINE - 1);
      p.setXYZ(i, lerp(a.x, b.x, u), lerp(a.y, b.y + 0.22, u) - sag * 4 * u * (1 - u) * 0.6, lerp(a.z, b.z, u));
    }
    p.needsUpdate = true;
  }
}
