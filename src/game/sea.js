import * as THREE from 'three';
import { matte } from './place.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const WATER = -0.14; // the height of the sea
export const FLOAT = WATER - 0.43; // how low a pug sits in it: back just showing, chin up
const DEEP = -1.25;
const EDGE = { minX: -12, maxX: 12, minZ: -10.5, maxZ: 5.2 };
const RINGS = 14;

/** Where the beach gives way to the sea, for each z. */
const shore = (z) => -3.5 + 0.55 * Math.sin(z * 0.8 + 0.6) + 0.25 * Math.sin(z * 1.9);

/** The sand, under the water and out of it. */
export const sandAt = (x, z) => DEEP * smoothstep(x - shore(z), -1.2, 3.2);

/** How much of a pug there is in the water: 0 on the beach, 1 when it has to swim. */
export const depthAt = (x, z) => smoothstep(WATER - sandAt(x, z), 0.26, 0.42);

/** Little waves, gone by the time they reach the sand. */
export function waveAt(x, z, t) {
  const calm = smoothstep(x - shore(z), 0, 2.5);
  return calm * (0.034 * Math.sin(x * 1.1 + t * 1.3) + 0.03 * Math.sin(z * 1.5 - t * 1.1 + x * 0.4) + 0.018 * Math.sin((x + z) * 2.3 + t * 2));
}

/** The beach and the sea, right out to where the world stops. */
export class Sea extends THREE.Group {
  time = 0;

  constructor() {
    super();
    this.#sand();
    this.#water();
    this.#sides();
    this.foam = [0, 1].map((i) => this.#ribbon(i));
    this.rings = Array.from({ length: RINGS }, () => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 22).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      ring.userData.left = 0;
      this.add(ring);
      return ring;
    });
    this.nextRing = 0;
  }

  #sand() {
    const w = EDGE.maxX - EDGE.minX, d = EDGE.maxZ - EDGE.minZ;
    const g = new THREE.PlaneGeometry(w, d, 84, 54).rotateX(-Math.PI / 2).translate((EDGE.maxX + EDGE.minX) / 2, 0, (EDGE.maxZ + EDGE.minZ) / 2);
    const { position } = g.attributes, colors = [], c = new THREE.Color();
    const [dry, wet, under] = ['#f0d9ac', '#d6b684', '#a9a586'].map((h) => new THREE.Color(h));
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), y = sandAt(x, z);
      position.setY(i, y);
      c.copy(dry).lerp(wet, smoothstep(-y, 0.0, 0.12)).lerp(under, smoothstep(-y, 0.2, 0.9)).toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const sand = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    sand.receiveShadow = true;
    this.add(sand);
  }

  #water() {
    const minX = -6.5, w = EDGE.maxX - minX, d = EDGE.maxZ - EDGE.minZ;
    const g = new THREE.PlaneGeometry(w, d, 58, 48).rotateX(-Math.PI / 2).translate((EDGE.maxX + minX) / 2, WATER, (EDGE.maxZ + EDGE.minZ) / 2);
    const { position } = g.attributes, colors = [], c = new THREE.Color();
    const [shallow, deep] = ['#8fd8d2', '#3f93ad'].map((h) => new THREE.Color(h));
    for (let i = 0; i < position.count; i++) {
      const down = smoothstep(WATER - sandAt(position.getX(i), position.getZ(i)), 0, 0.95);
      c.copy(shallow).lerp(deep, down);
      colors.push(c.r, c.g, c.b, lerp(0.42, 0.9, down));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    this.surface = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.22, flatShading: true, envMapIntensity: 0.9, depthWrite: false }));
    this.surface.receiveShadow = true;
    this.surface.renderOrder = 1;
    this.add(this.surface);
  }

  // The cut edges nearest us: earth below, sea above
  #sides() {
    const bottom = DEEP - 0.35;
    const wall = (points, low, high, color) => {
      const verts = [], push = (p, y) => verts.push(p[0], y, p[1]);
      for (let i = 0; i + 1 < points.length; i++) {
        const [a, b] = [points[i], points[i + 1]];
        push(a, low(a)); push(b, low(b)); push(a, high(a));
        push(b, low(b)); push(b, high(b)); push(a, high(a));
      }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.computeVertexNormals();
      const m = matte(color);
      m.side = THREE.DoubleSide;
      this.add(new THREE.Mesh(g, m));
    };
    const line = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
    const front = line(84, (u) => [lerp(EDGE.minX, EDGE.maxX, u), EDGE.maxZ]), right = line(40, (u) => [EDGE.maxX, lerp(EDGE.maxZ, EDGE.minZ, u)]);
    for (const edge of [front, right]) {
      wall(edge, () => bottom, ([x, z]) => sandAt(x, z), '#c79e6b');
      wall(edge, ([x, z]) => Math.min(WATER, sandAt(x, z)), () => WATER, '#4d9db4');
    }
  }

  #ribbon(i) {
    const n = 64, g = new THREE.BufferGeometry(), index = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 6), 3));
    for (let k = 0; k < n; k++) index.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: i ? 0.45 : 0.85, side: THREE.DoubleSide, depthWrite: false }));
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.add(m);
    return { m, n, i };
  }

  /** A ring spreading out on the water. */
  ripple(x, z, size = 0.8, seconds = 1.3) {
    const ring = this.rings[this.nextRing++ % RINGS];
    Object.assign(ring.userData, { left: seconds, seconds, size });
    ring.position.set(x, 0, z);
  }

  /** Where the surface is right now. */
  heightAt(x, z) {
    return WATER + waveAt(x, z, this.time);
  }

  update(dt) {
    const t = (this.time += dt);
    const { position } = this.surface.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const inside = Math.min(1, EDGE.maxX - x, EDGE.maxZ - z); // flat where it meets the cut edges
      position.setY(i, WATER + waveAt(x, z, t) * inside);
    }
    position.needsUpdate = true;

    for (const { m, n, i } of this.foam) {
      const p = m.geometry.attributes.position;
      for (let k = 0; k <= n; k++) {
        const z = lerp(EDGE.minZ, EDGE.maxZ, k / n);
        const wash = 0.2 * Math.sin(t * 0.85 + z * 0.35 + i * 1.4) + 0.07 * Math.sin(z * 2.7 + t * 0.6 + i * 2);
        const x = shore(z) - 0.3 + wash + i * 0.75, wide = (0.1 + 0.05 * Math.sin(z * 3.7 + i)) * (i ? 0.7 : 1);
        for (const [j, at] of [[0, x - wide], [1, x + wide]]) p.setXYZ(k * 2 + j, at, Math.max(sandAt(at, z), WATER) + 0.035, z);
      }
      p.needsUpdate = true;
    }

    for (const ring of this.rings) {
      const r = ring.userData;
      r.left = Math.max(0, r.left - dt);
      ring.visible = r.left > 0;
      if (!ring.visible) continue;
      const u = 1 - r.left / r.seconds;
      ring.scale.setScalar(r.size * (0.25 + 0.75 * u));
      ring.position.y = this.heightAt(ring.position.x, ring.position.z) + 0.03;
      ring.material.opacity = 0.5 * clamp(1 - u, 0, 1);
    }
  }
}
