import * as THREE from 'three';
import { BigDog } from './bigdog.js';
import { Crowd, meet } from './people.js';
import { Place, matte, repaint } from './place.js';
import { Sheep } from './sheep.js';

// Shops along the back (-Z), a paved square in front, a road out to the right.
// The park's wall is on the left, with a friend looking over it.
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const FRONT = -5.6; // the shop fronts
const TO_SQUARE = -Math.PI / 2; // turns a model's front from +X to +Z
const TRUCK = { x: 8.6, z: -0.6 };
const FLOOR = 0.86; // of the truck
const TABLE = { x: -4.4, z: 1.2 };
const PUDDLE = { x: -3.2, z: 2.1 };
const BUBBLES = 16;

const DELI = { x: -8.2, z: -4.0 }; // its counter, out front of the first shop

const THINGS = {
  // The bakery's at the far end
  flour: { at: [6.3, -4.75], turn: TO_SQUARE, solid: 0.55, reach: 1.3, tap: [0.8, 0.5] },
  croissant: { at: [9.9, -4.5], turn: 0.6, solid: 0.3, reach: 1.1, tap: [0.65, 0.5] },
  wool: { at: [-0.6, -4.5], solid: 0.5, reach: 1.15, stand: { x: -1.5, z: -3.75 }, tap: [0.85, 0.45] },
  bubbles: { model: 'bubbler', at: [4.2, -4.3], turn: -0.9, solid: 0.42, reach: 1.2, stand: { x: 5.3, z: -3.75 }, via: { x: 5.1, z: -0.6 }, tap: [0.75, 0.6] },
  spice: { at: [0.9, 3.0], turn: 2.4, solid: 0.75, reach: 1.4, stand: { x: -0.4, z: 2.45 }, tap: [0.95, 0.4] },
  honey: { model: 'table', at: [TABLE.x, TABLE.z], solid: 0.45, reach: 1.15, stand: { x: TABLE.x + 1.1, z: TABLE.z - 0.35 }, tap: [0.95, 0.8] },
  pigeon: { model: null, at: [3.6, 1.6], reach: 0.9, stand: { x: 4.35, z: 1.1 }, tap: [0.95, 0.2] },
  sheep: { model: null, at: [TRUCK.x - 2.3, TRUCK.z], stand: { x: TRUCK.x - 4.0, z: TRUCK.z }, tap: [1.3, 1.4] },
  back: { model: null, at: [-11.6, -1.2], reach: 1.4, tap: [1.1, 1.5] },
  deli: { model: 'deli_counter', at: [DELI.x, DELI.z], turn: TO_SQUARE, box: [0.95, 0.35], reach: 1.0, stand: { x: DELI.x, z: DELI.z + 0.8 }, tap: [1.0, 0.9] },
};

// After the bubbles, over by the machine
const KIDS = {
  people: ['june', 'mina', 'leo'],
  zone: { x: 2.8, z: -3.15, r: 1.75 },
  spots: [[3.3, -3.2], [2.1, -2.6], [1.6, -3.7], [2.9, -1.9]],
  friendly: true,
};
// Putting the world to rights, next to the honey
const GROWN_UPS = {
  people: ['ana', 'sam'],
  zone: { x: -6.7, z: 1.7, r: 2.5 },
  spots: [[-7.05, 2.3], [-5.95, 1.2]],
  facing: [[-5.95, 1.2], [-7.05, 2.3]],
  mood: 'talk', friendly: true,
};
// Feeding the pigeons, with a soft spot for pugs. Mostly
const GRANDMA = {
  people: ['grandma'],
  zone: { x: 4.1, z: 2.6, r: 2.6 },
  spots: [[2.45, 2.2]],
  facing: [[3.6, 1.6]],
  mood: 'feed', friendly: true, // until you scare her pigeons off. Not as fast as she was, but that cane is serious
  sees: 3, run: 1.45, gasp: 1.4, puffed: 6, // time to get the pug moving
};
// Everyone's welcome at the deli, but hands off the sausages
const DELI_MAN = {
  people: ['deli'],
  zone: { x: DELI.x, z: -2.9, r: 3.6 },
  spots: [[DELI.x, -4.75]],
  facing: [[DELI.x, -1.5]],
  mood: 'talk', sees: 3.6, run: 2.1, gasp: 0.55, puffed: 4.5,
};

