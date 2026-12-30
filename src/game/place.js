import * as THREE from 'three';
import { loadModel } from './models.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPaths } from './paths.js';
import { Puppy, nookDen } from './puppy.js';

const GIRTH = 0.36;
// Scenery there's a lot of, and that never moves once it's been put down
const STILL = new Set(['wall', 'pillar', 'hedge', 'rails', 'fence', 'pine', 'fern', 'glowcap', 'dock', 'dockpost', 'palm', 'bale', 'boulder', 'stone', 'reeds',
  // Never moved, opened or tapped once they're put down, so they can be drawn in one go too
  'store', 'signboard', 'bunting', 'shop', 'house', 'lamp', 'lighthouse', 'stump', 'bench', 'blanket', 'fridge', 'umbrella', 'towel',
  'lilypad', 'counter', 'shelf', 'oak', 'bush', 'tree', 'rock']);
const unseen = new THREE.MeshBasicMaterial({ visible: false });
// Plain greenery and rocks that aren't in the notebook, but a good sniff turns up a biscuit
const NOOKS = new Set(['bush', 'hedge', 'pine', 'oak', 'tree', 'palm', 'fern', 'bale', 'boulder', 'stone', 'rock', 'stump', 'reeds']);
const MOST_NOOKS = 8;
// Shiny and round: these look best smooth-shaded, not faceted
const SMOOTH = new Set(['balloon', 'balloon_shine']);

/** Every model from every place, by name. */
export async function loadKit() {
  const files = await Promise.all(['yard', 'street', 'park', 'shops', 'farm', 'ocean', 'forest', 'home'].map((n) => loadModel(`./models/${n}.glb`)));
  const kit = new THREE.Group();
  for (const { scene } of files) {
    scene.traverse((o) => {
      if (/_bite[1-9]$/.test(o.name)) o.visible = false; // food starts whole
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.material.flatShading = !SMOOTH.has(o.material.name); // the look of the whole game, except shiny round things
      o.material.envMapIntensity = 0.6;
    });
    kit.add(scene);
  }
  // The same hedgehog, but somebody's mother
  const mum = kit.getObjectByName('hedgehog').clone();
  mum.name = 'hogmum';
  mum.add(...kit.getObjectByName('hogflower').clone().children);
  kit.add(mum);
  // The cake, ready to carry in
  const cake = new THREE.Group();
  cake.name = 'partycake';
  for (const [name, y] of [['cakestand', 0], ['cake', 0.16], ['candles', 0.16]]) {
    const part = kit.getObjectByName(name).clone();
    part.position.y = y;
    cake.add(part);
  }
  kit.add(cake);
  // The same plane, but better
  const golden = kit.getObjectByName('plane').clone();
  golden.name = 'goldplane';
  repaint(golden, { plane: '#ffcf33', plane_red: '#ff9f1c', plane_grey: '#fff1b8' });
  golden.traverse((o) => {
    if (!o.isMesh || o.material.name === 'plane_glass') return;
    o.material.roughness = 0.25;
    o.material.emissive.set('#a86a00');
    o.material.emissiveIntensity = 0.45;
  });
  kit.add(golden);
  return kit;
}

/**
 * Somewhere the pug can be. Subclasses lay it out in their constructor, then
 * call ready(). `outside` is what beyond.js puts past the edges. They can also have:
 *   special   what happens at a thing, by id, instead of a plain sniff
 *   update    called every frame
 *   heightAt  where the ground is
 *   arrived   called each time the pug comes here, and `left` when it goes
 *   restore   put everything how the story says it was left, for a game picked up again
 *   ambient   light from all around, if it isn't plain daylight: { sky, ground, strength }
 *   gloom     how dark it is where the pug stands, 0 to 1
 */
export class Place extends THREE.Group {
  things = {};
  tappable = [];
  solids = new Map();
  special = {};

  constructor(kit, game) {
    super();
    Object.assign(this, { kit, game });
  }

  heightAt() {
    return 0;
  }

  /** The top of whatever's there, for things that land or float. */
  surfaceAt(x, z) {
    return this.heightAt(x, z);
  }

  update() {}

