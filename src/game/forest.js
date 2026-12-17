import * as THREE from 'three';
import { Fireflies } from './fireflies.js';
import { Hedgehog } from './hedgehog.js';
import { Owl } from './owl.js';
import { Place, repaint } from './place.js';
import { Skunk } from './skunk.js';
import { Turtle } from './turtle.js';

// Where the sea ends on the left, the way home on the right, and between them a
// wood that gets darker and darker. The hedgehogs live in the dark bit.
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const SHORE = -9.4;
const WATER = -0.14;
const GLOWS = ['log', 'berries', 'toadstool']; // where the fireflies are
const LOST = { x: -4.9, z: -0.3 }; // and one very small hedgehog
const LOG = { x: -1.9, z: -3.7 };
const TOAD = { x: 3.2, z: -3.9, top: 1.02 };
const BUSH = { x: -0.9, z: 2.6 };
const OAK = { x: -7.0, z: -5.9 };
const PERCH = { x: OAK.x + 1.4, y: 1.86, z: OAK.z - 0.1 };
const SKUNK = { x: -6.9, z: 3.0 };
const DEN = { x: 8.6, z: -4.3 };
const MUM = { x: 8.9, z: -2.2 };
const NOSES = { x: 9.2, z: -0.5 }; // where a little one stands to say hello to her
const SIGN = { x: 10.3, z: 2.7 };
const BEHIND = 0.95; // how far back a hedgehog trots
const REGROW = 14; // seconds until the bush has berries again

const THINGS = {
  hedgehog: { model: null, at: [LOST.x, LOST.z], solid: 0.25, reach: 1.0, tap: [0.75, 0.25] },
  log: { at: [LOG.x, LOG.z], box: [1.3, 0.72], stand: { x: LOG.x - 1.95, z: LOG.z }, tap: [1.35, 0.7] },
  berries: { model: 'bramble', at: [BUSH.x, BUSH.z], solid: 0.72, stand: { x: BUSH.x + 1.3, z: BUSH.z - 0.35 }, tap: [0.95, 0.5] },
  toadstool: { at: [TOAD.x, TOAD.z], solid: 0.62, stand: { x: TOAD.x - 0.35, z: TOAD.z + 1.55 }, tap: [0.95, 0.7] },
  owl: { model: null, at: [PERCH.x, PERCH.z], stand: { x: PERCH.x + 0.5, z: PERCH.z + 2.2 }, tap: [0.8, PERCH.y + 0.5] },
  skunk: { model: null, at: [SKUNK.x, SKUNK.z], solid: 0.4, stand: { x: SKUNK.x + 1.6, z: SKUNK.z }, tap: [0.8, 0.45] },
  basket: { model: 'strawberries', at: [1.5, 3.4], turn: 0.5, solid: 0.35, reach: 1.05, tap: [0.65, 0.35] },
  den: { model: null, at: [MUM.x, MUM.z], solid: 0.4, stand: { x: MUM.x - 1.3, z: MUM.z + 0.7 }, tap: [1.5, 0.8] },
  path: { model: 'signpost', at: [SIGN.x, SIGN.z], solid: 0.1, stand: { x: SIGN.x - 0.5, z: SIGN.z - 1.2 }, tap: [1.1, 0.8] },
  back: { model: null, at: [-10.8, 0.9], stand: { x: -8.95, z: 0.9 }, tap: [1.25, 0.2] },
};

export class Forest extends Place {
  bounds = { minX: -9.1, maxX: 11, minZ: -5.2, maxZ: 4.4 };
  view = { minX: -7.6, maxX: 8.6, minZ: -3.3, maxZ: 2.1 };
  sky = '#4b4a7d'; // the stars are nearly out
  outside = { seed: 83, top: '#23244f', ground: '#3f5b52', things: ['pine', 'pine', 'oak', 'fern'] };
  sun = { color: '#b9b4f5', from: [9, 12, 5] };
  ambient = { sky: '#b9bdf2', ground: '#6d7a86', strength: 1.45 };
  starts = {
    ocean: { x: -8.5, z: 0.9, turn: 0 },
    home: { x: SIGN.x - 0.9, z: SIGN.z - 1.4, turn: Math.PI },
  };

  jobs = [];
  aloft = false;
  trail = [];
  squash = 0;
  picked = 0;
  lantern = 0;