export class Shops extends Place {
  bounds = { minX: -10.8, maxX: 11, minZ: -5.2, maxZ: 4.3 };
  view = { minX: -8.2, maxX: 7.4, minZ: -3.2, maxZ: 1.9 };
  sky = '#f6cfa8'; // the sun is going down
  outside = { seed: 41, top: '#9fb2dc', ground: '#a9b56a', things: ['home', 'home', 'tree', 'bush'] };
  sun = { color: '#ffcf94', from: [11, 8, 7] };
  starts = {
    park: { x: -9.6, z: -1.2, turn: 0 },
    farm: { x: 4.2, z: -0.6, turn: Math.PI },
  };

  jobs = [];
  aloft = false;
  bubbling = 0;

  constructor(kit, game) {
    super(kit, game);
    this.#ground();
    this.#row();
    this.addThings(THINGS);
    this.put('stool', 9.9, -4.5);
    this.things.croissant.object.position.y = 0.44;
    this.jar = this.put('honey', TABLE.x, TABLE.z, -0.7);
    this.jar.position.y = 1.045;
    this.puddle = this.put('puddle', PUDDLE.x, PUDDLE.z, 0.5);
    this.puddle.visible = false;

    this.truck = this.put('truck', TRUCK.x, TRUCK.z);
    this.ramp = this.truck.getObjectByName('truck_ramp');
    this.solids.set('truck', { x: TRUCK.x + 0.2, z: TRUCK.z, hx: 2.6, hz: 1.05 });
    this.sheep = new Sheep(kit.getObjectByName('sheep').clone());
    this.sheep.position.set(-1.15, FLOOR, 0.15);
    this.sheep.rotation.y = Math.PI - 0.15;
    this.sheep.onSound = (name) => game.sound.play(name);
    this.truck.add(this.sheep);

    this.dog = new BigDog(kit.getObjectByName('bigdog').clone());
    this.dog.position.set(-12.75, 0.1, -1.2);
    this.dog.want = { lie: 0, sad: 0, happy: 1, walk: 0 };
    this.dog.now = { ...this.dog.want };
    this.add(this.dog);

    this.#pigeons();
    this.#bubbles();
    this.ready();
    const never = () => {};
    this.kids = new Crowd(kit, this, game, never, { ...KIDS, toy: (kid) => this.#bubbleFor(kid) });
    this.grownUps = new Crowd(kit, this, game, never, GROWN_UPS);
    this.grandma = new Crowd(kit, this, game, (who) => this.#scolded(who), { ...GRANDMA, angry: () => this.flown > 2.2 });
    this.deli = new Crowd(kit, this, game, (who) => this.#caughtWithIt(who), { ...DELI_MAN, angry: () => Boolean(this.stolen) });
    this.crowds = [this.kids, this.grownUps, this.grandma, this.deli];
    this.add(...this.crowds);
    // Anyone but the deli man can be tapped for a pet, wherever they've got to
    this.fans = [this.kids, this.grownUps, this.grandma].flatMap((c) => c.all);
    for (const who of this.fans) {
      const { x, z } = who.position;
      this.addThings({ [who.name]: { model: null, at: [x, z], reach: 1.05, tap: [0.45, who.grownUp ? 1.1 : 0.75] } });
      this.special[who.name] = () => meet(game, who, this.fans);
    }
    // Three sausages on the tray
    this.links = [-0.38, 0, 0.38].map((dx) => {
      const link = this.put('sausage', DELI.x + dx, DELI.z + 0.03, Math.PI / 2, 0.95);
      link.position.y = 0.88;
      return link;
    });
  }

  // --- Laying it out ----------------------------------------------------------------

  #ground() {
    this.slab(24, 11.6, 0, -0.6, '#e2d2ba', '#a39b92');
    this.slab(24, 2.4, 0, FRONT - 1.9, '#c3bcb2', '#a39b92', 0.002);
    this.slab(2.4, 11.6, -13.1, -0.6, '#9cc46b', '#a9785a', -0.004); // a bit of the park
    this.slab(6.6, 3.9, 8.75, TRUCK.z, '#9a9ba3', '#6d6f78', 0.006); // the road out

    const line = (w, d, x, z, color, y = 0.01) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), matte(color));
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.add(m);
    };
    // Paving, in two warm tones
    for (let i = 0; i < 13; i++) {
      for (let k = 0; k < 7; k++) {
        const x = -10.9 + i * 1.5, z = -4.7 + k * 1.5;
        if (x < 5.2 && (i * 7 + k * 5) % 4 === 0) line(1.42, 1.42, x, z, (i + k) % 2 ? '#ead9bf' : '#d9c6ab', 0.005);
      }
    }
    for (let x = 6.4; x < 12; x += 1.8) line(0.95, 0.14, x, TRUCK.z + 1.5, '#f3e6bd', 0.014);
  }

