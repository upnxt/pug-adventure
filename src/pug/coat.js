import * as THREE from 'three';
import { smooth } from './motions.js';

// The real pug's colouring as flat, simple shapes: cream coat, black ears, a
// soft dark mask with a thumbprint above it, and a pale greying chin.
// Each triangle gets one colour, which keeps the low-poly look crisp.
const hex = (c) => new THREE.Color(c);
const CREAM = hex('#ecd6b4');
const PALE = hex('#f7ecd9');
const SADDLE = hex('#d9bf9b');
const MASK = hex('#5f4f50');
const THUMB = hex('#ad927b');
const CHIN = hex('#a3938f');
const EAR = hex('#40363a');

const { abs } = Math;
const tint = new THREE.Color();

// Each takes a triangle's middle (x forward, y up, z sideways) and its normal
export const coat = {
  body(x, y, z, n) {
    const belly = smooth(0.1, 0.8, -n.y) * smooth(0.15, 0.3, y);
    const chest = smooth(0.2, 0.9, n.x) * smooth(0.22, 0.38, x) * smooth(0.3, 0.42, y);
    const saddle = smooth(0.14, 0.03, abs(z)) * smooth(0.7, 0.95, n.y) * smooth(0.3, 0.1, x);
    return tint.copy(CREAM).lerp(SADDLE, saddle).lerp(PALE, Math.max(belly, chest));
  },
  skull: () => CREAM,
  patches: () => MASK,
  thumb: () => THUMB,
  muzzle: () => MASK,
  roll: () => MASK,
  jaw: () => MASK,
  chin: () => CHIN,
  ear_L: () => EAR,
  ear_R: () => EAR,
  tail: () => CREAM,
};

const MUD = hex('#7a5540');
const WET_MUD = hex('#644431');

/** Spatter a painted mesh with mud, or wash it off again. */
export function soil(mesh, muddy) {
  const { geometry } = mesh;
  const { position, color } = geometry.attributes;
  geometry.userData.clean ??= color.array.slice();
  const { clean } = geometry.userData;
  color.array.set(clean);
  if (muddy) {
    for (let i = 0; i < position.count; i += 3) {
      const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
      const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
      const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
      // Big soft splotches with ragged edges
      const splotch = Math.sin(x * 9.5 + 1) * Math.sin(y * 8 + 2.2) * Math.sin(z * 10 + 0.7) + 0.5 * Math.sin(x * 5 - z * 7 + 2) + 0.16 * Math.sin(x * 31) * Math.sin(z * 37);
      if (splotch < -0.02) continue;
      const c = splotch > 0.34 ? WET_MUD : MUD;
      for (let k = 0; k < 3; k++) c.toArray(color.array, (i + k) * 3);
    }
  }
  color.needsUpdate = true;
}

/** Splits a mesh into flat facets and gives each its colour. */
export function paint(mesh, colourAt) {
  const geometry = mesh.geometry.toNonIndexed();
  const { position } = geometry.attributes;
  const off = mesh.isSkinnedMesh ? new THREE.Vector3() : mesh.position;
  const out = new Float32Array(position.count * 3);
  const [a, b, c, mid, n] = Array.from({ length: 5 }, () => new THREE.Vector3());
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    mid.copy(a).add(b).add(c).divideScalar(3).add(off);
    n.copy(b).sub(a).cross(c.sub(a)).normalize();
    const colour = colourAt(mid.x, mid.y, mid.z, n);
    for (let k = 0; k < 3; k++) colour.toArray(out, (i + k) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(out, 3));
  mesh.geometry = geometry;
  mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
}
