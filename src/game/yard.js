import * as THREE from 'three';
import { Place } from './place.js';
import { Puppy, bootDen } from './puppy.js';

// Screen directions: -X is back left (the house), -Z is back right (the fence).
// The two near sides only get a low hedge, so nothing hides the pug.
const DOOR = { x: -5.1, z: 1.5 };
const FENCE_Z = -5.6;
const GAP_X = 4.5;
const SPRAY_REACH = 1.75;
const STEAKS = 3;
const FLIGHT = 0.9; // seconds from grill to grass

const THINGS = {
  boots: { at: [-6.05, 3.7], turn: -0.2, solid: 0.35, reach: 1.15, tap: [0.75, 0.4] },
  tree: { at: [-4.7, -3.7], turn: 0.6, solid: 0.42, reach: 1.25, tap: [1.1, 1.0] },
  barbecue: { at: [-1.6, -4.1], solid: 0.55, reach: 1.35, tap: [0.95, 1.3] },
  flowers: { model: 'bed', at: [1.5, -4.6], box: [1.55, 0.55], reach: 1.25, tap: [1.2, 0.5] },
  sprinkler: { at: [1.8, 0.9], turn: 0.4, solid: 0.2, reach: 1.05, tap: [0.6, 0.25] },
  sausage: { at: [5.5, 3.0], turn: 0.7, reach: 0.95, tap: [0.6, 0.15] },
  duck: { model: 'dirt', at: [-2.4, 3.6], turn: 0.3, reach: 0.8, tap: [0.8, 0.15] },
  amazing: { model: 'dirt', at: [GAP_X, FENCE_Z + 0.45], turn: 1.2, reach: 0.85, tap: [0.95, 0.8] },
};
const BUSHES = [[5.75, 1.9, 0.4, 1], [-3.3, -4.75, 2.2, 0.8], [6.0, -2.3, 1.2, 0.9], [-4.2, 4.75, 3.6, 0.75]];
const STONES = [[-4.6, 1.5], [-3.5, 1.35], [-2.4, 1.0], [-1.3, 0.75], [-0.2, 0.6]];

const HINGE = new THREE.Vector3(-1, 0, 1).normalize(); // the grill's lid opens away from us

export class Yard extends Place {
  bounds = { minX: -6.4, maxX: 6.3, minZ: -5.1, maxZ: 4.9 };
  view = { minX: -4, maxX: 4.2, minZ: -3.4, maxZ: 3.2 };
  sky = '#bfe0d8';
  outside = { seed: 11, top: '#6fbdea', ground: '#93bf66', things: ['home', 'tree', 'tree', 'bush'] };
  sun = { color: '#fff3de', from: [7, 14, 3] };
  starts = {
    home: { x: DOOR.x, z: DOOR.z, turn: 0 },
    street: { x: GAP_X, z: -4, turn: -Math.PI / 2 },
  };

  gapOpen = 0;

  arrived() {
    this.puppy.tuckIn();
  }
  steaks = []; // out of the grill and not picked up yet
  lid = 0; // how far up it is, 0 to 1
  wet = 0;
  squeaking = 0;

