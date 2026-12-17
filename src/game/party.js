import * as THREE from 'three';
import { BigDog } from './bigdog.js';
import { Cat } from './cat.js';
import { Cow } from './cow.js';
import { Hedgehog } from './hedgehog.js';
import { Lamb } from './lamb.js';
import { Owl } from './owl.js';
import { repaint } from './place.js';
import { Sheep } from './sheep.js';
import { Skunk } from './skunk.js';

const { smoothstep } = THREE.MathUtils;
const HATS = ['#6bb3e0', '#f2767a', '#ffcb55', '#8fcf7f', '#c79be6'];
const LEAP = 0.85; // seconds in the air

/**
 * Who's coming, where they hide and where they end up. `hide` is the hiding place
 * they leap out of, `at` is [x, z, y], and `drop` is how far down over its ears a
 * hat goes (no hat without it). `says` is what they say when tapped.
 */
const GUESTS = {
  bigdog: { hide: 'curtains', at: [-0.75, -1.35], drop: 0.06, hat: 1.5, says: 'bigBark' },
  cat: { hide: 'curtains', at: [-1.75, 0.75], drop: 0.17, hat: 0.85, says: 'meow' },
  cow: { hide: 'window', at: [-3.1, -5.95, 0.12], turn: -Math.PI / 2, drop: 0.14, hat: 1.5, says: 'bell' },
  sheep: { hide: 'sofa', at: [4.15, -0.75], drop: 0.1, hat: 1.1, says: 'baa' },
  lamb: { hide: 'sofa', at: [4.95, 0.55], drop: 0.08, hat: 0.9, says: 'baa', pitch: 1.6 },
  lamb2: { hide: 'sofa', at: [4.75, 1.65], drop: 0.08, hat: 0.9, says: 'baa', pitch: 1.75 },
  squirrel: { hide: 'sofa', at: [2.65, -4.02, 1.4], turn: -Math.PI / 2, says: 'chirp', scale: 1.15 },
  mallard: { hide: 'table', at: [3.45, 3.35], says: 'quack', scale: 1.1 },
  duckling: { hide: 'table', at: [2.75, 3.75], says: 'peep', scale: 1.1 },
  duckling2: { hide: 'table', at: [2.2, 3.45], says: 'peep', pitch: 1.1, scale: 1.1 },
  hogmum: { hide: 'bed', at: [-1.95, 2.25], drop: 0.12, hat: 0.5, says: 'pop', scale: 1.7 },
  hedgehog: { hide: 'bed', at: [-1.2, 2.85], drop: 0.12, hat: 0.5, says: 'pop', pitch: 1.4, scale: 1.2 },
  hen: { hide: 'table', at: [-0.6, 3.95], says: 'flutter' },
  skunk: { hide: 'bed', at: [-3.6, 3.2], drop: 0.12, hat: 0.75, says: 'pop', pitch: 0.8, scale: 1.1 },
  owl: { hide: 'shelf', at: [-8.85, -2.35, 2.5], turn: -0.5, drop: 0.16, hat: 0.9, says: 'rustle', scale: 1.1 },
};

/** Where they all come from. The sheep is too big for behind the sofa, really. */
const HIDEOUTS = { curtains: [-3.2, -4.8], window: [-3.1, -7.6], sofa: [1.6, -4.75], table: [7.9, 0.5], bed: [-7.1, -3.2], shelf: [-9.2, -2.35] };

/** The top of somebody's head: the middle of their highest points. */
export function crown(object, within) {
  const high = [], v = new THREE.Vector3(), back = within.matrixWorld.clone().invert();
  let top = -Infinity;
  object.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const { position } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).applyMatrix4(back);
      top = Math.max(top, v.y);
      high.push(v.clone());
    }
  });
  const near = high.filter((p) => p.y > top - 0.06);
  const mid = near.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(near.length);
  return mid.setY(top);
}

/** A paper hat in one of the party's colours. */
export function partyHat(kit, i) {
  const hat = kit.getObjectByName('partyhat').clone();
  repaint(hat, { hat: HATS[i % HATS.length] });
  return hat;
}

function build(kit, name) {
  const model = kit.getObjectByName(name.replace(/2$/, '')).clone();
  if (name === 'bigdog') return new BigDog(model);
  if (name === 'cat') return new Cat(model);
  if (name === 'cow') return new Cow(model);
  if (name === 'sheep') return new Sheep(model);
  if (name.startsWith('lamb')) return new Lamb(model, name);
  if (name === 'hogmum' || name === 'hedgehog') return new Hedgehog(model, kit.getObjectByName('hogball').clone());
  if (name === 'skunk') return new Skunk(model);
  if (name === 'owl') return new Owl(model);
  const plain = new THREE.Group();
  plain.add(model);
  return plain;
}