  put(name, x, z, turn = 0, scale = 1) {
    const copy = this.kit.getObjectByName(name).clone();
    copy.position.set(x, this.heightAt(x, z), z);
    copy.rotation.y = turn;
    copy.scale.setScalar(scale);
    this.add(copy);
    return copy;
  }

  /** A block of ground: x and z are its middle, y its surface. */
  slab(w, d, x, z, top, side, y = 0) {
    const t = matte(top), s = matte(side);
    // Anything laid on top is a hair smaller, so its sides never sit exactly on the ground's sides and flicker
    const tuck = y > 0 ? 0.006 : 0;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w - tuck, 0.7, d - tuck), [s, s, t, s, s, s]);
    mesh.position.set(x, y - 0.35, z);
    mesh.receiveShadow = true;
    mesh.userData.slab = { w, d, x, z, y, color: top };
    this.add(mesh);
    return mesh;
  }

  /** A flat many-sided patch, for lawns and puddles. */
  patch(x, z, size, color, y = 0.004) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), matte(color));
    m.position.set(x, y, z);
    m.scale.set(size * 1.25, 1, size);
    m.rotation.y = x;
    m.receiveShadow = true;
    this.add(m);
  }

  /**
   * Things to tap: { at: [x, z], model, turn, reach, tap: [radius, height], solid, box }
   * reach is how far from its middle the pug stops, so the nose lands on it.
   * stand is an exact spot instead, when it matters how it looks. via is somewhere
   * to go first when coming from the left, to keep out of trouble.
   */
  addThings(defs) {
    for (const [id, t] of Object.entries(defs)) {
      const [x, z] = t.at;
      const object = t.model === null ? null : this.put(t.model ?? id, x, z, t.turn);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(t.tap[0], 10, 8), unseen);
      hit.position.set(x, t.tap[1], z);
      hit.userData.thing = id;
      this.add(hit);
      this.tappable.push(hit);
      this.things[id] = { id, x, z, reach: t.reach, stand: t.stand, via: t.via, object, hit };
      if (t.solid) this.solids.set(id, { x, z, r: t.solid });
      if (t.box) this.solids.set(id, { x, z, hx: t.box[0], hz: t.box[1] });
    }
  }

  /** Work out where the pug fits. Call again whenever something solid moves. */
  ready() {
    this.paths = createPaths(this.bounds, [...this.solids.values()], GIRTH);
  }

  /** Stick all the still scenery together, a piece for each colour, so there's less to draw. */
  bake() {
    this.#findNooks();
    const things = new Set(Object.values(this.things).map((t) => t.object));
    const groups = new Map();
    this.updateMatrixWorld(true);
    const here = this.matrixWorld.clone().invert();
    for (const object of this.children.filter((o) => STILL.has(o.name) && !things.has(o))) {
      object.traverseVisible((o) => { // a hidden part stays hidden: it's simply left out
        if (!o.isMesh || !o.material.visible) return;
        const { material: m } = o, key = `${m.name} ${m.color.getHexString()}`;
        if (!groups.has(key)) groups.set(key, { material: m, pieces: [] });
        const piece = new THREE.BufferGeometry();
        const from = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
        for (const name of ['position', 'normal']) piece.setAttribute(name, from.attributes[name].clone());
        groups.get(key).pieces.push(piece.applyMatrix4(here.clone().multiply(o.matrixWorld)));
      });
      this.remove(object);
    }
    for (const { material, pieces } of groups.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.add(mesh);
    }
  }

  moveThing(id, x, z, height) {
    const t = this.things[id];
    Object.assign(t, { x, z });
    t.hit.position.set(x, height ?? t.hit.position.y, z);
  }

  /** Bushes and such that can be sniffed for a biscuit, spread about, not too many. */
  #findNooks() {
    const taken = new Set(Object.values(this.things).map((t) => t.object));
    const box = new THREE.Box3(), size = new THREE.Vector3();
    this.nooks = {};
    const spots = [], kinds = {};
    for (const object of this.children) {
      if (!NOOKS.has(object.name) || taken.has(object) || spots.length >= MOST_NOOKS) continue;
      if ((kinds[object.name] ?? 0) >= 3) continue; // a few of each, not a whole row of hedge
      const { x, z } = object.position;
      if (spots.some((o) => Math.hypot(o.x - x, o.z - z) < 2.5)) continue; // one for each patch
      kinds[object.name] = (kinds[object.name] ?? 0) + 1;
      box.setFromObject(object).getSize(size);
      const r = THREE.MathUtils.clamp(Math.max(size.x, size.z) / 2, 0.35, 1.1);
      const id = `nook${spots.length}`;
      spots.push({ x, z });
      this.addThings({ [id]: { model: null, at: [x, z], reach: r + 0.4, tap: [r * 0.95, Math.min(size.y / 2, 0.8)] } });
      this.nooks[id] = { x, z, r, kind: object.name, top: Math.min(size.y, 1.2), full: true };
      this.special[id] = () => this.#sniffNook(id);
    }
  }

  /** Back again: there's something in every bush once more. */
  refillNooks() {
    for (const n of Object.values(this.nooks ?? {})) n.full = true;
    if (!this.hiding) return;
    // And a baby pug, somewhere new each time
    const ids = Object.keys(this.nooks).filter((id) => this.babyCanGo?.(this.nooks[id].x, this.nooks[id].z) !== false); // not out in the sea
    this.babyNook = ids[Math.floor(Math.random() * ids.length)];
    this.peep = 5;
    this.hiding.tuckIn();
  }

  /** A baby pug hides here, in a different bush each visit, for the pug to find. */
  hideBaby(baby, pic) {
    if (!Object.values(this.nooks ?? {}).some((n) => this.babyCanGo?.(n.x, n.z) !== false)) return;
    this.hiding = new Puppy(baby, nookDen(this), { game: this.game, place: this, pic });
  }

  /** The baby, and now and then a rustle and a tiny yip from where it's hiding. */
  updateBaby(dt) {
    const { hiding } = this;
    if (!hiding) return;
    hiding.update(dt);
    if (hiding.state !== 'home' || this.game.scripted || (this.peep -= dt) > 0) return;
    this.peep = 9 + Math.random() * 5;
    const n = this.nooks[this.babyNook], loud = Math.max(0.15, this.loudness(n.x, n.z));
    hiding.den.stir(0);
    hiding.den.stir(0);
    this.game.sound.play('rustle', { volume: loud });
    setTimeout(() => this.game.sound.play('yip', { pitch: 1.8, volume: 0.4 * loud }), 350);
  }

  async #sniffNook(id) {
    const { pug, hud, popTreat } = this.game, n = this.nooks[id];
    await pug.sniff(0.25);
    if (id === this.babyNook && this.hiding?.state === 'home') { // found you!
      n.full = false;
      const sides = [1.1, -1.1].map((z) => pug.localToWorld(new THREE.Vector3(0.25, 0, z)));
      const to = sides.find((p) => this.paths.free(p.x, p.z)) ?? pug.localToWorld(new THREE.Vector3(-1, 0, 0));
      return this.hiding.comeOut(to);
    }
    if (!n.full) return hud.think(['treat', 'no'], 1.8); // had that one already
    n.full = false;
    this.game.sound.play('rustle');
    this.game.fx.leaves.emit(10, new THREE.Vector3(n.x, n.top * 0.8, n.z), new THREE.Vector3(0, 1.2, 0), { wild: 1.6, life: 0.7, color: '#6fae55' });
    popTreat(new THREE.Vector3(n.x, n.top * 0.8, n.z), 'treat', n.r);
    pug.excite(0.3);
  }

  /**
   * A row of hedge filling exactly from `a` to `b`, its outer ends: along x at z = `at`,
   * or with `alongZ`, along z at x = `at`. Rows that meet then make a clean corner.
   */
  hedgeRow(a, b, at, alongZ = false) {
    const len = 1.12, n = Math.max(1, Math.ceil((b - a) / 1.0)), step = n > 1 ? (b - a - len) / (n - 1) : 0;
    for (let i = 0; i < n; i++) {
      const c = a + len / 2 + i * step;
      if (alongZ) this.put('hedge', at, c, Math.PI / 2);
      else this.put('hedge', c, at);
    }
  }

  /** Take something out of the world, so it can't be tapped again. */
  retire(id) {
    const { hit } = this.things[id];
    this.remove(hit);
    this.tappable = this.tappable.filter((h) => h !== hit);
  }

  /**
   * Eat something a mouthful at a time. Call with 0 to 1 as it goes: each bite
   * shows the next _bite model and sends crumbs flying. With `leave`, the last
   * stage stays behind.
   */
  eat(object, progress, { leave = false, crumbs, sound = null }) {
    const stages = object.children.filter((c) => /_bite\d$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
    const bites = leave ? stages.length - 1 : stages.length;
    const stage = Math.min(bites, Math.floor(THREE.MathUtils.clamp(progress / 0.694, 0, 1) * bites + 0.001));
    if (stage === (object.userData.stage ?? 0)) return;
    object.userData.stage = stage;
    stages.forEach((c, i) => { c.visible = i === stage; });
    if (stage >= stages.length) object.visible = false;
    const at = object.getWorldPosition(new THREE.Vector3()).setY(0.14);
    for (const color of crumbs) this.game.fx.crumbs.emit(7, at, new THREE.Vector3(0, 1.7, 0), { wild: 2.2, life: 0.75, color });
    if (sound) this.game.sound.play('munch', { pitch: sound });
  }

  /** How loud something is from where the pug stands, 0 to 1. */
  loudness(x, z, reach = 9) {
    const { x: px, z: pz } = this.game.pug.position;
    return THREE.MathUtils.clamp(1 - Math.hypot(px - x, pz - z) / reach, 0, 1) ** 1.5;
  }

  /** The best free spot to stand so the pug's nose reaches a thing. */
  standBy(id, from) {
    const t = this.things[id];
    if (t.stand) return t.stand;
    let best = null;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const p = { x: t.x + Math.cos(a) * t.reach, z: t.z + Math.sin(a) * t.reach };
      const far = Math.hypot(p.x - from.x, p.z - from.z);
      if (this.paths.free(p.x, p.z) && (!best || far < best.far)) best = { ...p, far };
    }
    return best ?? { x: t.x, z: t.z };
  }

  /** Tufts of grass in a rectangle, keeping clear of solids and anything in `avoid` ([x, z, r]). */
  grass(count, { minX, maxX, minZ, maxZ }, avoid = []) {
    const random = seeded(7);
    const spots = [];
    for (let tries = 0; spots.length < count && tries < count * 20; tries++) {
      const x = minX + random() * (maxX - minX), z = minZ + random() * (maxZ - minZ);
      const taken = avoid.some(([ax, az, r]) => Math.hypot(x - ax, z - az) < r)
        || [...this.solids.values()].some((s) => (s.r !== undefined
          ? Math.hypot(x - s.x, z - s.z) < s.r + 0.1
          : Math.abs(x - s.x) < s.hx + 0.1 && Math.abs(z - s.z) < s.hz + 0.1));
      if (taken) continue;
      for (let k = 0; k < 3; k++) spots.push([x + (random() - 0.5) * 0.16, z + (random() - 0.5) * 0.16, 0.7 + random() * 0.7]);
    }
    const tuft = new THREE.ConeGeometry(0.035, 0.17, 3).translate(0, 0.08, 0);
    const mesh = new THREE.InstancedMesh(tuft, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), spots.length);
    const m = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach(([x, z, s], i) => {
      m.position.set(x, 0, z);
      m.rotation.set((random() - 0.5) * 0.5, random() * 6, (random() - 0.5) * 0.5);
      m.scale.setScalar(s);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
      mesh.setColorAt(i, c.set(i % 3 ? '#79a850' : '#b4d884'));
    });
    mesh.receiveShadow = true;
    this.add(mesh);
  }
}

export const matte = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 });

export function seeded(n) {
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

/** Give a model its own colours, by material name. */
export function repaint(object, colors) {
  object.traverse((o) => {
    const color = o.isMesh && colors[o.material.name];
    if (!color) return;
    o.material = o.material.clone();
    o.material.color.set(color);
  });
}