  constructor(kit, game) {
    super(kit, game);
    this.slab(14.6, 11.5, -0.1, 0, '#93bf66', '#a9785a');
    this.slab(14.6, 3.4, -0.1, -7.45, '#b9b3ab', '#a39b92', -0.02); // the sidewalk past the fence
    for (const p of [[-1, -1.8, 1.5], [3.6, -1.6, 1.2], [-4.2, -1, 0.9], [3.2, 3.4, 1.4], [0.2, 3.3, 0.8]]) this.patch(...p, '#9fca72');
    STONES.forEach(([x, z], i) => this.put('stone', x, z, i * 1.3, 0.9 + 0.1 * (i % 2)));

    this.put('house', -6.9, 0);
    for (let x = -6.5; x < 7; x++) if (x !== GAP_X) this.put('fence', x, FENCE_Z);
    this.gap = this.put('gap', GAP_X, FENCE_Z);
    // Hedges along the back and the side, meeting square in the corner
    this.hedgeRow(-6.96, 6.95 + 0.28, 5.5);
    this.hedgeRow(-5.56, 5.5 + 0.28, 6.95, true);
    this.put('can', 3.6, -4.75, 0.5);
    this.solids.set('can', { x: 3.6, z: -4.75, r: 0.35 });
    this.solids.set('step', { x: -6.3, z: DOOR.z, hx: 0.6, hz: 1.3 });
    BUSHES.forEach(([x, z, turn, scale], i) => {
      this.put('bush', x, z, turn, scale);
      this.solids.set(`bush${i}`, { x, z, r: 0.6 * scale });
    });

    this.addThings(THINGS);
    this.puppy = new Puppy(game.babies.blue, bootDen(this.things.boots.object), { game, place: this, pic: 'puppy' });
    this.things.amazing.object.scale.set(0.85, 0.6, 0.7); // just worn earth, until it's worth digging
    this.ready();
    this.grass(420, { minX: -6, maxX: 6.6, minZ: -5.2, maxZ: 5 }, [
      ...STONES.map(([x, z]) => [x, z, 0.6]),
      ...['duck', 'amazing'].map((id) => [this.things[id].x, this.things[id].z, 0.75]),
    ]);
  }