/** Everybody the pug has met, hiding, and then not hiding. */
export class Guests extends THREE.Group {
  constructor(kit, game) {
    super();
    Object.assign(this, { game, time: 0, out: false });
    this.all = Object.entries(GUESTS).map(([name, guest], i) => {
      const who = build(kit, name);
      who.scale.multiplyScalar(guest.scale ?? 1);
      if (guest.drop) {
        this.updateMatrixWorld(true);
        who.updateMatrixWorld(true);
        const hat = partyHat(kit, i), top = crown(who.head, who.head);
        hat.position.copy(top).y -= guest.drop;
        hat.scale.setScalar(guest.hat);
        hat.rotation.set(0.12 * Math.sin(i * 2.3), 0, 0.12);
        who.head.add(hat);
      }
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.55 / who.scale.x, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.4 / who.scale.x;
      if (name === 'bigdog' || name === 'cow') {
        hit.scale.setScalar(1.7);
        hit.position.set(name === 'cow' ? 1 : 0.4, name === 'cow' ? 1.9 : 1, 0);
      }
      hit.userData.onTap = () => this.#greet(this.all[i]);
      who.add(hit);
      this.add(who);
      return { name, ...guest, who, hit, i, hop: 0, leap: null };
    });
    this.hide();
  }

  get hits() {
    return this.all.map((g) => g.hit);
  }

  hide() {
    this.out = false;
    for (const g of this.all) g.who.visible = false;
  }

  #spot({ at: [x, z, y = 0] }) {
    return new THREE.Vector3(x, y, z);
  }

  #face(g, { x, z }) {
    const [gx, gz] = g.at;
    g.who.rotation.y = g.turn ?? Math.atan2(-(z - gz), x - gx);
  }

  /** Already here, as if they always had been. */
  settle(towards) {
    this.out = true;
    for (const g of this.all) {
      g.who.visible = true;
      g.leap = null;
      g.who.position.copy(this.#spot(g));
      this.#face(g, towards);
      this.#mood(g, 1);
    }
  }

  #mood({ who, name }, happy) {
    if (!who.want) return;
    for (const k of ['lie', 'sad', 'loaf', 'curl']) if (k in who.want) who.want[k] = 0;
    if ('happy' in who.want) who.want.happy = name === 'cat' || name === 'bigdog' ? 1 : happy;
    if ('awake' in who.want) who.want.awake = 1;
  }

  /** SURPRISE! */
  async leapOut(towards) {
    this.out = true;
    const { sound } = this.game;
    this.all.forEach((g, i) => {
      const [x, z] = HIDEOUTS[g.hide];
      g.leap = { t: -0.05 * (i % 7), from: new THREE.Vector3(x + 0.5 * Math.sin(i * 4), g.hide === 'shelf' ? 1.6 : 0.1, z), to: this.#spot(g) };
      g.who.position.copy(g.leap.from);
      this.#face(g, towards);
      this.#mood(g, 1);
    });
    for (const [at, name, pitch] of [[0, 'bigBark', 1], [120, 'baa', 1], [260, 'quack', 1], [380, 'meow', 1], [520, 'baa', 1.6], [650, 'flutter', 1]]) setTimeout(() => sound.play(name, { pitch, volume: 0.7 }), at);
  }

  /** Everyone jump! */
  cheer() {
    for (const g of this.all) g.hop = 1.4 + 0.3 * Math.sin(g.i * 3);
  }

  /** Back to just being pleased. */
  calm() {
    for (const g of this.all) this.#mood(g, 0);
  }

  #greet(g) {
    if (!this.out || this.game.scripted) return;
    const { sound, fx } = this.game;
    g.hop = 0.8;
    sound.play(g.says, { pitch: g.pitch ?? 1, volume: 0.8 });
    if (g.name === 'owl') g.who.spin();
    const { x, y, z } = g.who.position;
    fx.hearts.emit(5, new THREE.Vector3(x, y + 1.1 * Math.max(1, g.hat ?? 0), z), new THREE.Vector3(0, 1.1, 0), { wild: 0.7, life: 1.1 });
  }

  update(dt) {
    this.time += dt;
    for (const g of this.all) {
      const { who, leap } = g;
      if (!who.visible && !leap) continue;
      const home = this.#spot(g);
      if (leap) {
        leap.t = Math.min(1, leap.t + dt / LEAP);
        const u = Math.max(0, leap.t);
        who.visible = leap.t >= 0;
        who.position.lerpVectors(leap.from, leap.to, smoothstep(u, 0, 1) * 0.4 + u * 0.6);
        who.position.y += (g.hide === 'window' ? 0 : 5.2) * u * (1 - u);
        if (leap.t >= 1) g.leap = null;
      } else {
        g.hop = Math.max(0, g.hop - dt);
        const jump = g.hop > 0 ? Math.abs(Math.sin(g.hop * 8)) * 0.3 * Math.min(1, g.hop * 2) : 0;
        const sway = who.want ? 0 : 0.035 * Math.abs(Math.sin(this.time * 3.6 + g.i));
        who.position.copy(home).y += jump + sway;
      }
      who.update?.(dt);
    }
  }
}
