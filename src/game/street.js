import * as THREE from 'three';
import { Cat } from './cat.js';
import { Hydrant } from './hydrant.js';
import { Place, matte, repaint } from './place.js';
import { Puppy, YELLOW, mailboxDen } from './puppy.js';
import { Skater, wrap } from './skating.js';
import { swingGap } from './yard.js';

// Houses along the back (-Z), then the sidewalk, then the road at the front.
const FRONT = -3.05; // where front gardens meet the sidewalk
const HOUSE_Z = -5.7;
const CURB = 0;
const GAP_X = -10.4;
const GATE = { x: 9.35, hinge: 8.56 };
const PILLAR = { x: 8.1, top: 2.0 };
const BOARD = { x: -7.2, z: -1.35 };
const SKATE = { x: 11.1, minZ: -2.6, maxZ: 3.9 }; // the sidewalk and the road
const LONELY = 10; // seconds the skateboard waits before it goes back where it started
const FISH_AT = { x: 8.5, z: -0.85 };
const GIFT = { x: 8.6, z: -1.5 }; // where the cat gets its dinner
// Across the screen from left to right, so both of them are seen from the side
const beside = (far) => ({ x: GIFT.x + far * 0.707, z: GIFT.z - far * 0.707 });
const TOWARDS_ROAD = -Math.PI / 2; // turns a model's front from +X to +Z
const { lerp } = THREE.MathUtils;

const THINGS = {
  doormat: { at: [-4.1, -4.35], turn: TOWARDS_ROAD, reach: 0.9, tap: [0.9, 0.5] },
  car: { at: [-0.35, -5.0], turn: TOWARDS_ROAD, box: [1.0, 2.0], reach: 2.75, tap: [1.5, 0.9] },
  mailbox: { at: [-2.5, -0.5], turn: TOWARDS_ROAD, solid: 0.2, reach: 1.05, stand: { x: -3.8, z: -0.5 }, tap: [0.75, 1.1] },
  hydrant: { at: [2.5, -0.45], turn: TOWARDS_ROAD, solid: 0.28, reach: 1.1, stand: { x: 1.4, z: -0.5 }, tap: [0.65, 0.5] },
  drain: { at: [0.1, 0.5], reach: 0.95, tap: [0.75, 0] },
  skateboard: { at: [BOARD.x, BOARD.z], reach: 1.05, tap: [0.85, 0.2] },
  fish: { at: [5.7, -1.55], turn: 0.7, reach: 1.25, tap: [0.95, 1.2] },
  cat: { model: null, at: [PILLAR.x, FRONT], reach: 1.5, tap: [0.85, 2.0] },
  alley: { model: null, at: [GATE.x, FRONT], reach: 1.1, tap: [0.85, 0.8] },
  home: { model: null, at: [GAP_X, FRONT], reach: 1.1, tap: [0.9, 0.9] },
};

export class Street extends Place {
  bounds = { minX: -11.5, maxX: 11.5, minZ: -4.6, maxZ: 3.9 };
  view = { minX: -8.8, maxX: 8.8, minZ: -2.4, maxZ: 1.2 };
  sky = '#c6dff0';
  outside = { seed: 23, top: '#6bb6ec', ground: '#93bf66', things: ['home', 'home', 'tree', 'bush'], road: true };
  sun = { color: '#ffedcb', from: [4, 13, 7] };
  starts = {
    yard: { x: GAP_X, z: -1.7, turn: -Math.PI / 2 },
    park: { x: GATE.x, z: -1.8, turn: -Math.PI / 2 },
  };

  curb = CURB + 0.08; // where a skateboard has to jump
  gateOpen = 0;
  shake = 0;
  jobs = [];

