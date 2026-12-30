import * as THREE from 'three';
import { Cow } from './cow.js';
import { Hens } from './hens.js';
import { Lamb } from './lamb.js';
import { Puppy, barnDen } from './puppy.js';
import { Place, matte, repaint } from './place.js';
import { Sheep } from './sheep.js';

// Barn and hen house along the back (-Z), the edge of the forest behind the
// gate on the right. The pen is front left, and a tractor track runs round the hay.
const { lerp, smoothstep } = THREE.MathUtils;
const FENCE_Z = -6.3;
const TO_FRONT = -Math.PI / 2; // turns a model's front from +X to +Z
const PEN = { x: -8.3, z: 2.4, hx: 2.1, hz: 1.5, door: -6.0 };
const TRACK = { x: 2.2, z: 0.7, rx: 4.4, rz: 2.4 };
const COOP = { x: -0.7, z: -4.8 };
const PEEK = { y: 0.3, z: -0.32 }; // where the pug fits in the hen house door
const GATE = { hinge: 7.4, x: 8.5 };
const COW = { x: 8.5, z: -5.0 };
const ASIDE = { x: 10.5, z: -3.0 }; // where the cow goes when she's happy
const UP = new THREE.Vector3(0, 1, 0);
const BARN = { x: -6.7, z: -5.95 }; // the middle of its doors
const HIDING = ['hay', 'mud', 'hen'];
const MUDDY = { wool: 'muddywool', null: 'mud' };
const CLEAN = { muddywool: 'wool', mud: null };

const THINGS = {
  hay: { model: 'haystack', at: [TRACK.x, TRACK.z], solid: 1.15, reach: 1.85, tap: [1.25, 0.8] },
  mud: { at: [8.6, 2.7], turn: 0.4, reach: 1.45, tap: [1.25, 0.1] },
  barn: { model: null, at: [BARN.x, BARN.z + 0.35], reach: 1.3, stand: { x: BARN.x + 0.3, z: BARN.z + 1.45 }, tap: [1.4, 1.3] },
  hen: { model: 'coop', at: [COOP.x, COOP.z], turn: TO_FRONT, box: [1.2, 0.6], stand: { x: COOP.x + 0.1, z: COOP.z + 2.2 }, tap: [1.2, 1.1] },
  egg: { model: 'nest', at: [1.9, -5.0], turn: 1, solid: 0.35, reach: 1.1, tap: [0.7, 0.3] },
  milk: { at: [-3.1, -5.2], turn: TO_FRONT + 0.4, solid: 0.32, reach: 1.1, tap: [0.7, 0.5] },
  carrot: { model: 'patch', at: [4.9, -4.5], reach: 1.35, tap: [1.1, 0.2] },
  tractor: { at: [TRACK.x - TRACK.rx, TRACK.z], turn: Math.PI / 2, solid: 1.0, stand: { x: TRACK.x - TRACK.rx - 1.6, z: TRACK.z }, tap: [1.1, 0.9] },
  trough: { at: [10.6, 0.1], turn: Math.PI / 2, box: [0.45, 0.95], reach: 1.4, tap: [0.95, 0.4] },
  cow: { model: null, at: [COW.x, COW.z], solid: 1.0, stand: { x: COW.x - 1.1, z: COW.z + 1.9 }, tap: [1.25, 1.2] },
  gate: { model: null, at: [GATE.x, FENCE_Z], stand: { x: GATE.x, z: FENCE_Z + 1.6 }, tap: [1.0, 0.7] },
  ewe: { model: null, at: [PEN.x + 0.5, PEN.z], stand: { x: PEN.door + 0.9, z: PEN.z }, tap: [1.9, 0.5] },
  truck: { at: [-9.4, -2.6], box: [2.6, 1.05], stand: { x: -6.1, z: -2.6 }, tap: [1.7, 1.2] },
};

export class Farm extends Place {
  bounds = { minX: -11, maxX: 11.1, minZ: -5.4, maxZ: 4.4 };
  view = { minX: -8.2, maxX: 8.2, minZ: -3.4, maxZ: 2.0 };
  sky = '#f7a98a'; // sunset
  outside = { seed: 59, top: '#8d8fca', ground: '#a3b565', things: ['pine', 'pine', 'tree', 'bush'] };
  sun = { color: '#ffb16e', from: [12, 6.5, 6] };
  ambient = { sky: '#ffe9e0', ground: '#c9a58c', strength: 1.55 };
  starts = {
    shops: { x: -5.9, z: -1.2, turn: -0.4 },
    ocean: { x: GATE.x, z: -3.8, turn: -Math.PI / 2 },
  };

