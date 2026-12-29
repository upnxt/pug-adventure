import * as THREE from 'three';
import { BigDog } from './bigdog.js';
import { Cat } from './cat.js';
import { Ducks } from './ducks.js';
import { Merry } from './merry.js';
import { Fans } from './people.js';
import { Place, matte, repaint } from './place.js';

// A wall runs along the back (-Z): the cat's alley comes through on the left,
// and the amazing smell goes over the top on the right.
const { lerp, smoothstep } = THREE.MathUtils;
const BALL = 0.19; // its radius
const WALL_Z = -6.2;
const WALL_TOP = 1.68;
const GATE_X = -9.4;
const POND = { x: -0.6, z: 1.7, rx: 3.0, rz: 1.9 };
const SHORE = { x: -0.4, z: -0.95 }; // where the pug stands to deal with ducks
const SLIDE = { x: -5.4, z: -3.5 };
const HEAP = { x: SLIDE.x + 4.15, z: SLIDE.z };
const MERRY = { x: -6.1, z: 2.5 };
const CLIMB = { x: 8.4, z: -5.2 }; // the dog stands here to give a boost
const DOG = { x: 8.3, z: -3.5, turn: (-3 * Math.PI) / 4 };
const ALONG_WALL = -Math.PI / 2; // turns a model's front from +X to +Z
/** A spot in front of where the dog lies. Across the screen, so both are seen side-on. */
const before = (far) => ({ x: DOG.x - far * 0.707, z: DOG.z + far * 0.707 });

const THINGS = {
  bigdog: { model: null, at: [DOG.x, DOG.z], solid: 1.0, reach: 2.1, stand: before(2.9), tap: [1.25, 0.7] },
  ball: { at: [-0.4, 1.1], reach: 2.0, stand: { x: -0.3, z: -0.85 }, tap: [0.5, 0.15] },
  ducks: { model: null, at: [POND.x, POND.z], reach: 2.75, stand: SHORE, tap: [0.75, 0.25] },
  bread: { model: 'basket', at: [3.0, -4.3], turn: -0.5, solid: 0.42, reach: 0.95, tap: [0.75, 0.4] },
  cheese: { at: [4.5, -3.2], turn: -0.9, solid: 0.3, reach: 1.05, tap: [0.6, 0.2] },
  slide: { at: [SLIDE.x, SLIDE.z], box: [2.4, 0.5], reach: 1.3, stand: { x: SLIDE.x - 2.6, z: SLIDE.z + 0.9 }, tap: [1.1, 1.3] },
  merry: { model: null, at: [MERRY.x, MERRY.z], solid: 1.5, reach: 2.05, tap: [1.35, 1.2] },
  icecream: { at: [-9.6, 1.5], turn: 0.6, reach: 0.95, tap: [0.6, 0.2] },
  mole: { model: 'dirt', at: [5.6, 3.1], turn: 0.5, solid: 0.35, reach: 1.1, tap: [0.75, 0.2] },
  wall: { model: null, at: [CLIMB.x, WALL_Z], reach: 1.5, tap: [1.0, 1.5] },
  cat: { model: null, at: [-7.0, WALL_Z], reach: 1.5, tap: [0.7, 1.95] },
  back: { model: null, at: [GATE_X, WALL_Z], reach: 1.4, tap: [0.85, 0.8] },
};

// About the park, each doing their own thing, and all of them hoping for a pug to pet
const KIDS = [
  { name: 'poppy', at: [-3.4, -1.75], face: [SLIDE.x, SLIDE.z] }, // waiting for a go on the slide
  { name: 'kofi', at: [2.9, 0.45], face: [POND.x, POND.z] }, // watching the ducks
  { name: 'leo', at: [6.4, 0.7], face: [5.6, 3.1] }, // keeping an eye on the molehill
];

export class Park extends Place {
  bounds = { minX: -11.2, maxX: 11.0, minZ: -5.5, maxZ: 4.5 };
  view = { minX: -8.4, maxX: 8.2, minZ: -3.4, maxZ: 2.4 };
  sky = '#f3dfbd'; // getting late
  outside = { seed: 37, top: '#8fc0de', ground: '#93bf66', things: ['tree', 'tree', 'tree', 'bush'] };
  sun = { color: '#ffdca6', from: [10, 10, 6] };
  starts = {
    street: { x: GATE_X, z: -4.6, turn: -Math.PI / 2 },
    shops: { x: 7.2, z: -2.6, turn: -Math.PI / 2 },
  };

