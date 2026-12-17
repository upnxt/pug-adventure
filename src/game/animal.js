import * as THREE from 'three';

const { damp, euclideanModulo } = THREE.MathUtils;

/**
 * An animal made of parts. Its moods (`want`) are numbers from 0 to 1 that blend
 * smoothly (`now`), so it can go from one to another without a jump.
 */
export class Animal extends THREE.Group {
  /** head: names of the parts that move with the head. The first one sets where it turns. */
  constructor(model, head, moods) {
    super();
    this.body = new THREE.Group();
    this.add(this.body);
    this.parts = {};
    for (const part of [...model.children]) {
      this.parts[part.name] = part;
      this.body.add(part);
    }
    this.head = new THREE.Group();
    this.head.position.copy(this.parts[head[0]].position);
    this.body.add(this.head);
    this.body.updateMatrixWorld(true);
    for (const name of head) this.head.attach(this.parts[name]);

    this.time = 0;
    this.step = 0;
    this.want = { ...moods };
    this.now = { ...moods };
    this.job = null;
    this.onSound = () => {};
  }

  /** Stop lying about. */
  getUp() {
    for (const k of ['loaf', 'lie']) if (k in this.want) this.want[k] = 0;
  }

  /** Leap somewhere. */
  jumpTo(to, height = 0.5, seconds = 0.65) {
    this.getUp();
    const from = this.position.clone();
    return this.start((dt, job) => {
      job.t = Math.min(1, (job.t ?? 0) + dt / seconds);
      this.position.lerpVectors(from, to, job.t);
      this.position.y += height * 4 * job.t * (1 - job.t);
      this.turn(to.x - from.x, to.z - from.z, dt);
      return job.t >= 1;
    });
  }

  /** Walk through some points. */
  async walk(points, speed = 1.5) {
    this.getUp();
    this.want.walk = 1;
    for (const p of points) {
      await this.start((dt) => {
        const dx = p.x - this.position.x, dz = p.z - this.position.z, left = Math.hypot(dx, dz);
        this.turn(dx, dz, dt);
        const step = Math.min(left, speed * dt);
        if (left > 0) {
          this.position.x += (dx / left) * step;
          this.position.z += (dz / left) * step;
        }
        return left - step < 0.02;
      });
    }
    this.want.walk = 0;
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

  face(x, z) {
    return this.start((dt) => Math.abs(this.turn(x - this.position.x, z - this.position.z, dt)) < 0.08);
  }

  start(run) {
    return new Promise((done) => { this.job = { run, done }; });
  }

  turn(dx, dz, dt) {
    if (Math.hypot(dx, dz) < 0.01) return 0;
    const off = euclideanModulo(Math.atan2(-dz, dx) - this.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    this.rotation.y += off * (1 - Math.exp(-9 * dt));
    return off;
  }

  /** Keep walks going and moods blending. `quick` gives some moods their own speed. */
  tick(dt, quick = {}) {
    this.time += dt;
    const { job, now, want } = this;
    if (job?.run(dt, job)) {
      if (this.job === job) this.job = null;
      job.done();
    }
    for (const k of Object.keys(now)) now[k] = damp(now[k], want[k], quick[k] ?? 8, dt);
    this.step += dt * 11 * now.walk;
  }
}