  special = {
    boots: async () => {
      const { pug, found, hud } = this.game;
      const { puppy } = this;
      await pug.sniff(0.4);
      const isNew = found('boots');
      if (puppy.out) {
        hud.think(['puppy', 'arrow', 'boots'], 2);
        await puppy.goHome();
        return;
      }
      // Beside the pug, on whichever side there's room
      const sides = [1.1, -1.1].map((z) => pug.localToWorld(new THREE.Vector3(0.25, 0, z)));
      const to = sides.find((p) => this.paths.free(p.x, p.z)) ?? pug.localToWorld(new THREE.Vector3(-1, 0, 0));
      await puppy.comeOut(to, isNew ? 1.4 : 0);
    },

    barbecue: async () => {
      const { pug, found, hud } = this.game;
      await pug.sniff(0.5);
      const isNew = found('barbecue');
      if (this.steaks.length) { // pick those up first
        hud.think(['steak', 'heart'], 2.5);
        return;
      }
      this.#serve();
      pug.excite(0.5);
      await pug.perform('hop');
      setTimeout(() => hud.think(['steak', 'heart'], 3), isNew ? 900 : 0);
    },

    ...Object.fromEntries(Array.from({ length: STEAKS }, (_, i) => [`steak${i}`, () => this.#pickUpSteak(`steak${i}`)])),

    tree: async () => {
      const { pug, squirrel, found, hud } = this.game;
      await pug.sniff(0.3);
      if (!found('tree')) hud.think(['squirrel'], 2);
      if (squirrel.state !== 'tree') return;
      squirrel.bolt();
      await pug.perform('bark');
    },

    sausage: async () => {
      const { pug, story, found, celebrate } = this.game;
      if (story.found.has('sausage')) return; // eaten while this tap was waiting
      const { object } = this.things.sausage;
      await pug.perform('eat', { onProgress: (t) => this.eat(object, t, { crumbs: ['#c86846', '#f2ad8c'] }) });
      this.remove(object);
      this.retire('sausage');
      found('sausage');
      await celebrate();
      await this.#windChanges();
    },

    duck: async () => {
      const { pug, story, found, celebrate } = this.game;
      if (story.found.has('duck')) return this.#squeak();
      const dug = this.things.duck;
      const from = { x: dug.x, z: dug.z };
      await pug.perform('dig', {
        onProgress: (t) => {
          this.#fling(t);
          this.#digOut('duck', t);
          if (t < 0.7) return;
          const u = (t - 0.7) / 0.3;
          if (!this.duck) {
            this.duck = this.put('duck', from.x, from.z, -0.6, 1.15);
            this.game.sound.play('squeak');
          }
          this.duck.position.set(from.x + u, 3.2 * u * (1 - u) + 0.02, from.z - 0.35 * u);
          this.duck.rotation.x = u * Math.PI * 2;
        },
      });
      this.#duckLies();
      found('duck');
      await celebrate();
      await this.#windChanges();
    },

    amazing: async () => {
      const { pug, walker, story, found, hud, squirrel, setScripted, enter } = this.game;
      if (!story.canEscape) {
        await pug.sniff(0.2);
        hud.think(story.thought);
        return;
      }
      setScripted(true);
      // Too small for the big wide world
      this.puppy.goHome();
      // This is as far as the squirrel goes
      if (squirrel.goodbye()) {
        await walker.face(squirrel.tree);
        await new Promise((r) => { this.later = { left: 1.1, r }; });
        await walker.face(this.things.amazing);
      }
      // The hole is only dug once
      if (!story.found.has('amazing')) {
        await pug.perform('dig', { onProgress: (t) => { this.#fling(t); this.#digOut('amazing', t); } });
        found('amazing');
      }
      this.leaving = true;
      this.game.sound.play('creak');
      await walker.goTo({ x: GAP_X, z: -7.4 }, { direct: true });
      await enter('street', 'yard');
      this.leaving = false;
    },
  };

  /** Up goes the lid, and out they fly. */
  #serve() {
    const { pug, sound } = this.game;
    const { x, z } = this.things.barbecue;
    this.lidUp = 2.4;
    sound.play('lid');
    const spots = [];
    for (let i = 0; i < STEAKS; i++) {
      let to = null;
      for (let tries = 0; tries < 300 && !to; tries++) {
        // On the open lawn in front, where the pug can get at them
        const a = Math.random() * Math.PI, r = 1.7 + Math.random() * 2.2;
        const p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
        const clear = (q, far) => Math.hypot(q.x - p.x, q.z - p.z) > far;
        if (this.paths.free(p.x, p.z) && clear(pug.position, 0.8) && spots.every((s) => clear(s, tries < 200 ? 1.25 : 0.9)) && Object.values(this.things).every((t) => !t.hit.parent || clear(t, 1.1))) to = p;
      }
      to ??= { x: x + (i - 1) * 0.95, z: z + 2.4 };
      spots.push(to);
    }
    spots.forEach((to, i) => {
      const id = `steak${i}`;
      // Turned so there's room to stand at the end that gets eaten first
      // without treading on the others
      let turn = 0, stand, most = -1;
      for (let tries = 0; tries < 32; tries++) {
        const a = Math.random() * Math.PI * 2, p = { x: to.x + Math.cos(a) * 0.92, z: to.z - Math.sin(a) * 0.92 };
        const room = Math.min(...spots.map((s) => (s === to ? 9 : Math.hypot(s.x - p.x, s.z - p.z))));
        if (this.paths.free(p.x, p.z) && room > most) [turn, stand, most] = [a, p, room];
      }
      this.addThings({ [id]: { model: 'steak', at: [to.x, to.z], turn, stand, reach: 0.92, tap: [0.5, 0.15] } });
      const { object, hit } = this.things[id];
      hit.userData.onTap = () => this.#pickUpSteak(id); // a tap and it's in the backpack
      object.scale.setScalar(1.15);
      object.visible = false;
      this.steaks.push({ id, object, to, t: -0.45 - i * 0.22, spin: 1 + Math.floor(Math.random() * 2) });
    });
  }

  #grill(dt) {
    const { sound, fx } = this.game;
    const { x, z, object } = this.things.barbecue;
    this.lidUp = Math.max(0, (this.lidUp ?? 0) - dt);
    const up = this.lidUp > 0 ? 1 : 0;
    if (this.lid !== up) {
      this.lid = THREE.MathUtils.clamp(this.lid + Math.sign(up - this.lid) * dt * (up ? 5 : 2.6), 0, 1);
      for (const part of ['bbq_lid', 'bbq_knob']) object.getObjectByName(part).quaternion.setFromAxisAngle(HINGE, 1.5 * THREE.MathUtils.smoothstep(this.lid, 0, 1));
      if (this.lid === 0) sound.play('thud', { volume: 0.5, pitch: 1.4 });
    }
    if (this.lid > 0.5 && Math.random() < dt * 14) fx.smoke.emit(1, new THREE.Vector3(x, 1.75, z), new THREE.Vector3(0, 1, 0), { wild: 0.5, life: 1.3 });

    for (const s of this.steaks) {
      if (s.landed) continue;
      const before = s.t;
      s.t += dt;
      if (s.t < 0) continue;
      if (before < 0) {
        s.object.visible = true;
        sound.play('pop', { pitch: 0.9 + Math.random() * 0.4 });
      }
      const u = Math.min(1, s.t / FLIGHT), after = s.t - FLIGHT;
      const bounce = after > 0 ? Math.abs(Math.sin(after * 9)) * 0.3 * Math.exp(-after * 5) : 0;
      s.object.position.set(THREE.MathUtils.lerp(x, s.to.x, u), THREE.MathUtils.lerp(1.65, 0.02, u) + 5 * u * (1 - u) + bounce, THREE.MathUtils.lerp(z, s.to.z, u));
      s.object.rotation.x = u * s.spin * Math.PI * 2;
      if (before < FLIGHT && s.t >= FLIGHT) {
        sound.play('plop', { volume: 0.5 });
        fx.smoke.emit(3, new THREE.Vector3(s.to.x, 0.15, s.to.z), new THREE.Vector3(0, 0.5, 0), { wild: 0.4, life: 0.9 });
      }
      if (after > 0.8) {
        s.landed = true;
        s.object.position.y = 0.02;
        s.object.rotation.x = 0;
      }
    }
  }

  /** Tapped: not for now, but into the backpack, to do tricks for later. */
  async #pickUpSteak(id) {
    const { pug, hud, celebrate, collect } = this.game;
    const steak = this.steaks.find((s) => s.id === id && s.landed);
    if (!steak || steak.eaten) return; // still flying, or already gone
    steak.eaten = true;
    this.retire(id);
    collect('steak', steak.object.getWorldPosition(new THREE.Vector3()));
    this.remove(steak.object);
    this.steaks = this.steaks.filter((s) => s !== steak);
    pug.excite(0.15);
    if (this.steaks.length) return;
    hud.think(['steak', 'heart'], 2.5); // all three!
    await celebrate();
  }

  /** Both finds made: a new scent drifts in over the fence. */
  async #windChanges() {
    const { pug, story, hud, showTrail } = this.game;
    if (!story.canEscape || story.found.has('amazing') || this.told) return;
    this.told = true;
    await pug.perform('bigSniff');
    story.sniffed = true;
    showTrail('amazing', 14);
    hud.think(['swirl']);
  }

  #duckLies() {
    const t = this.things.duck;
    this.moveThing('duck', this.duck.position.x, this.duck.position.z, 0.25);
    t.hit.scale.setScalar(0.75);
    t.reach = 0.95;
  }

  restore({ found, canEscape }) {
    const { sausage, duck } = this.things;
    if (found.has('sausage')) {
      this.remove(sausage.object);
      this.retire('sausage');
    }
    if (found.has('duck')) {
      this.#digOut('duck', 1);
      this.duck = this.put('duck', duck.x + 1, duck.z - 0.35, -0.6, 1.15);
      this.duck.position.y = 0.02;
      this.#duckLies();
    }
    if (found.has('amazing')) this.#digOut('amazing', 1);
    this.told = canEscape;
  }

  #squeak() {
    this.squeaking = 0.5;
    this.game.sound.play('squeak');
    this.game.pug.excite(0.3);
    this.game.hud.think(['duck', 'heart'], 2);
  }

