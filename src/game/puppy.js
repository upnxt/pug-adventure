import * as THREE from 'three';
import { pickSleep } from '../pug/pug.js';
import { sprayFrom } from '../pug/spray.js';
import { repaint } from './place.js';
import { Skater, wrap } from './skating.js';

const { lerp, smoothstep } = THREE.MathUtils;
const SIZE = 0.48;
const BOARD = 0.5; // its skateboard, next to the big one
const CLOSE = 0.95; // how near it likes to stay
const ROAM = 3.2; // how far it wanders before it hurries to catch up
const BEHIND = 1.35; // and how far back it rides
const COPIES = ['sniff', 'bigSniff', 'bark', 'barkAtPlane', 'spin', 'shake', 'dig', 'hop', 'flinch', 'sneeze'];
export const BLUE = '#3f9fd6';
export const YELLOW = '#ffc21a';

/** A whole second pug, only small, so it can do everything the big one can. */
export function makeBaby(pug, collar) {
  pug.scale.setScalar(SIZE);
  pug.head.scale.setScalar(1.42); // babies are mostly head
  repaint(pug, { collar });
  pug.visible = false;
  return pug;
}

// Somewhere for a baby to live:
//   stir(u, k)     something's in there: u is 0 to 1, k is which go it is
//   peek(pug, up, look)  put it so its face shows, `up` 0 to 1 of the way out
//   inside, before      where it jumps to, and where from, going home
//   tip, arc       how far it's tipped when diving in, and how high it jumps
//   close(u)       shut the door after it, if there is one

/** Inside a boot, standing on end. */
export function bootDen(boots) {
  const turn = boots.rotation.y;
  const rim = () => boots.localToWorld(new THREE.Vector3(-0.1, 0.86, -0.24));
  return {
    stir(u) {
      boots.rotation.z = 0.07 * Math.sin(u * 25) * (1 - u);
      boots.rotation.y = turn + 0.1 * Math.sin(u * 19) * (1 - u);
    },
    peek(pug, up, look) {
      const { x, y, z } = rim();
      const yaw = -0.6 + look; // towards us
      // Tipped up like this its back is off to one side, so shift it to fit down the hole
      pug.position.set(x + Math.cos(yaw) * 0.27, y - 0.74 + 0.64 * up, z - Math.sin(yaw) * 0.27);
      pug.rotation.set(0, yaw, 1.5);
    },
    get inside() {
      const p = rim();
      return p.setY(p.y - 0.45);
    },
    get before() {
      const { x, z } = rim();
      return { x: x + 0.9, z };
    },
    tip: -1.3,
    arc: 3,
    close() {},
  };
}

/** Inside a mailbox, behind its little door. */
export function mailboxDen(box) {
  const door = box.getObjectByName('mailbox_door');
  const turn = box.rotation.y, at = (x, y) => box.localToWorld(new THREE.Vector3(x, y, 0));
  const open = (u) => { door.rotation.z = -2.1 * u; };
  return {
    stir(u, k) {
      box.rotation.x = 0.06 * Math.sin(u * 25) * (1 - u);
      // First a rattle, then it drops open
      open(k === 0 ? 0.12 * Math.abs(Math.sin(u * 16)) * (1 - u) : smoothstep(u, 0, 0.6) + 0.12 * Math.sin(u * 14) * (1 - u));
    },
    peek(pug, up, look) {
      pug.position.copy(at(-0.06 + 0.5 * up, 1.04 + 0.08 * up));
      pug.rotation.set(0, turn, 0);
      pug.peekLook = look;
    },
    get inside() {
      return at(0.05, 1.06);
    },
    get before() {
      return at(1.45, 0);
    },
    tip: 0,
    arc: 2.1,
    close: (u) => open(1 - u),
    /** Ajar, for the way back in. */
    open,
  };
}

const ROCKY = new Set(['boulder', 'stone', 'rock']);

/**
 * Up in the hay, just inside a barn's doorway: `front` is the middle of the
 * doorway on the ground, and the barn faces +z.
 */