  jobs = [];
  aloft = false;

  constructor(kit, game) {
    super(kit, game);
    this.#ground();
    this.#edges();
    this.#pond();
    this.addThings(THINGS);
    this.merry = new Merry(kit, game);
    this.merry.position.set(MERRY.x, 0, MERRY.z);
    this.merry.exit = (a) => this.#beside(MERRY, 2.05, a);
    this.add(this.merry);
    this.put('blanket', 3.8, -3.8, 0.25);
    this.heap = this.put('heap', HEAP.x, HEAP.z, 0.4);
    this.mole = this.put('mole', 5.6, 3.1, -0.7);
    this.mole.position.y = -0.62;
    this.things.mole.object.scale.set(0.8, 1.5, 0.8);

    this.dog = new BigDog(kit.getObjectByName('bigdog').clone());
    this.dog.position.set(DOG.x, 0, DOG.z);
    this.dog.rotation.y = DOG.turn;
    this.dog.onSound = (name) => this.#from(this.dog, name);
    this.add(this.dog);

    this.cat = new Cat(kit.getObjectByName('cat').clone());
    this.cat.position.set(-7.0, WALL_TOP, WALL_Z);
    this.cat.rotation.y = ALONG_WALL + 0.4;
    this.cat.scale.setScalar(1.25);
    this.cat.want.happy = 1;
    this.add(this.cat);

    const swimmer = (name, i) => {
      const duck = kit.getObjectByName(name).clone();
      duck.position.set(POND.x + 1.9 - i * 0.4, 0, POND.z + i * 0.25);
      return duck;
    };
    this.ducks = new Ducks(swimmer('mallard', 0), [1, 2, 3].map((i) => swimmer('duckling', i)), POND);
    this.ducks.mother.scale.setScalar(1.15);
    this.add(this.ducks);

    for (const { name, at } of KIDS) {
      // On the near side of them, so the pug isn't hidden behind them
      this.addThings({ [name]: { model: null, at, solid: 0.3, reach: 1.05, stand: { x: at[0] + 0.35, z: at[1] + 0.95 }, tap: [0.45, 0.75] } });
      this.special[name] = () => this.#petted(name);
    }
    this.ready();
    this.kids = new Fans(kit, this, game, KIDS);
    this.add(this.kids);
    const clear = [[POND.x, POND.z, 2.6], [POND.x - 1.5, POND.z, 2], [POND.x + 1.5, POND.z, 2], [3.8, -3.8, 1.8], [HEAP.x, HEAP.z, 1.1], [5.6, 3.1, 0.7], [DOG.x, DOG.z, 1.6], [-9.6, 1.5, 0.5], [MERRY.x, MERRY.z, 1.5]];
    this.grass(480, { minX: -11, maxX: 11.3, minZ: -5.8, maxZ: 5 }, clear);
    this.#flowers(clear);
  }

  // --- Laying it out ----------------------------------------------------------------

