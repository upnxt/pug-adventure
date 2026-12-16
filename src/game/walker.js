import { MathUtils } from 'three';

const TOP_SPEED = 2.5;
const BACKWARDS = 0.9;
const TURN = 2.5; // radians a second, steered by keys

/** Walks the pug along paths. Every walk is a promise: true if it got there, false if interrupted. */
export class Walker {
  constructor(pug) {
    Object.assign(this, { pug, place: null, boost: 1, path: [], look: null, finish: null, driven: false, turning: 0 });
  }

  get walking() {
    return this.driven || this.path.length > 0;
  }

  stop() {
    this.path = [];
    this.look = null;
    const finish = this.finish;
    this.finish = null;
    finish?.(false);
  }

  /** `direct` skips the pathfinding, for squeezing through places no path goes. */
  goTo(to, { direct = false } = {}) {
    this.stop();
    const path = direct ? [to] : this.place.paths.find(this.pug.position, to);
    if (!path) return Promise.resolve(false);
    this.path = path;
    return new Promise((finish) => { this.finish = finish; });
  }

  /**
   * Steered by hand, call every frame: `ahead` is 1, 0 or -1 for backwards, `turn`
   * is 1 for left or -1 for right. Both 0 to let go.
   */
  drive(ahead, turn, dt) {
    const { pug, place } = this;
    this.driven = Boolean(ahead || turn);
    this.turning = MathUtils.damp(this.turning, turn, 12, dt);
    if (!this.driven || pug.busy) return;
    pug.rotation.y += this.turning * TURN * dt;
    pug.wantSpeed = ahead > 0 ? TOP_SPEED * this.boost : ahead < 0 ? BACKWARDS : 0.3;
    if (!ahead) return; // little steps on the spot
    const step = pug.speed * dt * ahead, { x, z } = pug.position;
    const dx = Math.cos(pug.rotation.y) * step, dz = -Math.sin(pug.rotation.y) * step;
    // Slides along things instead of sticking to them. If it's in a squeeze, any way out will do
    const stuck = !place.paths.free(x, z);
    const way = [[dx, dz], [dx, 0], [0, dz]].find(([a, b]) => stuck || place.paths.free(x + a, z + b));
    if (!way) return;
    const { minX, maxX, minZ, maxZ } = place.bounds;
    pug.position.x = MathUtils.clamp(x + way[0], Math.min(x, minX), Math.max(x, maxX));
    pug.position.z = MathUtils.clamp(z + way[1], Math.min(z, minZ), Math.max(z, maxZ));
  }

  /** Turn on the spot to look at something. */
  face(point) {
    this.stop();
    this.look = point;
    return new Promise((finish) => { this.finish = finish; });
  }

  #turnTowards(x, z, dt) {
    const { pug } = this;
    const want = Math.atan2(-(z - pug.position.z), x - pug.position.x);
    const off = MathUtils.euclideanModulo(want - pug.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    if (!pug.busy) pug.rotation.y += off * (1 - Math.exp(-9 * dt));
    return off;
  }

  #arrive() {
    this.path = [];
    this.look = null;
    const finish = this.finish;
    this.finish = null;
    finish?.(true);
  }

  update(dt) {
    const { pug } = this;
    pug.wantSpeed = 0;
    if (this.look) {
      const off = this.#turnTowards(this.look.x, this.look.z, dt);
      if (Math.abs(off) > 0.12) pug.wantSpeed = 0.3; // little steps while turning
      else if (!pug.busy) this.#arrive();
      return;
    }
    if (!this.path.length) return;

    const distance = (p) => Math.hypot(p.x - pug.position.x, p.z - pug.position.z);
    while (this.path.length > 1 && distance(this.path[0]) < 0.16) this.path.shift();
    const next = this.path[0];
    let left = distance(next);
    for (let i = 1; i < this.path.length; i++) left += Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].z - this.path[i - 1].z);

    const off = this.#turnTowards(next.x, next.z, dt);
    if (this.path.length === 1 && (left < 0.06 || (left < 0.3 && Math.cos(off) < 0))) {
      this.#arrive();
      return;
    }
    pug.wantSpeed = Math.min(TOP_SPEED * this.boost, 0.45 + left * 1.8 * this.boost) * Math.max(0.1, Math.cos(off));
    const step = Math.min(left, pug.speed * dt);
    pug.position.x += Math.cos(pug.rotation.y) * step;
    pug.position.z -= Math.sin(pug.rotation.y) * step;
  }
}
