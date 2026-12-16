import * as THREE from 'three';

const { clamp, euclideanModulo } = THREE.MathUtils;

/** Busy, round and easily upset. */
export class Hens {
  constructor(birds, home, { pug, sound, fx }) {
    Object.assign(this, { home, pug, sound, fx });
    this.hens = birds.map((bird, i) => ({ bird, i, turn: i * 2.1, panic: 0, dir: 0 }));
    this.calm = 0;
  }

  /** Everybody panic! */
  scatter(from) {
    if (this.calm > 0) return;
    this.calm = 2.5;
    this.sound.play('flutter');
    for (const h of this.hens) {
      const { x, z } = h.bird.position;
      h.panic = 1.1 + Math.random() * 0.7;
      h.dir = Math.atan2(-(z - from.z), x - from.x) + (Math.random() - 0.5) * 1.1;
      this.fx.fluff.emit(3, new THREE.Vector3(x, 0.5, z), new THREE.Vector3(0, 1.2, 0), { wild: 1.4, life: 1 });
    }
  }

  update(dt, time) {
    this.calm = Math.max(0, this.calm - dt);
    const { pug, home } = this;
    for (const h of this.hens) {
      const { bird, i } = h, p = bird.position;
      if (h.panic <= 0 && Math.hypot(p.x - pug.position.x, p.z - pug.position.z) < 1.05) this.scatter(pug.position);
      h.panic = Math.max(0, h.panic - dt);
      const far = Math.hypot(p.x - home.x, p.z - home.z);
      const flap = h.panic > 0;
      let speed = 0;
      if (flap) speed = 2.6;
      else if (Math.sin(time * 0.5 + i * 2.3) > 0.45) { // a little stroll
        speed = 0.45;
        if (far > 1.6) h.dir = Math.atan2(-(home.z - p.z), home.x - p.x) + Math.sin(i * 3 + time) * 0.5;
      }
      const off = euclideanModulo(h.dir - h.turn + Math.PI, Math.PI * 2) - Math.PI;
      h.turn += off * (1 - Math.exp(-8 * dt));
      p.x = clamp(p.x + Math.cos(h.turn) * speed * dt, home.x - 2.6, home.x + 2.6);
      p.z = clamp(p.z - Math.sin(h.turn) * speed * dt, home.z - 0.7, home.z + 1.5);
      p.y = flap ? 0.3 * Math.abs(Math.sin(time * 11 + i)) : 0;
      bird.rotation.y = h.turn;
      const peck = speed ? 0 : Math.max(0, Math.sin(time * 2.4 + i * 1.9)) ** 5;
      bird.rotation.z = -0.8 * peck + (speed && !flap ? 0.08 * Math.sin(time * 12) : 0);
      for (const [name, side] of [['hen_wing_L', -1], ['hen_wing_R', 1]]) bird.getObjectByName(name).rotation.x = flap ? side * (1 + 0.8 * Math.sin(time * 38 + i)) : 0;
    }
  }
}
