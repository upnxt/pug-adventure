import * as THREE from 'three';
import { Fishing } from './fishing.js';
import { Place } from './place.js';
import { FLOAT, Sea, WATER, depthAt, sandAt } from './sea.js';
import { Turtle } from './turtle.js';

// Beach on the left, sea on the right, and a dock running out into it along +X.
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const DOCK = { z: -0.6, from: -4.6, to: 4.4, y: 0.34, half: 0.86 }; // y is its top
const RAMP = DOCK.from - 0.95; // where the plank up to it starts
const OUT = { x: 6.5, z: -0.2 }; // where the fishing float lands
const ANGLER = { x: 3.55, z: -0.45 };
const BUCKET = { x: 2.6, z: -1.1 };
const TURTLE = { x: 7.7, z: 2.2, turn: -2.5 };
const CRAB = { x: -8.3, z: 1.7 };
const BALL = { x: 0.4, z: -4.3 };
const JUMP = 0.6; // seconds from dock to splash
const SPARE = ['oldboot', 'duck', 'starfish', 'fish']; // what bites once the turtle has been fed

const THINGS = {
  rod: { model: null, at: [4.1, -1.1], stand: ANGLER, tap: [1.0, 1.1] },
  turtle: { model: null, at: [TURTLE.x, TURTLE.z], solid: 1.0, stand: { x: TURTLE.x - 1.95, z: TURTLE.z + 1.4 }, tap: [1.35, 0.2] },
  castle: { at: [-6.5, 3.1], turn: -0.6, reach: 1.15, tap: [0.75, 0.4] },
  crab: { model: null, at: [CRAB.x, CRAB.z], reach: 1.0, tap: [0.65, 0.25] },
  conch: { at: [-6.0, -4.0], turn: -0.9, reach: 0.95, tap: [0.6, 0.2] },
  beachball: { model: null, at: [BALL.x, BALL.z], reach: 1.0, tap: [0.7, 0.1] },
  buoy: { at: [2.2, 3.0], solid: 0.45, reach: 1.25, tap: [0.75, 0.5] },
  gull: { model: null, at: [-9.3, -2.5], reach: 1.3, tap: [0.85, 0.3] },
  back: { model: null, at: [-11.6, -0.6], reach: 1.3, tap: [0.95, 0.7] },
};

const onDock = (x, z, spare = 0) => x > RAMP - spare && x < DOCK.to + spare && Math.abs(z - DOCK.z) < DOCK.half + spare;

export class Ocean extends Place {
  bounds = { minX: -10.9, maxX: 11, minZ: -6.2, maxZ: 4.4 };
  view = { minX: -8.2, maxX: 8.4, minZ: -3.8, maxZ: 2.1 };
  sky = '#f5bfb4'; // the very end of the sunset
  outside = { seed: 71, top: '#a39bd0', ground: '#3f93ad', things: [] };
  sun = { color: '#ffbd8c', from: [11, 7, 7] };
  ambient = { sky: '#ffe6e6', ground: '#b59aa6', strength: 1.6 };
  starts = {
    farm: { x: -10.2, z: -0.6, turn: 0 },
    forest: { x: 4.8, z: 2.8, turn: 0.3 },
  };

  jobs = [];
  aloft = false;
  wet = 0;
  listening = 0;
  catches = 0;

  constructor(kit, game) {
    super(kit, game);
    this.sea = new Sea();
    this.sea.userData.slab = { w: 24, d: 15.7, x: 0, z: -2.65, y: 0, color: '#3f93ad' };
    this.add(this.sea);
    this.#dock();
    this.#beach();
    this.addThings(THINGS);

    this.fishing = new Fishing(kit, game, { at: new THREE.Vector3(4.1, DOCK.y, -1.1), out: OUT, sea: this.sea });
    this.add(this.fishing);

    this.turtle = new Turtle(kit.getObjectByName('turtle').clone());
    this.add(this.turtle);
    this.crab = this.put('crab', CRAB.x, CRAB.z, 0.5, 1.25);
    this.ball = this.put('beachball', BALL.x, BALL.z, 0, 1.15);
    this.squashed = this.put('squashed', -6.5, 3.1, 0.4);
    this.squashed.visible = false;
    this.#gulls();
    // A fish that jumps now and then, out where it's deep
    this.leaper = kit.getObjectByName('fish').clone();
    for (const part of this.leaper.children) part.visible = !/_bite[1-9]$/.test(part.name);
    this.leaper.visible = false;
    this.add(this.leaper);
    this.nextLeap = 4;
    this.ready();
    this.#settle();
  }

