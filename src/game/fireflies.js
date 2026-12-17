import * as THREE from 'three';

const { damp } = THREE.MathUtils;
const SWARM = 9; // how many live in one place
const SPECK = 0.034;
const HALO = 0.27;
// The game always looks from the same side, so the halos can face it for good
const FACING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(20, 16.4, 20), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.75)');
  g.addColorStop(0.35, 'rgba(255,255,255,.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Specks of light with minds of their own. Each swarm has a home, where only a few
 * show, until it's freed: then it goes wherever `lead` says.
 */
export class Fireflies extends THREE.Group {
  #m = new THREE.Object3D();
  #c = new THREE.Color();
  time = 0;

  /** homes: { name: { x, y, z, r } }. wild: [x, y, z] for the ones nobody catches. */
  constructor(homes, wild) {
    super();
    this.homes = homes;
    this.bugs = [];
    const add = (swarm, i, home) => this.bugs.push({ swarm, i, home, at: new THREE.Vector3(home.x, home.y, home.z), seed: this.bugs.length * 2.399, glow: 0 });
    for (const [name, home] of Object.entries(homes)) for (let i = 0; i < SWARM; i++) add(name, i, home);
    wild.forEach(([x, y, z], i) => add(null, i, { x, y, z, r: 0.9 }));
    this.free = new Set();
    this.lead = () => null;

    const count = this.bugs.length;
    this.specks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#fff6a8', toneMapped: false }), count);
    this.halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), count);
    for (const mesh of [this.specks, this.halos]) {
      mesh.frustumCulled = false;
      this.add(mesh);
    }
    this.halos.renderOrder = 2;
    this.update(0);
  }

  /** Let a swarm out. False if it already was. */
  release(name) {
    if (this.free.has(name)) return false;
    this.free.add(name);
    return true;
  }

  /** Straight to where they'd be by now. */
  settle() {
    for (const b of this.bugs) b.at.copy(this.#goal(b));
  }

  #goal(b) {
    const { seed, home, i } = b, t = this.time;
    const led = b.swarm && this.free.has(b.swarm) ? this.lead(b) : null;
    const [a, u, w] = [0.9 + 0.35 * Math.sin(seed), 0.7 + 0.3 * Math.sin(seed * 2.1), 0.8 + 0.3 * Math.sin(seed * 3.7)];
    const { x, y, z, r } = led ?? home;
    return (b.goal ??= new THREE.Vector3()).set(
      x + r * Math.sin(t * a + seed) * (0.6 + 0.4 * Math.sin(seed + i)),
      y + r * 0.45 * Math.sin(t * u * 1.3 + seed * 1.7),
      z + r * Math.cos(t * w + seed * 1.3) * (0.6 + 0.4 * Math.cos(seed + i)),
    );
  }

  update(dt) {
    this.time += dt;
    const m = this.#m, t = this.time;
    this.bugs.forEach((b, k) => {
      const goal = this.#goal(b), loose = b.swarm && this.free.has(b.swarm);
      const rate = loose ? 2.1 + 1.1 * Math.sin(b.seed * 5) : 3;
      b.at.lerp(goal, 1 - Math.exp(-rate * dt));
      // Shy ones: only a few, and only now and then
      const pulse = 0.5 + 0.5 * Math.sin(t * (1.5 + Math.sin(b.seed)) + b.seed * 3);
      const want = loose ? 0.72 + 0.28 * pulse : !b.swarm ? 0.75 * pulse ** 2 : b.i < 5 ? 0.15 + 0.85 * pulse : 0;
      b.glow = damp(b.glow, want, 5, dt);
      m.position.copy(b.at);
      m.quaternion.copy(FACING);
      m.scale.setScalar(SPECK * (0.35 + 0.75 * b.glow) * (b.glow > 0.02 ? 1 : 0));
      m.updateMatrix();
      this.specks.setMatrixAt(k, m.matrix);
      m.scale.setScalar(HALO * (0.5 + 0.6 * b.glow));
      m.updateMatrix();
      this.halos.setMatrixAt(k, m.matrix);
      this.halos.setColorAt(k, this.#c.set('#ffd84a').multiplyScalar(b.glow));
    });
    this.specks.instanceMatrix.needsUpdate = this.halos.instanceMatrix.needsUpdate = this.halos.instanceColor.needsUpdate = true;
  }
}