  #fling(t) {
    const { pug, fx } = this.game;
    if (t < 0.12 || t > 0.88 || Math.random() > 0.55) return;
    const back = new THREE.Vector3(-2.6, 2.2, 0).applyQuaternion(pug.quaternion);
    fx.dirt.emit(3, pug.localToWorld(new THREE.Vector3(0.45, 0.08, 0)), back, { wild: 1.4, life: 0.7 });
  }

  #digOut(id, amount) {
    const t = this.things[id];
    t.hole ??= this.put('hole', t.x, t.z, 0.4);
    t.hole.scale.setScalar(0.25 + 0.8 * amount);
    t.hole.position.y = 0.005;
    t.object.visible = amount < 0.3;
  }

  /** A sneeze in the lavender blows the petals off. */
  sneezed() {
    const { pug, fx } = this.game;
    const { x, z } = this.things.flowers;
    if (Math.hypot(pug.position.x - x, pug.position.z - z) > 2.4) return;
    const nose = pug.head.getWorldPosition(new THREE.Vector3());
    fx.petals.emit(36, new THREE.Vector3(nose.x, 0.8, z), new THREE.Vector3(0, 1.4, -0.6), { wild: 2.6, life: 1.5 });
  }

  update(dt, time) {
    this.#sprinkle(dt, time);
    this.puppy.update(dt);
    this.#grill(dt);
    if (this.later && (this.later.left -= dt) <= 0) {
      const { r } = this.later;
      this.later = null;
      r();
    }
    const target = this.leaving ? 1 : 0;
    if (this.gapOpen !== target) {
      this.gapOpen = THREE.MathUtils.clamp(this.gapOpen + Math.sign(target - this.gapOpen) * dt * 3, 0, 1);
      swingGap(this.gap, this.gapOpen);
    }
    if (this.squeaking > 0) {
      this.squeaking = Math.max(0, this.squeaking - dt);
      this.duck.scale.set(1.15, 1.15 * (1 - 0.45 * Math.abs(Math.sin(this.squeaking * 12.6))), 1.15);
    }
  }

  #sprinkle(dt, time) {
    const { pug, walker, fx, sound } = this.game;
    const { x, z, object } = this.things.sprinkler;
    sound.loop('sprinkler', this.loudness(x, z, 8));
    const a = time * 2.4;
    object.getObjectByName('sprinkler_arm').rotation.y = a;
    for (const way of [a, a + Math.PI]) {
      const dir = new THREE.Vector3(Math.cos(way + object.rotation.y), 0, -Math.sin(way + object.rotation.y));
      fx.water.emit(1, new THREE.Vector3(x, 0.38, z).addScaledVector(dir, 0.3), dir.multiplyScalar(1.9).setY(2.3), { wild: 0.3, life: 0.85 });
    }
    if (Math.hypot(pug.position.x - x, pug.position.z - z) < SPRAY_REACH) {
      this.wet = Math.min(1.5, this.wet + dt);
    } else if (this.wet > 0.5 && !pug.busy && !walker.walking) {
      // Out of the spray and standing still: shake it all off
      this.wet = 0;
      pug.perform('shake', {
        onProgress(t) {
          if (t < 0.65 && Math.random() < 0.2) sound.play('splash');
          if (t < 0.65) fx.water.emit(2, pug.localToWorld(new THREE.Vector3(0.1, 0.6, 0)), new THREE.Vector3(0, 0.8, 0), { wild: 4.5, life: 0.5 });
        },
      });
    }
  }
}

/** Swing the loose pickets aside on their nails. `amount` 0 to 1. */
export function swingGap(gap, amount) {
  const eased = THREE.MathUtils.smoothstep(amount, 0, 1);
  for (const [name, turn] of [['gap_1', -1.38], ['gap_2', -1.24], ['gap_3', 1.38]]) {
    const board = gap.getObjectByName(name);
    board.rotation.z = turn * eased;
    board.position.z = (name === 'gap_2' ? 0.2 : 0.1) * Math.min(1, eased * 4);
  }
}
