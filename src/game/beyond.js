import * as THREE from 'three';
import { matte, repaint, seeded } from './place.js';

const FAR = 55;
const FRONTS = [['#f2b8a8', '#e2a192', '#6d7f8c', '#6fa287'], ['#9ec5db', '#87b1c9', '#8f6160', '#edb852'], ['#f3dfa6', '#e2cb8c', '#7a6a78', '#5c8cbd'], ['#b9d6ad', '#a2c295', '#8a6a5a', '#d9675c']];

/**
 * What's past the edges of a place. From above you never see it, but through the
 * pug's eyes the world has to carry on: the ground, the neighbours, hills, clouds.
 */
export class Beyond extends THREE.Group {
  constructor(place, kit) {
    super();
    const random = seeded(place.outside.seed);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const { top, ground, things, road = false } = place.outside;
    const sky = new THREE.Color(place.sky), pale = sky.clone().lerp(new THREE.Color('#ffffff'), 0.45);

    // Sky, paler towards the ground
    const dome = new THREE.SphereGeometry(95, 24, 16), { position } = dome.attributes;
    const high = new THREE.Color(top), c = new THREE.Color(), colors = [];
    for (let i = 0; i < position.count; i++) {
      const up = THREE.MathUtils.clamp(position.getY(i) / 95, 0, 1);
      c.copy(pale).lerp(sky, Math.min(1, up * 5)).lerp(high, THREE.MathUtils.smoothstep(up, 0.12, 0.8)).toArray(colors, i * 3);
    }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false })));

    // The ground, with a hole where the place itself is
    const slabs = place.children.filter((o) => o.userData.slab).map((o) => o.userData.slab);
    const edge = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const { x, z, w, d } of slabs) {
      edge.minX = Math.min(edge.minX, x - w / 2);
      edge.maxX = Math.max(edge.maxX, x + w / 2);
      edge.minZ = Math.min(edge.minZ, z - d / 2);
      edge.maxZ = Math.max(edge.maxZ, z + d / 2);
    }
    const flat = (w, d, x, z, color, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), matte(color));
      m.position.set(x, y, z);
      this.add(m);
    };
    const wide = edge.maxX - edge.minX, midX = (edge.maxX + edge.minX) / 2, midZ = (edge.maxZ + edge.minZ) / 2, deep = edge.maxZ - edge.minZ;
    // Front and back, level with whatever's there
    const level = (s) => Math.min(...slabs.filter((b) => Math.abs(b.z + (s * b.d) / 2 - (s > 0 ? edge.maxZ : edge.minZ)) < 0.1).map((b) => b.y)) - 0.004;
    for (const s of [-1, 1]) {
      flat(2 * FAR + wide, FAR, midX, midZ + s * (deep + FAR) / 2, ground, level(s));
      flat(FAR, deep, midX + s * (wide + FAR) / 2, midZ, ground, -0.15);
    }
    // Roads and paths that reach the edge keep going
    for (const { x, z, w, d, y, color } of slabs) {
      for (const s of [-1, 1]) if (Math.abs(x + (s * w) / 2 - (s > 0 ? edge.maxX : edge.minX)) < 0.1) flat(FAR, d, x + s * (w + FAR) / 2, z, color, y);
    }

    // Neighbours, looking this way
    const spots = [];
    for (let tries = 0; things.length && spots.length < 46 && tries < 900; tries++) {
      const x = midX + (random() - 0.5) * (wide + 44), z = midZ + (random() - 0.5) * (deep + 44);
      const outX = Math.max(edge.minX - x, x - edge.maxX), outZ = Math.max(edge.minZ - z, z - edge.maxZ);
      const name = pick(things), room = { home: 4.4, bush: 1.2 }[name] ?? 2;
      if (Math.max(outX, outZ) < room || (road && outZ < room)) continue;
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < p.room + room)) continue;
      spots.push({ x, z, room });
      const copy = kit.getObjectByName(name).clone();
      copy.position.set(x, outZ > 0 ? level(z > midZ ? 1 : -1) : -0.15, z);
      if (name === 'home') {
        const [siding, board, roof, door] = pick(FRONTS);
        repaint(copy, { siding, board, roof, door });
        // Square to the street, like houses are
        copy.rotation.y = outZ > outX ? (z > midZ ? Math.PI / 2 : -Math.PI / 2) : x > midX ? Math.PI : 0;
      } else {
        copy.rotation.y = random() * 6;
        copy.scale.setScalar(0.8 + random() * 0.6);
      }
      this.add(copy);
    }

    const ball = new THREE.IcosahedronGeometry(1, 2), lump = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + random() * 0.2, r = 54 + random() * 12;
      const hill = new THREE.Mesh(ball, matte(new THREE.Color(ground).lerp(sky, 0.35 + random() * 0.25)));
      hill.material.flatShading = true;
      hill.position.set(midX + Math.cos(a) * r, -1.5, midZ + Math.sin(a) * r);
      hill.scale.set(11 + random() * 7, 5 + random() * 5, 11 + random() * 7);
      this.add(hill);
    }
    const fluffy = new THREE.MeshBasicMaterial({ color: sky.clone().lerp(new THREE.Color('#ffffff'), 0.72), toneMapped: false });
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 + random() * 0.35, r = 52 + random() * 18, cloud = new THREE.Group();
      for (const [x, y, s] of [[-3.2, 0, 1.7], [-1, 0.7, 2.5], [1.6, 0.4, 2.2], [3.6, -0.1, 1.5]]) {
        const puff = new THREE.Mesh(lump, fluffy);
        puff.position.set(x, y, random());
        puff.scale.set(s * 1.15, s * 0.72, s);
        cloud.add(puff);
      }
      cloud.position.set(midX + Math.cos(a) * r, 20 + random() * 20, midZ + Math.sin(a) * r);
      cloud.rotation.y = Math.PI / 2 - a;
      cloud.scale.setScalar(0.9 + random() * 0.9);
      this.add(cloud);
    }
  }
}