  constructor(kit, game) {
    super(kit, game);
    this.#ground();
    this.#row();
    this.addThings(THINGS);

    this.bins = [this.put('bin', 5.7, -1.55), this.put('bin', 6.55, -1.95, 1)];
    this.solids.set('bin0', { x: 5.7, z: -1.55, r: 0.42 });
    this.solids.set('bin1', { x: 6.55, z: -1.95, r: 0.42 });
    this.things.fish.object.position.y = 1.43;

    this.cat = new Cat(kit.getObjectByName('cat').clone());
    this.cat.onSound = (name) => this.#catSound(name);
    this.cat.position.set(PILLAR.x, PILLAR.top, FRONT);
    this.cat.rotation.y = TOWARDS_ROAD + 0.35;
    this.cat.scale.setScalar(1.25);
    this.add(this.cat);

    this.hydrant = new Hydrant(this.things.hydrant, this, game);
    this.add(this.hydrant);

    // The mailbox has a lodger, with a skateboard of its own
    const board = kit.getObjectByName('skateboard').clone();
    repaint(board, { deck: YELLOW, wheel: '#ff6f7d' });
    this.puppy = new Puppy(game.babies.yellow, mailboxDen(this.things.mailbox.object), {
      game, place: this, pic: 'puppy2', board, gear: ['helmet', 'shades'].map((n) => kit.getObjectByName(n).clone()),
    });
    this.ready();
    const lawn = { minZ: -5.4, maxZ: FRONT - 0.1 };
    this.grass(150, { minX: -8.4, maxX: -1.7, ...lawn }, [[-4.1, -4.2, 0.9], [-4.1, -3.3, 0.7]]);
    this.grass(130, { minX: 1.1, maxX: 7.1, ...lawn }, [[2.9, -4.2, 0.9], [2.9, -3.3, 0.7]]);
  }

  heightAt(x, z) {
    return -0.13 * THREE.MathUtils.smoothstep(z, CURB - 0.05, CURB + 0.22);
  }

  #ground() {
    this.slab(24, 5.2, 0, FRONT - 2.6, '#93bf66', '#a9785a');
    this.slab(24, -FRONT + CURB, 0, (FRONT + CURB) / 2, '#d3ccc1', '#a39b92', 0.002);
    this.slab(24, 0.16, 0, CURB + 0.02, '#ece6dc', '#c9c1b5', 0.012);
    this.slab(24, 4.5, 0, CURB + 2.25, '#8d8f98', '#6d6f78', -0.13);
    this.slab(3.0, 2.8, -0.35, FRONT - 1.3, '#c3bcb2', '#a39b92', 0.006); // driveway
    this.slab(1.9, 5.2, GATE.x, FRONT - 2.6, '#c3bcb2', '#a39b92', 0.006); // alley
    for (const x of [-4.1, 2.9]) this.slab(1.3, 2.6, x, FRONT - 1.2, '#c3bcb2', '#a39b92', 0.005); // garden paths