  jobs = [];
  aloft = false;
  inside = false; // the hen house
  trail = [];

  constructor(kit, game) {
    super(kit, game);
    this.#ground();
    this.#edges();
    this.addThings(THINGS);

    this.tractor = this.things.tractor.object;
    this.around = Math.PI;

    this.cow = new Cow(kit.getObjectByName('cow').clone());
    this.cow.position.set(COW.x, 0, COW.z);
    this.cow.rotation.y = Math.PI;
    this.cow.onSound = (name) => this.#from(this.cow, name);
    this.add(this.cow);

    this.ewe = new Sheep(kit.getObjectByName('sheep').clone());
    this.ewe.onSound = (name) => this.#from(this.ewe, name);
    this.ewe.position.set(-6.9, 0, -0.6);
    this.add(this.ewe);

    this.lambs = HIDING.map((spot) => {
      const lamb = new Lamb(kit.getObjectByName('lamb').clone(), spot);
      const { x, z } = this.things[spot];
      lamb.position.set(x, 0, z);
      lamb.visible = false;
      this.add(lamb);
      return lamb;
    });
    const stuck = this.lambs[1];
    stuck.state = 'stuck';
    stuck.visible = true;
    stuck.want.stuck = stuck.now.stuck = 1;
    stuck.rotation.y = -2.4;

    // A baby pug, up in the hay in the barn
    this.puppy = new Puppy(game.babies.blue, barnDen(this, BARN), { game, place: this, pic: 'puppy' });
    this.hens = new Hens([0, 1, 2, 3].map((i) => this.put('hen', COOP.x + 0.2 + i * 0.75 - 0.9, COOP.z + 1.5 + (i % 2) * 0.7, 0, 0.95)), { x: COOP.x + 0.3, z: COOP.z + 1.75 }, game);
    this.ready();
    this.grass(420, { minX: -10.8, maxX: 11.2, minZ: -5.8, maxZ: 4.7 }, [
      [8.6, 2.7, 1.9], [4.9, -4.5, 1.3], [1.9, -5, 0.6], [-6.6, -4.6, 2.2],
      ...Array.from({ length: 26 }, (_, i) => [TRACK.x + TRACK.rx * Math.cos(i * 0.242), TRACK.z + TRACK.rz * Math.sin(i * 0.242), 0.8]),
    ]);
  }

  // --- Laying it out ----------------------------------------------------------------