  #ground() {
    this.slab(24, 11.8, 0, -0.45, '#9cc46b', '#a9785a');
    this.slab(24, 3.4, 0, WALL_Z - 1.85, '#d3ccc1', '#a39b92', 0.002);
    for (const p of [[-8.5, 3.4, 1.4], [3.8, 2.6, 1.7], [8.4, 1.2, 1.5], [-4.8, 0.4, 1.1], [6.4, -1.2, 1]]) this.patch(...p, '#a9cf77');
    // A sandy path from the alley, along the pond and up to the wall
    for (const [x, z, s] of [[-9.4, -5.4, 0.8], [-9.3, -4.2, 0.85], [-9.0, -3.0, 0.9], [-8.1, -2.0, 0.95], [-6.6, -1.6, 0.9], [-5.0, -1.5, 0.9], [-3.4, -1.4, 0.9], [-1.8, -1.3, 0.85], [-0.2, -1.25, 0.85], [1.4, -1.3, 0.85], [3.0, -1.2, 0.9], [4.6, -1.0, 0.9], [6.0, -1.0, 0.9]]) this.patch(x, z, s, '#e8d3a6', 0.007);
  }

  #edges() {
    for (let x = -6.9; x < 12; x++) this.put('wall', x, WALL_Z);
    this.put('wall', -11.5, WALL_Z);
    this.put('pillar', -10.5, WALL_Z);
    this.put('pillar', -8.1, WALL_Z);
    this.put('wall', -7.5, WALL_Z);
    this.put('gate', -10.15, WALL_Z).rotation.y = 1.75;
    for (let x = -11.4; x < 12; x++) this.put('hedge', x, 5.15);
    for (let z = -5.6; z < 5.2; z++) this.put('hedge', 11.7, z, Math.PI / 2);

    // Over the wall: rooftops, and somewhere that smells amazing
    this.put('shop', 8.4, -8.0, ALONG_WALL);
    repaint(this.put('shop', 3.2, -8.2, ALONG_WALL), { shop: '#cfe0d6', shop_trim: '#6d8f8a', awning: '#6fa9a0' });
    const autumn = [['#e39a4f', -3.4, -7.5, 1], ['#d9774a', -6.2, -7.6, 0.85], ['#edbb55', 0.2, -7.6, 0.9]];
    for (const [leaf, x, z, s] of autumn) repaint(this.put('tree', x, z, x, s), { leaf });
    repaint(this.put('tree', -10.6, -0.6, 1, 0.75), { leaf: '#e39a4f' });
    this.solids.set('tree', { x: -10.6, z: -0.6, r: 0.4 });
    this.put('bench', -2.6, -5.0, ALONG_WALL);
    this.solids.set('bench', { x: -2.6, z: -5.0, hx: 1.0, hz: 0.35 });
    this.put('bush', -10.6, 3.9, 0.5, 0.8);
    this.solids.set('bush', { x: -10.6, z: 3.9, r: 0.5 });
  }

  #pond() {
    const oval = (grow, color, y) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 26).rotateX(-Math.PI / 2), matte(color));
      m.scale.set(POND.rx + grow, 1, POND.rz + grow);
      m.position.set(POND.x, y, POND.z);
      m.receiveShadow = true;
      this.add(m);
    };
    oval(0.28, '#e3cd9f', 0.01);
    oval(0, '#74bfd3', 0.015);
    oval(-0.55, '#86cbdc', 0.018);
    for (const [dx, r] of [[-1.5, 1.5], [0, 1.9], [1.5, 1.5]]) this.solids.set(`pond${dx}`, { x: POND.x + dx, z: POND.z, r });
    for (const [x, z, turn, s] of [[-2.6, 2.2, 0.5, 1], [-2.0, 2.75, 2.2, 0.75], [1.3, 2.7, 4, 0.9]]) this.put('lilypad', x, z, turn, s).position.y = 0.02;
    for (const [x, z, turn] of [[-3.4, 2.5, 0.3], [2.3, 2.3, 1.5]]) this.put('reeds', x, z, turn);
  }

  #flowers(clear) {
    const spots = [];
    for (let i = 0; spots.length < 70 && i < 900; i++) {
      const x = -10.8 + ((i * 7.13) % 21.8), z = -5.3 + ((i * 3.77) % 10);
      if (!clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r) && this.paths.free(x, z) && Math.abs(z + 1.3) > 1) spots.push([x, z]);
    }
    const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.055, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 }), spots.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    spots.forEach(([x, z], i) => {
      heads.setMatrixAt(i, m.makeTranslation(x, 0.12, z));
      heads.setColorAt(i, c.set(['#ffffff', '#f7b5c4', '#ffd75e', '#c9a8ee'][i % 4]));
    });
    this.add(heads);
  }

  // --- What happens at things -----------------------------------------------------------

  special = {
    bigdog: async () => {
      const { pug, story, hud, found } = this.game;
      if (story.did.has('bigFriend')) return this.special.wall();
      if (story.did.has('hasBall')) return this.#giveBall();
      await pug.perform('bark');
      this.dog.want.sad = 0.4;
      this.#from(this.dog, 'whine');
      story.did.add('metBig');
      found('bigdog');
      hud.speak(['ball', 'heart'], () => this.#top(this.dog, 1.5, 1.6), 5);
      await this.#wait(1.6);
      this.dog.want.sad = 1;
    },

    ball: async () => {
      const { pug, story, hud, sound, found, fx } = this.game;
      const { object } = this.things.ball;
      if (pug.held) return hud.think(story.thought);
      if (story.did.has('ballAshore')) {
        await pug.perform('reachDown', { onProgress: (t) => { if (t > 0.5 && !pug.held) pug.hold(object); } });
        story.did.add('hasBall');
        this.retire('ball');
        found('ball');
        hud.think(story.thought, 5);
        return;
      }
      // So near. One paw in, and that's quite enough water
      await pug.perform('paddle', {
        onProgress: (t) => {
          if (t > 0.2 && t < 0.8 && Math.random() < 0.3) fx.water.emit(3, pug.localToWorld(new THREE.Vector3(0.75, 0.05, 0.1)), new THREE.Vector3(0, 1.6, 0), { wild: 1.4, life: 0.5 });
        },
      });
      await pug.perform('shake');
      sound.play('snort');
      const isNew = found('ball');
      setTimeout(() => hud.think(story.thought, 5), isNew ? 2100 : 0);
    },

    ducks: async () => {
      const { pug, story, hud, found } = this.game;
      if (story.did.has('hasBread')) return this.#feedDucks();
      if (story.did.has('ballAshore')) {
        this.#from(this.ducks.mother, 'quack');
        hud.speak(['heart'], () => this.#top(this.ducks.mother, 0.3, 0.8), 2.5);
        return;
      }
      await pug.perform('bark');
      this.#from(this.ducks.mother, 'quack');
      setTimeout(() => this.#from(this.ducks.mother, 'peep'), 600);
      story.did.add('metDucks');
      found('ducks');
      hud.speak(['bread', 'heart'], () => this.#top(this.ducks.mother, 0.3, 0.8), 5);
    },

    bread: async () => {
      const { pug, story, hud, fx, sound, found } = this.game;
      if (pug.held || story.did.has('hasBread')) return hud.think(story.thought);
      if (story.did.has('ballAshore')) {
        await pug.sniff(0.2);
        return hud.think(['bread', 'heart'], 2);
      }
      const { x, z } = this.things.bread;
      await pug.perform('dive', {
        onProgress: (t) => {
          if (t > 0.15 && t < 0.7 && Math.random() < 0.14) fx.crumbs.emit(2, new THREE.Vector3(x, 0.5, z), new THREE.Vector3(0, 2.6, 0), { wild: 2.2, life: 0.9, color: Math.random() < 0.5 ? '#8fbfdb' : '#e2a45f' });
          if (t > 0.72 && !pug.held) {
            this.bread = this.put('bread', x, z);
            pug.hold(this.bread);
            sound.play('pop');
          }
        },
      });
      story.did.add('hasBread');
      found('bread');
      setTimeout(() => hud.think(story.thought, 5), 2100);
    },

    slide: () => this.#slide(),

    merry: async () => {
      const { pug, hud, story, found, setScripted } = this.game;
      if (pug.held) return hud.think(story.thought);
      setScripted(true);
      hud.hush();
      this.focus = MERRY;
      await this.merry.ride();
      this.focus = null;
      await pug.perform('shake'); // the world's still going round
      pug.excite(0.5);
      if (!found('merry')) hud.think(['merry', 'heart'], 2.5);
      setScripted(false);
    },

    icecream: async () => {
      const { pug, found } = this.game;
      if (pug.held) return;
      const { object } = this.things.icecream;
      await pug.perform('eat', { onProgress: (t) => this.eat(object, t, { crumbs: ['#fbaec2', '#e0aa6a'] }) });
      this.retire('icecream');
      await pug.perform('shake'); // brain freeze
      found('icecream');
      pug.excite(0.4);
    },

    mole: async () => {
      const { pug, sound, fx, found } = this.game;
      await pug.sniff(0.1);
      const { x, z } = this.things.mole;
      fx.dirt.emit(12, new THREE.Vector3(x, 0.15, z), new THREE.Vector3(0, 2, 0), { wild: 1.6, life: 0.6 });
      sound.play('mole');
      this.#job(0.25, (u) => { this.mole.position.y = lerp(-0.62, 0.16, u * (2 - u)); });
      await pug.perform('flinch');
      found('mole');
      await this.#job(1.5, (u) => { this.mole.rotation.y = -0.7 + 0.5 * Math.sin(u * 9); });
      await this.#job(0.22, (u) => { this.mole.position.y = lerp(0.16, -0.62, u * u); });
    },

    wall: async () => {
      const { pug, story, hud } = this.game;
      if (!story.did.has('bigFriend')) {
        await pug.perform('hop');
        if (!story.did.has('metBig')) {
          this.#from(this.dog, 'whine');
          hud.speak(['ball', 'heart'], () => this.#top(this.dog, 1.5, 1.6), 5);
          story.did.add('metBig');
        } else hud.think(story.thought);
        return;
      }
      await this.#boost();
    },

    cat: async () => {
      const { pug, hud, sound } = this.game;
      pug.excite(0.2);
      this.#from(this.cat, 'meow');
      sound.play('love', { volume: 0.6 });
      hud.speak(['heart'], () => this.#top(this.cat, 0.2, 0.75), 2.5);
    },

    back: async () => {
      const { pug, walker, story, hud, setScripted, enter } = this.game;
      if (pug.held) {
        hud.think(story.thought); // it's for someone here
        await pug.perform('flinch');
        return;
      }
      setScripted(true);
      await walker.goTo({ x: GATE_X, z: -7.2 }, { direct: true });
      await enter('street', 'park');
    },
  };

  async #feedDucks() {
    const { pug, walker, story, hud, sound, found, fx, celebrate, setScripted } = this.game;
    setScripted(true);
    hud.hush();
    const { ducks, bread } = this;
    const ball = this.things.ball.object;
    await walker.goTo(SHORE);
    await walker.face({ x: SHORE.x, z: POND.z });
    await pug.perform('reachDown', { onProgress: (t) => { if (t > 0.5 && pug.held) pug.letGo(this); } });
    const from = bread.position.clone();
    sound.play('plop');
    await this.#job(0.5, (u) => {
      bread.position.set(lerp(from.x, -0.4, u), lerp(from.y, 0.02, u) + 0.8 * u * (1 - u), lerp(from.z, 0.75, u));
      bread.rotation.set(0, u * 2.4, 0);
      bread.scale.setScalar(1);
    });
    fx.water.emit(14, new THREE.Vector3(-0.4, 0.05, 0.75), new THREE.Vector3(0, 1.8, 0), { wild: 1.4, life: 0.5 });
    story.did.delete('hasBread');

    this.#from(ducks.mother, 'quack');
    await ducks.gather([[0.5, 1.15], [-1.15, 0.85], [-0.85, 1.35], [-0.25, 1.5]], bread.position);
    for (let i = 0; i < 3; i++) setTimeout(() => this.#from(ducks.mother, 'peep'), 350 + i * 750);
    await this.#job(2.6, (u) => {
      this.eat(bread, u, { crumbs: ['#e2b26e', '#fbe7bd'], sound: 1.5 });
      ducks.all.forEach((d, i) => { d.rotation.z = -0.35 * Math.max(0, Math.sin(u * 30 + i * 1.8)); });
    });
    this.remove(bread);
    this.#from(ducks.mother, 'quack');
    hud.speak(['heart'], () => this.#top(ducks.mother, 0.3, 0.8), 2);
    found('ducks');

    // One good turn: a shove with the bill, and the ball comes ashore
    const b = ball.position;
    await ducks.gather([[b.x, b.z + 0.72], [b.x - 0.7, b.z + 1.0], [b.x + 0.6, b.z + 1.1], [b.x + 0.1, b.z + 1.45]], { x: b.x, z: -2 });
    const z0 = b.z, m0 = ducks.mother.position.z;
    ducks.goal.points[0][1] = m0 - (z0 - 0.15);
    await this.#job(1.3, (u) => {
      b.z = lerp(z0, 0.15, u);
      ducks.mother.position.z = lerp(m0, m0 - (z0 - 0.15), u);
      ball.rotation.x = -u * 5;
    });
    sound.play('plop', { pitch: 1.3 });
    const x0 = b.x;
    await this.#job(0.6, (u) => {
      b.set(lerp(x0, 0.45, u), lerp(0.1, BALL, u) + 1.4 * u * (1 - u), lerp(0.15, -0.62, u));
      ball.rotation.x = -5 - u * 4;
    });
    this.#ballLands();
    story.did.add('ballAshore');
    ducks.carryOn();
    await celebrate();
    setScripted(false);
    hud.think(story.thought, 4);
  }

  #ballLands() {
    this.moveThing('ball', 0.45, -0.62, 0.2);
    this.things.ball.reach = 0.95;
    this.things.ball.stand = null;
  }

  /** From now on it's there to climb on. */
  #dogByTheWall() {
    this.solids.set('bigdog', { x: CLIMB.x, z: CLIMB.z, hx: 1.3, hz: 0.45 });
    this.moveThing('bigdog', CLIMB.x, CLIMB.z, 0.7);
    this.things.bigdog.stand = { x: CLIMB.x, z: CLIMB.z + 1.45 };
    this.things.wall.stand = this.things.bigdog.stand;
    this.ready();
  }

  restore({ did, found }) {
    const { pug } = this.game, { dog } = this, { ball, icecream } = this.things;
    if (found.has('icecream')) {
      icecream.object.visible = false;
      this.retire('icecream');
    }
    if (did.has('hasBread')) pug.hold(this.bread = this.put('bread', 0, 0));
    if (did.has('ballAshore')) {
      this.#ballLands();
      ball.object.position.set(0.45, BALL, -0.62);
    }
    if (did.has('hasBall')) {
      pug.hold(ball.object);
      this.retire('ball');
    }
    if (!did.has('bigFriend')) return;
    this.retire('ball');
    dog.head.add(ball.object);
    ball.object.position.set(0.8, 0.16, 0);
    Object.assign(dog.want, { lie: 1, sad: 0, happy: 1 });
    Object.assign(dog.now, dog.want);
    dog.position.set(CLIMB.x + 0.3, 0, CLIMB.z);
    dog.rotation.y = Math.PI;
    this.#dogByTheWall();
  }

  async #giveBall() {
    const { pug, walker, story, hud, sound, fx, found, celebrate, showTrail, setScripted } = this.game;
    setScripted(true);
    hud.hush();
    const { dog } = this;
    const ball = this.things.ball.object;
    await walker.goTo(before(3.0));
    await walker.face(DOG);
    const down = before(2.15);
    await pug.perform('reachDown', {
      onProgress: (t) => {
        if (t < 0.5 || !pug.held) return;
        pug.letGo(this);
        ball.position.set(down.x, BALL, down.z);
        ball.rotation.set(0, 0, 0);
        ball.scale.setScalar(1);
      },
    });
    story.did.delete('hasBall');

    // Is that... IS THAT...
    dog.want.sad = 0;
    await this.#wait(0.5);
    dog.getUp();
    dog.want.happy = 1;
    await this.#wait(0.7);
    dog.bark();
    dog.bounce = 1;
    await this.#wait(0.55);
    dog.bark();
    await this.#wait(0.6);
    // Nose it up in the air and catch it
    sound.play('boing');
    const mouth = new THREE.Vector3();
    await this.#job(0.95, (u) => {
      dog.head.localToWorld(mouth.set(0.80, 0.16, 0));
      ball.position.set(lerp(down.x, mouth.x, u), lerp(BALL, mouth.y, u) + 5.2 * u * (1 - u), lerp(down.z, mouth.z, u));
      ball.rotation.z = u * 9;
    });
    sound.play('nom');
    dog.head.attach(ball);
    found('bigdog');
    const heart = before(2.2);
    fx.hearts.emit(16, new THREE.Vector3(heart.x, 1.8, heart.z), new THREE.Vector3(0, 1.3, 0), { wild: 1.2, life: 1.4 });
    hud.speak(['heart'], () => this.#top(dog, 1.2, 2.5), 2.4);
    sound.play('love');
    await celebrate();
    story.did.add('bigFriend');
    hud.refresh(story);

    // This way
    this.#dogByTheWall();
    await dog.walk([{ x: 7.2, z: -4.4 }, { x: CLIMB.x + 0.3, z: CLIMB.z }], 2.2);
    await dog.face(CLIMB.x - 9, CLIMB.z);
    dog.want.lie = 1;
    await this.#wait(0.5);
    setScripted(false);
    showTrail('wall', 14);
    hud.speak(['pug', 'arrow', 'swirl'], () => this.#top(dog, 0.9, 1.5), 6);
  }

  /** Onto the dog, up goes the dog, over goes the pug. */
  async #boost() {
    const { pug, walker, hud, sound, setScripted, enter } = this.game;
    setScripted(true);
    hud.hush();
    const { dog } = this;
    await walker.goTo({ x: CLIMB.x, z: CLIMB.z + 1.45 }, { direct: true });
    await walker.face({ x: CLIMB.x, z: WALL_Z - 3 });
    this.aloft = true;
    await this.#leap({ x: CLIMB.x, y: () => dog.backHeight, z: CLIMB.z }, 0.5);
    await this.#wait(0.3);
    dog.want.lie = 0;
    await this.#job(1.1, () => { pug.position.y = dog.backHeight; });
    dog.onSound('bigBark');
    await this.#leap({ x: CLIMB.x, y: () => WALL_TOP, z: WALL_Z }, 0.45);
    hud.think(['swirl', 'heart'], 3);
    await pug.perform('bigSniff');
    sound.play('yip');
    await this.#leap({ x: CLIMB.x, y: () => 0, z: WALL_Z - 1.2 }, 0.6);
    this.aloft = false;
    await enter('shops', 'park');
  }

  /** Somewhere to stand `far` from a thing, as near as can be to angle `a` round it. */
  #beside({ x, z }, far, a) {
    for (let i = 0; i < 32; i++) {
      const b = a + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 16);
      const p = { x: x + Math.cos(b) * far, z: z - Math.sin(b) * far };
      if (this.paths.free(p.x, p.z)) return p;
    }
    return { x, z };
  }

  #leap({ x, y, z }, seconds) {
    const { pug, sound } = this.game;
    const from = pug.position.clone();
    sound.play('boing');
    return this.#job(seconds, (u) => pug.position.set(lerp(from.x, x, u), lerp(from.y, y(), u) + 2 * u * (1 - u), lerp(from.z, z, u))).then(() => sound.play('step'));
  }

  async #slide() {
    const { pug, walker, hud, sound, fx, found, setScripted } = this.game;
    if (pug.held) return hud.think(this.game.story.thought);
    setScripted(true);
    hud.hush();
    const { x, z } = SLIDE;
    await walker.goTo({ x: x - 2.3, z: z + 0.9 });
    await walker.goTo({ x: x - 2.15, z }, { direct: true });
    await walker.face({ x: x + 5, z });
    this.aloft = true;
    for (const [sx, sy] of [[-1.36, 0.4], [-1.16, 0.8], [-0.96, 1.2], [-0.76, 1.6], [-0.1, 1.99]]) {
      const from = pug.position.clone();
      sound.play('step');
      await this.#job(0.24, (u) => pug.position.set(lerp(from.x, x + sx, u), lerp(from.y, sy, u) + 0.5 * u * (1 - u), z));
    }
    sound.play('yip');
    await this.#wait(0.45);

    // The chute, then a short flight into the leaves
    const track = [[0, -0.1, 1.99, 0], [0.1, 0.45, 1.99, 0], [0.2, 0.8, 1.8, -0.6], [0.68, 2.6, 0.5, -0.62], [0.82, 3.2, 0.32, -0.12], [1, HEAP.x - x, 0.12, 0]];
    sound.play('wheee');
    let landed = false;
    await pug.perform('slide', {
      onProgress: (t) => {
        const i = Math.max(1, track.findIndex(([at]) => at >= t));
        const [a, b] = [track[i - 1], track[i]];
        const u = (t - a[0]) / (b[0] - a[0]);
        pug.position.set(x + lerp(a[1], b[1], u), lerp(a[2], b[2], u) + (i === track.length - 1 ? 1.1 * u * (1 - u) : 0), z);
        pug.rotation.z = lerp(a[3], b[3], smoothstep(u, 0, 1));
        if (t < 0.97 || landed) return;
        landed = true;
        sound.play('rustle');
        for (const color of ['#ec994a', '#d96b4c', '#f7cc61']) fx.leaves.emit(26, new THREE.Vector3(HEAP.x, 0.3, HEAP.z), new THREE.Vector3(0.6, 2.6, 0), { wild: 4.2, life: 1.7, color });
      },
    });
    pug.rotation.z = 0;
    this.aloft = false;
    this.#job(0.3, (u) => this.heap.scale.set(1 + 0.25 * u, 1 - 0.6 * u, 1 + 0.25 * u));
    await pug.perform('shake');
    found('slide');
    pug.excite(0.5);
    await walker.goTo({ x: HEAP.x + 1.2, z: HEAP.z + 0.9 }, { direct: true });
    this.#job(0.9, (u) => this.heap.scale.set(1.25 - 0.25 * u, 0.4 + 0.6 * u, 1.25 - 0.25 * u));
    setScripted(false);
  }

  // --- Moving bits ------------------------------------------------------------------------

  #from(animal, name) {
    this.game.sound.play(name, { volume: 0.25 + 0.75 * this.loudness(animal.position.x, animal.position.z, 13) });
  }

  #top(animal, x, y) {
    return animal.localToWorld(new THREE.Vector3(x, y, 0));
  }

  #job(seconds, tick) {
    let t = 0;
    return new Promise((done) => this.jobs.push({
      done,
      step: (dt) => {
        t = Math.min(1, t + dt / seconds);
        tick(t);
        return t >= 1;
      },
    }));
  }

  #wait(seconds) {
    return this.#job(seconds, () => {});
  }

  get lifted() {
    return this.aloft || this.merry.riding;
  }

  /** Coming back from the shops: the dog has settled down again. */
  arrived() {
    this.aloft = false;
    this.kids.reset();
    this.merry.reset();
    this.focus = null;
    this.game.pug.rotation.z = 0;
    if (this.game.story.did.has('bigFriend')) this.dog.want.lie = 1;
  }

  /** Pugs love attention: down it goes, for a good long pat. The first time, a biscuit too. */
  async #petted(name) {
    const { pug, sound, fx, hud, story, popTreat, celebrate, faceYou } = this.game, kid = this.kids.byName(name);
    // Face to you, side on to the kid, so both are seen
    const side = Math.sign((kid.position.x - pug.position.x) || 1);
    await faceYou(side * 0.9);
    kid.petting = true;
    sound.play('love');
    hud.think([name, 'heart', 'pug'], 2.4);
    pug.excite(0.6);
    const { x, z } = pug.position;
    const hearts = setInterval(() => fx.hearts.emit(5, new THREE.Vector3(x, 0.9, z), new THREE.Vector3(0, 1.1, 0), { wild: 0.9, life: 1.1 }), 400);
    await pug.perform('down');
    clearInterval(hearts);
    kid.petting = false;
    if (story.did.has(`petted_${name}`)) return;
    story.did.add(`petted_${name}`);
    kid.joy = 1.2; // thank you, puggy
    popTreat(kid.localToWorld(new THREE.Vector3(0.35, 1.1, 0)));
    if (KIDS.every((k) => story.did.has(`petted_${k.name}`))) {
      for (const k of this.kids.all) k.joy = 2;
      sound.play('hooray', { volume: 0.6 });
      await celebrate();
    }
  }

  update(dt) {
    this.dog.update(dt);
    this.cat.update(dt);
    this.ducks.update(dt);
    this.kids.update(dt);
    this.merry.update(dt);
    const { mother } = this.ducks;
    this.things.ducks.hit.position.set(mother.position.x, 0.25, mother.position.z);
    const { did } = this.game.story;
    const ball = this.things.ball.object;
    if (!did.has('ballAshore') && this.jobs.length === 0) ball.position.y = 0.1 + 0.02 * Math.sin(this.dog.time * 2);

    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
    this.game.sound.loop('purr', this.loudness(this.cat.position.x, this.cat.position.z, 5));
  }
}