  // --- Laying it out ----------------------------------------------------------------

  #dock() {
    for (let x = DOCK.from + 0.5; x < DOCK.to; x++) this.put('dock', x, DOCK.z).position.y = DOCK.y;
    const ramp = this.put('dock', (RAMP + DOCK.from) / 2, DOCK.z);
    ramp.position.y = DOCK.y / 2;
    ramp.rotation.z = Math.atan2(DOCK.y, DOCK.from - RAMP);
    for (const x of [-4.5, -1.6, 1.4, 4.3]) for (const s of [-1, 1]) this.put('dockpost', x, DOCK.z + s * 0.9).position.y = DOCK.y;
    // Nobody falls off by accident. Jumping is different: see shortcut()
    const mid = (DOCK.from + DOCK.to) / 2 - 0.1, long = (DOCK.to - DOCK.from) / 2 + 0.1;
    for (const s of [-1, 1]) this.solids.set(`dock${s}`, { x: mid, z: DOCK.z + s * DOCK.half, hx: long, hz: 0.04 });
    this.solids.set('dockend', { x: DOCK.to, z: DOCK.z, hx: 0.04, hz: DOCK.half });
    const bucket = this.put('bucket', BUCKET.x, BUCKET.z);
    bucket.position.y = DOCK.y;
  }

  #beach() {
    for (let z = -9.8; z < 5; z++) if (Math.abs(z + 0.6) > 1.1) this.put('rails', -11.7, z, Math.PI / 2);
    for (const [x, z, turn, s] of [[-10.6, -4.4, 0.3, 1.05], [-10.7, 3.6, 5.6, 0.9], [-8.4, -7.2, 1.2, 1]]) {
      this.put('palm', x, z, turn, s);
      this.solids.set(`palm${z}`, { x, z, r: 0.22 });
    }
    this.put('umbrella', -8.2, -4.4, 0.3).rotation.z = 0.1;
    this.solids.set('umbrella', { x: -8.2, z: -4.4, r: 0.1 });
    this.put('towel', -7.9, -3.5, 0.35);
    this.put('pail', -7.5, 3.6, 0.8);
    this.solids.set('pail', { x: -7.5, z: 3.6, r: 0.14 });
    for (const [x, z, turn] of [[-5.3, 1.6, 0.4], [-9.6, 2.9, 1.1], [-4.9, -2.6, 2]]) this.put('starfish', x, z, turn, 0.9);

    this.put('lighthouse', 8.6, -6.4, 0.6).position.y = WATER;
    this.solids.set('lighthouse', { x: 8.6, z: -6.4, r: 1.7 });
    for (const [x, z, turn, s] of [[10.4, -2.4, 0.5, 0.85], [4.2, -7.3, 2, 1]]) {
      this.put('rock', x, z, turn, s).position.y = WATER;
      this.solids.set(`rock${x}`, { x, z, r: 1.05 * s });
    }
    this.grass(70, { minX: -11.4, maxX: -8.8, minZ: -8.5, maxZ: 5 }, [[-11, -0.6, 1.6], [CRAB.x, CRAB.z, 1.2], [-9.3, -2.5, 1.2]]);
  }

  /** Where everybody is when the pug arrives. */
  #settle() {
    const { turtle } = this;
    turtle.position.set(TURTLE.x, WATER, TURTLE.z);
    turtle.rotation.y = TURTLE.turn;
    Object.assign(turtle.want, { sleep: 1, swim: 0, happy: 0 });
    this.ballAt = { x: BALL.x, z: BALL.z };
    this.moveThing('beachball', BALL.x, BALL.z);
  }

  // --- Land, sea and dock ----------------------------------------------------------------

  #dockAt(x) {
    return DOCK.y * clamp((x - RAMP) / (DOCK.from - RAMP), 0, 1);
  }

  heightAt(x, z) {
    return onDock(x, z) ? this.#dockAt(x) : Math.max(FLOAT, sandAt(x, z));
  }

  /** Babies stay on the sand and the dock. */
  babyCanGo(x, z) {
    return onDock(x, z) || depthAt(x, z) < 0.1;
  }

  surfaceAt(x, z) {
    return onDock(x, z) ? this.#dockAt(x) : Math.max(WATER, sandAt(x, z));
  }

  /** Off the side of the dock and into the sea, if that's the way the pug wants to go. */
  async shortcut(to) {
    const { pug, sound, fx } = this.game, from = pug.position.clone();
    if (!onDock(from.x, from.z) || from.x < -2 || onDock(to.x, to.z) || depthAt(to.x, to.z) < 1) return;
    const far = Math.hypot(to.x - from.x, to.z - from.z), dx = (to.x - from.x) / far, dz = (to.z - from.z) / far;
    let land = null;
    for (let d = 1; d < 9 && !land; d += 0.15) {
      const p = { x: from.x + dx * d, z: from.z + dz * d };
      if (!onDock(p.x, p.z, 0.4) && this.paths.free(p.x, p.z) && depthAt(p.x, p.z) === 1) land = p;
    }
    if (!land || Math.hypot(land.x - from.x, land.z - from.z) > 4) return; // too far: walk along a bit first
    this.aloft = true;
    const turn = pug.rotation.y, by = Math.atan2(Math.sin(Math.atan2(-dz, dx) - turn), Math.cos(Math.atan2(-dz, dx) - turn));
    sound.play('boing');
    sound.play('yip');
    await this.#job(JUMP, (u) => {
      pug.position.set(lerp(from.x, land.x, u), lerp(from.y, FLOAT, u) + 3.4 * u * (1 - u), lerp(from.z, land.z, u));
      pug.rotation.y = turn + by * Math.min(1, u * 2);
      pug.rotation.z = -0.5 * Math.sin(u * Math.PI) * (u - 0.3);
    });
    pug.rotation.z = 0;
    this.aloft = false;
    this.#splash(land.x, land.z, 2.2);
    fx.water.emit(40, new THREE.Vector3(land.x, WATER, land.z), new THREE.Vector3(0, 3.4, 0), { wild: 2.8, life: 0.8 });
  }

  #splash(x, z, size, volume = 1) {
    const { sound, fx } = this.game;
    sound.play('plop', { volume, pitch: 0.75 });
    sound.play('splash', { volume });
    this.sea.ripple(x, z, size);
    this.sea.ripple(x, z, size * 0.6, 0.9);
    fx.water.emit(Math.round(12 * size), new THREE.Vector3(x, WATER + 0.05, z), new THREE.Vector3(0, 1.9, 0), { wild: 1.8, life: 0.6 });
  }

  // --- Gulls -------------------------------------------------------------------------------

  #gulls() {
    const spots = [[-9.4, -2.9, 0, 0.3], [-8.7, -2.5, 0, 5.4], [-9.8, -2.2, 0, 4.4], [-1.6, DOCK.z - 0.9, DOCK.y + 0.3, 5.2]];
    this.flock = spots.map(([x, z, y, turn], i) => {
      const bird = this.put('gull', x, z, turn, 1.15);
      bird.position.y = y;
      return { bird, i, turn, home: bird.position.clone(), away: 0, gone: new THREE.Vector3(Math.cos(i * 1.3) * 5 + 4, 6.5 + i * 0.5, -5 - i) };
    });
    this.flown = 0;
  }

  /** Where a gull is, `u` of the way out: up off the ground, climbing hard, curving away to one side. */
  #flight(g, u) {
    const { home, gone } = g, e = smoothstep(u, 0.04, 1), side = g.i % 2 ? 1 : -1;
    const across = new THREE.Vector3(-gone.z, 0, gone.x).normalize();
    return home.clone()
      .add(new THREE.Vector3(gone.x * e, gone.y * u ** 0.7, gone.z * e))
      .addScaledVector(across, side * 1.3 * Math.sin(Math.PI * e));
  }

  /** Every so often a fish leaps out of the sea, somewhere the pug can see, and dives back in. */
  #leap(dt) {
    const { leaper: fish, game: { pug } } = this;
    if (!this.leap) {
      if ((this.nextLeap -= dt) > 0 || this.aloft) return;
      this.nextLeap = 6 + Math.random() * 7;
      for (let i = 0; i < 20 && !this.leap; i++) { // deep water, not right on top of the pug
        const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 3.5;
        const x = pug.position.x + Math.cos(a) * r, z = pug.position.z + Math.sin(a) * r * 0.7;
        const turn = Math.random() * Math.PI * 2, len = 0.9 + Math.random() * 0.5;
        const to = { x: x + Math.cos(turn) * len, z: z - Math.sin(turn) * len };
        if (depthAt(x, z) > 0.95 && depthAt(to.x, to.z) > 0.95 && !onDock(x, z) && !onDock(to.x, to.z)) this.leap = { from: { x, z }, to, turn, t: 0, high: 0.7 + Math.random() * 0.4 };
      }
      if (!this.leap) return;
      fish.visible = true;
      fish.scale.setScalar(0.9 + Math.random() * 0.3);
      this.#splash(this.leap.from.x, this.leap.from.z, 0.45, 0.3 * this.loudness(this.leap.from.x, this.leap.from.z, 10));
    }
    const l = this.leap, seconds = 0.95;
    l.t += dt;
    const u = Math.min(1, l.t / seconds);
    // Up in an arc, nose up and then nose down, with a wiggle of its tail
    fish.position.set(lerp(l.from.x, l.to.x, u), WATER - 0.15 + (l.high + 0.15) * 4 * u * (1 - u), lerp(l.from.z, l.to.z, u));
    fish.rotation.order = 'YZX';
    fish.rotation.set(0.25 * Math.sin(l.t * 30), l.turn, 1.1 * (1 - 2 * u));
    if (u < 1) return;
    fish.visible = false;
    this.#splash(l.to.x, l.to.z, 0.5, 0.35 * this.loudness(l.to.x, l.to.z, 10));
    this.leap = null;
  }

  #updateGulls(dt, time) {
    this.flown = Math.max(0, this.flown - dt);
    for (const g of this.flock) {
      const want = this.flown > 2.2 && g.i < 3 ? 1 : 0;
      g.away = clamp(g.away + (Math.sign(want - g.away) * dt) / (3 + g.i * 0.3), 0, 1);
      const flying = g.away > 0 && g.away < 1, { bird } = g;
      bird.visible = g.away < 1;
      for (const [name, show] of [['gull_wing_L', !flying], ['gull_wing_R', !flying], ['gull_span_L', flying], ['gull_span_R', flying]]) bird.getObjectByName(name).visible = show;
      if (!flying) {
        bird.position.copy(g.home);
        bird.rotation.set(0, g.turn + 0.6 * Math.sin(time * 0.35 + g.i * 2), -0.45 * Math.max(0, Math.sin(time * 0.9 + g.i * 2.4)) ** 9);
        continue;
      }
      // Along its way, facing where it's going (out, or back home), nose up to climb and down to land
      const at = this.#flight(g, g.away), next = this.#flight(g, Math.min(1, g.away + 0.01));
      const way = next.sub(at).multiplyScalar(want ? 1 : -1), level = Math.hypot(way.x, way.z) || 1e-6;
      const flap = Math.sin(time * (want ? 16 : 11) + g.i * 1.7), gliding = !want && g.away < 0.2; // wings out still, coming in to land
      bird.position.copy(at).setY(at.y + (gliding ? 0 : 0.05 * flap));
      bird.rotation.order = 'YZX';
      bird.rotation.set(0, Math.atan2(-way.z, way.x), clamp(Math.atan2(way.y, level), -0.5, 0.6));
      for (const [name, side] of [['gull_span_L', 1], ['gull_span_R', -1]]) bird.getObjectByName(name).rotation.x = side * (gliding ? 0.12 : 0.6 * flap);
    }
  }

  // --- What happens at things -----------------------------------------------------------------

  special = {
    rod: () => this.#fish(),
    turtle: () => this.#turtle(),

    castle: async () => {
      const { pug, sound, fx, found } = this.game;
      const { x, z, object } = this.things.castle;
      const sand = (n, up) => fx.crumbs.emit(n, new THREE.Vector3(x, 0.25, z), new THREE.Vector3(0, up, 0), { wild: 2.6, life: 0.8, color: '#e8c287' });
      if (this.squashed.visible) { // sorry! Here, like this
        await pug.perform('dig', { onProgress: (t) => {
          if (Math.random() < 0.3) sand(2, 1.6);
          object.visible = t > 0.35;
          object.scale.set(1, clamp((t - 0.35) / 0.6, 0.05, 1), 1);
          this.squashed.visible = t < 0.6;
        } });
        object.scale.setScalar(1);
        this.squashed.visible = false;
        sound.play('sticker');
        pug.excite(0.3);
        return;
      }
      const from = pug.position.clone(), yaw = pug.rotation.y;
      this.aloft = true;
      sound.play('boing');
      await this.#job(0.55, (u) => pug.position.set(lerp(from.x, x, u), 2.6 * u * (1 - u) + 0.12 * u, lerp(from.z, z, u)));
      object.visible = false;
      this.squashed.visible = true;
      sound.play('thud');
      sand(50, 2.4);
      await pug.perform('shake');
      await this.#job(0.4, (u) => pug.position.set(lerp(x, from.x, u), 0.12 * (1 - u) + 1.4 * u * (1 - u), lerp(z, from.z, u)));
      pug.rotation.y = yaw;
      this.aloft = false;
      found('castle');
    },

    crab: async () => {
      const { pug, sound, hud, found } = this.game;
      await pug.sniff(0.1);
      // Snip!
      this.snip = 1.1;
      sound.play('tap', { pitch: 1.8 });
      await pug.perform('flinch');
      hud.speak(['pug', 'no'], () => this.crab.localToWorld(new THREE.Vector3(0, 0.6, 0)), 2);
      found('crab');
    },

    conch: async () => {
      const { pug, hud, found } = this.game;
      await pug.sniff(0.1);
      this.listening = 4; // the sea, right there in your ear
      await this.#wait(1.6);
      if (!found('conch')) hud.think(['conch', 'heart'], 2.5);
      pug.excite(0.3);
    },

    beachball: async () => {
      const { pug, sound, found } = this.game;
      const { ball } = this, from = { ...this.ballAt };
      sound.play('boing', { pitch: 1.2 });
      // Off it goes, somewhere else in the water
      let to = null;
      for (let i = 0; i < 80 && !to; i++) {
        const a = Math.random() * Math.PI * 2, p = { x: from.x + Math.cos(a) * 3, z: from.z + Math.sin(a) * 3 };
        if (p.z > -5.6 && p.z < -2.2 && p.x < 6.5 && depthAt(p.x, p.z) === 1 && this.paths.free(p.x, p.z) && Math.hypot(p.x - pug.position.x, p.z - pug.position.z) > 1.6) to = p;
      }
      to ??= BALL;
      this.ballFlies = true;
      this.#job(1.1, (u) => {
        this.ballAt = { x: lerp(from.x, to.x, u), z: lerp(from.z, to.z, u) };
        ball.position.set(this.ballAt.x, WATER + 0.2 + 7 * u * (1 - u), this.ballAt.z);
        ball.rotation.z = -u * 9;
      }).then(() => {
        this.ballFlies = false;
        this.moveThing('beachball', to.x, to.z);
        this.#splash(to.x, to.z, 1.1, 0.6);
      });
      await pug.perform('bark');
      found('beachball');
      pug.excite(0.35);
    },

    buoy: async () => {
      const { pug, sound, found } = this.game;
      this.ringing = 2.2;
      sound.play('bell');
      setTimeout(() => sound.play('bell', { volume: 0.7 }), 520);
      setTimeout(() => sound.play('bell', { volume: 0.45 }), 1040);
      await pug.perform('bark');
      found('buoy');
    },

    gull: async () => {
      const { pug, sound, found } = this.game;
      if (!this.flown) sound.play('wings');
      this.flown ||= 12;
      await pug.perform('bark');
      found('gull');
    },

    back: async () => {
      const { pug, walker, story, hud, setScripted, enter } = this.game;
      if (pug.held) {
        hud.think(story.thought); // it's for the turtle
        await pug.perform('flinch');
        return;
      }
      setScripted(true);
      await walker.goTo({ x: -11.6, z: -0.6 }, { direct: true });
      await enter('farm', 'ocean');
    },
  };

  // --- Fishing ---------------------------------------------------------------------------------

  /** A tap while the rod is out is for fishing, not for walking. */
  tapped() {
    return this.fishing.tap();
  }

  get pointing() {
    return this.fishing.pointing;
  }

  async #fish() {
    const { pug, walker, story, hud, sound, setScripted } = this.game;
    if (pug.held) return hud.think(story.thought);
    setScripted(true);
    hud.hush();
    this.focus = { x: 4.6, z: -0.2 };
    await walker.face(OUT);
    const from = await this.fishing.cast();
    if (!from) {
      sound.play('snort');
      hud.think(['fish', 'mad'], 2.5);
    } else {
      // A boot first, it's always a boot first. Then what the turtle's after
      const { did } = story;
      const what = did.has('turtleFed') ? SPARE[Math.floor(Math.random() * SPARE.length)] : this.catches === 0 ? 'oldboot' : 'fish';
      this.catches++;
      await this.#land(what, from);
    }
    this.fishing.stop();
    this.focus = null;
    setScripted(false);
  }

  /** Up out of the water, and onto the dock. */
  async #land(what, from) {
    const { pug, story, hud, sound, fx, found, celebrate } = this.game;
    const item = this.put(what, from.x, from.z, 0.5, what === 'duck' ? 1 : 1.15);
    const at = new THREE.Vector3(ANGLER.x + 0.8, DOCK.y + 0.01, ANGLER.z + 0.1);
    pug.perform('hop');
    await this.#job(0.95, (u) => {
      item.position.set(lerp(from.x, at.x, u), lerp(WATER, at.y, u) + 5.6 * u * (1 - u), lerp(from.z, at.z, u));
      item.rotation.x = u * Math.PI * 2;
      if (Math.random() < 0.5) fx.water.emit(1, item.position, new THREE.Vector3(0, 0.2, 0), { wild: 0.6, life: 0.5 });
    });
    item.rotation.x = 0;
    sound.play(what === 'duck' ? 'squeak' : 'thud', { volume: 0.7 });
    const toss = async (to, high) => {
      const p = item.position.clone();
      await this.#job(0.6, (u) => {
        item.position.set(lerp(p.x, to.x, u), lerp(p.y, to.y, u) + high * u * (1 - u), lerp(p.z, to.z, u));
        item.rotation.x = u * Math.PI * 2;
      });
      this.remove(item);
    };
    const inTheBucket = () => toss(new THREE.Vector3(BUCKET.x, DOCK.y + 0.2, BUCKET.z), 4.4).then(() => sound.play('plop', { volume: 0.6 }));

    if (what === 'fish') {
      found('rod');
      if (story.did.has('turtleFed')) { // go on then, off you go
        await this.#job(1, (u) => { item.position.y = at.y + 0.22 * Math.abs(Math.sin(u * 12)); item.rotation.z = 0.3 * Math.sin(u * 30); });
        await toss(new THREE.Vector3(5.6, WATER - 0.3, 0.5), 4);
        this.#splash(5.6, 0.5, 0.9, 0.6);
        hud.think(['fish', 'heart'], 2.5);
        return;
      }
      await celebrate();
      await this.game.walker.face(at);
      await pug.perform('reachDown', { onProgress: (t) => { if (t > 0.5 && !pug.held) pug.hold(item); } });
      story.did.add('hasCatch');
      hud.think(story.thought, 5);
    } else if (what === 'oldboot') {
      await pug.sniff(1); // phew
      found('oldboot');
      await inTheBucket();
      if (!story.did.has('turtleFed')) hud.think(['rod', 'arrow', 'fish'], 4);
    } else {
      pug.excite(0.5);
      hud.think([what, 'heart'], 2.5);
      await celebrate();
      await inTheBucket();
    }
  }

  // --- The turtle --------------------------------------------------------------------------------

  #say(items, seconds) {
    this.game.hud.speak(items, () => this.turtle.localToWorld(new THREE.Vector3(1.35, 0.75, 0)), seconds);
  }

  async #turtle() {
    const { pug, story, found } = this.game, { turtle } = this;
    if (story.did.has('turtleFed')) return this.#sailAway();
    if (story.did.has('hasCatch')) return this.#feed();
    await pug.perform('bark');
    turtle.want.sleep = 0;
    this.sea.ripple(turtle.position.x, turtle.position.z, 2);
    await this.#wait(0.6);
    story.did.add('metTurtle');
    found('turtle');
    this.#say(['fish', 'heart'], 5);
  }

  async #feed() {
    const { pug, walker, story, hud, sound, fx, found, celebrate, showTrail, setScripted } = this.game;
    const { turtle } = this;
    setScripted(true);
    hud.hush();
    turtle.want.sleep = 0;
    await walker.face(TURTLE);
    await pug.perform('reachDown', { onProgress: (t) => { if (t > 0.5 && pug.held) this.supper = pug.letGo(this); } });
    const fish = this.supper, from = fish.position.clone(), mouth = new THREE.Vector3();
    sound.play('boing');
    await this.#job(0.7, (u) => {
      turtle.head.localToWorld(mouth.set(0.68, 0.06, 0));
      fish.position.set(lerp(from.x, mouth.x, u), lerp(from.y, mouth.y, u) + 4 * u * (1 - u), lerp(from.z, mouth.z, u));
      fish.rotation.z = u * Math.PI * 2;
    });
    await this.#job(1.5, (u) => {
      this.eat(fish, u, { crumbs: ['#7fadcc', '#f8c7b8'], sound: 0.8 });
      turtle.head.rotation.z += 0.12 * Math.sin(u * 40);
    });
    this.remove(fish);
    sound.play('gulp');
    story.did.delete('hasCatch');
    turtle.want.happy = 1;
    const { x, z } = turtle.position;
    fx.hearts.emit(18, new THREE.Vector3(x - 0.8, 1, z + 0.5), new THREE.Vector3(0, 1.3, 0), { wild: 1.3, life: 1.4 });
    sound.play('love');
    this.#say(['heart'], 2.4);
    found('turtle');
    await celebrate();
    turtle.want.happy = 0;
    story.did.add('turtleFed');
    hud.refresh(story);
    setScripted(false);
    showTrail('turtle', 14);
    this.#say(['pug', 'arrow', 'swirl'], 6);
  }

  /** All aboard, and off into the sunset after that smell. */
  async #sailAway() {
    const { pug, hud, sound, fx, setScripted, enter } = this.game, { turtle } = this;
    setScripted(true);
    hud.hush();
    turtle.want.sleep = 0;
    const from = pug.position.clone(), yaw = pug.rotation.y;
    const seat = () => ({ x: turtle.position.x - 0.1 * Math.cos(turtle.rotation.y), z: turtle.position.z + 0.1 * Math.sin(turtle.rotation.y) });
    const by = Math.atan2(Math.sin(turtle.rotation.y - yaw), Math.cos(turtle.rotation.y - yaw));
    this.aloft = true;
    sound.play('boing');
    this.#splash(from.x, from.z, 1.2, 0.6);
    await this.#job(0.75, (u) => {
      const s = seat();
      pug.position.set(lerp(from.x, s.x, u), lerp(from.y, turtle.backHeight, u) + 4 * u * (1 - u), lerp(from.z, s.z, u));
      pug.rotation.y = yaw + by * u;
    });
    sound.play('step');
    await pug.perform('shake');
    this.wet = 0;
    pug.surfing = 1;
    turtle.want.swim = 1;
    hud.think(['swirl', 'heart'], 3);
    const way = [[6.9, -0.6], [6.4, -5], [5.9, -12]];
    let speed = 0, gone = 0;
    await this.#run((dt) => {
      // Past the dock, past the lighthouse, and away
      const [x, z] = way[0], want = Math.atan2(-(z - turtle.position.z), x - turtle.position.x), off = want - turtle.rotation.y;
      turtle.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-1.6 * dt));
      if (way.length > 1 && Math.hypot(x - turtle.position.x, z - turtle.position.z) < 1.2) way.shift();
      speed = Math.min(2.6, speed + 0.9 * dt);
      const d = speed * dt;
      turtle.position.x += Math.cos(turtle.rotation.y) * d;
      turtle.position.z -= Math.sin(turtle.rotation.y) * d;
      const s = seat();
      pug.position.set(s.x, turtle.backHeight, s.z);
      pug.rotation.y = turtle.rotation.y;
      pug.wind = speed / 4;
      if ((gone += d) % 0.9 < d) this.sea.ripple(turtle.position.x - 0.8, turtle.position.z, 1.6, 1.8);
      if (Math.random() < 0.25) fx.water.emit(1, new THREE.Vector3(turtle.position.x + 1, WATER, turtle.position.z), new THREE.Vector3(0.3, 1.2, 0), { wild: 1, life: 0.5 });
      return turtle.position.z < -9 || gone > 20;
    });
    pug.surfing = pug.wind = 0;
    await enter('forest', 'ocean');
  }

  // --- Moving bits ---------------------------------------------------------------------------------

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
    const { pug } = this.game;
    this.jobs = [];
    this.aloft = false;
    this.focus = null;
    this.wet = this.flown = this.listening = 0;
    this.ballFlies = false;
    pug.rotation.z = pug.surfing = pug.wind = 0;
    this.fishing.reset();
    this.#settle();
    this.squashed.visible = false;
    this.things.castle.object.visible = true;
    this.things.castle.object.scale.setScalar(1);
  }

  restore({ did, found }) {
    this.catches = found.has('oldboot') ? 1 : 0; // only ever the first time
    if (did.has('hasCatch')) this.game.pug.hold(this.put('fish', 0, 0, 0, 1.15));
  }

  // In up to its chin, making waves, and a good shake afterwards
  #swim(dt) {
    const { pug, walker, sound, fx } = this.game, { x, z } = pug.position;
    const was = pug.swimming, deep = this.aloft || onDock(x, z) ? 0 : depthAt(x, z);
    pug.swimming = damp(was, deep, 12, dt);
    if (was < 0.5 && pug.swimming >= 0.5) this.#splash(x, z, 1.3, 0.7);
    const wading = !this.aloft && !onDock(x, z) && sandAt(x, z) < WATER;
    this.nextRipple = (this.nextRipple ?? 0) - dt * (pug.speed > 0.3 ? 2.4 : 1);
    if (wading && this.nextRipple < 0) {
      this.nextRipple = 0.8;
      this.sea.ripple(x, z, 0.95, 1.5);
    }
    if (wading && pug.speed > 0.8 && Math.random() < dt * 9) fx.water.emit(2, pug.localToWorld(new THREE.Vector3(0.3, WATER - pug.position.y + 0.05, 0)), new THREE.Vector3(0, 1.1, 0), { wild: 1.1, life: 0.4 });
    if (pug.swimming > 0.5) this.wet = 1;
    else if (this.wet && !wading && !this.aloft && !pug.busy && !walker.walking && !this.game.scripted) {
      this.wet = 0;
      pug.perform('shake', {
        onProgress: (t) => {
          if (t > 0.65) return;
          if (Math.random() < 0.2) sound.play('splash');
          fx.water.emit(2, pug.localToWorld(new THREE.Vector3(0.1, 0.6, 0)), new THREE.Vector3(0, 0.8, 0), { wild: 4.5, life: 0.5 });
        },
      });
    }
  }

  #floaters(dt, time) {
    const { sea, ball, crab } = this;
    if (!this.ballFlies) {
      ball.position.set(this.ballAt.x, sea.heightAt(this.ballAt.x, this.ballAt.z) + 0.2, this.ballAt.z);
      ball.rotation.set(0.2 * Math.sin(time * 0.8), time * 0.15, 0.2 * Math.sin(time * 1.1));
    }
    const { x, z, object: buoy } = this.things.buoy;
    this.ringing = Math.max(0, (this.ringing ?? 0) - dt);
    const swing = this.ringing / 2.2;
    buoy.position.y = sea.heightAt(x, z);
    buoy.rotation.set(0.07 * Math.sin(time * 1.2) + 0.2 * swing * Math.sin(time * 9), 0, 0.07 * Math.sin(time * 1.5 + 1));
    buoy.getObjectByName('buoy_bell').rotation.x = 0.15 * Math.sin(time * 1.6) + 0.8 * swing * Math.sin(time * 12);
    this.turtle.position.y = sea.heightAt(this.turtle.position.x, this.turtle.position.z);

    // Sideways, stop, sideways, stop
    this.snip = Math.max(0, (this.snip ?? 0) - dt);
    const pace = Math.sin(time * 0.55), step = clamp(pace * 2.2, -1, 1) * 0.75, moving = Math.abs(pace) < 0.45;
    const { rotation: r } = crab;
    if (!this.snip) crab.position.set(CRAB.x + Math.sin(r.y) * step, moving ? 0.025 * Math.abs(Math.sin(time * 24)) : 0, CRAB.z + Math.cos(r.y) * step);
    this.things.crab.hit.position.set(crab.position.x, 0.25, crab.position.z);
    for (const [name, i] of [['crab_claw_L', 0], ['crab_claw_R', 1]]) crab.getObjectByName(name).rotation.z = this.snip ? 0.55 + 0.45 * Math.sin(time * 26 + i * 2) : 0.18 * Math.max(0, Math.sin(time * 1.7 + i * 2.5));
  }

  update(dt, time) {
    this.sea.update(dt);
    this.#swim(dt);
    this.#floaters(dt, time);
    this.turtle.update(dt);
    this.#updateGulls(dt, time);
    this.#leap(dt);
    this.fishing.update(dt);
    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
    this.listening = Math.max(0, this.listening - dt);
    this.game.sound.loop('waves', this.listening > 0 ? 1 : 0.4);
  }
}