    const line = (w, d, x, z, color, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), matte(color));
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.add(m);
    };
    for (let x = -10; x <= 10; x += 2) line(0.035, -FRONT - 0.1, x, FRONT / 2, '#b9b1a5', 0.006);
    for (let x = -10.8; x <= 11; x += 2.4) line(1.2, 0.16, x, 3.1, '#f3e6bd', -0.126);
    // Hopscotch, in chalk
    const chalk = ['#f7b5c4', '#b5dcf2', '#fbe3a0'];
    [[0, 0], [1, 0], [2, -0.5], [2, 0.5], [3, 0], [4, -0.5], [4, 0.5], [5, 0]].forEach(([i, side], n) => {
      const x = -6.9 + i * 0.52, z = -2.35 + side * 0.5;
      line(0.48, 0.48, x, z, chalk[n % 3], 0.009);
      line(0.38, 0.38, x, z, '#d3ccc1', 0.011);
    });
    this.patch(-4.6, 1.5, 0.6, '#a3bccb', -0.122); // a puddle
  }

  #row() {
    // The back of the pug's own yard, with the gap just squeezed through
    for (const x of [-11.4, -9.4]) this.put('fence', x, FRONT);
    this.gap = this.put('gap', GAP_X, FRONT);
    swingGap(this.gap, 1);
    this.put('tree', -10.9, -5.9, 2, 0.85);
    this.solids.set('yard', { x: -10.4, z: -4.3, hx: 1.55, hz: 1.2 });

    this.put('home', -5.45, HOUSE_Z, TOWARDS_ROAD);
    const pink = this.put('home', 4.25, HOUSE_Z, TOWARDS_ROAD);
    repaint(pink, { siding: '#f2b8a8', board: '#e2a192', roof: '#6d7f8c', door: '#6fa287' });
    const mat = this.put('doormat', 2.9, -4.35, TOWARDS_ROAD);
    repaint(mat, { rug: '#6f8f7a' });
    for (const [x, z, turn, s] of [[-7.6, -4.7, 0.5, 0.75], [-2.4, -4.6, 2.1, 0.6], [6.3, -4.7, 1.1, 0.7], [1.6, -4.7, 3, 0.55]]) {
      this.put('bush', x, z, turn, s);
      this.solids.set(`bush${x}`, { x, z, r: 0.6 * s });
    }

    for (const x of [10.65, 11.55]) this.put('wall', x, FRONT);
    this.put('wall', 7.4, FRONT);
    this.put('pillar', PILLAR.x, FRONT);
    this.put('pillar', 10.4, FRONT);
    this.gate = this.put('gate', GATE.hinge, FRONT, 0, 1);
    this.put('tree', 11.2, -5.2, 0.4, 0.8);
    this.solids.set('wall', { x: 9.4, z: FRONT - 0.9, hx: 2.6, hz: 1.22 });
    for (const [x, z] of [[-11.4, -0.4], [1.35, -2.85]]) { // never in front of anything
      this.put('lamp', x, z, TOWARDS_ROAD);
      this.solids.set(`lamp${x}`, { x, z, r: 0.18 });
    }
  }

  // --- What happens at things ---------------------------------------------------

  special = {
    hydrant: async () => {
      const { pug, found, hud } = this.game;
      await pug.sniff(0.4);
      if (!found('hydrant') && this.hydrant.running) hud.think(['hydrant', 'heart'], 2);
      if (this.hydrant.running) return;
      await this.hydrant.burst();
      pug.excite(0.5);
      await pug.perform('flinch');
      if (!pug.held) await pug.perform('bark');
    },

    mailbox: async () => {
      const { pug, found, hud } = this.game;
      const { puppy } = this;
      await pug.sniff(0.3);
      const isNew = found('mailbox');
      if (puppy.out) {
        hud.think(['puppy2', 'arrow', 'mailbox'], 2);
        await puppy.goHome();
        return;
      }
      await puppy.comeOut({ x: -2.5, z: 0.95 }, isNew ? 1.4 : 0);
    },

    cat: async () => {
      const { pug, story, hud, found } = this.game;
      if (story.did.has('friends')) {
        pug.excite(0.3);
        this.#love();
        return;
      }
      if (story.did.has('carrying')) return this.#giveFish();
      await pug.perform('bark');
      this.cat.hiss();
      await pug.perform('flinch');
      story.did.add('metCat');
      found('cat');
      hud.speak(['fish', 'heart'], () => this.#catTop(), 5);
      setTimeout(() => this.#catSound('mrrow'), 900);
    },

    alley: async () => {
      const { pug, walker, story, hud, setScripted, enter } = this.game;
      if (!story.did.has('friends')) {
        await pug.sniff(0.1);
        this.cat.hiss();
        hud.speak(['fish', 'heart'], () => this.#catTop(), 4);
        setTimeout(() => this.#catSound('mrrow'), 900);
        return;
      }
      setScripted(true);
      this.puppy.goHome();
      this.cat.walk([{ x: GATE.x, z: -7.2 }], 1.7).then(() => this.cat.face(GATE.x, 0));
      await walker.goTo({ x: GATE.x, z: -2.2 }, { direct: true });
      await walker.goTo({ x: GATE.x, z: -4.6 }, { direct: true });
      await enter('park', 'street');
    },

    home: async () => {
      const { pug, walker, story, hud, setScripted, enter } = this.game;
      if (story.did.has('carrying')) {
        hud.think(story.thought); // the fish is for the cat
        await pug.perform('flinch');
        return;
      }
      setScripted(true);
      this.puppy.goHome();
      await walker.goTo({ x: GAP_X, z: -4.2 }, { direct: true });
      await enter('yard', 'street');
    },

    fish: async () => {
      const { pug, story, hud, found } = this.game;
      const { object } = this.things.fish;
      if (pug.held || story.did.has('friends')) return;
      if (story.did.has('fishDown')) {
        await pug.perform('reachDown', { onProgress: (t) => { if (t > 0.5 && !pug.held) pug.hold(object); } });
        story.did.add('carrying');
        this.retire('fish');
        found('fish');
        hud.think(story.thought, 5);
        return;
      }
      await pug.perform('hop');
      const isNew = found('fish');
      setTimeout(() => hud.think(story.thought, 5), isNew ? 2100 : 0);
    },

    skateboard: () => this.#ride(),
  };

  // --- Skateboarding -------------------------------------------------------------

  /** Hop on. From here the player steers, until they hop off or hit something. */
  async #ride() {
    const { pug, walker, hud, sound, setScripted } = this.game;
    setScripted(true);
    hud.hush();
    const board = this.things.skateboard;
    await walker.face(board);
    const heading = board.object.rotation.y;
    this.surfing = true;
    const skate = new Skater({ pug, board: board.object, place: this, game: this.game, heading });
    // Only a pug that has learned to stand on its hind legs can ride standing up, and steer.
    // Any other pug crouches on all fours and rolls wherever the board goes: straight into the bins
    skate.wild = !this.game.school.knows('stand');
    const to = pug.rotation.y + wrap(heading - (skate.wild ? 0 : (skate.side * Math.PI) / 2) - pug.rotation.y);
    const start = pug.position.clone(), facing = pug.rotation.y;
    await this.#job(0.5, (u) => {
      const ground = this.heightAt(board.x, board.z);
      pug.position.set(lerp(start.x, board.x, u), lerp(start.y, ground + skate.deck, u) + 0.75 * u * (1 - u), lerp(start.z, board.z, u));
      pug.rotation.y = lerp(facing, to, u);
    });
    this.#gearUp();
    pug.upright = skate.wild ? 0 : skate.side;
    pug.surfing = 1;
    sound.play('thud', { volume: 0.5, pitch: 1.6 });
    sound.music('skate'); // turn it up
    this.skate = skate;
  }

  /** Back from somewhere else: the board has had plenty of time to go home. */
  arrived() {
    this.lonely = LONELY;
    this.puppy.tuckIn();
    this.hydrant.reset();
  }

  /** Left lying about, the board pops back to where it lives. */
  #boardGoesHome(dt) {
    const { x, z, object } = this.things.skateboard;
    const away = Math.hypot(x - BOARD.x, z - BOARD.z) > 0.5;
    // Not while it's being ridden, or the pug is on its way to it
    if (!away || this.surfing || this.game.heading === 'skateboard') {
      this.lonely = 0;
      return;
    }
    this.lonely = (this.lonely ?? 0) + dt;
    if (this.lonely < LONELY) return;
    this.lonely = 0;
    const { sound, fx } = this.game;
    const puff = (px, pz) => {
      fx.dust.emit(14, new THREE.Vector3(px, this.heightAt(px, pz) + 0.2, pz), new THREE.Vector3(0, 0.8, 0), { wild: 1.8, life: 0.6 });
      fx.sparks.emit(10, new THREE.Vector3(px, this.heightAt(px, pz) + 0.3, pz), new THREE.Vector3(0, 1.2, 0), { wild: 1.8, life: 0.7 });
    };
    puff(x, z);
    puff(BOARD.x, BOARD.z);
    sound.play('pop', { volume: Math.max(0.15, this.loudness(x, z), this.loudness(BOARD.x, BOARD.z)) });
    object.position.set(BOARD.x, this.heightAt(BOARD.x, BOARD.z), BOARD.z);
    object.rotation.set(0, 0, 0);
    this.moveThing('skateboard', BOARD.x, BOARD.z);
  }

  get riding() {
    return Boolean(this.skate);
  }

  /** Where the player is pointing, or null to coast. Called all the time while riding. */
  steer(target) {
    if (this.skate && !this.skate.wild) this.skate.target = target;
  }

  /** Somewhere this pug's skateboard can go: the sidewalk and the road, but not over the other pug. */
  skateable(x, z, pug) {
    if (this.puppy.out) {
      const other = pug === this.puppy.pug ? this.game.pug : this.puppy.pug;
      const gap = (p) => Math.hypot(p.x - other.position.x, p.z - other.position.z);
      if (gap({ x, z }) < Math.min(0.75, gap(pug.position) - 1e-4)) return false;
    }
    return z > SKATE.minZ && z < SKATE.maxZ && Math.abs(x) < SKATE.x && this.paths.free(x, z);
  }

  #skateAlong(dt) {
    const { sound, walker, story } = this.game;
    const s = this.skate;
    if (s.wild) { // aimed past the nearest bin, so it never slows down before it gets there
      const bin = this.bins.reduce((a, b) => (Math.hypot(s.x - b.position.x, s.z - b.position.z) < Math.hypot(s.x - a.position.x, s.z - a.position.z) ? b : a));
      const dx = bin.position.x - s.x, dz = bin.position.z - s.z, far = Math.hypot(dx, dz) || 1;
      s.target = { x: bin.position.x + (dx / far) * 2, z: bin.position.z + (dz / far) * 2 };
    }
    const top = 6.2 * Math.min(1.4, walker.boost);
    let wx = 0, wz = 0;
    if (s.target) {
      const dx = s.target.x - s.x, dz = s.target.z - s.z, far = Math.hypot(dx, dz);
      const want = Math.min(top, Math.max(0, far - 0.45) * 2.3);
      if (far > 0.01) [wx, wz] = [(dx / far) * want, (dz / far) * want];
    }
    s.push(dt, wx, wz, s.target ? 3.2 : 1.1);

    // The bins are just asking for it, and a pug that can't steer always finds them
    const near = this.bins.some((b) => Math.hypot(s.x - b.position.x, s.z - b.position.z) < 1.15);
    if (near && (s.wild ? s.speed > 0.6 : !story.did.has('fishDown') && s.speed > 1.1)) return void this.#wipeOut();

    s.roll(dt);
    sound.loop('roll', s.air > 0 || s.speed < 0.2 ? 0 : 0.2 + 0.8 * Math.min(1, s.speed / 6));
  }

  /** Off the board, gear off, back on four feet. */
  #stepOff() {
    const { pug, sound } = this.game;
    const { x, z, heading } = this.skate;
    this.skate = null;
    pug.surfing = 0;
    pug.wind = 0;
    sound.loop('roll', 0);
    sound.music('street');
    const board = this.things.skateboard;
    board.object.position.set(x, this.heightAt(x, z), z);
    board.object.rotation.set(0, heading, 0);
    this.moveThing('skateboard', x, z);
    // Somewhere clear beside it
    for (let i = 0; i < 16; i++) {
      const a = heading + Math.PI / 2 + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 8);
      const p = { x: x + Math.cos(a) * 0.9, z: z - Math.sin(a) * 0.9 };
      if (this.paths.free(p.x, p.z)) return p;
    }
    return { x, z };
  }

  async hopOff() {
    if (!this.skate) return;
    const { pug, sound, found, setScripted } = this.game;
    const spot = this.#stepOff(), from = pug.position.clone();
    sound.play('boing');
    await this.#job(0.4, (u) => pug.position.set(lerp(from.x, spot.x, u), lerp(from.y, this.heightAt(spot.x, spot.z), u) + 1.1 * u * (1 - u), lerp(from.z, spot.z, u)));
    this.surfing = false;
    pug.upright = 0;
    pug.takeOff();
    sound.play('pop');
    found('skateboard');
    setScripted(false);
  }

  /** Straight into the bins. */
  async #wipeOut() {
    const { pug, sound, hud, found, setScripted } = this.game;
    this.skate.vx = this.skate.vz = 0;
    const spot = this.#stepOff(), from = pug.position.clone();
    if (!this.game.story.did.has('fishDown')) this.#crash();
    else this.#bump(); // they're already over
    await pug.perform('tumble', {
      onProgress: (t) => {
        const u = Math.min(1, t * 1.7);
        pug.position.set(lerp(from.x, spot.x, u), lerp(from.y, this.heightAt(spot.x, spot.z), u), lerp(from.z, spot.z, u));
      },
    });
    this.surfing = false;
    this.ready();
    pug.upright = 0;
    await pug.perform('shake');
    pug.takeOff(); // ride's over
    sound.play('pop');
    found('skateboard');
    pug.excite(0.5);
    setScripted(false);
    setTimeout(() => hud.think(['fish', 'heart'], 4), 2200);
  }

  /** Safety first, and style a very close second. */
  #gearUp() {
    const { pug, sound, fx } = this.game;
    this.shades = this.kit.getObjectByName('shades').clone();
    pug.putOn(this.kit.getObjectByName('helmet').clone());
    pug.putOn(this.shades);
    sound.play('pop');
    sound.play('sticker');
    fx.sparks.emit(22, pug.position.clone().setY(1.25), new THREE.Vector3(0, 1.4, 0), { wild: 3, life: 0.7 });
  }

  /** Into the bins again, when they're already lying in the road. */
  #bump() {
    const { fx, sound } = this.game;
    sound.play('crash', { volume: 0.6 });
    this.shake = 0.6;
    this.shades.rotation.x = 0.2;
    fx.dust.emit(24, this.game.pug.position.clone().setY(0.6), new THREE.Vector3(0.8, 1.4, 0), { wild: 2.6, life: 0.7 });
  }

  #crash() {
    const { story, fx, sound } = this.game;
    story.did.add('fishDown');
    sound.play('crash');
    setTimeout(() => sound.play('lid'), 850);
    this.shake = 1;
    this.shades.rotation.x = 0.2; // a bit less cool
    this.cat.hiss();
    fx.dust.emit(40, new THREE.Vector3(5.4, 0.9, -1.5), new THREE.Vector3(1.2, 1.8, 0), { wild: 3.4, life: 0.8 });
    this.#job(0.95, this.#spill());
  }

  /** Over go the bins, and out comes the fish. Returns what to call with 0 to 1 as they go. */
  #spill() {
    const [a, b] = this.bins;
    const fish = this.things.fish.object;

    const lids = [a, b].map((bin, i) => {
      const lid = bin.getObjectByName('bin_lid');
      this.attach(lid);
      return { lid, from: lid.position.clone(), to: i ? [5.6, 0.1, -2.6] : [7.3, 0.1 - 0.13, 1.1] };
    });
    const start = fish.position.clone();
    const tip = (u) => {
      const fall = Math.min(1, u * 1.25) ** 2;
      a.position.set(THREE.MathUtils.lerp(5.7, 6.0, u), 0.42 * Math.sin((fall * Math.PI) / 2), THREE.MathUtils.lerp(-1.55, -0.5, u));
      a.rotation.set(0, 0.12 * u, (-fall * Math.PI) / 2);
      b.position.set(THREE.MathUtils.lerp(6.55, 6.5, u), 0.42 * Math.sin((fall * Math.PI) / 2), THREE.MathUtils.lerp(-1.95, -1.9, u));
      b.rotation.set((-fall * Math.PI) / 2, 0, 0);
      for (const { lid, from, to } of lids) {
        lid.position.set(THREE.MathUtils.lerp(from.x, to[0], u), THREE.MathUtils.lerp(from.y, to[1], u) + 4.4 * u * (1 - u), THREE.MathUtils.lerp(from.z, to[2], u));
        lid.rotation.x = u * Math.PI * 4;
      }
      fish.position.set(THREE.MathUtils.lerp(start.x, FISH_AT.x, u), THREE.MathUtils.lerp(start.y, 0.02, u) + 6 * u * (1 - u), THREE.MathUtils.lerp(start.z, FISH_AT.z, u));
      fish.rotation.z = u * Math.PI * 4;
    };
    this.solids.set('bin0', { x: 6.6, z: -0.55, hx: 0.65, hz: 0.45 });
    this.solids.set('bin1', { x: 6.5, z: -2.5, hx: 0.45, hz: 0.65 });
    this.moveThing('fish', FISH_AT.x, FISH_AT.z, 0.15);
    this.things.fish.reach = 0.95;
    this.things.fish.hit.scale.setScalar(0.75);
    return tip;
  }

  restore({ did }) {
    const { cat } = this, { object: fish } = this.things.fish;
    if (did.has('fishDown')) this.#spill()(1);
    if (did.has('carrying')) {
      this.game.pug.hold(fish);
      this.retire('fish');
    }
    if (did.has('friends')) {
      this.#serveFish();
      this.eat(fish, 1, { leave: true, crumbs: [] });
      this.retire('fish');
      Object.assign(cat.want, { loaf: 0, happy: 1 });
      Object.assign(cat.now, cat.want);
      cat.position.set(GATE.x, 0, -4.1);
      cat.rotation.y = TOWARDS_ROAD;
      this.gateOpen = 1;
      this.gate.rotation.y = 1.75;
      this.#followCat();
    }
    this.ready();
  }

  /** On its side, across the screen, so the bones show at the end. */
  #serveFish() {
    const { object: fish } = this.things.fish;
    fish.position.set(GIFT.x, 0.08, GIFT.z);
    fish.rotation.set(-Math.PI / 2, Math.PI / 4, 0, 'YXZ');
    fish.scale.setScalar(1);
  }

  async #giveFish() {
    const { pug, walker, story, hud, found, celebrate, showTrail, setScripted, fx } = this.game;
    setScripted(true);
    hud.hush();
    const { cat } = this;
    await walker.goTo(beside(-0.98));
    await walker.face(GIFT);
    const fish = this.things.fish.object;
    await pug.perform('reachDown', {
      onProgress: (t) => {
        if (t < 0.5 || !pug.held) return;
        pug.letGo(this);
        this.#serveFish();
      },
    });
    story.did.delete('carrying');
    await this.#wait(0.5);

    const spot = beside(0.72);
    await cat.jumpTo(new THREE.Vector3(spot.x, 0, spot.z), 0.25, 0.6);
    await cat.face(GIFT.x, GIFT.z);
    cat.want.eat = 1;
    // Picked clean: the bones stay where they are
    await this.#job(2.4, (u) => this.eat(fish, u, { leave: true, crumbs: ['#7fadcc', '#f8c7b8'], sound: 1.35 }));
    cat.want.eat = 0;
    cat.want.happy = 1;
    this.#catSound('meow');
    await this.#wait(0.4);

    // Nose to nose
    await cat.walk([beside(0.36)], 0.8);
    found('cat');
    fx.hearts.emit(14, new THREE.Vector3(GIFT.x - 0.1, 1.2, GIFT.z + 0.1), new THREE.Vector3(0, 1.3, 0), { wild: 0.9, life: 1.3 });
    hud.speak(['heart'], () => this.#catTop(), 2.4);
    this.game.sound.play('love');
    await this.#wait(1.1);
    await celebrate();
    story.did.add('friends');
    hud.refresh(story);

    // Come on, then
    this.opening = true;
    this.game.sound.play('creak');
    await cat.walk([{ x: GATE.x, z: -2.5 }, { x: GATE.x, z: -4.1 }], 1.7);
    await cat.face(GATE.x, 0);
    this.#followCat();
    setScripted(false);
    showTrail('alley', 14);
    hud.speak(['pug', 'arrow', 'swirl'], () => this.#catTop(), 6);
    this.#catSound('meow');
  }

  /** Once the cat's a friend, it waits in the alley, so taps on it should land there. */
  #followCat() {
    this.moveThing('cat', this.cat.position.x, this.cat.position.z, 0.5);
    this.retire('cat');
  }

  #love() {
    this.game.hud.speak(['heart'], () => this.#catTop(), 2.5);
  }

  #catSound(name) {
    const { x, z } = this.cat.position;
    this.game.sound.play(name, { volume: 0.25 + 0.75 * this.loudness(x, z, 12) });
  }

  #catTop() {
    return this.cat.localToWorld(new THREE.Vector3(0.2, 1.0, 0));
  }

  // --- Moving bits ----------------------------------------------------------------

  #run(step) {
    return new Promise((done) => this.jobs.push({ step, done }));
  }

  /** Call `tick` with 0 to 1 over some seconds. */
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
    return this.surfing || this.jobs.length > 0;
  }

  update(dt) {
    if (this.skate) this.#skateAlong(dt);
    this.#boardGoesHome(dt);
    this.puppy.update(dt);
    this.hydrant.update(dt);
    this.cat.update(dt);
    this.game.sound.loop('purr', this.cat.now.happy > 0.5 ? this.loudness(this.cat.position.x, this.cat.position.z, 6) : 0);
    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
    if (this.opening && this.gateOpen < 1) {
      this.gateOpen = Math.min(1, this.gateOpen + dt * 1.2);
      this.gate.rotation.y = 1.75 * THREE.MathUtils.smoothstep(this.gateOpen, 0, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}
