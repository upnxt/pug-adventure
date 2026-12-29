import * as THREE from 'three';
import { Fireflies } from './fireflies.js';
import { PEOPLE, Person } from './people.js';
import { Guests, crown, partyHat } from './party.js';
import { Place, matte, repaint } from './place.js';

// One big room: the front door on the left, the sofa in the middle, the kitchen on
// the right. It's dark, and everyone the pug has met is hiding in it.
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const TO_FRONT = -Math.PI / 2; // turns a model's front from +X to +Z
const CARRIED = 0.7; // how big the cake is, carried in
const TAIL_TURN = 0.25; // out from behind the curtain, along the wall so it's seen side on
const WOOL_Y = 0.45; // just high enough to peek over the sofa
const DOOR = { x: -9.3, z: 1.2 };
const CAKE = { x: 2.1, z: 1.5 };
const TABLE = { x: 7.9, z: 0.5 };
const SOFA = { x: 1.4, z: -3.6 };
const HALLWAY = { x: 5.6, z: -6.0 };
const HOST = { x: 2.4, z: 0.05 }; // where the cake gets put down from
const CHICK = { x: -0.42, z: 0.91, turn: -2.0 }; // which way the duckling peeks out
const LAMPS = { // id: where it stands, and who gives themselves away when it's lit
  hall: { x: -6.2, z: 3.1, who: 'bigdog' },
  lounge: { x: 3.9, z: -3.5, who: 'sheep' },
  kitchen: { x: 6.1, z: 3.3, who: 'mallard' },
};
const FRONT_ROW = { x: 0.75, z: 1.7 };
const SWARMS = ['one', 'two', 'three'];
const CONFETTI = ['#f2767a', '#ffcb55', '#6bb3e0', '#8fcf7f', '#c79be6', '#ffffff'];

const lamp = (id) => ({ model: 'lantern', at: [LAMPS[id].x, LAMPS[id].z], solid: 0.34, reach: 1.05, tap: [0.65, 0.45] });
const THINGS = {
  'lamp-hall': lamp('hall'),
  'lamp-lounge': lamp('lounge'),
  'lamp-kitchen': lamp('kitchen'),
  curtains: { at: [-3.2, -4.9], stand: { x: -3.2, z: -3.75 }, tap: [1.5, 1.2] },
  sofa: { at: [SOFA.x, SOFA.z], turn: TO_FRONT, box: [1.8, 0.72], stand: { x: SOFA.x - 0.75, z: SOFA.z + 1.55 }, tap: [1.2, 0.6] },
  photo: { model: null, at: [SOFA.x, -5.1], stand: { x: SOFA.x + 0.9, z: SOFA.z + 1.5 }, tap: [0.85, 2.45] },
  petbed: { at: [-7.1, -3.2], turn: -0.6, solid: 0.6, reach: 1.25, tap: [0.95, 0.25] },
  toybox: { at: [-5.9, -4.35], turn: TO_FRONT, box: [0.58, 0.4], stand: { x: -5.9, z: -3.15 }, tap: [0.75, 0.5] },
  present: { at: [9.4, 2.9], turn: 0.4, solid: 0.45, reach: 1.15, tap: [0.75, 0.4] },
  wellies: { model: 'boots', at: [-8.75, 3.0], turn: -0.3, solid: 0.35, reach: 1.05, tap: [0.7, 0.45] },
  table: { model: 'partytable', at: [TABLE.x, TABLE.z], solid: 1.2, stand: { x: TABLE.x - 1.75, z: TABLE.z + 0.4 }, tap: [1.35, 0.6] },
  cake: { model: null, at: [CAKE.x, CAKE.z], stand: { x: CAKE.x - 1.3, z: CAKE.z }, tap: [0.8, 0.5] },
  you: { model: null, at: [HOST.x, HOST.z], stand: { x: HOST.x - 1.15, z: HOST.z + 0.25 }, tap: [0.8, 1.6] },
  back: { model: null, at: [DOOR.x, DOOR.z], stand: { x: DOOR.x + 1.0, z: DOOR.z }, tap: [1.1, 0.9] },
};

export class Home extends Place {
  indoors = true; // no planes in here
  bounds = { minX: -9.0, maxX: 10.2, minZ: -4.5, maxZ: 4.4 };
  view = { minX: -6.6, maxX: 7.6, minZ: -2.7, maxZ: 2.1 };
  sky = '#23264f'; // night
  outside = { seed: 97, top: '#101230', ground: '#2c4340', things: ['pine', 'bush', 'tree'] };
  sun = { color: '#ffe4c4', from: [7, 13, 8] };
  ambient = { sky: '#fff0dc', ground: '#cfa986', strength: 1.5 };
  starts = { forest: { x: DOOR.x + 0.9, z: DOOR.z, turn: 0 } };