  constructor(kit, game) {
    super(kit, game);
    this.#ground();
    this.#trees();
    this.#undergrowth();
    this.addThings(THINGS);

    this.turtle = new Turtle(kit.getObjectByName('turtle').clone());
    this.turtle.position.set(-10.85, WATER, 0.9);
    this.turtle.rotation.y = Math.PI / 2;
    this.turtle.want.sleep = 0;
    this.add(this.turtle);

    const hog = (name) => new Hedgehog(kit.getObjectByName(name).clone(), kit.getObjectByName('hogball').clone());
    this.hoglet = hog('hedgehog');
    this.hoglet.scale.setScalar(1.25);
    this.mum = hog('hogmum');
    this.mum.scale.setScalar(1.9);
    this.mum.position.set(MUM.x, 0, MUM.z);
    this.mum.rotation.y = Math.PI + 0.5;
    this.mum.time = 2;
    this.owl = new Owl(kit.getObjectByName('owl').clone());
    this.owl.position.set(PERCH.x, PERCH.y, PERCH.z);
    this.owl.rotation.y = -0.75;
    this.owl.scale.setScalar(1.2);
    this.skunk = new Skunk(kit.getObjectByName('skunk').clone());
    this.skunk.scale.setScalar(1.15);
    this.add(this.hoglet, this.mum, this.owl, this.skunk);

    this.fireflies = new Fireflies({
      log: { x: LOG.x + 0.25, y: 1.5, z: LOG.z + 0.1, r: 0.55 },
      berries: { x: BUSH.x, y: 0.95, z: BUSH.z, r: 0.7 },
      toadstool: { x: TOAD.x, y: 3.1, z: TOAD.z - 0.5, r: 0.9 },
    }, [[-7.8, 1.0, -2.4], [-3.2, 0.9, 3.9], [0.6, 1.2, -6.2], [5.6, 1.1, 3.2], [6.6, 1.4, -5.4], [-4.6, 1.3, -6.6], [10.4, 1.2, -5.8]]);
    this.fireflies.lead = (bug) => this.#whereTo(bug.swarm);
    this.add(this.fireflies);
    // The light they all make together, and one to come home to
    this.glow = new THREE.PointLight('#ffd98a', 0, 9, 1.4);
    this.hearth = new THREE.PointLight('#ffc27a', 0, 6.5, 1.4);
    this.hearth.position.set(DEN.x + 0.5, 1.5, DEN.z + 2.6);
    this.add(this.glow, this.hearth);
    this.ready();
  }

  // --- Laying it out ----------------------------------------------------------------

