import * as THREE from 'three';

const TRAIL = 0.62; // seconds each duckling is behind the one in front

/** A duck and her ducklings, going round and round their pond in a line. */
export class Ducks extends THREE.Group {
  constructor(mother, ducklings, pond) {
    super();
    Object.assign(this, { mother, ducklings, pond });
    this.add(mother, ...ducklings);
    this.time = 0;
    this.around = 0;
    this.trail = [];
    this.goal = null; // { points: [[x, z] for each duck], look: {x, z}, done }
    this.ripples = Array.from({ length: 6 }, () => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 20).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#e8f8fb', transparent: true, opacity: 0 }),
      );
      ring.userData.age = 9;
      this.add(ring);
      return ring;
    });
    this.nextRipple = 0;
  }

  get all() {
    return [this.mother, ...this.ducklings];
  }

  /** Everyone swim to a spot each, and look at something. Resolves when they're there. */
  gather(points, look) {
    return new Promise((done) => { this.goal = { points, look, done }; });
  }

  /** Back to going round and round. */
  carryOn() {
    this.goal = null;
    const { x, z, rx, rz } = this.pond;
    const p = this.mother.position;
    this.around = Math.atan2((p.z - z) / rz, (p.x - x) / rx);
    this.trail = [];
  }

  #steer(duck, x, z, dt, speed) {
    const dx = x - duck.position.x, dz = z - duck.position.z, left = Math.hypot(dx, dz);
    if (left > 0.02) {
      const step = Math.min(left, speed * dt);
      duck.position.x += (dx / left) * step;
      duck.position.z += (dz / left) * step;
      this.#face(duck, dx, dz, dt);
    }
    return left;
  }

  #face(duck, dx, dz, dt) {
    const off = THREE.MathUtils.euclideanModulo(Math.atan2(-dz, dx) - duck.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    duck.rotation.y += off * (1 - Math.exp(-6 * dt));
  }

  update(dt) {
    this.time += dt;
    const { goal, pond, mother, time: t } = this;
    if (goal) {
      let there = 0;
      this.all.forEach((duck, i) => {
        const [x, z] = goal.points[i];
        if (this.#steer(duck, x, z, dt, 1.5) < 0.05) {
          there++;
          this.#face(duck, goal.look.x - duck.position.x, goal.look.z - duck.position.z, dt);
        }
      });
      if (there === goal.points.length && goal.done) {
        goal.done();
        goal.done = null;
      }
    } else {
      this.around += dt * 0.3;
      this.#steer(mother, pond.x + Math.cos(this.around) * pond.rx * 0.66, pond.z + Math.sin(this.around) * pond.rz * 0.62, dt, 1.1);
      this.trail.push({ t, x: mother.position.x, z: mother.position.z });
      while (this.trail.length > 2 && this.trail[0].t < t - TRAIL * 5) this.trail.shift();
      this.ducklings.forEach((duck, i) => {
        const was = this.trail.find((p) => p.t >= t - TRAIL * (i + 1)) ?? this.trail[0];
        if (Math.hypot(was.x - mother.position.x, was.z - mother.position.z) > 0.42 + 0.26 * i) this.#steer(duck, was.x, was.z, dt, 1.2);
      });
    }
    this.all.forEach((duck, i) => {
      duck.position.y = -0.015 + 0.015 * Math.sin(t * 2.6 + i * 1.7);
      duck.rotation.z = 0.04 * Math.sin(t * 2.6 + i * 1.7 + 1);
    });

    this.nextRipple -= dt;
    if (this.nextRipple <= 0) {
      this.nextRipple = 0.55;
      const ring = this.ripples.reduce((a, b) => (a.userData.age > b.userData.age ? a : b));
      ring.userData.age = 0;
      ring.position.set(mother.position.x, 0.022, mother.position.z);
    }
    for (const ring of this.ripples) {
      const age = (ring.userData.age += dt) / 2.4;
      ring.scale.setScalar(0.25 + 0.55 * age);
      ring.material.opacity = Math.max(0, 0.55 * (1 - age));
    }
  }
}