  jobs = [];
  aloft = false;
  dark = 0.84;
  open = 0; // the curtains
  swing = 0; // the flap in the door
  flames = false;

  constructor(kit, game) {
    super(kit, game);
    this.#floor();
    this.add(this.room = kit.getObjectByName('room').clone());
    this.#furnish();
    this.addThings(THINGS);

    this.lamps = Object.entries(LAMPS).map(([id, { x, z, who }], i) => {
      const { object } = this.things[`lamp-${id}`];
      repaint(object, { lantern_paper: '#fdf2dc' }); // its own paper, so it can glow alone
      const paper = [];
      object.traverse((o) => { if (o.isMesh && o.material.name === 'lantern_paper') paper.push(o.material); });
      const light = new THREE.PointLight('#ffc474', 0, 8, 1.3);
      light.position.set(x, 1.25, z);
      this.add(light);
      return { id, x, z, who, swarm: SWARMS[i], paper, light, level: 0 };
    });

    this.fireflies = new Fireflies(Object.fromEntries(SWARMS.map((s) => [s, { x: DOOR.x, y: 1, z: DOOR.z, r: 0.5 }])), []);
    for (const s of SWARMS) this.fireflies.release(s);
    this.fireflies.lead = (bug) => this.#whereTo(bug);
    this.add(this.fireflies);
    this.glow = new THREE.PointLight('#ffd98a', 0, 9, 1.4); // round the pug, then on the cake
    this.add(this.glow);

    this.guests = new Guests(kit, game);
    this.add(this.guests);
    this.#giveaways();

    this.you = new Person(kit, PEOPLE.you);
    const hat = partyHat(kit, 1);
    this.you.updateMatrixWorld(true);
    hat.position.copy(crown(this.you.head, this.you.head)).y -= 0.07;
    hat.scale.setScalar(1.15);
    this.you.head.add(hat);
    this.add(this.you);
    this.cake = kit.getObjectByName('partycake').clone();
    this.cake.rotation.y = Math.PI; // eaten from the left
    this.add(this.cake);
    this.#decorate();
    this.ready();
  }

  // --- The house -----------------------------------------------------------------------