export function barnDen(place, front) {
  const hay = new THREE.Vector3(front.x + 0.15, 0.45, front.z - 0.4);
  return {
    stir() {
      if (Math.random() < 0.3) place.game.fx.crumbs.emit(2, hay.clone().setY(0.7), new THREE.Vector3(0, 1.2, 0), { wild: 1.2, life: 0.6, color: '#f2d27a' });
    },
    peek(pug, up) {
      pug.position.set(hay.x, hay.y - 0.35 + 0.4 * up, hay.z + 0.1 * up);
      pug.rotation.set(0, -Math.PI / 2, 0); // looking out, at you
    },
    get inside() {
      return hay.clone().setY(0.1);
    },
    get before() {
      return { x: front.x, z: front.z + 1.1 };
    },
    tip: 0,
    arc: 1.5,
    close() {},
  };
}

/**
 * Behind whichever bush, tree or rock it's hiding in this time: the place's
 * `babyNook`, one of its nooks.
 */
export function nookDen(place) {
  const nook = () => place.nooks[place.babyNook];
  // Out the side nearest the big pug, so it's seen
  const out = () => {
    const n = nook(), { x, z } = place.game.pug.position, far = Math.hypot(x - n.x, z - n.z) || 1;
    return { x: (x - n.x) / far, z: (z - n.z) / far };
  };
  return {
    stir(u) {
      if (Math.random() > 0.35) return;
      const n = nook(), { fx } = place.game, at = new THREE.Vector3(n.x, n.top * (0.3 + 0.5 * Math.random()), n.z);
      if (ROCKY.has(n.kind)) fx.dust.emit(2, at, new THREE.Vector3(0, 0.6, 0), { wild: 1, life: 0.5 });
      else fx.leaves.emit(2, at, new THREE.Vector3(0, 1, 0), { wild: 1.4, life: 0.7, color: '#6fae55' });
    },
    peek(pug, up, look) {
      const n = nook(), d = out(), far = n.r * 0.85 * up;
      pug.position.set(n.x + d.x * far, place.heightAt(n.x, n.z), n.z + d.z * far);
      pug.rotation.set(0, Math.atan2(-d.z, d.x) + look * 0.6, 0);
    },
    get inside() {
      const n = nook();
      return new THREE.Vector3(n.x, place.heightAt(n.x, n.z) - 0.2, n.z);
    },
    get before() {
      const n = nook(), d = out();
      return { x: n.x + d.x * (n.r + 0.5), z: n.z + d.z * (n.r + 0.5) };
    },
    tip: 0,
    arc: 1.4,
    close() {},
  };
}

/**
 * A baby pug who pops out of somewhere, then follows the big one about and tries
 * whatever it does, a moment later. With a `board`, that includes skateboarding.
 *
 * state: 'home' (hidden), 'busy' (climbing in or out) or 'out'
 */
export class Puppy {
  constructor(pug, den, { game, place, pic, board = null, gear = [] }) {
    Object.assign(this, { pug, den, game, place, pic, board, gear, state: 'home', trail: [], copied: null, jobs: [], skater: null, hopping: false });
    pug.onCue = (name, volume) => {
      if (name === 'step') return; // too light to hear
      game.sound.play(name, { volume: volume * 0.55, pitch: 1.5 });
    };
    pug.onSneeze = () => sprayFrom(pug, game.fx.mist);
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.set(0.15, 0.6, 0);
    this.hit.userData.onTap = () => this.pat();
    this.#tappable(false);
    pug.add(this.hit);
    place.add(pug);
    place.tappable.push(this.hit);
    if (!board) return;
    board.scale.setScalar(BOARD);
    board.visible = false;
    place.add(board);
  }

  get out() {
    return this.state === 'out';
  }