  #ground() {
    this.slab(24, 11.6, 0, -0.6, '#a3bd62', '#a0705a');
    this.slab(24, 3.4, 0, FENCE_Z - 1.7, '#5f7f58', '#8a5f50', 0.002); // where the forest starts
    for (const p of [[-3.8, 3.4, 1.4], [6.6, -2.4, 1.2], [-8.6, -0.3, 1.1], [10, 4, 1]]) this.patch(...p, '#b3c96f');
    // Tractor ruts, round and round the hay
    for (const r of [0.45, -0.45]) {
      const pts = Array.from({ length: 49 }, (_, i) => new THREE.Vector3(TRACK.x + (TRACK.rx + r) * Math.cos((i / 48) * Math.PI * 2), 0, TRACK.z + (TRACK.rz + r) * Math.sin((i / 48) * Math.PI * 2)));
      const shape = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.17, 4, true).scale(1, 0.05, 1);
      const rut = new THREE.Mesh(shape, matte('#b58e62'));
      rut.position.y = 0.004;
      rut.receiveShadow = true;
      this.add(rut);
    }
    // Worn earth by the barn and up to the gate
    for (const [x, z, s] of [[-6.6, -4.7, 1.5], [-4.9, -4.3, 1.1], [8.5, -5.2, 1.2], [8.2, -3.6, 0.9]]) this.patch(x, z, s, '#c9a574', 0.006);
  }

  #edges() {
    this.barn = this.put('barn', BARN.x, BARN.z, TO_FRONT);
    this.barnDoors = ['barn_door_L', 'barn_door_R'].map((n) => this.barn.getObjectByName(n));
    this.doors = this.doorsWant = 0;
    this.solids.set('barn', { x: -6.7, z: -6.4, hx: 3.3, hz: 0.5 });
    for (const [x, z, turn] of [[-9.6, -5.0, 0.3], [-9.7, -4.2, 0.2]]) {
      this.put('bale', x, z, turn);
      this.solids.set(`bale${z}`, { x, z, hx: 0.65, hz: 0.45 });
    }
    this.put('bale', -9.65, -4.6, 0.6).position.y = 0.62;

    for (let x = -2.5; x < 7; x++) this.put('rails', x, FENCE_Z);
    for (let x = 10.1; x < 12; x++) this.put('rails', x, FENCE_Z);
    this.gate = this.put('farmgate', GATE.hinge, FENCE_Z);
    for (let x = -11.4; x < 12; x++) this.put('rails', x, 4.95);
    for (let z = -5.8; z < 5; z++) this.put('rails', 11.7, z, Math.PI / 2);

    // The pen, open at one side
    for (let i = 0; i < 4; i++) {
      this.put('rails', PEN.x - 1.55 + i * 1.02, PEN.z - PEN.hz);
      this.put('rails', PEN.x - 1.55 + i * 1.02, PEN.z + PEN.hz);
    }
    for (let i = 0; i < 3; i++) this.put('rails', PEN.x - PEN.hx, PEN.z - 1 + i, Math.PI / 2);
    for (const s of [-1, 1]) this.put('rails', PEN.x + PEN.hx - 0.05, PEN.z + s * 1.05, Math.PI / 2);
    this.solids.set('pen', { x: PEN.x, z: PEN.z, hx: PEN.hx, hz: PEN.hz });
    this.patch(PEN.x, PEN.z, 1.35, '#dcc27c', 0.007);

    // Dark trees, waiting
    const greens = ['#3f6f5c', '#356053', '#4a7a60'];
    [[5.3, -7.9, 1.05], [6.6, -8.6, 1.25], [10.3, -7.7, 1.1], [11.4, -8.5, 1.3], [8.9, -9.1, 1.2], [3.4, -8.4, 0.95], [1.2, -8.0, 0.85]].forEach(([x, z, s], i) => repaint(this.put('pine', x, z, i, s), { pine: greens[i % 3] }));
    this.put('tree', -1.9, -8.0, 1, 0.9);
    this.put('bush', 6.3, 4.1, 0.7, 0.7);
    this.solids.set('bush', { x: 6.3, z: 4.1, r: 0.42 });
  }

  // --- The lambs ---------------------------------------------------------------------------

  get #followers() {
    return this.lambs.filter((l) => l.state === 'following');
  }

  /** Out it pops, and the pug looks just like mother. */
  async #findLamb(spot, from, to) {
    const { pug, story, hud, sound, fx, found } = this.game;
    const lamb = this.lambs.find((l) => l.spot === spot);
    lamb.visible = true;
    lamb.state = 'popping';
    lamb.want.stuck = 0;
    lamb.position.set(from.x, from.y ?? 0, from.z);
    sound.play('boing', { pitch: 1.3 });
    sound.play('baa', { pitch: 1.65 });
    await lamb.jumpTo(new THREE.Vector3(to.x, 0, to.z), 0.8, 0.6);
    await lamb.face(pug.position.x, pug.position.z);
    story.did.add(`lamb-${spot}`);
    fx.hearts.emit(7, lamb.position.clone().setY(0.9), new THREE.Vector3(0, 1.1, 0), { wild: 0.7, life: 1.1 });
    hud.speak(['sheep', 'heart'], () => this.#top(lamb, 0.3, 0.8), 2.2);
    lamb.state = 'following';
    found('lamb');
    pug.excite(0.3);
  }

  /** Lambs trail along behind the pug, one behind the other. */
  #lead(dt) {
    const { pug } = this.game;
    if (this.inside) return;
    const last = this.trail.at(-1);
    if (!last || Math.hypot(last.x - pug.position.x, last.z - pug.position.z) > 0.08) this.trail.push({ x: pug.position.x, z: pug.position.z });
    if (this.trail.length > 90) this.trail.shift();
    const line = this.#followers;
    line.forEach((lamb, i) => {
      let left = 1.05 + i * 0.75, at = this.trail[0];
      for (let k = this.trail.length - 1; k > 0 && left > 0; k--) {
        const a = this.trail[k], b = this.trail[k - 1];
        left -= Math.hypot(a.x - b.x, a.z - b.z);
        at = b;
      }
      lamb.follow(at.x, at.z, dt);
    });
    if (line.length && Math.hypot(pug.position.x - PEN.door - 0.6, pug.position.z - PEN.z) < 1.7) for (const lamb of line) this.#goHome(lamb);
  }

  async #goHome(lamb) {
    const { story, sound, fx } = this.game;
    const i = this.lambs.indexOf(lamb);
    lamb.state = 'going';
    await lamb.walk([{ x: PEN.door + 0.1, z: PEN.z }, this.#bedFor(lamb)], 2.2);
    lamb.state = 'home';
    lamb.want.happy = 1;
    sound.play('baa', { pitch: 1.55 + i * 0.1, volume: 0.8 });
    fx.hearts.emit(6, lamb.position.clone().setY(0.9), new THREE.Vector3(0, 1.1, 0), { wild: 0.7, life: 1.1 });
    story.did.add(`home-${lamb.spot}`);
    if (this.lambs.every((l) => l.state === 'home')) await this.#allHome();
  }

  #cowStandsAside() {
    this.solids.set('cow', { x: ASIDE.x, z: ASIDE.z, r: 0.95 });
    this.moveThing('cow', ASIDE.x, ASIDE.z, 1.2);
    this.things.cow.stand = { x: ASIDE.x - 1.6, z: ASIDE.z + 1.4 };
    this.ready();
  }

  #bedFor(lamb) {
    const i = this.lambs.indexOf(lamb);
    return { x: PEN.x - 1.0 + i * 0.85, z: PEN.z + [0.75, -0.8, 0.8][i] };
  }

  restore({ did }) {
    for (const lamb of this.lambs) {
      const home = did.has(`home-${lamb.spot}`);
      if (!home && !did.has(`lamb-${lamb.spot}`)) continue;
      this.met = lamb.visible = true;
      lamb.state = home ? 'home' : 'following'; // arrived() brings it to the pug
      lamb.want.stuck = lamb.now.stuck = 0;
      const bed = this.#bedFor(lamb);
      lamb.position.set(bed.x, 0, bed.z);
    }
    if (this.met) {
      this.ewe.position.set(PEN.x + 0.9, 0, PEN.z);
      this.ewe.rotation.y = 0.4;
    }
    if (!did.has('lambsHome')) return;
    this.cow.position.set(ASIDE.x, 0, ASIDE.z);
    this.cow.rotation.y = -2.36;
    this.#cowStandsAside();
    this.gate.rotation.y = 1.7;
  }

  async #allHome() {
    const { pug, walker, story, hud, sound, fx, celebrate, showTrail, setScripted } = this.game;
    if (story.did.has('lambsHome')) return;
    setScripted(true);
    walker.stop();
    story.did.add('lambsHome');
    this.ewe.want.happy = 1;
    sound.play('baa');
    sound.play('love');
    hud.speak(['sheep', 'heart', 'lamb'], () => this.#top(this.ewe, 0.5, 1.5), 3.4);
    await walker.face(PEN);
    await this.#wait(1.3);
    await celebrate();

    // That's enough being a sheep
    await pug.perform('shake', {
      onProgress: (t) => {
        if (t < 0.35 || !pug.wearing) return;
        pug.wear(null);
        sound.play('flutter');
        fx.fluff.emit(60, pug.localToWorld(new THREE.Vector3(0, 0.6, 0)), new THREE.Vector3(0, 1.8, 0), { wild: 4, life: 1.6 });
      },
    });
    for (const l of this.lambs) l.want.happy = 0;

    // The cow has seen enough. Everyone's in; she can move
    this.looking = COW;
    await this.#wait(1.1);
    this.cow.want.happy = 1;
    this.cow.moo();
    hud.speak(['lamb', 'sheep', 'heart'], () => this.#top(this.cow, 1.0, 2.4), 2.6);
    await this.#wait(1.8);
    this.solids.delete('cow');
    await this.cow.walk([{ x: 9.6, z: -3.9 }, ASIDE], 1.3);
    await this.cow.face(ASIDE.x - 5, ASIDE.z + 5);
    this.#cowStandsAside();
    sound.play('creak');
    await this.#job(1.1, (u) => { this.gate.rotation.y = 1.7 * smoothstep(u, 0, 1); });
    hud.speak(['pug', 'arrow', 'swirl'], () => this.#top(this.cow, 1.0, 2.4), 4);
    await this.#wait(1.6);
    this.looking = null;
    setScripted(false);
    showTrail('gate', 14);
  }

  // --- What happens at things -----------------------------------------------------------------

  special = {
    barn: async () => {
      const { pug, sound } = this.game;
      await pug.sniff(0.3);
      if (this.doorsWant) { // shut them again; anyone who came out stays out
        this.doorsWant = 0;
        sound.play('thud', { pitch: 0.8, volume: 0.6 });
        return;
      }
      this.doorsWant = 1;
      sound.play('boing', { pitch: 0.6, volume: 0.5 });
      await this.#job(0.7, () => {});
      sound.play('thud', { pitch: 0.7, volume: 0.5 });
      if (this.puppy.state !== 'home') return;
      const sides = [1.1, -1.1].map((z) => pug.localToWorld(new THREE.Vector3(0.25, 0, z)));
      const to = sides.find((p) => this.paths.free(p.x, p.z)) ?? pug.localToWorld(new THREE.Vector3(-1, 0, 0));
      await this.puppy.comeOut(to);
    },

    hay: async () => {
      const { pug, story, fx, found } = this.game;
      const { x, z } = this.things.hay;
      const first = !story.did.has('lamb-hay');
      await pug.perform('dive', {
        onProgress: (t) => {
          if (t > 0.15 && t < 0.8 && Math.random() < 0.5) fx.hay.emit(3, new THREE.Vector3(lerp(x, pug.position.x, 0.5), 0.9, lerp(z, pug.position.z, 0.5)), new THREE.Vector3(0, 2.4, 0), { wild: 3, life: 1 });
        },
      });
      if (first) {
        const side = pug.localToWorld(new THREE.Vector3(0.2, 0, 1.3));
        await this.#findLamb('hay', { x, y: 1.5, z }, side);
      }
      // All that hay up the nose
      pug.tickle.smell(1);
      if (first) setTimeout(() => found('hay'), 2400);
      else found('hay');
    },

    mud: async () => {
      const { pug, story, sound, fx, found } = this.game;
      const { x, z } = this.things.mud;
      if (!story.did.has('lamb-mud')) {
        // One good pull
        const lamb = this.lambs[1];
        await pug.perform('reachDown', {
          onProgress: (t) => { if (t > 0.45) lamb.position.x = x + 0.05 * Math.sin(t * 70); },
        });
        sound.play('plop');
        sound.play('splat');
        fx.mud.emit(24, new THREE.Vector3(x, 0.2, z), new THREE.Vector3(0, 2.2, 0), { wild: 2.6, life: 0.7 });
        const side = pug.localToWorld(new THREE.Vector3(-0.2, 0, 1.2));
        await this.#findLamb('mud', { x, z }, side);
        return;
      }
      const from = pug.position.clone();
      await pug.perform('wallow', {
        onProgress: (t) => {
          pug.position.x = lerp(from.x, x, smoothstep(t, 0, 0.2));
          pug.position.z = lerp(from.z, z, smoothstep(t, 0, 0.2));
          if (Math.random() < 0.12) sound.play('squelch');
          if (Math.random() < 0.3) fx.mud.emit(2, new THREE.Vector3(x, 0.15, z), new THREE.Vector3(0, 2, 0), { wild: 2.8, life: 0.6 });
          if (t > 0.55 && MUDDY[pug.wearing]) pug.wear(MUDDY[pug.wearing]);
        },
      });
      found('mud');
      pug.excite(0.5);
    },

    trough: async () => {
      const { pug, sound, fx } = this.game;
      const { x, z } = this.things.trough;
      await pug.perform('paddle', {
        onProgress: (t) => {
          if (t > 0.2 && t < 0.85 && Math.random() < 0.5) fx.water.emit(5, new THREE.Vector3(lerp(x, pug.position.x, 0.3), 0.5, z), new THREE.Vector3(0, 2.4, 0), { wild: 2.2, life: 0.6 });
          if (t > 0.6 && pug.wearing in CLEAN) pug.wear(CLEAN[pug.wearing]);
        },
      });
      await pug.perform('shake', {
        onProgress(t) {
          if (t < 0.65 && Math.random() < 0.2) sound.play('splash');
          if (t < 0.65) fx.water.emit(2, pug.localToWorld(new THREE.Vector3(0.1, 0.6, 0)), new THREE.Vector3(0, 0.8, 0), { wild: 4.5, life: 0.5 });
        },
      });
    },

    hen: () => this.#intoTheHenHouse(),

    egg: async () => {
      const { pug, hud, found } = this.game;
      await pug.sniff(0.3);
      found('egg');
      setTimeout(() => hud.think(['boots', 'arrow', 'nest'], 5), 2100); // that person again
      pug.excite(0.4);
    },

    milk: async () => {
      const { pug, hud, found } = this.game;
      await pug.sniff(0.3);
      found('milk');
      setTimeout(() => hud.think(['boots', 'arrow', 'milk'], 5), 2100);
      pug.excite(0.4);
    },

    carrot: async () => {
      const { pug, fx, sound, found } = this.game;
      const { x, z } = this.things.carrot;
      let carrot = null;
      const land = pug.localToWorld(new THREE.Vector3(0.95, 0, 0));
      await pug.perform('dig', {
        onProgress: (t) => {
          if (t > 0.12 && t < 0.85 && Math.random() < 0.5) fx.dirt.emit(3, new THREE.Vector3(lerp(x, pug.position.x, 0.45), 0.12, lerp(z, pug.position.z, 0.45)), new THREE.Vector3(-2.2, 2.2, 0).applyQuaternion(pug.quaternion), { wild: 1.4, life: 0.7 });
          if (t < 0.7) return;
          if (!carrot) sound.play('pop');
          carrot ??= this.put('carrot', land.x, land.z, pug.rotation.y + 1.2, 1.25);
          const u = (t - 0.7) / 0.3;
          carrot.position.y = 3 * u * (1 - u) + 0.02;
          carrot.rotation.x = u * Math.PI * 2;
        },
      });
      await pug.perform('eat', { onProgress: (t) => this.eat(carrot, t, { crumbs: ['#f78c38', '#ffb866'] }) });
      this.remove(carrot);
      found('carrot');
    },

    tractor: () => this.#drive(),

    cow: async () => {
      const { pug, story, hud } = this.game;
      if (story.did.has('lambsHome')) {
        pug.excite(0.3);
        this.cow.moo();
        hud.speak(['heart'], () => this.#top(this.cow, 1.0, 2.4), 2.4);
        return;
      }
      await pug.perform('bark');
      this.cow.moo();
      // She isn't moving until they're all in
      const left = this.lambs.filter((l) => l.state !== 'home').map(() => 'lamb');
      hud.speak([...left, 'arrow', 'sheep'], () => this.#top(this.cow, 1.0, 2.4), 5);
    },

    gate: async () => {
      const { walker, story, setScripted, enter, pug, hud } = this.game;
      if (!story.did.has('lambsHome')) return this.special.cow();
      setScripted(true);
      await walker.goTo({ x: GATE.x, z: FENCE_Z + 0.4 }, { direct: true });
      await walker.goTo({ x: GATE.x, z: FENCE_Z - 1.4 }, { direct: true });
      hud.think(['swirl', 'heart'], 3);
      await pug.perform('bigSniff');
      await enter('ocean', 'farm');
    },

    ewe: async () => {
      const { pug, story, hud } = this.game;
      if (story.did.has('lambsHome')) {
        pug.excite(0.3);
        this.ewe.onSound('baa');
        hud.speak(['sheep', 'heart', 'lamb'], () => this.#top(this.ewe, 0.5, 1.5), 2.5);
        return;
      }
      if (this.lambs.some((l) => l.state === 'following' || l.state === 'going')) return; // they're on their way in
      this.#askForLambs();
    },

    truck: async () => {
      const { pug, story, hud, setScripted, enter } = this.game;
      if (!story.did.has('lambsHome')) return hud.think(story.thought); // not yet, there's a job to do
      setScripted(true);
      await pug.perform('hop');
      await enter('shops', 'farm');
    },
  };

  #askForLambs() {
    const { story, hud } = this.game;
    this.ewe.onSound('baa');
    const left = HIDING.filter((s) => !story.did.has(`home-${s}`)).map(() => ({ pic: 'lamb', missing: true }));
    hud.speak([...left, 'heart'], () => this.#top(this.ewe, 0.5, 1.5), 5);
  }

  // --- The hen house ---------------------------------------------------------------------------------

  /** In through the little door, feathers everywhere, and out pops a face. */
  async #intoTheHenHouse() {
    const { pug, story, hud, sound, fx, found, setScripted } = this.game, { object: coop } = this.things.hen;
    setScripted(true);
    hud.hush();
    this.aloft = this.inside = true;
    for (const lamb of this.#followers) lamb.want.walk = 0; // wait here
    const from = pug.position.clone(), home = coop.rotation.y;
    const hop = (to, high, seconds) => {
      const start = pug.position.clone();
      return this.#job(seconds, (u) => {
        pug.position.lerpVectors(start, to, u);
        pug.position.y += 4 * high * u * (1 - u);
      });
    };
    const feathers = (n) => fx.fluff.emit(n, new THREE.Vector3(COOP.x, 0.95, COOP.z + 0.15), new THREE.Vector3(0, 0.9, 1.9), { wild: 2.2, life: 1.5 });
    this.hens.scatter(pug.position);
    sound.play('boing');
    await hop(new THREE.Vector3(COOP.x, 0.5, COOP.z + 0.75), 0.6, 0.5);
    pug.rotation.y = Math.PI / 2; // straight in
    sound.play('step');
    await hop(new THREE.Vector3(COOP.x, 0.4, COOP.z - 1.1), 0, 0.35);

    // Who's in there?!
    let next = 0;
    sound.play('flutter');
    await this.#job(1.5, (u) => {
      coop.rotation.y = home + 0.035 * Math.sin(u * 75) * (1 - u);
      if (u < next) return;
      next += 0.22;
      sound.play(next > 0.6 ? 'thud' : 'rustle', { volume: 0.6, pitch: 1.2 });
      feathers(9);
    });
    coop.rotation.y = home;
    if (!story.did.has('lamb-hen')) await this.#findLamb('hen', { x: COOP.x, y: 0.5, z: COOP.z + 0.4 }, { x: COOP.x + 1.5, z: COOP.z + 1.9 });

    // Only me
    pug.rotation.y = TO_FRONT;
    pug.peeking = true;
    const back = new THREE.Vector3(COOP.x, PEEK.y, COOP.z - 1.1), out = back.clone().setZ(COOP.z + PEEK.z);
    await this.#job(0.3, (u) => pug.position.lerpVectors(back, out, smoothstep(u, 0, 1)));
    sound.play('yip');
    feathers(6);
    pug.excite(0.4);
    await this.#job(2.6, (u) => { pug.peekLook = 0.35 + 0.75 * Math.sin(u * Math.PI * 3); });
    await this.#job(0.2, (u) => pug.position.lerpVectors(out, back, u));
    pug.peeking = false;
    pug.peekLook = 0;

    pug.position.set(COOP.x, 0.5, COOP.z - 0.4);
    sound.play('boing');
    await hop(from, 0.5, 0.55);
    sound.play('thud', { volume: 0.5, pitch: 1.4 });
    this.aloft = this.inside = false;
    await pug.perform('shake', {
      onProgress: (t) => { if (t < 0.6 && Math.random() < 0.5) fx.fluff.emit(1, pug.localToWorld(new THREE.Vector3(0, 0.7, 0)), new THREE.Vector3(0, 1.2, 0), { wild: 3, life: 1.3 }); },
    });
    setScripted(false);
    if (!found('hen')) hud.think(['hen', 'heart'], 2);
  }

  // --- The tractor --------------------------------------------------------------------------------

  async #drive() {
    const { pug, walker, hud, sound, fx, found, setScripted } = this.game;
    setScripted(true);
    hud.hush();
    const { tractor } = this;
    const back = tractor.getObjectByName('tractor_back'), front = tractor.getObjectByName('tractor_front');
    const hubs = ['tractor_back_hub', 'tractor_front_hub'].map((n) => tractor.getObjectByName(n));
    await walker.face(tractor.position);
    this.aloft = true;
    const from = pug.position.clone(), turn0 = pug.rotation.y;
    const seat = (out) => out.set(-0.22, 0.93, 0).applyQuaternion(tractor.quaternion).add(tractor.position);
    const to = seat(new THREE.Vector3());
    sound.play('boing');
    const spin = THREE.MathUtils.euclideanModulo(tractor.rotation.y - turn0 + Math.PI, Math.PI * 2) - Math.PI;
    await this.#job(0.55, (u) => {
      pug.position.lerpVectors(from, to, u);
      pug.position.y += 2.2 * u * (1 - u);
      pug.rotation.y = turn0 + spin * u;
    });
    sound.play('thud', { volume: 0.5, pitch: 1.4 });
    pug.surfing = 1;
    await this.#wait(0.35);
    sound.play('toot');

    let speed = 0, gone = 0, puff = 0;
    const lap = Math.PI * 2;
    await this.#run((dt) => {
      const left = lap - gone;
      speed = Math.min(speed + 1.3 * dt, 2.9, Math.max(0.35, Math.sqrt(2 * 1.6 * Math.max(0, left * 3))));
      const a = this.around;
      const dx = -TRACK.rx * Math.sin(a), dz = TRACK.rz * Math.cos(a);
      const step = Math.min(left, (speed * dt) / Math.hypot(dx, dz));
      this.around += step;
      gone += step;
      const x = TRACK.x + TRACK.rx * Math.cos(this.around), z = TRACK.z + TRACK.rz * Math.sin(this.around);
      const jiggle = 0.025 * Math.sin(this.clock * 34);
      tractor.position.set(x, Math.max(0, jiggle), z);
      tractor.rotation.set(0.02 * Math.sin(this.clock * 21), Math.atan2(-TRACK.rz * Math.cos(this.around), -TRACK.rx * Math.sin(this.around)), 0);
      const roll = speed * dt;
      for (const [wheel, r] of [[back, 0.58], [front, 0.33], [hubs[0], 0.58], [hubs[1], 0.33]]) wheel.rotation.z -= roll / r;
      seat(pug.position);
      pug.rotation.y = tractor.rotation.y;
      pug.wind = speed / 3.4;
      sound.loop('tractor', 0.35 + speed / 4.6);
      puff -= dt;
      if (puff < 0) {
        puff = 0.2;
        fx.smoke.emit(2, new THREE.Vector3(0.78, 1.75, -0.2).applyQuaternion(tractor.quaternion).add(tractor.position), new THREE.Vector3(0, 1.1, 0), { wild: 0.5, life: 1.2 });
      }
      if (gone > lap * 0.5 && !this.tooted) {
        this.tooted = true;
        sound.play('toot');
      }
      return left <= 0.001;
    });
    this.tooted = false;
    this.around = Math.PI;
    sound.loop('tractor', 0);
    pug.surfing = 0;
    pug.wind = 0;
    sound.play('boing');
    const top = pug.position.clone(), down = THINGS.tractor.stand;
    await this.#job(0.5, (u) => pug.position.set(lerp(top.x, down.x, u), lerp(top.y, 0, u) + 1.8 * u * (1 - u), lerp(top.z, down.z, u)));
    this.aloft = false;
    this.trail = [];
    found('tractor');
    pug.excite(0.5);
    setScripted(false);
  }

  // --- Moving bits ------------------------------------------------------------------------------------

  #from(animal, name) {
    this.game.sound.play(name, { volume: 0.3 + 0.7 * this.loudness(animal.position.x, animal.position.z, 14) });
  }

  #top(animal, x, y) {
    return animal.localToWorld(new THREE.Vector3(x, y, 0));
  }

  #run(step) {
    return new Promise((done) => this.jobs.push({ step, done }));
  }

  #job(seconds, tick) {
    let t = 0;
    return this.#run((dt) => {
      t = Math.min(1, t + dt / seconds);
      tick(t);
      return t >= 1;
    });
  }

  #wait(seconds) {
    return this.#job(seconds, () => {});
  }

  get lifted() {
    return this.aloft;
  }

  arrived() {
    const { story } = this.game;
    this.aloft = this.inside = false;
    this.doors = this.doorsWant = 0;
    this.puppy.tuckIn();
    this.trail = [];
    const { pug } = this.game;
    this.#followers.forEach((lamb, i) => lamb.position.copy(pug.position).add(new THREE.Vector3(-0.95 - 0.75 * i, 0, 0).applyAxisAngle(UP, pug.rotation.y)));
    if (this.met) return;
    // First time here: off the truck, into the pen, and wait... where are the lambs?
    this.met = true;
    this.ewe.walk([{ x: PEN.door + 0.5, z: 0.9 }, { x: PEN.door + 0.4, z: PEN.z }, { x: PEN.x + 0.9, z: PEN.z }], 1.6)
      .then(() => this.ewe.face(PEN.door + 2, PEN.z - 1))
      .then(() => { if (!story.did.has('lambsHome')) this.#askForLambs(); });
  }

  /** The barn's doors: they swing out on their hinges. While the baby's in there, they rattle now and then. */
  #barnDoors(dt, time) {
    this.doors = THREE.MathUtils.damp(this.doors, this.doorsWant, 4, dt);
    this.peep = (this.peep ?? 6) - dt;
    if (this.peep < 0) {
      this.peep = 8 + Math.random() * 5;
      if (this.puppy.state === 'home' && this.doorsWant === 0 && !this.game.scripted) {
        this.rattle = 0.5;
        const loud = Math.max(0.15, this.loudness(BARN.x, BARN.z));
        this.game.sound.play('thud', { volume: 0.3 * loud, pitch: 1.6 });
        setTimeout(() => this.game.sound.play('yip', { pitch: 1.8, volume: 0.4 * loud }), 300);
      }
    }
    this.rattle = Math.max(0, (this.rattle ?? 0) - dt);
    const shake = 0.05 * Math.sin(time * 40) * this.rattle;
    const [left, right] = this.barnDoors;
    left.rotation.y = -1.9 * this.doors - shake;
    right.rotation.y = 1.9 * this.doors + shake;
  }

  update(dt, time) {
    this.clock = time;
    this.#barnDoors(dt, time);
    this.puppy.update(dt);
    this.cow.update(dt);
    this.ewe.update(dt);
    for (const lamb of this.lambs) lamb.update(dt);
    this.#lead(dt);
    this.hens.update(dt, time);
    // The one in the mud lets you know about it
    this.bleat = (this.bleat ?? 4) - dt;
    if (this.bleat < 0) {
      this.bleat = 6 + Math.random() * 5;
      const { x, z } = this.things.mud;
      if (this.lambs[1].state === 'stuck') this.game.sound.play('baa', { pitch: 1.65, volume: 0.15 + 0.6 * this.loudness(x, z, 14) });
    }
    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
  }
}