  #row() {
    const shops = [
      [-8.2, 'sausage', 1.9, { shop: '#f3cdb4', shop_trim: '#8f5a48', awning: '#c96a4f' }], // the deli
      [-2.8, 'yarn', 1.25, { shop: '#e3c9dd', shop_trim: '#93688f', awning: '#b487b0' }],
      [2.6, 'rocket', 1.15, { shop: '#bddbe2', shop_trim: '#4f8291', awning: '#5f9fb3' }],
      [8.0, 'croissant', 1.9, { shop: '#f7deae', shop_trim: '#cc7350', awning: '#e56b66' }], // the bakery
    ];
    for (const [x, sign, size, colors] of shops) {
      repaint(this.put('store', x, FRONT, TO_SQUARE), colors);
      this.put('signboard', x, FRONT + 0.42, TO_SQUARE).position.y = 4.15;
      const icon = this.put(sign, x, FRONT + 0.56, TO_SQUARE, size);
      icon.position.y = 4.15;
      if (sign === 'croissant' || sign === 'sausage') {
        // Lying things stand up on a sign
        icon.rotation.set(Math.PI / 2, 0, sign === 'croissant' ? Math.PI / 2 : 0.5);
        icon.position.y = sign === 'croissant' ? 4.1 : 4.2;
      }
    }
    for (let z = -5.7; z < 5.2; z++) this.put('wall', -11.8, z, Math.PI / 2);
    this.hedgeRow(-11.56, 11.8 + 0.28, 4.98);
    for (const z of [-5.1, -4.1, -3.1, 2.1, 3.1, 4.1, 4.98 + 0.28 - 0.56]) this.put('hedge', 11.8, z, Math.PI / 2); // a gap for the road
    for (const [x, z, turn, s] of [[-5.4, -4.9, 1, 0], [1.2, -4.9, 2.2, 0.6], [-8.6, 3.7, 0.4, 0.75], [10.4, 3.5, 2, 0.8]]) {
      if (!s) continue;
      this.put('bush', x, z, turn, s);
      this.solids.set(`bush${x}`, { x, z, r: 0.6 * s });
    }
    this.put('lamp', -11.1, 3.6, 0);
    this.solids.set('lamp', { x: -11.1, z: 3.6, r: 0.18 });

