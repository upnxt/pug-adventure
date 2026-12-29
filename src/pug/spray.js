import * as THREE from 'three';

const matrix = new THREE.Matrix4();
const still = new THREE.Quaternion();
const scale = new THREE.Vector3();
const white = new THREE.Color('#ffffff');
const shade = new THREE.Color();
const turn = new THREE.Quaternion();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

/**
 * A pool of little blobs: sneezes, flying dirt, petals, water. Or, with `paper`, little
 * scraps of paper that tumble and flutter down and lie flat where they land: confetti.
 */
export class Particles extends THREE.InstancedMesh {
  constructor(count, { color, size = 0.02, opacity = 1, gravity = 2.2, drag = 4, floor = 0.01, sticky = false, paper = false }) {
    super(
      paper ? new THREE.PlaneGeometry(1.5, 0.85) : new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: !paper, transparent: opacity < 1, opacity, side: paper ? THREE.DoubleSide : THREE.FrontSide }),
      count,
    );
    Object.assign(this, { size, gravity, drag, floor, sticky, paper, next: 0, frustumCulled: false });
    this.bits = Array.from({ length: count }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 1, size: 0, q: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, sway: 0 }));
    for (let i = 0; i < count; i++) this.setColorAt(i, white);
    this.update(0);
  }

  /** Throw `n` blobs from a point. `wild` is how much they scatter. `steady` ones all go at the speed asked for. */
  emit(n, from, velocity, { wild = 1, life = 0.6, color = null, steady = false } = {}) {
    for (let i = 0; i < n; i++) {
      const which = this.next++ % this.bits.length;
      const b = this.bits[which];
      this.setColorAt(which, color ? shade.set(color) : white);
      b.at.copy(from);
      b.v.copy(velocity).multiplyScalar(steady ? 1 : 0.55 + Math.random() * 0.9);
      b.v.x += (Math.random() - 0.5) * wild;
      b.v.y += (Math.random() - 0.4) * wild;
      b.v.z += (Math.random() - 0.5) * wild;
      b.age = 0;
      b.life = life * (0.6 + Math.random() * 0.8);
      b.size = this.size * (0.5 + Math.random());
      if (this.paper) { // every scrap tumbles its own way
        b.q.setFromEuler(new THREE.Euler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3));
        b.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        b.spin = 6 + Math.random() * 9;
        b.sway = Math.random() * 6.3;
        b.landed = false;
      }
    }
    this.instanceColor.needsUpdate = true;
    this.resting = false;
    this.visible = true;
  }

  update(dt) {
    if (this.resting) return;
    let flying = false;
    const slow = Math.exp(-this.drag * dt);
    this.bits.forEach((b, i) => {
      b.age += dt;
      flying ||= b.age < b.life;
      b.v.multiplyScalar(slow);
      b.v.y -= this.gravity * dt;
      b.at.addScaledVector(b.v, dt);
      if (this.sticky && b.at.y < this.floor) b.v.multiplyScalar(Math.exp(-9 * dt)); // doesn't skid far
      if (this.paper) this.#flutter(b, dt);
      b.at.y = Math.max(this.floor, b.at.y);
      scale.setScalar(b.age < b.life ? b.size * (1 - (b.age / b.life) ** 2) : 0);
      this.setMatrixAt(i, matrix.compose(b.at, this.paper ? b.q : still, scale));
    });
    this.instanceMatrix.needsUpdate = true;
    this.resting = !flying;
    this.visible = flying;
  }

  /** Paper floats: it sways from side to side on the way down, spinning, and settles flat. */
  #flutter(b, dt) {
    if (b.landed) return;
    if (b.at.y <= this.floor + 0.005 && b.v.y <= 0) {
      b.landed = true;
      b.v.set(0, 0, 0);
      b.q.copy(FLAT).premultiply(turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.sway));
      return;
    }
    b.v.x += Math.sin(b.age * 6 + b.sway) * 2.2 * dt;
    b.v.z += Math.cos(b.age * 5 + b.sway) * 2.2 * dt;
    b.v.y = Math.max(b.v.y, -0.9); // no faster than paper falls
    b.q.premultiply(turn.setFromAxisAngle(b.axis, b.spin * dt));
  }
}

export const sneezeMist = () => new Particles(90, { color: '#f2fbff', size: 0.016, opacity: 0.8 });

export function sprayFrom(pug, mist) {
  const facing = pug.head.getWorldQuaternion(new THREE.Quaternion());
  const ahead = new THREE.Vector3(1, 0.25, 0).normalize().multiplyScalar(2.9).applyQuaternion(facing);
  mist.emit(42, pug.head.localToWorld(new THREE.Vector3(0.44, 0.03, 0)), ahead, { wild: 1.3, life: 0.55 });
}
