import * as THREE from 'three';

const PUFFS_PER_UNIT = 4.5;
const SECONDS = 9;
const FLOW = 1.1; // units a second, drifting from the source to the pug's nose

/** A ribbon of coloured scent drifting through the yard. */
export class Trails extends THREE.Group {
  #live = [];
  #shape = new THREE.IcosahedronGeometry(1, 0);
  #m = new THREE.Object3D();

  /** path: points from the source to the pug */
  show(id, path, color, seconds = SECONDS) {
    const points = path.map((p) => new THREE.Vector3(p.x, 0, p.z));
    if (points.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.3);
    const length = curve.getLength();
    const puffs = Math.max(6, Math.round(length * PUFFS_PER_UNIT));
    const mesh = new THREE.InstancedMesh(
      this.#shape,
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      puffs,
    );
    mesh.frustumCulled = false;
    this.add(mesh);
    this.#live.push({ id, mesh, curve, length, puffs, age: 0, seconds, shift: Math.random() * 9 });
  }

  /** Let a trail fade away early. */
  fade(id) {
    for (const t of this.#live) if (t.id === id) t.age = Math.max(t.age, t.seconds - 0.6);
  }

  clear() {
    for (const t of this.#live) t.age = t.seconds;
  }

  update(dt) {
    const m = this.#m;
    for (const t of this.#live) {
      t.age += dt;
      const strength = Math.min(1, t.age / 0.8, Math.max(0, (t.seconds - t.age) / 1.2));
      for (let i = 0; i < t.puffs; i++) {
        const u = (i / t.puffs + (t.age * FLOW) / t.length) % 1;
        // It reaches out from the source first, then keeps flowing
        const arrived = Math.min(1, Math.max(0, (t.age / 1.4 - u) * 5));
        const along = u * t.length;
        t.curve.getPointAt(u, m.position);
        m.position.y = 0.42 + 0.17 * Math.sin(along * 2.1 - t.age * 2 + t.shift) + 0.10 * Math.sin(i * 5.3);
        m.position.x += 0.10 * Math.sin(along * 3.1 + t.age * 1.3 + t.shift) + 0.09 * Math.sin(i * 3.7);
        m.position.z += 0.10 * Math.cos(along * 2.7 + t.age * 1.1 + t.shift) + 0.09 * Math.cos(i * 4.9);
        m.rotation.set(along, t.age, 0);
        const ends = Math.min(1, u * 9, (1 - u) * 9);
        m.scale.setScalar(0.001 + (0.04 + 0.065 * (0.5 + 0.5 * Math.sin(i * 2.4))) * ends * arrived * strength);
        m.updateMatrix();
        t.mesh.setMatrixAt(i, m.matrix);
      }
      t.mesh.instanceMatrix.needsUpdate = true;
    }
    this.#live = this.#live.filter((t) => {
      if (t.age < t.seconds) return true;
      this.remove(t.mesh);
      t.mesh.material.dispose();
      t.mesh.dispose();
      return false;
    });
  }
}