  #ground() {
    const wide = 13 - SHORE;
    this.slab(wide, 14.4, SHORE + wide / 2, -2.3, '#6f9167', '#6b5353');
    this.slab(2.6, 14.4, SHORE - 1.3, -2.3, '#3d7390', '#2f5a72', WATER);
    for (let z = -9; z < 5; z += 1.1) this.patch(SHORE + 0.45, z, 0.62 + 0.14 * Math.sin(z * 3), '#d8c39a', 0.005);
    // Lighter clearings, darker corners
    for (const p of [[-4.6, 0.4, 1.9], [-0.6, -1.4, 1.7], [3.0, 0.6, 1.8]]) this.patch(...p, '#7ea070');
    for (const p of [[6.6, -3.2, 1.9], [9.2, -0.6, 1.9], [6.4, 3.0, 1.6], [10.6, -5.4, 1.7]]) this.patch(...p, '#5b7a60');
    // A trodden path, all the way through
    for (let x = -8.4; x < 13; x += 0.62) {
      const z = 1.1 + 0.55 * Math.sin(x * 0.55) + (x > 7 ? 0.1 : 0);
      this.patch(x, z, 0.38 + 0.07 * Math.sin(x * 4.1), '#9c8670', 0.008);
    }
    // Fallen leaves
    const colors = ['#c9824f', '#b86a4a', '#d6a35c'];
    for (let i = 0; i < 46; i++) this.patch(-8.6 + ((i * 7.31) % 20), -5.6 + ((i * 3.77) % 10), 0.055 + 0.02 * (i % 3), colors[i % 3], 0.011);
  }

  #trees() {
    const dark = ['#355a52', '#2d4f4c', '#3c6657'];
    [[-9.0, -7.4, 1.2], [-4.9, -8.4, 1.15], [-3.2, -7.2, 0.9], [-1.0, -8.2, 1.25], [1.0, -7.0, 0.95], [5.7, -6.6, 1.0], [7.2, -7.8, 1.3], [9.0, -7.0, 1.1], [10.8, -7.4, 1.25], [12.2, -6.3, 1.05], [12.3, -4.2, 0.95]]
      .forEach(([x, z, s], i) => repaint(this.put('pine', x, z, i * 1.3, s), { pine: dark[i % 3] }));
    this.put('oak', OAK.x, OAK.z, 0.4, 1);
    this.solids.set('oak', { x: OAK.x, z: OAK.z, r: 0.6 });
    this.put('branch', OAK.x + 0.25, OAK.z + 0.1, 0.16).position.y = PERCH.y - 0.17;
    // The one above the toadstool, for landing in
    this.put('oak', TOAD.x + 0.25, TOAD.z - 2.2, 2.2, 1.05);
    this.solids.set('oak2', { x: TOAD.x + 0.25, z: TOAD.z - 2.2, r: 0.6 });

    const den = this.put('den', DEN.x, DEN.z, -Math.PI / 2 + 0.25);
    den.scale.setScalar(1.2);
    this.solids.set('den-hill', { x: DEN.x, z: DEN.z - 0.2, r: 1.4 });
  }

  #undergrowth() {
    for (const [x, z, s, solid] of [[-5.7, -1.1, 1, 1], [5.3, 1.0 + 2.2, 1.1, 1]]) {
      this.put('stump', x, z, x, s);
      if (solid) this.solids.set(`stump${x}`, { x, z, r: 0.42 * s });
    }
    for (const [x, z, s] of [[0.9, -5.4, 1.1], [5.6, -4.6, 1.3], [-8.6, -3.6, 1], [11.3, 0.1, 1]]) {
      this.put('boulder', x, z, x * 2, s);
      this.solids.set(`stone${x}`, { x, z, r: 0.42 * s });
    }
    for (const [x, z, s] of [[-5.5, 0.35, 1], [-4.2, -0.95, 0.85], [-8.3, -4.8, 1.2], [-3.6, -5.4, 1.2], [0.2, -5.2, 1], [1.8, -5.5, 1.2], [4.9, -5.2, 1.2], [6.5, -5.3, 1.3], [10.7, -3.4, 1.3], [7.0, 4.4, 1.1], [-3.0, 4.3, 1], [-8.2, 4.1, 1.1], [3.4, 4.4, 1], [11.2, 4.2, 1.1]]) this.put('fern', x, z, x * 3, s);
    for (const [x, z, s] of [[-3.5, -4.8, 1], [4.6, -3.3, 1], [6.1, -2.2, 1.2], [5.9, 2.1, 1], [7.4, -5.3, 1.3], [10.8, -1.6, 1.15], [8.2, 3.6, 1.1], [-7.9, -1.9, 0.9], [2.5, 2.9, 0.9], [11.0, 1.6, 0.9]]) this.put('glowcap', x, z, x * 2, s);
    this.grass(230, { minX: -8.6, maxX: 12.4, minZ: -8.6, maxZ: 4.7 }, Array.from({ length: 34 }, (_, i) => [-8.4 + i * 0.62, 1.1 + 0.55 * Math.sin((-8.4 + i * 0.62) * 0.55), 0.5]));
  }

  // --- Dark and light --------------------------------------------------------------------

  get #lit() {
    return GLOWS.filter((g) => this.game.story.did.has(`glow-${g}`));
  }

  get #home() {
    return this.game.story.did.has('hogletHome');
  }

  /** How dark it is here: hardly at all by the sea, very in the thick of it. */
  get gloom() {
    return smoothstep(this.game.pug.position.x, 2, 7) * (this.#home ? 0.3 : 0.68);
  }

  /** Round the pug, until everybody's home. Then one lot lights the den, and one the way on. */
  #whereTo(swarm) {
    if (this.#home && swarm === 'log') return { x: MUM.x, y: 1.5, z: MUM.z - 0.4, r: 1.2 };
    if (this.#home && swarm === 'toadstool') return { x: SIGN.x + 0.3, y: 1.35, z: SIGN.z - 0.9, r: 1.0 };
    const { x, y, z } = this.game.pug.position;
    return { x, y: y + 1.65, z, r: 1.1 };
  }

  /** Out they come, and they like the look of this pug. */
  #release(swarm) {
    const { story, sound, fx, found, hud } = this.game;
    if (!this.fireflies.release(swarm)) return false;
    story.did.add(`glow-${swarm}`);
    sound.play('twinkle');
    const { x, y, z } = this.fireflies.homes[swarm];
    fx.sparks.emit(22, new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1.3, 0), { wild: 2.6, life: 1.1 });
    setTimeout(() => {
      found('firefly');
      setTimeout(() => {
        if (this.#lit.length === GLOWS.length && !story.did.has('hogletFollows')) hud.think(['firefly', 'arrow', 'hedgehog'], 4.5);
      }, 2300);
    }, 2300);
    return true;
  }

  // --- The little hedgehog ----------------------------------------------------------------------

  #above(hog) {
    return () => hog.localToWorld(new THREE.Vector3(0.2, 0.62, 0));
  }

  /** It would go home, if only it weren't so dark. */
  #askForLight() {
    const { hud } = this.game, left = GLOWS.length - this.#lit.length;
    this.brave = 5.5;
    hud.speak([...Array.from({ length: left }, () => ({ pic: 'firefly', missing: true })), 'arrow', 'hogmum'], this.#above(this.hoglet), 5);
  }

  async #comeAlong() {
    const { pug, story, hud, sound, fx, showTrail } = this.game, { hoglet } = this;
    this.brave = Infinity;
    story.did.add('hogletFollows');
    this.solids.delete('hedgehog');
    this.ready();
    sound.play('love');
    fx.hearts.emit(8, hoglet.position.clone().setY(0.7), new THREE.Vector3(0, 1.1, 0), { wild: 0.7, life: 1.1 });
    hud.speak(['hogmum', 'heart'], this.#above(hoglet), 3);
    hoglet.want.happy = 1;
    pug.excite(0.4);
    this.trail = [];
    await this.#wait(1.1);
    hoglet.want.happy = 0;
    showTrail('den', 14);
  }

  /** Where the pug has been, for little feet to go too. */
  #lead(dt) {
    const { pug, story } = this.game, { hoglet, trail } = this, { x, z } = pug.position;
    if (!story.did.has('hogletFollows') || this.#home || this.meeting) return;
    const last = trail.at(-1);
    if (!last || Math.hypot(last.x - x, last.z - z) > 0.08) trail.push({ x, z });
    if (trail.length > 60) trail.shift();
    let left = BEHIND, at = trail[0];
    for (let k = trail.length - 1; k > 0 && left > 0; k--) {
      left -= Math.hypot(trail[k].x - trail[k - 1].x, trail[k].z - trail[k - 1].z);
      at = trail[k - 1];
    }
    if (left <= 0 || Math.hypot(hoglet.position.x - x, hoglet.position.z - z) > 1.6) hoglet.follow(at.x, at.z, dt);
    else hoglet.want.walk = 0;
    this.moveThing('hedgehog', hoglet.position.x, hoglet.position.z);
    if (Math.hypot(x - MUM.x, z - MUM.z) < 2.6 && !this.aloft) this.#reunion();
  }

  async #reunion() {
    const { pug, walker, story, hud, sound, fx, celebrate, showTrail, setScripted } = this.game, { hoglet, mum } = this;
    this.meeting = true;
    setScripted(true);
    walker.stop();
    hud.hush();
    hud.speak(['hedgehog', 'heart'], this.#above(mum), 2.4);
    mum.want.happy = 1;
    walker.face(MUM);
    await hoglet.walk([NOSES], 2.4);
    await Promise.all([hoglet.face(MUM.x, MUM.z), mum.face(NOSES.x, NOSES.z)]);
    hoglet.want.happy = 1;
    sound.play('love');
    fx.hearts.emit(20, new THREE.Vector3(NOSES.x, 0.8, NOSES.z - 0.6), new THREE.Vector3(0, 1.4, 0), { wild: 1.3, life: 1.5 });
    await this.#wait(1.2);
    await celebrate();
    story.did.add('hogletHome');
    hud.refresh(story);
    sound.play('twinkle');
    mum.want.happy = hoglet.want.happy = 0;
    this.#stayHome();
    await this.#wait(0.9);
    hud.speak(['pug', 'arrow', 'swirl'], this.#above(mum), 4.5);
    pug.excite(0.3);
    this.meeting = false;
    setScripted(false);
    showTrail('path', 14);
  }

  #stayHome() {
    this.hoglet.position.set(NOSES.x, 0, NOSES.z);
    this.moveThing('hedgehog', NOSES.x, NOSES.z);
    this.solids.set('hedgehog', { ...NOSES, r: 0.3 });
    this.ready();
  }

  // --- What happens at things ---------------------------------------------------------------------

  special = {
    hedgehog: async () => {
      const { pug, story, sound, hud, found } = this.game, { hoglet } = this;
      if (this.#home) {
        pug.excite(0.3);
        hud.speak(['pug', 'heart'], this.#above(hoglet), 2.4);
        return;
      }
      if (story.did.has('hogletFollows')) return pug.excite(0.2);
      await pug.sniff(0.1);
      this.brave = 6;
      sound.play('pop', { pitch: 1.3 });
      await this.#wait(0.5);
      await hoglet.face(pug.position.x, pug.position.z);
      story.did.add('metHoglet');
      if (found('hedgehog')) await this.#wait(2);
      if (this.#lit.length === GLOWS.length) return this.#comeAlong();
      this.#askForLight();
    },

    // In one end and out of the other
    log: async () => {
      const { pug, walker, sound, fx, found, hud, setScripted } = this.game, { object } = this.things.log;
      setScripted(true);
      hud.hush();
      const through = walker.goTo({ x: LOG.x + 2.0, z: LOG.z }, { direct: true });
      let rustled = 0;
      this.#run((dt) => {
        const { x } = pug.position, inside = Math.abs(x - LOG.x) < 1.3;
        object.rotation.x = inside ? 0.045 * Math.sin(this.clock * 26) : 0;
        rustled -= dt;
        if (inside && rustled < 0) {
          rustled = 0.4;
          sound.play('rustle', { volume: 0.6 });
          fx.dust.emit(4, new THREE.Vector3(LOG.x + 0.25, 1.35, LOG.z), new THREE.Vector3(0, 1, 0), { wild: 1, life: 0.8 });
        }
        if (x > LOG.x + 0.1) this.#release('log');
        return x > LOG.x + 1.9 || !walker.walking;
      }).then(() => { object.rotation.x = 0; });
      await through;
      await pug.perform('shake', {
        onProgress: (t) => { if (t < 0.6 && Math.random() < 0.4) fx.leaves.emit(1, pug.localToWorld(new THREE.Vector3(0, 0.7, 0)), new THREE.Vector3(0, 1.4, 0), { wild: 3, life: 1.2, color: Math.random() < 0.5 ? '#c9824f' : '#7ea070' }); },
      });
      setScripted(false);
      found('log');
    },

    berries: async () => {
      const { pug, sound, fx, found, hud } = this.game, { object } = this.things.berries;
      if (this.picked > 0) return hud.think([{ pic: 'bramble', missing: true }], 2);
      const bunches = [1, 2, 3].map((n) => object.getObjectByName(`bramble_berries${n}`));
      const at = new THREE.Vector3(lerp(BUSH.x, pug.position.x, 0.5), 0.5, lerp(BUSH.z, pug.position.z, 0.5));
      await pug.perform('eat', {
        onProgress: (t) => {
          bunches.forEach((b, i) => {
            if (!b.visible || t < 0.14 + i * 0.22) return;
            b.visible = false;
            for (const color of ['#994a9f', '#c06cc4']) fx.crumbs.emit(6, at, new THREE.Vector3(0, 1.6, 0), { wild: 2.2, life: 0.7, color });
            fx.leaves.emit(4, at, new THREE.Vector3(0, 1.2, 0), { wild: 2, life: 1, color: '#578f70' });
          });
          object.rotation.z = t < 0.72 ? 0.05 * Math.sin(t * 60) : 0;
        },
      });
      object.rotation.z = 0;
      this.picked = REGROW;
      sound.play('rustle');
      const first = this.#release('berries');
      found('berries');
      pug.excite(first ? 0.5 : 0.3);
    },

    toadstool: () => this.#bounce(),

    owl: async () => {
      const { pug, story, hud, sound, found } = this.game, { owl } = this;
      await pug.perform('bark');
      owl.want.awake = 1;
      this.owlUp = 9;
      owl.spin();
      sound.play('flutter', { volume: 0.6 });
      await this.#wait(1.8);
      const isNew = found('owl');
      // Owls know things
      setTimeout(() => hud.speak(story.thought, () => owl.localToWorld(new THREE.Vector3(0.1, 1.15, 0)), 4.5), isNew ? 2100 : 0);
    },

    skunk: async () => {
      const { pug, sound, fx, hud, found } = this.game, { skunk } = this;
      await pug.sniff(0.1);
      // Turns its back... up goes the tail...
      await skunk.face(SKUNK.x - 2, SKUNK.z);
      skunk.want.up = 1;
      sound.play('rustle', { volume: 0.5 });
      await this.#wait(0.55);
      const { x, z } = skunk.puff;
      await this.#job(0.9, () => {
        fx.stink.emit(1, new THREE.Vector3(x, 0.6, z), new THREE.Vector3(2.2, 0.5, 0), { wild: 1.1, life: 2, color: Math.random() < 0.5 ? '#b8dc5a' : '#8fc04a' });
      });
      sound.play('splat', { volume: 0.4, pitch: 1.5 });
      await pug.perform('flinch');
      hud.think(['skunk', 'mad'], 2.2);
      pug.tickle.smell(1);
      skunk.want.up = 0;
      skunk.want.sorry = 1;
      setTimeout(() => found('skunk'), 2300);
      await this.#wait(1.2);
      skunk.want.sorry = 0;
      skunk.face(SKUNK.x + 2, SKUNK.z);
    },

    basket: async () => {
      const { pug, hud, found } = this.game;
      await pug.sniff(0.3);
      found('basket');
      setTimeout(() => hud.think(['boots', 'arrow', 'strawberries'], 5), 2100); // that person again!
      pug.excite(0.4);
    },

    den: async () => {
      const { pug, story, hud, fx } = this.game, { mum } = this;
      if (this.#home) {
        pug.excite(0.3);
        fx.hearts.emit(5, mum.position.clone().setY(1.1), new THREE.Vector3(0, 1.1, 0), { wild: 0.7, life: 1.1 });
        hud.speak(['pug', 'heart'], this.#above(mum), 2.6);
        return;
      }
      if (story.did.has('hogletFollows')) return; // any moment now
      await pug.sniff(0.1);
      story.did.add('metMum');
      hud.speak([{ pic: 'hedgehog', missing: true }, 'heart'], this.#above(mum), 4.5);
    },

    path: async () => {
      const { walker, story, hud, pug, setScripted, enter } = this.game;
      if (!this.#home) return hud.think(story.thought); // can't leave yet, somebody's lost
      setScripted(true);
      hud.think(['swirl', 'heart'], 3);
      await pug.perform('bigSniff');
      await walker.goTo({ x: 12.6, z: 1.6 }, { direct: true });
      await enter('home', 'forest');
    },

    back: async () => {
      const { pug, sound, setScripted, enter } = this.game;
      setScripted(true);
      this.aloft = true;
      const from = pug.position.clone(), { x, z } = this.turtle.position;
      sound.play('boing');
      await this.#job(0.75, (u) => pug.position.set(lerp(from.x, x, u), lerp(from.y, this.turtle.backHeight, u) + 3.4 * u * (1 - u), lerp(from.z, z, u)));
      sound.play('step');
      await enter('ocean', 'forest');
    },
  };

  /** Boing. Boing! BOING! */
  async #bounce() {
    const { pug, sound, fx, found, hud, setScripted } = this.game;
    setScripted(true);
    hud.hush();
    const from = pug.position.clone(), yaw = pug.rotation.y;
    this.aloft = true;
    sound.play('boing');
    await this.#job(0.55, (u) => pug.position.set(lerp(from.x, TOAD.x, u), lerp(0, TOAD.top, u) + 3 * u * (1 - u), lerp(from.z, TOAD.z, u)));
    for (const [high, pitch] of [[0.8, 1], [1.6, 1.2], [2.6, 1.45]]) {
      this.squash = 1;
      sound.play('boing', { pitch });
      let top = high < 2; // only the last one gets up into the leaves
      await this.#job(0.62 * Math.sqrt(high), (u) => {
        pug.position.set(TOAD.x, TOAD.top + 4 * high * u * (1 - u), TOAD.z);
        pug.rotation.y = yaw + (high > 2 ? Math.PI * 2 * smoothstep(u, 0.05, 0.95) : 0);
        if (top || u < 0.45) return;
        top = true;
        sound.play('rustle');
        for (const color of ['#5c8573', '#7ea070', '#c9824f']) fx.leaves.emit(12, pug.position.clone().setY(3.9), new THREE.Vector3(0, 0.6, 0), { wild: 3.4, life: 1.9, color });
        this.#release('toadstool');
      });
    }
    this.squash = 1;
    sound.play('boing', { pitch: 0.9 });
    await this.#job(0.55, (u) => pug.position.set(lerp(TOAD.x, from.x, u), lerp(TOAD.top, 0, u) + 3 * u * (1 - u), lerp(TOAD.z, from.z, u)));
    sound.play('thud', { volume: 0.5, pitch: 1.3 });
    pug.rotation.y = yaw;
    this.aloft = false;
    pug.excite(0.5);
    setScripted(false);
    found('toadstool');
  }

  // --- Moving bits ------------------------------------------------------------------------------------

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

  restore({ did }) {
    for (const spot of GLOWS) if (did.has(`glow-${spot}`)) this.fireflies.release(spot);
    this.together = did.has('hogletFollows');
  }

  arrived() {
    const { story } = this.game, { hoglet } = this;
    this.jobs = [];
    this.aloft = this.meeting = false;
    this.trail = [];
    this.squash = 0;
    if (this.#home) this.#stayHome();
    else if (this.together) {
      // Picked up from last time, with a small friend in tow
      const { pug } = this.game;
      hoglet.position.set(pug.position.x - 0.9 * Math.cos(pug.rotation.y), 0, pug.position.z + 0.9 * Math.sin(pug.rotation.y));
      hoglet.want.curl = hoglet.now.curl = 0;
      this.solids.delete('hedgehog');
      this.ready();
    } else {
      // If it was left behind, it went back to where it knew
      story.did.delete('hogletFollows');
      hoglet.position.set(LOST.x, 0, LOST.z);
      hoglet.rotation.y = -0.6;
      hoglet.want.walk = 0;
      this.brave = 0;
      hoglet.want.curl = hoglet.now.curl = 1;
      this.solids.set('hedgehog', { ...LOST, r: 0.25 });
      this.moveThing('hedgehog', LOST.x, LOST.z);
      this.ready();
    }
    this.together = false;
    this.skunk.position.set(SKUNK.x, 0, SKUNK.z);
    this.skunk.rotation.y = 0;
    Object.assign(this.skunk.want, { up: 0, sorry: 0 });
    this.fireflies.settle();
  }

  update(dt, time) {
    this.clock = time;
    const { pug, story, sound } = this.game, { hoglet, owl, glow, hearth } = this;
    this.brave = Math.max(0, (this.brave ?? 0) - dt);
    hoglet.want.curl = this.#home || story.did.has('hogletFollows') || this.brave > 0 ? 0 : 1;
    this.#lead(dt);
    for (const who of [hoglet, this.mum, this.skunk, this.turtle]) who.update(dt);
    this.owlUp = Math.max(0, (this.owlUp ?? 0) - dt);
    owl.want.awake = this.owlUp > 0 ? 1 : 0;
    owl.update(dt);

    // Squash and wobble back
    this.squash = damp(this.squash, 0, 5, dt);
    const s = this.squash * Math.cos((1 - this.squash) * 14);
    this.things.toadstool.object.scale.set(1 + 0.16 * s, 1 - 0.3 * s, 1 + 0.16 * s);

    if (this.picked > 0 && (this.picked -= dt) <= 0) for (const n of [1, 2, 3]) this.things.berries.object.getObjectByName(`bramble_berries${n}`).visible = true;

    const around = GLOWS.filter((g) => this.fireflies.free.has(g) && !(this.#home && g !== 'berries')).length;
    this.lantern = damp(this.lantern, around / GLOWS.length, 2, dt);
    this.fireflies.update(dt);
    const flicker = 1 + 0.06 * Math.sin(time * 7) + 0.04 * Math.sin(time * 11.3);
    glow.position.copy(pug.position).add(new THREE.Vector3(0.3, 2.5, 0.5));
    glow.intensity = 8.5 * this.lantern * flicker;
    hearth.intensity = damp(hearth.intensity, this.#home ? 9 : 0, 1.5, dt);
    sound.loop('breeze', 0.4 + 0.25 * Math.sin(time * 0.23) + 0.15 * clamp(this.gloom, 0, 1));

    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
  }
}