  #floor() {
    this.slab(20.3, 10.5, 0.45, -0.05, '#cf9f6f', '#8a6248');
    this.slab(5.6, 10.1, 7.8, -0.05, '#ece2d0', '#8a6248', 0.004); // the kitchen's
    this.slab(2.6, 1.9, HALLWAY.x, -6.0, '#b98a5e', '#8a6248', 0);
    this.slab(6, 3.4, -3.2, -7.1, '#42604f', '#42604f', -0.02); // the garden, through the window
    const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(14.3, 0.004, 0.028), matte('#b5855a'), 12);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 12; i++) boards.setMatrixAt(i, m.makeTranslation(-2.2, 0.003, -4.6 + i * 0.82));
    const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.004, 1), matte('#d9cbb4'), 13);
    for (let i = 0; i < 13; i++) tiles.setMatrixAt(i, m.makeScale(i < 5 ? 0.03 : 5.6, 1, i < 5 ? 10.1 : 0.03).setPosition(i < 5 ? 5.9 + i * 1.12 : 7.8, 0.007, i < 5 ? -0.05 : -4.6 + (i - 5) * 1.3));
    for (const mesh of [boards, tiles]) {
      mesh.receiveShadow = true;
      this.add(mesh);
    }
    const ring = (x, z, r, color, y) => {
      const rug = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), matte(color));
      rug.position.set(x, y, z);
      rug.receiveShadow = true;
      this.add(rug);
    };
    ring(CAKE.x, CAKE.z, 2.65, '#d9807a', 0.012);
    ring(CAKE.x, CAKE.z, 2.4, '#f6e3c8', 0.015);
    ring(CAKE.x, CAKE.z, 1.75, '#8db8bb', 0.018);
    ring(CAKE.x, CAKE.z, 1.15, '#f6e3c8', 0.021);
    this.slab(1.3, 1.9, DOOR.x + 1.0, DOOR.z, '#7d8f6a', '#7d8f6a', 0.02); // wipe your paws
  }

  #furnish() {
    this.put('shelf', -9.05, -2.35);
    this.solids.set('shelf', { x: -9.1, z: -2.35, hx: 0.4, hz: 0.8 });
    this.put('fridge', 7.2, -4.65, TO_FRONT);
    this.put('counter', 9.3, -4.65, TO_FRONT).scale.z = 0.72;
    this.solids.set('counter', { x: 8.6, z: -4.7, hx: 2.1, hz: 0.6 });
    // Flour, eggs, milk: so that's what they were all for
    for (const [name, x, s] of [['flour', 8.5, 0.75], ['nest', 9.35, 0.8], ['milk', 10.1, 0.62]]) {
      const thing = this.put(name, x, -4.6, -0.8, s);
      thing.position.y = 1.32;
    }
    const berries = this.put('strawberries', TABLE.x + 0.35, TABLE.z - 0.3, 0.4, 0.85);
    berries.position.y = 1.06;
    const frame = this.put('photo', SOFA.x, -5.15, TO_FRONT);
    frame.position.y = 1.95;
    const { pictures } = this.game.hud;
    for (const [pic, x, size] of [['you', -0.26, 0.72], ['pug', 0.3, 0.62]]) {
      const print = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: new THREE.TextureLoader().load(pictures[pic]), transparent: true, roughness: 1 }));
      print.material.map.colorSpace = THREE.SRGBColorSpace;
      print.position.set(SOFA.x + x, 1.95 + 0.1 + size / 2, -5.1 + x * 0.01);
      this.add(print);
    }
    for (const [x, z, s, box, bow] of [[9.75, 3.95, 0.85, '#f2767a', '#ffffff'], [8.75, 3.85, 0.7, '#8fcf7f', '#c79be6']]) {
      repaint(this.put('present', x, z, x, s), { present: box, ribbon: bow });
      this.solids.set(`present${x}`, { x, z, r: 0.42 * s });
    }
  }

  /** Bits that stick out: a tail, some wool, and somebody who can't wait. */
  #giveaways() {
    // The big dog's tail, out from behind the curtain: fluffy, tapering, white at the tip
    this.tail = new THREE.Group();
    const fur = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
    const brown = fur('#bd784a'), white = fur('#f4eee4'), puff = new THREE.SphereGeometry(1, 16, 12);
    for (let k = 0; k <= 11; k++) {
      const t = k / 11, bit = new THREE.Mesh(puff, t > 0.82 ? white : brown);
      bit.position.set(0.85 * t, 0.15 * t + 0.4 * t * t, 0);
      bit.scale.setScalar(0.125 - 0.04 * t + (t > 0.82 ? 0.015 : 0));
      bit.castShadow = true;
      this.tail.add(bit);
    }
    this.tail.position.set(-1.45, 0.5, -4.72);
    this.tail.rotation.y = TAIL_TURN;
    // The sheep, sideways behind the sofa: a woolly back and two eyes over the top
    this.wool = this.put('sheep', 1.9, -4.78, 0, 0.9);
    this.wool.position.y = WOOL_Y;
    this.chick = this.put('duckling', TABLE.x, TABLE.z, CHICK.turn, 1.2);
    this.add(this.tail);
  }

  #decorate() {
    this.bunting = [-7.9, -5.9, -0.3, 1.7, 3.6, 8.3].map((x) => this.put('bunting', x, -5.0));
    this.balloons = [[-0.9, -4.6, 0], [0.0, -4.75, 1], [3.6, -4.65, 2], [8.9, -1.2, 3], [9.5, -0.4, 4], [-8.4, 4.1, 1], [-7.7, 4.3, 2]].map(([x, z, c], i) => {
      const balloon = this.put('balloon', x, z, i);
      repaint(balloon, { balloon: ['#f2767a', '#ffcb55', '#6bb3e0', '#8fcf7f', '#c79be6'][c] });
      return { balloon, x, z, high: 2.1 + 0.35 * Math.sin(i * 2.7), i };
    });
  }

  // --- Light -------------------------------------------------------------------------------

  #is(flag) {
    return this.game.story.did.has(flag);
  }

  get #lit() {
    return this.lamps.filter((l) => this.#is(`lit-${l.id}`));
  }

  get gloom() {
    return this.dark;
  }

  /** Round the pug, into a lantern once there's one to fill, and everywhere at a party. */
  #whereTo(bug) {
    const i = SWARMS.indexOf(bug.swarm);
    if (this.#is('surprised')) return { x: -5 + i * 5, y: 2.7, z: -0.8, r: 2.6 };
    const full = this.#lit[i]; // in the order they were lit
    if (full) return { x: full.x, y: 0.5, z: full.z, r: 0.2 };
    const { x, y, z } = this.game.pug.position;
    return { x, y: y + 1.65, z, r: 1.1 };
  }

  async #light(lantern) {
    const { pug, story, sound, hud, fx, found } = this.game;
    if (this.#is(`lit-${lantern.id}`)) return pug.excite(0.2);
    await pug.perform('bark');
    story.did.add(`lit-${lantern.id}`);
    sound.play('twinkle');
    await this.#wait(0.6);
    fx.sparks.emit(16, new THREE.Vector3(lantern.x, 0.9, lantern.z), new THREE.Vector3(0, 1.2, 0), { wild: 2, life: 0.9 });
    const isNew = found('lantern');
    if (this.#lit.length === this.lamps.length) return this.#surprise();
    // Somebody couldn't keep quite still
    setTimeout(() => {
      if (this.#is('surprised')) return;
      this.#giggle(lantern.who);
      hud.think([{ pic: lantern.who, missing: true }], 3);
    }, isNew ? 2300 : 700);
  }

  #giggle(who) {
    const { sound } = this.game;
    this.shy = { who, left: 1.1 };
    if (who === 'bigdog') [0, 160, 320].forEach((at) => setTimeout(() => sound.play('thud', { volume: 0.5 }), at));
    else sound.play(who === 'sheep' ? 'baa' : 'peep', { volume: 0.45 });
  }

  // --- The surprise -------------------------------------------------------------------------------

  #confetti(x, z, n = 45, y = 2.4) {
    const { fx } = this.game;
    for (const color of CONFETTI) fx.confetti.emit(Math.round(n / CONFETTI.length), new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1.6, 0), { wild: 6, life: 3.2, color });
  }

  #partyOn() {
    this.wool.visible = this.tail.visible = this.chick.visible = false;
    for (const g of this.guests.all) if (!(g.at[2] > 0) && g.name !== 'cow') this.solids.set(`guest-${g.name}`, { x: g.at[0], z: g.at[1], r: { bigdog: 0.75, sheep: 0.45 }[g.name] ?? 0.2 });
    this.solids.set('you', { ...HOST, r: 0.3 });
    this.solids.set('cake', { ...CAKE, r: 0.62 });
    this.ready();
    this.#dressUp();
  }

  /** A hat for the pug, and little ones for the babies. */
  #dressUp() {
    const { pug, babies } = this.game;
    const wear = (who, i) => {
      const gear = new THREE.Group(), hat = partyHat(this.kit, i);
      hat.position.set(0.03, 0.285, 0);
      hat.rotation.z = 0.12;
      gear.add(hat);
      who.takeOff();
      who.putOn(gear);
    };
    wear(pug, 2);
    [[babies.blue, 0.45, 3.1], [babies.yellow, 1.3, 3.75]].forEach(([baby, x, z], i) => {
      baby.was ??= baby.parent;
      this.add(baby);
      baby.visible = true;
      baby.position.set(x, 0, z);
      baby.rotation.set(0, Math.atan2(-(CAKE.z - z), CAKE.x - x), 0);
      wear(baby, i);
    });
  }

  async #surprise() {
    const { pug, walker, story, hud, sound, fx, setScripted, celebrate, showTrail } = this.game, { you, cake } = this;
    setScripted(true);
    hud.hush();
    this.focus = { x: 0.9, z: 0 };
    await this.#wait(1.5); // ...very quiet...
    story.did.add('surprised');
    this.#partyOn();
    sound.play('hooray');
    sound.music('party');
    this.guests.leapOut(CAKE);
    for (const [x, z] of [[-3.2, -3.5], [1.6, -3], [7, 0.5], [0, 1]]) this.#confetti(x, z);
    await pug.perform('flinch');
    this.babiesOut = true;
    await this.#wait(0.9);
    this.guests.cheer();
    await celebrate();

    // And who's this? Front row, quick
    this.focus = { x: 2.6, z: -0.4 };
    await walker.goTo(FRONT_ROW);
    walker.face(HALLWAY);
    you.visible = cake.visible = true;
    cake.scale.setScalar(CARRIED); // a big cake: a bit smaller in their arms, so they can get their hands under it
    this.carrying = true;
    this.flames = true;
    you.want.carry = 1;
    you.position.set(HALLWAY.x, 0, HALLWAY.z);
    you.rotation.y = TO_FRONT;
    await you.walk([{ x: HALLWAY.x, z: -3.2 }, { x: 5.3, z: -2.1 }, { x: 2.5, z: -1.9 }, HOST], 1.7);
    await you.face(CAKE.x, CAKE.z + 1);
    this.carrying = false;
    const from = cake.position.clone();
    await this.#job(0.7, (u) => {
      cake.position.set(lerp(from.x, CAKE.x, u), from.y * (1 - smoothstep(u, 0, 1)), lerp(from.z, CAKE.z, u));
      cake.scale.setScalar(lerp(CARRIED, 1, smoothstep(u, 0, 1)));
    });
    sound.play('thud', { volume: 0.3, pitch: 1.6 });
    you.want.carry = 0;
    you.want.joy = 1;
    hud.speak(['pug', 'heart'], () => you.localToWorld(new THREE.Vector3(0, 2.95, 0)), 3.5);

    // Home!
    const { stand } = this.things.you;
    const hug = walker.goTo(stand);
    await hug;
    await walker.face(HOST);
    sound.play('love');
    fx.hearts.emit(26, new THREE.Vector3((stand.x + HOST.x) / 2, 1.3, HOST.z), new THREE.Vector3(0, 1.4, 0), { wild: 1.6, life: 1.6 });
    pug.excite(0.8);
    await pug.perform('hop');
    you.want.joy = 0;
    this.guests.calm();
    hud.think(['swirl', 'arrow', 'partycake'], 5); // so that's what it was, all along
    this.focus = null;
    hud.refresh(story);
    setScripted(false);
    showTrail('cake', 14);
  }

  // --- The cake ---------------------------------------------------------------------------------------

  /** Out go the candles. Any sneeze will do, and everybody cheers. */
  sneezed() {
    const { pug, fx, sound } = this.game;
    if (!this.flames || this.carrying || Math.hypot(pug.position.x - CAKE.x, pug.position.z - CAKE.z) > 2.4) return;
    this.flames = false;
    this.game.story.did.add('blown');
    for (let i = 1; i <= 3; i++) {
      const at = this.cake.getObjectByName(`candle_flame${i}`).getWorldPosition(new THREE.Vector3());
      fx.smoke.emit(4, at, new THREE.Vector3(0.3, 0.9, 0), { wild: 0.3, life: 1.6 });
    }
    sound.play('splash', { pitch: 0.7 });
    this.#wait(0.6).then(() => {
      sound.play('hooray');
      this.guests.cheer();
      this.you.want.joy = 1;
      for (const [x, z] of [[CAKE.x, CAKE.z], [-1.5, 0], [5, 0]]) this.#confetti(x, z, 50);
      this.blown?.();
      return this.#wait(2.4);
    }).then(() => { this.you.want.joy = 0; });
  }

  async #cake() {
    const { pug, walker, story, hud, sound, fx, found, setScripted, celebrate, finish } = this.game;
    if (!this.#is('surprised')) return;
    if (this.#is('cakeEaten')) {
      pug.excite(0.4);
      hud.think(['partycake', 'heart'], 2.5);
      return;
    }
    setScripted(true);
    hud.hush();
    if (this.flames) {
      hud.think(['partycake', 'heart'], 2);
      await pug.perform('bigSniff');
      // Cream... up the nose... ah... ah...
      const out = new Promise((done) => { this.blown = done; });
      pug.sneeze();
      await out;
      await celebrate();
      await walker.face(CAKE);
    }
    const cake = this.cake.getObjectByName('cake');
    this.cake.getObjectByName('candles').visible = false;
    for (const part of [0, 1]) {
      await pug.perform('eat', { onProgress: (t) => {
        this.eat(cake, 0.694 * (part + clamp(t / 0.72, 0, 1)) / 2, { crumbs: ['#f7cc80', '#fca8bd', '#ffffff'] });
      } });
    }
    story.did.add('cakeEaten');
    found('cake');
    fx.hearts.emit(24, pug.position.clone().setY(1.2), new THREE.Vector3(0, 1.3, 0), { wild: 1.6, life: 1.6 });
    sound.play('love');
    this.guests.cheer();
    await celebrate();
    await this.#wait(1.6);
    hud.refresh(story);
    setScripted(false);
    finish();
  }

  // --- What happens at things ------------------------------------------------------------------------------

  special = {
    'lamp-hall': () => this.#light(this.lamps[0]),
    'lamp-lounge': () => this.#light(this.lamps[1]),
    'lamp-kitchen': () => this.#light(this.lamps[2]),
    cake: () => this.#cake(),

    curtains: async () => {
      const { pug, found } = this.game;
      await pug.sniff(0.2);
      if (!this.#is('surprised')) this.shy = { who: 'frozen', left: 2.2 }; // nobody here, honest
      found('curtains');
    },

    table: async () => {
      const { pug, hud } = this.game;
      await pug.sniff(0.2);
      if (this.#is('surprised')) return hud.think(['strawberries', 'arrow', 'partycake'], 3);
      this.#giggle('mallard');
      hud.think([{ pic: 'mallard', missing: true }], 2.5);
    },

    /** Not allowed, strictly speaking. */
    sofa: async () => {
      const { pug, sound, fx, found, setScripted } = this.game, { object } = this.things.sofa;
      setScripted(true);
      this.aloft = true;
      const from = pug.position.clone(), yaw = pug.rotation.y, top = 0.74;
      const seat = { x: SOFA.x - 0.35, z: SOFA.z + 0.12 };
      sound.play('boing');
      await this.#job(0.5, (u) => pug.position.set(lerp(from.x, seat.x, u), lerp(0, top, u) + 2.2 * u * (1 - u), lerp(from.z, seat.z, u)));
      for (const [high, pitch] of [[0.5, 1], [0.8, 1.2], [1.1, 1.35]]) {
        sound.play('boing', { pitch });
        await this.#job(0.5 * Math.sqrt(high + 0.4), (u) => {
          pug.position.set(seat.x, top + 4 * high * u * (1 - u), seat.z);
          pug.rotation.y = yaw - Math.PI * smoothstep(u, 0, 1) * (high > 1 ? 1 : 0);
          object.scale.y = 1 - 0.07 * Math.max(0, 1 - u * 4);
        });
      }
      object.scale.y = 1;
      if (!this.#is('surprised')) this.#giggle('sheep');
      fx.dust.emit(6, new THREE.Vector3(seat.x, top, seat.z), new THREE.Vector3(0, 0.7, 0), { wild: 1, life: 0.8 });
      await this.#wait(0.5);
      sound.play('boing');
      await this.#job(0.5, (u) => pug.position.set(lerp(seat.x, from.x, u), lerp(top, 0, u) + 1.6 * u * (1 - u), lerp(seat.z, from.z, u)));
      this.aloft = false;
      setScripted(false);
      found('sofa');
    },

    photo: async () => {
      const { pug, hud, fx, found } = this.game;
      pug.excite(0.3);
      fx.hearts.emit(6, pug.position.clone().setY(1.2), new THREE.Vector3(0, 1.1, 0), { wild: 0.8, life: 1.2 });
      if (found('photo')) setTimeout(() => hud.think(['you', 'heart', 'pug'], 4), 2100);
      else hud.think(['you', 'heart', 'pug'], 3);
    },

    petbed: async () => {
      const { pug, found, setScripted } = this.game, { x, z } = this.things.petbed;
      setScripted(true);
      const from = pug.position.clone();
      await pug.perform('wallow', { onProgress: (t) => {
        const u = smoothstep(t, 0, 0.18) * (1 - smoothstep(t, 0.84, 1));
        pug.position.x = lerp(from.x, x, u);
        pug.position.z = lerp(from.z, z, u);
      } });
      pug.position.copy(from);
      setScripted(false);
      found('nap');
      pug.excite(0.4);
    },

    toybox: async () => {
      const { pug, sound, found, hud } = this.game, { x, z } = this.things.toybox;
      const land = { x: x + 1.5, z: z + 1.3 };
      let toy = null;
      await pug.perform('dig', { onProgress: (t) => {
        if (t < 0.45) return;
        if (!toy) {
          if (this.toy) this.remove(this.toy);
          this.toy = toy = this.put(this.toys++ % 2 ? 'ball' : 'duck', x, z, 0.6);
          sound.play('squeak');
        }
        const u = Math.min(1, (t - 0.45) / 0.35);
        toy.position.set(lerp(x, land.x, u), lerp(0.6, 0, u) + 4 * u * (1 - u) + (toy.name === 'ball' ? 0.02 : 0), lerp(z, land.z, u));
        toy.rotation.x = u * Math.PI * 2;
      } });
      if (!found('toys')) hud.think(['duck', 'heart'], 2);
      pug.excite(0.4);
    },

    present: async () => {
      const { pug, sound, story, hud, found } = this.game, { object, x, z } = this.things.present;
      if (!this.#is('surprised')) return hud.think(story.thought); // it's too dark for presents
      if (this.unwrapped) return pug.excite(0.3);
      this.unwrapped = true;
      let next = 0.1;
      await pug.perform('dig', { onProgress: (t) => {
        if (t < next) return;
        next += 0.16;
        sound.play('page', { pitch: 1.2 });
        for (const color of ['#6bb3e0', '#ffcb55']) this.game.fx.confetti.emit(6, new THREE.Vector3(x, 0.5, z), new THREE.Vector3(0, 1.6, 0), { wild: 3, life: 1.4, color });
      } });
      sound.play('pop');
      const prize = this.put('steak', x, z, 0.6, 1.2);
      await this.#job(0.55, (u) => {
        for (const name of ['present_lid', 'present_bow']) object.getObjectByName(name).rotation.z = 2 * smoothstep(u, 0, 0.6);
        prize.position.set(lerp(x, x - 1.1, u), 0.4 * (1 - u) + 3.6 * u * (1 - u), lerp(z, z + 0.75, u));
        prize.rotation.x = u * Math.PI * 2;
      });
      this.prize = prize;
      sound.play('love');
      found('present');
      await this.game.walker.goTo({ x: x - 1.95, z: z + 0.75 });
      await this.game.walker.face(prize.position);
      if (this.prize !== prize || Math.hypot(pug.position.x - prize.position.x, pug.position.z - prize.position.z) > 1.4) return;
      this.prize = null;
      await pug.perform('eat', { onProgress: (t) => this.eat(prize, t, { crumbs: ['#994a33', '#e57a73'] }) });
      this.remove(prize);
      hud.think(['pug', 'heart'], 2);
    },

    wellies: async () => {
      const { pug, hud } = this.game;
      await pug.sniff(0.3);
      hud.think(this.#is('surprised') ? ['boots', 'arrow', 'you'] : ['boots', 'heart'], 4); // I know those!
      pug.excite(0.4);
    },

    you: async () => {
      const { pug, hud, sound, fx } = this.game, { you } = this;
      if (!this.#is('surprised')) return;
      you.want.joy = 1;
      sound.play('love');
      fx.hearts.emit(12, new THREE.Vector3(HOST.x - 0.5, 1.4, HOST.z + 0.1), new THREE.Vector3(0, 1.3, 0), { wild: 1.2, life: 1.4 });
      hud.speak(['pug', 'heart'], () => you.localToWorld(new THREE.Vector3(0, 2.95, 0)), 2.6);
      await pug.perform('spin');
      you.want.joy = 0;
    },

    back: async () => {
      const { walker, setScripted, enter } = this.game;
      setScripted(true);
      this.swing = 1;
      await walker.goTo({ x: DOOR.x - 0.1, z: DOOR.z }, { direct: true });
      await enter('forest', 'home');
    },
  };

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

  restore({ did, found }) {
    // Closed just as the last lantern was lit? Then light it again, or they'd wait for ever
    if (!did.has('surprised') && this.#lit.length === this.lamps.length) did.delete('lit-kitchen');
    if (did.has('cakeEaten')) {
      this.eat(this.cake.getObjectByName('cake'), 1, { crumbs: [] });
      this.cake.getObjectByName('candles').visible = false;
    }
    if (!found.has('present')) return;
    this.unwrapped = true;
    for (const name of ['present_lid', 'present_bow']) this.things.present.object.getObjectByName(name).rotation.z = 2;
  }

  arrived() {
    const { sound } = this.game, { you, cake } = this, party = this.#is('surprised');
    this.jobs = [];
    this.aloft = this.carrying = false;
    this.focus = null;
    this.swing = 1;
    this.toys ??= 0;
    this.fireflies.settle();
    this.dark = this.#want;
    this.open = party ? 1 : 0;
    you.visible = cake.visible = party;
    if (!party) return;
    this.babiesOut = true;
    this.flames = !this.#is('blown');
    you.position.set(HOST.x, 0, HOST.z);
    you.rotation.y = TO_FRONT;
    you.want.carry = 0;
    cake.position.set(CAKE.x, 0, CAKE.z);
    cake.scale.setScalar(1);
    this.guests.settle(CAKE);
    this.guests.calm();
    this.#partyOn();
    sound.music('party');
  }

  /** The babies only come for the party. */
  left() {
    for (const baby of Object.values(this.game.babies)) {
      if (baby.parent !== this) continue;
      baby.takeOff();
      baby.visible = false;
      baby.was.add(baby);
    }
    this.babiesOut = false;
  }

  get #want() {
    if (!this.#is('surprised')) return 0.84 - 0.15 * this.#lit.length;
    return this.flames && !this.carrying ? 0.3 : 0.06; // candles look best with the lights down
  }

  update(dt, time) {
    const { pug, sound, babies } = this.game, party = this.#is('surprised');
    this.dark = damp(this.dark, this.#want, party ? 4 : 1.8, dt);
    this.open = damp(this.open, party ? 1 : 0, 5, dt);

    // Curtains
    const { object: curtains } = this.things.curtains;
    this.shy = this.shy?.left > dt ? { ...this.shy, left: this.shy.left - dt } : null;
    const rustle = this.shy?.who === 'bigdog' ? 0.05 * Math.sin(time * 26) * Math.min(1, this.shy.left * 2) : 0;
    curtains.getObjectByName('curtain_L').scale.x = curtains.getObjectByName('curtain_R').scale.x = 1 - 0.74 * this.open;
    curtains.rotation.y = rustle * 0.6;

    // Whoever isn't hiding very well
    const still = this.shy?.who === 'frozen';
    this.tail.rotation.y = TAIL_TURN + (still ? 0 : 0.4 * Math.sin(time * 6) * (0.4 + 0.6 * Math.max(0, Math.sin(time * 0.8))));
    this.wool.position.y = WOOL_Y + (this.shy?.who === 'sheep' ? 0.1 * Math.abs(Math.sin(time * 16)) : 0.015 * Math.sin(time * 2));
    const { x, z } = pug.position, near = Math.hypot(x - this.chick.position.x, z - this.chick.position.z) < 2;
    const peep = near && this.shy?.who !== 'mallard' ? 0 : smoothstep(Math.sin(time * 0.9), -0.2, 0.3);
    this.chickOut = damp(this.chickOut ?? 0, peep, 7, dt);
    const far = 0.9 + 0.42 * this.chickOut;
    this.chick.position.set(TABLE.x + CHICK.x * far, 0, TABLE.z + CHICK.z * far);
    this.chick.rotation.y = CHICK.turn + 0.3 * Math.sin(time * 2.4);

    // Light
    this.lamps.forEach((l) => {
      l.level = damp(l.level, this.#is(`lit-${l.id}`) ? 1 : 0, 2.2, dt);
      const flicker = 1 + 0.05 * Math.sin(time * 8 + l.x) + 0.03 * Math.sin(time * 13.7 + l.z);
      l.light.intensity = (party ? 4 : 10) * l.level * flicker;
      for (const m of l.paper) {
        m.emissive.set('#ff9f3d');
        m.emissiveIntensity = 1.05 * l.level * flicker;
      }
    });
    const left = party ? 0 : 1 - this.#lit.length / this.lamps.length, { glow, cake, you } = this;
    if (party && cake.visible) glow.position.copy(cake.position).add(new THREE.Vector3(-0.3, 1.3, 0.2));
    else glow.position.copy(pug.position).add(new THREE.Vector3(0.3, 2.5, 0.5));
    glow.intensity = damp(glow.intensity, party ? (this.flames && cake.visible ? 7 + 0.7 * Math.sin(time * 9) : 0) : 8.5 * left, 4, dt);
    this.fireflies.update(dt);

    // The party
    this.guests.update(dt);
    if (this.babiesOut) for (const baby of Object.values(babies)) if (baby.parent === this) {
      baby.update(dt);
      if (!baby.busy && Math.random() < dt * 0.12) baby.perform('hop');
    }
    if (you.visible) {
      you.update(dt);
      if (this.carrying) you.localToWorld(cake.position.set(0.75, 1.28, 0)); // held out in front, hands under the plate
      else if (!you.job) you.turn(x - you.position.x, z - you.position.z, dt * 0.3);
    }
    for (let i = 1; i <= 3; i++) {
      const flame = cake.getObjectByName(`candle_flame${i}`);
      flame.visible = this.flames;
      flame.scale.set(1, 1 + 0.18 * Math.sin(time * 17 + i * 2), 1);
      flame.rotation.x = 0.12 * Math.sin(time * 9 + i);
    }
    this.bunting.forEach((b, i) => {
      b.position.y = 5.2 - 1.75 * smoothstep(this.open, 0, 1) + 0.02 * Math.sin(time * 1.6 + i);
      b.visible = this.open > 0.03;
    });
    for (const { balloon, high, i, x: bx, z: bz } of this.balloons) {
      balloon.visible = this.open > 0.03;
      balloon.position.set(bx + 0.06 * Math.sin(time * 0.9 + i * 2), lerp(0.3, high, this.open) + 0.07 * Math.sin(time * 1.2 + i), bz);
      balloon.rotation.z = 0.06 * Math.sin(time * 1.1 + i);
    }
    this.swing = Math.max(0, this.swing - dt * 0.6);
    this.room.getObjectByName('room_flap').rotation.z = 0.9 * this.swing * Math.cos((1 - this.swing) * 16);

    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
    if (!party) sound.loop('breeze', 0.12);
  }
}