    // Strings of lights between the rooftops, just coming on
    const bulbs = [];
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k <= 12; k++) {
        const u = k / 12, x = -10.6 + i * 5.4 + u * 5.4;
        bulbs.push([x, 3.75 - 0.75 * 4 * u * (1 - u), FRONT + 1.15]);
      }
    }
    const glow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.065, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    bulbs.forEach(([x, y, z], i) => {
      glow.setMatrixAt(i, m.makeTranslation(x, y, z));
      glow.setColorAt(i, c.set(['#ffe9a8', '#ffc9a0', '#fff3cf'][i % 3]));
    });
    const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(bulbs.map(([x, y, z]) => new THREE.Vector3(x, y + 0.06, z))), new THREE.LineBasicMaterial({ color: '#6b5750' }));
    this.add(glow, wire);
  }

  // --- Pigeons, who do not care for pugs ---------------------------------------------------

  #pigeons() {
    const { x, z } = THINGS.pigeon.at.reduce((p, v, i) => ({ ...p, [i ? 'z' : 'x']: v }), {});
    this.flock = [[0, 0], [0.6, 0.35], [-0.55, 0.3], [0.15, -0.55], [-0.35, 0.85]].map(([dx, dz], i) => {
      const bird = this.put('pigeon', x + dx, z + dz, i * 1.9, 0.95);
      return { bird, home: bird.position.clone(), turn: bird.rotation.y, i, away: 0, gone: new THREE.Vector3() };
    });
    this.flown = 0;
  }

  #scatter() {
    if (this.flown > 0) return;
    this.flown = 13;
    this.game.sound.play('wings');
    this.grandma.startle(); // my birds!
    for (const p of this.flock) {
      const a = p.i * 1.35 + 0.4;
      p.gone.set(Math.cos(a) * 7, 6.5 + p.i * 0.5, -6 - Math.sin(a) * 3);
    }
  }

  #updatePigeons(dt, time) {
    const { pug } = this.game;
    const { x, z } = this.things.pigeon;
    this.flown = Math.max(0, this.flown - dt);
    // They stay away while she's after the pug, and come back once she's given up
    const [gran] = this.grandma.all, cross = ['gasp', 'chase', 'puffed', 'cheer'].includes(gran.state);
    if (this.flown > 0 && cross) this.flown = Math.max(this.flown, 2.3);
    if (this.flown > 0 && this.granCross && !cross) this.flown = Math.min(this.flown, 2.3); // she's calmed down: back they come
    this.granCross = cross;
    if (Math.hypot(pug.position.x - x, pug.position.z - z) < 1.75) this.#scatter();
    // A murmur now and then, while nobody is bothering them
    this.murmur = (this.murmur ?? 3) - dt;
    if (this.murmur < 0) {
      this.murmur = 7 + Math.random() * 6;
      if (!this.flown) this.game.sound.play('coo', { volume: this.loudness(x, z, 8) });
    }
    for (const p of this.flock) {
      const want = this.flown > 2.2 ? 1 : 0;
      p.away = clamp(p.away + Math.sign(want - p.away) * dt / (1.5 + p.i * 0.12), 0, 1);
      const u = smoothstep(p.away, 0, 1), flying = p.away > 0 && p.away < 1;
      p.bird.visible = p.away < 1;
      p.bird.position.copy(p.home).addScaledVector(p.gone, u);
      p.bird.rotation.y = flying ? Math.atan2(-p.gone.z, p.gone.x) + (want ? 0 : Math.PI) : p.turn + 0.5 * Math.sin(time * 0.4 + p.i * 2);
      const peck = flying ? 0 : Math.max(0, Math.sin(time * 2.1 + p.i * 2.4)) ** 5;
      p.bird.rotation.z = -0.85 * peck;
      for (const [name, side] of [['pigeon_wing_L', -1], ['pigeon_wing_R', 1]]) {
        p.bird.getObjectByName(name).rotation.x = flying ? side * (1.1 + 0.9 * Math.sin(time * 34 + p.i)) : 0;
      }
    }
  }

  // --- Bubbles to pop ------------------------------------------------------------------------

  #bubbles() {
    const skin = new THREE.MeshStandardMaterial({ color: '#dff5ff', transparent: true, opacity: 0.42, roughness: 0.05, metalness: 0.1 });
    const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const ball = new THREE.SphereGeometry(1, 20, 14);
    this.suds = Array.from({ length: BUBBLES }, () => {
      const mesh = new THREE.Mesh(ball, skin);
      const spot = new THREE.Mesh(ball, shine);
      spot.scale.setScalar(0.14);
      spot.position.set(0.35, 0.6, 0.5);
      mesh.add(spot);
      // Easier to hit than it looks, for small fingers
      const hit = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ visible: false }));
      hit.scale.setScalar(1.5);
      mesh.add(hit);
      mesh.visible = false;
      this.add(mesh);
      const b = { mesh, hit, v: new THREE.Vector3(), size: 0, age: 0, life: 0 };
      hit.userData.onTap = () => this.#pop(b);
      return b;
    });
    this.nextBubble = 0;
  }

  #pop(b) {
    if (!b.mesh.visible) return;
    b.mesh.visible = false;
    this.tappable = this.tappable.filter((h) => h !== b.hit);
    const { sound, fx } = this.game;
    sound.play('pop', { pitch: 0.75 + 0.18 / b.size, volume: 0.15 + 0.85 * this.loudness(b.mesh.position.x, b.mesh.position.z, 8) });
    fx.water.emit(8, b.mesh.position, new THREE.Vector3(0, 0.4, 0), { wild: 1.8, life: 0.35 });
  }

  /** The nearest bubble a kid could jump for. */
  #bubbleFor(kid) {
    const { zone } = this.kids;
    let best = null;
    for (const b of this.suds) {
      const { x, y, z } = b.mesh.position;
      if (!b.mesh.visible || b.age < 1 || y > 2.5 || Math.hypot(x - zone.x, z - zone.z) > zone.r) continue;
      const far = Math.hypot(x - kid.position.x, z - kid.position.z);
      if (!best || far < best.far) best = { x, z, far, grab: () => this.#pop(b) };
    }
    return best;
  }

  /** Breakfast, lunch and dinner. */
  #crumbs(dt) {
    const [gran] = this.grandma.all;
    this.nextCrumb = (this.nextCrumb ?? 1) - dt;
    if (gran.now.feed < 0.8 || this.nextCrumb > 0) return;
    this.nextCrumb = 0.4 + Math.random() * 0.5;
    const hand = gran.localToWorld(new THREE.Vector3(0.45, 1.0, -0.3));
    const { x, z } = this.things.pigeon;
    this.game.fx.crumbs.emit(3, hand, new THREE.Vector3((x - hand.x) * 1.3, 1.2, (z - hand.z) * 1.3), { wild: 0.7, life: 0.9, color: '#e9c27a' });
  }

  #updateBubbles(dt, time) {
    this.bubbling = Math.max(0, this.bubbling - dt);
    this.nextBubble -= dt;
    const { x, z } = this.things.bubbles;
    if (this.nextBubble <= 0) { // the kids keep it going; the pug really gets it going
      const b = this.suds.find((s) => !s.mesh.visible);
      if (b) {
        this.nextBubble = this.bubbling > 0 ? 0.42 : 1.5;
        Object.assign(b, { size: 0.15 + Math.random() * 0.19, age: 0, life: 7 + Math.random() * 4 });
        b.mesh.position.set(x + 0.15, 1.15, z + 0.2);
        b.v.set((Math.random() - 0.6) * 0.75, 0.32 + Math.random() * 0.22, 0.35 + Math.random() * 0.55);
        b.mesh.visible = true;
        this.tappable.push(b.hit);
      }
    }
    for (const b of this.suds) {
      if (!b.mesh.visible) continue;
      b.age += dt;
      b.mesh.position.addScaledVector(b.v, dt);
      b.mesh.position.x += 0.22 * Math.sin(time * 1.6 + b.life) * dt;
      b.v.y = Math.max(0.02, b.v.y - 0.035 * dt);
      const s = b.size * smoothstep(b.age, 0, 0.5), w = 0.05 * Math.sin(time * 5 + b.life);
      b.mesh.scale.set(s * (1 + w), s * (1 - w), s);
      if (b.age > b.life) this.#pop(b);
    }
  }

  // --- What happens at things -----------------------------------------------------------------

  special = {
    deli: () => this.#snatch(),

    sheep: async () => {
      const { pug, story, hud, found } = this.game;
      if (story.did.has('woolly') || story.did.has('toFarm')) return this.#allAboard();
      await pug.perform('bark');
      this.sheep.refuse();
      const isNew = !story.did.has('metSheep');
      story.did.add('metSheep');
      hud.speak(['pug', 'no'], () => this.#top(this.sheep, 0.5, 1.5), 2.4);
      await this.#wait(2.5);
      hud.speak(['sheep', 'heart'], () => this.#top(this.sheep, 0.5, 1.5), 4);
      found('sheep');
      if (isNew) setTimeout(() => hud.think(this.game.story.thought, 4), 2600);
    },

    wool: async () => {
      const { pug, story, hud, fx, sound, found, celebrate } = this.game;
      if (story.did.has('woolly') || story.did.has('toFarm')) return hud.think(story.thought);
      const sticky = story.did.has('sticky');
      const { x, z } = this.things.wool;
      await pug.perform('dive', {
        onProgress: (t) => {
          if (t > 0.15 && t < 0.75 && Math.random() < 0.3) fx.fluff.emit(2, new THREE.Vector3(x, 0.6, z), new THREE.Vector3(0, 2.2, 0), { wild: 2, life: 1.2 });
          if (t > 0.6 && pug.wearing !== 'wool') pug.wear('wool');
        },
      });
      if (sticky) {
        story.did.delete('sticky');
        story.did.add('woolly');
        found('wool');
        await celebrate();
        hud.think(story.thought, 5);
        return;
      }
      // It looked wonderful for a moment
      await this.#wait(0.7);
      await pug.perform('shake', {
        onProgress: (t) => {
          if (t < 0.35 || pug.wearing !== 'wool') return;
          pug.wear(null);
          sound.play('flutter');
          fx.fluff.emit(50, pug.localToWorld(new THREE.Vector3(0, 0.6, 0)), new THREE.Vector3(0, 1.6, 0), { wild: 4, life: 1.5 });
        },
      });
      story.did.add('triedWool');
      found('wool');
      setTimeout(() => hud.think(story.thought, 5), 2100);
    },

    honey: async () => {
      const { pug, story, hud, sound, fx, found } = this.game;
      if (story.did.has('woolly')) return hud.think(story.thought);
      if (story.did.has('honeyDown')) {
        const away = pug.position.clone();
        this.aloft = false;
        await pug.perform('wallow', {
          onProgress: (t) => {
            pug.position.x = lerp(away.x, PUDDLE.x, smoothstep(t, 0, 0.2));
            pug.position.z = lerp(away.z, PUDDLE.z, smoothstep(t, 0, 0.2));
            if (t > 0.55 && !pug.wearing) pug.wear('honey');
            if (Math.random() < 0.1) sound.play('squelch');
          },
        });
        story.did.add('sticky');
        pug.excite(0.3);
        hud.think(story.thought, 5);
        return;
      }
      // One good tug on the tablecloth
      const from = this.jar.position.clone();
      await pug.perform('reachDown', {
        onProgress: (t) => {
          this.things.honey.object.rotation.z = 0.05 * Math.sin(t * 50) * (t > 0.4 && t < 0.9 ? 1 : 0);
          this.jar.rotation.z = this.things.honey.object.rotation.z * 3;
        },
      });
      sound.play('boing', { volume: 0.6 });
      await this.#job(0.6, (u) => {
        this.jar.position.set(lerp(from.x, PUDDLE.x - 0.1, u), lerp(from.y, 0.17, u * u) + 1.4 * u * (1 - u), lerp(from.z, PUDDLE.z, u));
        this.jar.rotation.z = -u * (Math.PI * 2.5);
      });
      sound.play('splat');
      fx.honey.emit(26, new THREE.Vector3(PUDDLE.x, 0.1, PUDDLE.z), new THREE.Vector3(0, 2, 0), { wild: 2.6, life: 0.6 });
      this.puddle.visible = true;
      this.grownUps.startle(); // oi!
      this.#job(1.2, (u) => this.puddle.scale.setScalar(0.3 + 0.85 * u * (2 - u)));
      this.#honeyOnTheFloor();
      story.did.add('honeyDown');
      found('honey');
      setTimeout(() => hud.think(story.thought, 4), 2100);
    },

    flour: async () => {
      const { pug, hud, fx, found } = this.game;
      await pug.sniff(0.4);
      const { x, z } = this.things.flour;
      fx.fluff.emit(16, new THREE.Vector3(x, 0.7, z + 0.4), new THREE.Vector3(0, 0.9, 0.8), { wild: 1, life: 0.9 });
      found('flour');
      // The same person who smells of boots and mud was here, for flour
      setTimeout(() => hud.think(['boots', 'arrow', 'flour'], 5), 2100);
      pug.excite(0.5);
    },

    croissant: async () => {
      const { pug, found } = this.game;
      const { object } = this.things.croissant;
      if (!object.parent) return;
      await pug.perform('eat', { onProgress: (t) => this.eat(object, t, { crumbs: ['#e89e4c', '#ffe6b3'] }) });
      this.remove(object);
      this.retire('croissant');
      found('croissant');
    },

    bubbles: async () => {
      const { pug, sound, found } = this.game;
      sound.play('boing', { pitch: 1.4 });
      this.bubbling = 9;
      await this.#wait(1.2);
      await pug.perform('hop');
      found('bubbles');
      pug.excite(0.4);
    },

    pigeon: async () => {
      const { pug, found } = this.game;
      this.#scatter();
      await pug.perform('bark');
      found('pigeon');
    },

    back: async () => {
      const { pug, hud, sound, setScripted, enter } = this.game;
      this.dog.bark();
      hud.speak(['heart'], () => this.#top(this.dog, 1.2, 2.5), 2);
      if (['honey', 'wool'].includes(pug.wearing)) return; // not dressed for the park
      sound.play('yip');
      setScripted(true);
      await this.#wait(0.9);
      await enter('park', 'shops');
    },
  };

  /** From now on it's the puddle that counts. */
  #honeyOnTheFloor() {
    this.jar.position.set(PUDDLE.x + 1.3, 0.17, PUDDLE.z + 0.1);
    this.jar.rotation.set(Math.PI / 2, 0, 0.6);
    const t = this.things.honey;
    this.moveThing('honey', PUDDLE.x, PUDDLE.z, 0.15);
    t.reach = 1.05;
    t.stand = { x: PUDDLE.x + 1.05, z: PUDDLE.z - 0.1 };
  }

  restore({ did, found }) {
    if (did.has('honeyDown')) {
      this.#honeyOnTheFloor();
      this.puddle.visible = true;
      this.puddle.scale.setScalar(1.15);
    }
    if (found.has('croissant')) {
      this.remove(this.things.croissant.object);
      this.retire('croissant');
    }
  }

  async #allAboard() {
    const { pug, walker, story, hud, sound, fx, setScripted, enter } = this.game;
    const again = story.did.has('toFarm'); // the sheep has gone home, the truck still goes
    setScripted(true);
    hud.hush();
    const { sheep, truck } = this;
    if (!again) {
      sheep.want.happy = 1;
      sound.play('baa', { pitch: 1.12 });
      hud.speak(['sheep', 'heart', 'sheep'], () => this.#top(sheep, 0.5, 1.5), 3);
    }
    await this.#wait(1.2);
    sound.play('creak');
    await this.#job(0.9, (u) => { this.ramp.rotation.z = 1.98 * smoothstep(u, 0, 1); });
    sound.play('thud', { volume: 0.6 });

    const bottom = TRUCK.x - 3.25;
    await walker.goTo({ x: bottom - 0.35, z: TRUCK.z }, { direct: true });
    await walker.face({ x: TRUCK.x, z: TRUCK.z });
    this.aloft = true;
    // Up the ramp in little hops, and squeeze in beside her
    for (const [x, y, z] of [[bottom + 0.3, 0.33, 0], [bottom + 0.8, 0.72, 0], [TRUCK.x - 1.85, FLOOR, 0.1], [TRUCK.x - 1.2, FLOOR, 0.5]]) {
      const from = pug.position.clone();
      sound.play('step');
      await this.#job(0.28, (u) => pug.position.set(lerp(from.x, x, u), lerp(from.y, y, u) + 0.4 * u * (1 - u), lerp(from.z, TRUCK.z + z, u)));
    }
    this.#job(0.8, (u) => { sheep.position.z = lerp(0.15, -0.42, u); });
    this.#job(0.7, (u) => { pug.rotation.y = Math.PI * smoothstep(u, 0, 1) * 0.92; });
    await this.#job(0.8, (u) => { this.ramp.rotation.z = 1.98 * (1 - smoothstep(u, 0, 1)); });
    sound.play('thud', { volume: 0.5 });
    const mid = new THREE.Vector3(TRUCK.x - 1.1, 2.1, TRUCK.z);
    fx.hearts.emit(14, mid, new THREE.Vector3(0, 1.2, 0), { wild: 1, life: 1.3 });
    sound.play('love');
    await this.#wait(1.3);

    // And they're off
    if (!again) sound.play('baa');
    const seat = pug.position.clone();
    let speed = 0, gone = 0;
    await this.#run((dt) => {
      speed = Math.min(4.5, speed + 1.6 * dt);
      gone += speed * dt;
      const bump = 0.02 * Math.sin(gone * 9);
      truck.position.set(TRUCK.x + gone, bump, TRUCK.z);
      truck.rotation.z = 0.01 * Math.sin(gone * 5);
      pug.position.set(seat.x + gone, seat.y + bump, seat.z);
      sound.loop('roll', clamp(0.3 + speed / 6, 0, 1));
      if (Math.random() < 0.35) fx.dust.emit(2, new THREE.Vector3(TRUCK.x + gone - 2.2, 0.15, TRUCK.z), new THREE.Vector3(-0.9, 0.6, 0), { wild: 0.8, life: 0.7 });
      return gone > 8.5;
    });
    sound.loop('roll', 0);
    story.did.add('toFarm');
    await enter('farm', 'shops');
  }

  // --- Moving bits ------------------------------------------------------------------------------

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

  /** The truck is back where it was. */
  arrived() {
    const { story } = this.game;
    this.aloft = false;
    this.truck.position.set(TRUCK.x, 0, TRUCK.z);
    this.truck.rotation.z = 0;
    this.sheep.position.z = 0.15;
    this.sheep.visible = !story.did.has('toFarm');
    this.bubbling = 0;
    for (const c of this.crowds) c.reset();
    this.#dropIt();
    for (const link of this.links) link.visible = true;
  }

  /** Off somewhere else with it? It goes back on the tray. */
  left() {
    this.#dropIt();
  }

  #dropIt() {
    const { pug } = this.game;
    if (this.stolen && pug.held === this.stolen) this.remove(pug.letGo(this));
    this.stolen = null;
  }

  /** Up on its back legs, and off with a sausage. Now run! */
  async #snatch() {
    const { pug, sound, hud } = this.game;
    if (pug.held || this.stolen) return;
    const link = this.links.find((l) => l.visible);
    if (!link) return hud.think(['sausage', 'no'], 2);
    const [man] = this.deli.all;
    await pug.perform('hop', {
      onProgress: (t) => {
        if (t < 0.3 || pug.held) return;
        link.visible = false;
        this.stolen = this.kit.getObjectByName('sausage').clone();
        for (const part of this.stolen.children) part.visible = /_bite0$/.test(part.name);
        pug.hold(this.stolen);
        sound.play('nom');
        this.deli.startle(); // hey!
        sound.play('boing', { pitch: 0.7 });
        hud.think(['deli', 'arrow', 'pug'], 2);
        man.cheer(0.6);
      },
    });
  }

  /** Caught by grandma: a good telling-off, and that's all. */
  #scolded() {
    const { pug, hud, sound, walker } = this.game;
    walker.stop();
    sound.play('boing', { pitch: 0.6 });
    hud.think(['grandma', 'no', 'pigeon'], 2.4);
    pug.perform('flinch');
  }

  /** Caught: he has it back, and a word about manners. Nothing else changes. */
  #caughtWithIt() {
    const { pug, hud, sound, walker, fx } = this.game;
    walker.stop();
    this.#dropIt();
    this.links.find((l) => !l.visible).visible = true;
    sound.play('boing', { pitch: 0.6 });
    hud.think(['deli', 'no', 'sausage'], 2.4);
    fx.dust.emit(10, pug.position.clone().setY(0.2), new THREE.Vector3(0, 0.8, 0), { wild: 1.4, life: 0.5 });
    pug.perform('flinch');
  }

  /** He's out of puff, and it's all the pug's. Eaten on the spot. */
  async #gotAway() {
    const { pug, hud, found, sound } = this.game, food = this.stolen;
    this.stolen = null;
    found('deli');
    hud.think(['sausage', 'heart'], 2);
    await pug.perform('reachDown', {
      onProgress: (t) => {
        if (t < 0.5 || pug.held !== food) return;
        pug.letGo(this);
        food.position.y = 0.02;
        food.rotation.set(0, food.rotation.y, 0);
      },
    });
    if (pug.held === food) pug.letGo(this);
    sound.play('nom');
    await pug.perform('eat', { onProgress: (t) => this.eat(food, t, { crumbs: ['#c96a4f', '#e8a07a'] }) });
    this.remove(food);
  }

  update(dt, time) {
    for (const c of this.crowds) c.update(dt);
    // The people you can pet move about, and so do the spots to tap them
    for (const who of this.fans) {
      const { x, z } = who.position, near = { x: x + 0.35, z: z + 0.95 }; // the side nearest you
      this.moveThing(who.name, x, z, who.grownUp ? 1.1 : 0.75);
      this.things[who.name].stand = this.paths.free(near.x, near.z) ? near : null;
    }
    const [man] = this.deli.all;
    if (this.stolen && man.state === 'puffed') this.#gotAway();
    this.#crumbs(dt);
    this.sheep.update(dt);
    this.dog.update(dt);
    this.#updatePigeons(dt, time);
    this.#updateBubbles(dt, time);
    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
  }
}