  /** Taps go straight through it while it's hidden. */
  #tappable(on) {
    this.hit.layers.set(on ? 0 : 1);
  }

  #until(step) {
    return new Promise((done) => this.jobs.push({ done, step }));
  }

  #job(seconds, tick) {
    let t = 0;
    return this.#until((dt) => {
      t = Math.min(1, t + dt / seconds);
      tick(t);
      return t >= 1;
    });
  }

  /** Jump to a point, turning to face `yaw`. */
  #leap(seconds, to, arc, yaw, tip) {
    const { pug } = this;
    const from = pug.position.clone(), turn = pug.rotation.y, by = wrap(yaw - turn), tipped = pug.rotation.z;
    return this.#job(seconds, (u) => {
      pug.position.lerpVectors(from, to, u);
      pug.position.y += arc * u * (1 - u);
      pug.rotation.y = turn + by * u;
      pug.rotation.z = lerp(tipped, tip, smoothstep(u, 0, 0.8));
    });
  }

  #ground(x, z) {
    return new THREE.Vector3(x, this.place.heightAt(x, z), z);
  }

  /** Something rattles... a small face... and out it jumps. */
  async comeOut({ x, z }, wait = 0) {
    if (this.state !== 'home') return;
    this.state = 'busy';
    const { pug, den, game } = this;
    const { sound, fx } = game;
    const to = this.#ground(x, z);
    if (wait) await this.#job(wait, () => {});

    if (game.pug.position.distanceTo(to) < 2.5 && !game.pug.busy) game.pug.perform('flinch');
    for (const k of [0, 1]) {
      sound.play('thud', { volume: 0.3, pitch: 1.9 });
      await this.#job(0.4, (u) => den.stir(u, k));
    }
    pug.visible = true;
    sound.play('pop', { pitch: 1.3 });
    pug.peeking = true;
    await this.#job(0.35, (u) => den.peek(pug, u * (2 - u), 0));
    sound.play('yip', { pitch: 1.6, volume: 0.7 });
    await this.#job(1.5, (u) => den.peek(pug, 1, 0.7 * Math.sin(u * Math.PI * 2)));
    pug.peeking = false;

    sound.play('boing', { pitch: 1.5 });
    const looking = Math.atan2(-(to.z - pug.position.z), to.x - pug.position.x);
    await this.#leap(0.6, to, 1.9, looking, 0);
    fx.hearts.emit(12, to.clone().setY(to.y + 0.8), new THREE.Vector3(0, 1.2, 0), { wild: 0.9, life: 1.2 });
    sound.play('love');
    pug.excite(0.8);
    this.trail = [];
    this.copied = null;
    this.state = 'out';
    this.#tappable(true);
    game.hud.think([this.pic, 'heart'], 3);
    await this.#job(0.3, (u) => den.close(u));
  }

  /** Back in, quick. */
  async goHome() {
    if (this.state !== 'out') return;
    if (this.skater || this.hopping) await this.#until(() => !this.skater && !this.hopping);
    if (this.state !== 'out') return;
    this.state = 'busy';
    this.#tappable(false);
    const { pug, game, den } = this;
    pug.wake();
    for (const p of this.place.paths.find(pug.position, den.before) ?? []) {
      await this.#until((dt) => this.#run(p.x, p.z, dt, 3.4) < 0.1);
    }
    pug.wantSpeed = 0;
    if (den.open) await this.#job(0.2, (u) => den.open(u));
    const to = den.inside;
    game.sound.play('boing', { pitch: 1.5 });
    await this.#leap(0.55, to, den.arc, Math.atan2(-(to.z - pug.position.z), to.x - pug.position.x), den.tip);
    game.sound.play('pop', { pitch: 1.1 });
    pug.visible = false;
    await this.#job(0.25, (u) => den.close(u));
    this.tuckIn();
  }

  /** In bed, no fuss. For when nobody's looking. */
  tuckIn() {
    const { pug } = this;
    this.place.add(pug); // the babies get about: it might have been somewhere else since
    for (const j of this.jobs) j.gone = true;
    this.jobs = [];
    this.state = 'home';
    this.skater = null;
    this.hopping = false;
    if (this.board) this.board.visible = false;
    this.#tappable(false);
    pug.wake();
    pug.takeOff();
    pug.visible = pug.peeking = false;
    pug.rotation.z = pug.wantSpeed = pug.surfing = pug.upright = pug.wind = 0;
    this.den.stir(1, 0);
    this.den.close(1);
  }

  // --- Its own skateboard ------------------------------------------------------

  #poof({ x, y, z }) {
    const { fx, sound } = this.game;
    fx.sparks.emit(12, new THREE.Vector3(x, y + 0.25, z), new THREE.Vector3(0, 1.2, 0), { wild: 1.8, life: 0.7 });
    sound.play('pop', { pitch: 1.5, volume: 0.7 });
  }

  /** Beside it, on whichever side there's room. */
  #beside(yaw, far) {
    const { x, z } = this.pug.position;
    const [a, b] = [1, -1].map((s) => ({ x: x + Math.sin(yaw) * far * s, z: z + Math.cos(yaw) * far * s }));
    const p = this.place.paths.free(a.x, a.z) ? a : this.place.paths.free(b.x, b.z) ? b : { x, z };
    return this.#ground(p.x, p.z);
  }

  async #hopOn() {
    this.hopping = true;
    const { pug, board, game, place } = this;
    pug.wantSpeed = 0;
    this.copied = null;
    const heading = pug.rotation.y;
    board.position.copy(this.#beside(heading, 0.5));
    board.rotation.set(0, heading, 0);
    board.visible = true;
    this.#poof(board.position);
    await this.#job(0.3, (u) => board.scale.setScalar(BOARD * u * (2.4 - 1.4 * u)));
    const skater = new Skater({ pug, board, place, game, heading, size: BOARD });
    game.sound.play('boing', { pitch: 1.6, volume: 0.6 });
    await this.#leap(0.4, board.position.clone().setY(board.position.y + skater.deck), 1.1, heading - (skater.side * Math.PI) / 2, 0);
    for (const bit of this.gear) pug.putOn(bit);
    game.sound.play('yip', { pitch: 1.6, volume: 0.6 });
    pug.upright = skater.side;
    pug.surfing = 1;
    this.skater = skater;
    this.hopping = false;
  }

  async #hopOff() {
    this.hopping = true;
    const { pug, board, skater } = this;
    this.skater = null;
    pug.surfing = pug.wind = 0;
    const { heading } = skater;
    board.position.copy(this.#ground(skater.x, skater.z));
    board.rotation.set(0, heading, 0);
    this.game.sound.play('boing', { pitch: 1.6, volume: 0.6 });
    await this.#leap(0.4, this.#beside(heading, 0.5), 1, pug.rotation.y, 0);
    pug.upright = 0;
    pug.takeOff();
    this.#poof(board.position);
    board.visible = false;
    this.hopping = false;
  }

  /** Right behind the big one, and round anything in the way. */
  #ride(dt) {
    const { skater: s } = this, big = this.game.pug.position;
    const at = this.#behind(BEHIND);
    const dx = at.x - s.x, dz = at.z - s.z, far = Math.hypot(dx, dz) || 1;
    const want = Math.min(10, Math.max(0, far - 0.12) * 4.5);
    let wx = (dx / far) * want, wz = (dz / far) * want;
    const bx = s.x - big.x, bz = s.z - big.z, near = Math.hypot(bx, bz) || 1, squeeze = Math.max(0, 1.15 - near) * 7;
    wx += (bx / near) * squeeze;
    wz += (bz / near) * squeeze;
    // Coming back this way? Off to one side, quick!
    const { vx, vz, speed } = this.place.skate;
    const ahead = speed > 0.5 ? (bx * vx + bz * vz) / speed : 0;
    const across = speed > 0.5 ? (bz * vx - bx * vz) / speed : 0; // how far to the side of its way
    if (ahead <= 0 || ahead > 3 || Math.abs(across) > 1) this.dodge = 0;
    else {
      // Whichever side it's on already, unless there's something there
      this.dodge ||= [Math.sign(across) || 1, -Math.sign(across) || -1].find((k) => this.place.paths.free(s.x - (vz / speed) * k, s.z + (vx / speed) * k)) ?? 1;
      wx = (-vz / speed) * this.dodge * 5;
      wz = (vx / speed) * this.dodge * 5;
    }
    s.push(dt, wx, wz, this.dodge ? 14 : 6);
    s.roll(dt);
  }

  /** Who's a tiny dog? */
  pat() {
    if (this.state !== 'out') return;
    const { pug, game } = this;
    if (this.hopping) return;
    pug.wake();
    pug.excite(0.4);
    game.sound.play('snort', { pitch: 1.6, volume: 0.7 });
    game.fx.hearts.emit(8, pug.position.clone().setY(pug.position.y + 0.8), new THREE.Vector3(0, 1.1, 0), { wild: 0.7, life: 1 });
    if (!pug.busy && !this.skater) pug.perform('spin');
  }

  /** Trot to a point. Returns how far is left. */
  #run(x, z, dt, top) {
    const { pug } = this;
    const dx = x - pug.position.x, dz = z - pug.position.z, left = Math.hypot(dx, dz);
    if (left < 0.06 || pug.busy) {
      pug.wantSpeed = 0;
      return left;
    }
    const speed = Math.min(top, 0.5 + left * 2.4), step = Math.min(left, speed * dt);
    pug.position.x += (dx / left) * step;
    pug.position.z += (dz / left) * step;
    pug.position.y = this.place.heightAt(pug.position.x, pug.position.z);
    pug.rotation.y += wrap(Math.atan2(-dz, dx) - pug.rotation.y) * (1 - Math.exp(-11 * dt));
    pug.wantSpeed = Math.min(3, speed / SIZE / 1.6); // short legs, lots of steps
    return left;
  }

  /** ...and then it potters about nearby on its own: off to a spot, a look round, off to another. */
  #potter(dt, ok) {
    const big = this.game.pug.position, { pug } = this;
    if (this.roam && Math.hypot(this.roam.x - big.x, this.roam.z - big.z) > ROAM - 0.4) this.roam = null; // the big one went on
    if (this.roam) {
      if (this.#run(this.roam.x, this.roam.z, dt, 1.5) < 0.08) {
        this.roam = null;
        this.rest = 1.2 + Math.random() * 3.5;
      }
      return;
    }
    pug.wantSpeed = 0;
    if ((this.rest -= dt) > 0 || pug.busy) return;
    this.rest = 0.6; // nowhere good just now: look again in a moment
    const paths = this.place.paths, from = pug.position;
    const clear = (x, z) => (paths?.free(x, z) ?? true) && ok({ x, z });
    for (let tries = 0; tries < 8; tries++) {
      const turn = Math.random() * Math.PI * 2, far = 0.9 + Math.random() * 1.5;
      const x = big.x + Math.cos(turn) * far, z = big.z + Math.sin(turn) * far;
      // Somewhere it can trot to in a straight line, without bumping into anything
      let fine = true;
      for (let k = 1; k <= 6 && fine; k++) fine = clear(from.x + ((x - from.x) * k) / 6, from.z + ((z - from.z) * k) / 6);
      if (fine) return void (this.roam = { x, z });
    }
  }

  /** Remember the way the big one went. */
  #track() {
    const { x, z } = this.game.pug.position, last = this.trail.at(-1);
    if (!last || Math.hypot(last.x - x, last.z - z) > 0.08) this.trail.push({ x, z });
    if (this.trail.length > 60) this.trail.shift();
  }

  /** Where the big one was, `far` back along its way, so it doesn't cut through things. */
  #behind(far) {
    let at = this.trail[0];
    for (let k = this.trail.length - 1; k > 0 && far > 0; k--) {
      const a = this.trail[k], b = this.trail[k - 1];
      far -= Math.hypot(a.x - b.x, a.z - b.z);
      at = b;
    }
    return at;
  }

  #follow(dt) {
    const big = this.game.pug, { pug } = this;
    const near = Math.hypot(pug.position.x - big.position.x, pug.position.z - big.position.z);

    if (big.asleep && near < 2.2) {
      if (!pug.asleep && !pug.busy) pug.sleep(pickSleep(big.asleep)); // napping beside the big pug, but its own way
      pug.wantSpeed = 0;
    } else {
      if (pug.asleep && !big.asleep) pug.wake();
      // Not into the sea after it: as far as the water's edge, and it waits there
      const ok = (p) => this.place.babyCanGo?.(p.x, p.z) !== false;
      // Left behind: it scampers along the way the big one went until it has caught up...
      if (near > ROAM) this.catching = true;
      else if (near < CLOSE * 1.4) this.catching = false;
      if (this.catching) {
        this.roam = null;
        let at = this.#behind(CLOSE * 0.8);
        if (at && !ok(at)) at = this.trail.findLast(ok) ?? null;
        if (at) this.#run(at.x, at.z, dt, 4.8);
        else pug.wantSpeed = 0;
      } else this.#potter(dt, ok);
    }

    // Whatever the big one does must be worth doing
    const doing = big.action?.name ?? null;
    if (doing !== this.seen) {
      this.seen = doing;
      if (COPIES.includes(doing)) this.copied = { name: doing, in: 0.35 };
    }
    if (this.copied && (this.copied.in -= dt) <= 0) {
      const { name } = this.copied;
      this.copied = null;
      if (!pug.busy) {
        if (name === 'sneeze') pug.sneeze();
        else pug.perform(name);
      }
    }
  }

  update(dt) {
    const { pug } = this;
    const running = this.jobs;
    this.jobs = [];
    for (const job of running) {
      if (job.gone) continue;
      if (job.step(dt)) job.done();
      else this.jobs.push(job);
    }
    if (this.state === 'out') {
      this.#track();
      const riding = Boolean(this.board && this.place.riding);
      if (this.skater) {
        if (riding) this.#ride(dt);
        else this.#hopOff();
      } else if (!this.hopping) {
        if (riding && pug.asleep) pug.wake();
        if (riding && !pug.busy) this.#hopOn();
        else this.#follow(dt);
      }
    }
    if (pug.visible) pug.update(dt);
  }
}
