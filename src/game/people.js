import * as THREE from 'three';
import { Animal } from './animal.js';
import { repaint } from './place.js';

const TOUCH = 0.62; // close enough to count as caught

const kid = (hair, kid_skin, kid_hair, kid_shirt, kid_shorts, kid_shoe, kid_cheek = '#f58c80') => ({
  model: 'kid', only: ['kid_hair_short', 'kid_hair_pony', 'kid_hair_curly'], keep: [hair], paint: { kid_skin, kid_hair, kid_shirt, kid_shorts, kid_shoe, kid_cheek },
});
const grown = (keep, who_skin, who_hair, who_top, who_trousers, who_shoe) => ({
  model: 'grown', only: ['grown_hair_short', 'grown_hair_long', 'grown_beard'], keep, paint: { who_skin, who_hair, who_top, who_trousers, who_shoe },
});

/** Everyone there is. */
export const PEOPLE = {
  poppy: kid('kid_hair_pony', '#f0bd95', '#a4562c', '#f2c230', '#4f78b5', '#e8584f'),
  kofi: kid('kid_hair_curly', '#8d5a3c', '#2b201f', '#e8604f', '#3f8f86', '#fbf3e2', '#b5614e'),
  leo: kid('kid_hair_short', '#d99f72', '#3a2a26', '#57b5d8', '#7a5aa6', '#ffc93f'),
  june: kid('kid_hair_curly', '#f3c9a6', '#e0a13c', '#8fc46b', '#d9577a', '#5c99cc'),
  mina: kid('kid_hair_pony', '#b87a52', '#231a1c', '#f08ab0', '#5a6fb5', '#fbf3e2', '#cf7360'),
  ana: grown(['grown_hair_long'], '#c98d63', '#3a2420', '#e07a5f', '#3d4f75', '#f2cc8f'),
  sam: grown(['grown_hair_short', 'grown_beard'], '#f0c19c', '#8a4b2a', '#5f9c84', '#6b5b4e', '#3b2c2a'),
  // Behind the deli counter, in his whites, keeping an eye on the sausages
  deli: grown(['grown_hair_short', 'grown_beard'], '#d9a27a', '#2f2724', '#f4f1ea', '#5a5f6e', '#3b2c2a'),
  // The pug's own person. You never see more than the boots until the very end
  you: grown(['grown_hair_short'], '#dca67e', '#5a3a2a', '#f0b64a', '#3f6f7d', '#e8685f'),
  grandma: { model: 'gran', only: [], keep: [], paint: { who_skin: '#f2c9ab', who_top: '#f4ead2', who_shoe: '#6b4a42' } },
};

/** One of everybody, to have their picture taken. */
export function lineUp(kit) {
  return Object.fromEntries(Object.entries(PEOPLE).map(([name, look]) => [name, new Person(kit, look)]));
}

/** Somebody. Moods: walk, run, joy (arms up), puffed, talk, feed (scattering crumbs), carry (both hands full) and pet (bent over a pug). */
export class Person extends Animal {
  constructor(kit, { model, only, keep, paint }) {
    const copy = kit.getObjectByName(model).clone();
    const face = copy.children.map((o) => o.name).filter((n) => /_(eyes|cheeks|smile|mouth|hair|hair_\w+|beard|glasses)$/.test(n));
    super(copy, [`${model}_head`, ...face], { walk: 0, run: 0, joy: 0, puffed: 0, talk: 0, feed: 0, carry: 0, pet: 0 });
    repaint(this, paint);
    for (const name of only) this.parts[name].visible = keep.includes(name);
    const part = (n) => this.parts[`${model}_${n}`];
    Object.assign(this, { arms: [part('arm_L'), part('arm_R')], legs: [part('leg_L'), part('leg_R')], eyes: part('eyes'), mouth: part('mouth') ?? part('smile') });
    this.grownUp = model !== 'kid';
    if (model !== 'gran') return;
    // Her cane goes wherever her right hand goes
    this.updateMatrixWorld(true);
    this.cane = part('cane');
    this.arms[1].attach(this.cane);
  }

  /** Arms up for a bit. */
  cheer(seconds) {
    this.joyful = seconds;
    this.want.joy = 1;
  }

  update(dt) {
    this.tick(dt, { joy: 12 });
    const { now, time: t, cane } = this;
    this.step += dt * 3 * now.run * (cane ? 0.4 : 1);
    const swing = Math.sin(this.step), stride = (0.55 + 0.35 * now.run) * now.walk * (cane ? 0.6 : 1);
    const hop = Math.abs(Math.sin(t * 8)) * now.joy;
    this.body.position.y = 0.05 * Math.abs(Math.cos(this.step)) * now.walk + (this.grownUp ? 0.12 : 0.3) * hop - 0.05 * now.puffed;
    this.body.rotation.z = -(cane ? 0.08 : 0.16) * now.run * now.walk - 0.3 * now.puffed - (cane ? 0.07 : 0);
    this.body.rotation.x = cane ? 0.07 * swing * now.walk : 0; // a bit of a waddle
    // Bent right over, for a pat
    this.body.rotation.z -= 0.42 * now.pet;
    this.body.position.y -= 0.06 * now.pet;
    this.legs[0].rotation.z = stride * swing + 0.3 * now.puffed;
    this.legs[1].rotation.z = -stride * swing + 0.3 * now.puffed;
    // Arms: swinging, reaching out for the pug, in the air, or helping to tell a story
    this.arms.forEach((arm, i) => {
      const s = i ? -1 : 1;
      const tell = now.talk * Math.max(0, Math.sin(t * 0.9 + s)) * (0.75 + 0.3 * Math.sin(t * 5 + s));
      arm.rotation.z = -s * stride * swing * (1 - now.run) + (1.35 + 0.18 * s * swing) * now.run + 0.9 * now.puffed + tell;
      arm.rotation.z += (0.72 - arm.rotation.z) * now.carry; // forward and down, hands under what it's holding
      arm.rotation.z += (0.75 + 0.3 * Math.max(0, Math.sin(t * 7 + s * 1.4)) - arm.rotation.z) * now.pet; // down to the pug: stroke, stroke
      arm.rotation.x = s * (0.1 - 0.32 * now.carry + (2.45 + 0.2 * Math.sin(t * 16)) * now.joy + 0.05 * Math.sin(t * 2));
    });
    if (cane) {
      const [left, right] = this.arms;
      // Crumbs from the left hand. The right one leans on the cane, or shakes it at you
      left.rotation.z += now.feed * (0.55 + 0.75 * Math.max(0, Math.sin(t * 2.6)));
      const wave = now.run * (1 - now.puffed);
      right.rotation.z = THREE.MathUtils.lerp(right.rotation.z * 0.35 + 0.12, 2.55 + 0.45 * Math.sin(t * 11), wave);
      right.rotation.x *= 1 - 0.7 * now.joy;
    }
    this.head.rotation.z = -0.25 * now.pet + 0.14 * now.run + 0.12 * now.joy - 0.1 * now.puffed + 0.12 * Math.sin(t * 5) * now.puffed + 0.07 * Math.sin(t * 2.7) * now.talk - 0.3 * now.feed;
    this.head.rotation.x = 0.08 * Math.sin(t * 1.9) * (1 - now.run);
    this.head.rotation.y = 0.25 * Math.sin(t * 0.8) * (1 - now.run) * (1 - now.joy) * (1 - 0.8 * now.talk);
    this.eyes.scale.y = Math.sin(t * 1.3) > 0.985 ? 0.12 : 1;
    this.mouth.scale.y = 1 - now.talk * (0.35 + 0.35 * Math.sin(t * 13) * Math.max(0, Math.sin(t * 0.9 + 0.6)));
  }
}

/**
 * People with something to do, until a pug comes by. Come close and they give
 * chase, but not far and not for long. If one gets a hand on it, `caught` is called.
 *
 *   people   names from PEOPLE
 *   zone     { x, z, r } they never leave. Keep places the pug has to stop out of it
 *   spots    [x, z] to wander between. Or, with `facing`, where each one stands
 *   facing   [x, z] for each, what they look at while standing about
 *   mood     what they're doing there: 'talk' or 'feed'
 *   toy      () => { x, z, grab() } to run after while playing, or null
 *   sees     how near the pug gets before they notice
 *   run      how fast they chase. The pug does 2.5
 *   gasp, puffed, rest   seconds of surprise, of running, and of getting their breath back
 *   friendly  wave the pug over for a pet instead (see petMe), unless they're angry
 *   angry     () => true when they'd chase. If not given: always, unless friendly
 *
 * Each is in state 'busy', 'gasp', 'chase', 'puffed' or 'cheer'.
 */
export class Crowd extends THREE.Group {
  constructor(kit, place, game, caught, { people, ...rest }) {
    super();
    Object.assign(this, { place, game, caught, sees: 2.9, run: 2.15, gasp: 0.7, puffed: 5.5, rest: 3.5, mood: null, facing: null, toy: null, friendly: false, angry: null }, rest);
    this.all = people.map((name, i) => {
      const who = new Person(kit, PEOPLE[name]);
      who.name = name;
      who.time = i * 2.3;
      this.add(who);
      return who;
    });
    this.reset();
  }

  /** Back to what they were doing, as if nothing had happened. */
  reset() {
    this.calm = 3; // a head start
    this.all.forEach((who, i) => {
      const [x, z] = this.spots[i];
      who.position.set(x, 0, z);
      who.rotation.y = this.facing ? Math.atan2(-(this.facing[i][1] - z), this.facing[i][0] - x) : i * 2;
      this.#become(who, 'busy');
      who.wait = 0.5 + i;
      who.petting = who.waved = who.treated = false;
    });
  }

  /** What was that?! They all look up, whatever the pug did. */
  startle() {
    for (const who of this.all) if (who.state === 'busy') this.#become(who, 'gasp');
  }

  /** Is the pug somewhere they could get it? */
  #inReach(pug) {
    return Math.hypot(pug.x - this.zone.x, pug.z - this.zone.z) < this.zone.r + 0.5;
  }

  #become(who, state) {
    who.state = state;
    who.since = 0;
    who.path = [];
    who.going = null;
    who.look = who.joyful = 0;
    Object.assign(who.want, { run: state === 'chase' ? 1 : 0, joy: state === 'gasp' || state === 'cheer' ? 1 : 0, puffed: state === 'puffed' ? 1 : 0, walk: 0, talk: 0, feed: 0, pet: 0 });
  }

  #say(who, name, { volume = 1, pitch = 1 } = {}) {
    this.game.sound.play(name, { volume: volume * (0.2 + 0.8 * this.place.loudness(who.position.x, who.position.z, 12)), pitch });
  }

  /** Follow its path. True when there's nowhere left to go. */
  #go(who, speed, dt) {
    const { position: p } = who, { zone } = this;
    while (who.path.length && Math.hypot(who.path[0].x - p.x, who.path[0].z - p.z) < 0.12) who.path.shift();
    const [to] = who.path;
    who.want.walk = to ? 1 : 0;
    if (!to) return true;
    const dx = to.x - p.x, dz = to.z - p.z, left = Math.hypot(dx, dz), step = Math.min(left, speed * dt);
    const x = p.x + (dx / left) * step, z = p.z + (dz / left) * step;
    who.turn(dx, dz, dt);
    const out = (q) => Math.hypot(q.x - zone.x, q.z - zone.z);
    if (out({ x, z }) > zone.r && out({ x, z }) > out(p)) { // that's as far as they go
      who.want.walk = 0;
      return true;
    }
    p.x = x;
    p.z = z;
    return false;
  }

  /** Standing about at their own spot, chatting or feeding the birds. */
  #stand(who, i, dt) {
    const [x, z] = this.spots[i], [fx, fz] = this.facing[i], { position: p } = who;
    if (Math.hypot(x - p.x, z - p.z) > 0.25) {
      if (!who.path.length) who.path = this.place.paths.find(p, { x, z }) ?? [];
      who.want[this.mood] = 0;
      this.#go(who, 1.1, dt);
      return;
    }
    who.path = [];
    who.want.walk = 0;
    who.want[this.mood] = 1;
    who.turn(fx - p.x, fz - p.z, dt);
  }

  #play(who, dt) {
    const toy = this.toy?.(who);
    if (toy) { // quick, before it's gone
      const { position: p } = who;
      if (Math.hypot(toy.x - p.x, toy.z - p.z) < 0.45) {
        toy.grab();
        who.want.joy = 1;
        who.joyful = 0.55;
        who.wait = 0.5;
      }
      if ((who.wait -= dt) > 0) {
        who.want.walk = 0;
        return;
      }
      if ((who.look -= dt) <= 0) {
        who.look = 0.4;
        who.path = this.place.paths.find(p, toy) ?? [];
      }
      who.going = null;
      this.#go(who, 1.5, dt);
      return;
    }
    if ((who.wait -= dt) > 0) return;
    if (!who.path.length && !who.going) {
      const free = this.spots.filter(([x, z]) => this.all.every((k) => Math.hypot((k.going?.x ?? k.position.x) - x, (k.going?.z ?? k.position.z) - z) > 0.9));
      const [x, z] = free[Math.floor(Math.random() * free.length)] ?? this.spots[0];
      who.going = { x, z };
      who.path = this.place.paths.find(who.position, who.going) ?? [];
    }
    if (!this.#go(who, 1.25, dt)) return;
    who.going = null;
    who.wait = 1 + Math.random() * 2.2;
    if (Math.random() < 0.45) { // whee, just because
      who.want.joy = 1;
      who.joyful = 0.8;
    }
  }

  /** Uh-oh. Only worth a thought now and then. */
  #spotted(who) {
    this.#say(who, 'boing', { volume: 0.5, pitch: who.grownUp ? 1 : 1.5 });
    const { hud } = this.game;
    if (this.warned > 0 || hud.speech.left > 0) return;
    this.warned = 8;
    hud.think([who.name, 'arrow', 'pug'], 2.2);
  }

  update(dt) {
    const { pug, scripted } = this.game, at = pug.position;
    this.calm = Math.max(0, this.calm - dt);
    this.warned = Math.max(0, (this.warned ?? 0) - dt);
    const fair = !scripted && this.calm === 0 && !this.place.lifted;
    this.all.forEach((who, i) => {
      who.since += dt;
      if (who.joyful > 0 && (who.joyful -= dt) <= 0 && who.state === 'busy') who.want.joy = 0;
      const near = Math.hypot(at.x - who.position.x, at.z - who.position.z);
      if (who.state === 'busy') {
        // Being petted, or a pug on its way over for one: stay put and look at it
        const still = who.petting || this.game.heading === who.name;
        who.want.pet = who.petting ? 1 : 0;
        if (still) {
          who.want.walk = 0;
          if (this.mood) who.want[this.mood] = 0;
          who.turn(at.x - who.position.x, at.z - who.position.z, dt);
        } else if (this.facing) this.#stand(who, i, dt);
        else this.#play(who, dt);
        if (fair && near < this.sees && this.#inReach(at) && this.#mad) {
          this.#become(who, 'gasp');
          this.#spotted(who);
        } else if (this.friendly) this.#wave(who, near);
      } else if (who.state === 'gasp') {
        who.turn(at.x - who.position.x, at.z - who.position.z, dt);
        if (who.since > this.gasp) this.#become(who, this.#mad ? 'chase' : 'busy');
      } else if (who.state === 'chase') {
        if (!fair || who.since > this.puffed || (!this.#inReach(at) && who.since > 1)) {
          this.#become(who, scripted ? 'busy' : 'puffed');
          who.wait = 1;
        } else if (near < TOUCH) this.#got(who);
        else {
          if ((who.look -= dt) <= 0) {
            who.look = 0.3;
            who.path = this.place.paths.find(who.position, at) ?? [];
          }
          this.#go(who, this.run * Math.min(1, 0.5 + who.since), dt); // takes a moment to get going
          const beat = Math.floor(who.step / Math.PI);
          if (beat !== who.beat && who.want.walk) this.#say(who, 'step', { volume: 0.5, pitch: who.grownUp ? 0.55 : 0.7 });
          who.beat = beat;
        }
      } else if (who.since > this.rest) {
        this.#become(who, 'busy');
        who.wait = 0.3;
      }
    });
    // Elbows out
    for (const a of this.all) {
      for (const b of this.all) {
        const dx = a.position.x - b.position.x, dz = a.position.z - b.position.z, gap = Math.hypot(dx, dz);
        if (a === b || gap > (a.grownUp ? 0.8 : 0.6) || gap < 0.001) continue;
        const x = a.position.x + (dx / gap) * dt * 1.2, z = a.position.z + (dz / gap) * dt * 1.2;
        if (this.place.paths.free(x, z)) a.position.set(x, 0, z);
      }
      a.update(dt);
    }
  }

  get #mad() {
    return this.angry ? this.angry() : !this.friendly;
  }

  /** Here, puggy! Arms up when it first comes near. */
  #wave(who, near) {
    if (near > this.sees + 2) who.waved = false;
    if (who.waved || who.petting || near > this.sees + 0.6) return;
    who.waved = true;
    who.cheer(1.1);
    this.#say(who, 'boing', { volume: 0.4, pitch: who.grownUp ? 1.1 : 1.6 });
  }

  #got(who) {
    for (const w of this.all) this.#become(w, 'cheer');
    this.caught(who);
  }
}

/**
 * People about the place who'd love to pet the pug, each in a spot of their own.
 * They look round and wave as it comes near, and `pet(who)` bends them over it.
 *
 *   list   [{ name, at: [x, z], face: [x, z] }]
 */
export class Fans extends THREE.Group {
  constructor(kit, place, game, list) {
    super();
    Object.assign(this, { place, game });
    this.all = list.map(({ name, at, face }, i) => {
      const who = new Person(kit, PEOPLE[name]);
      Object.assign(who, { name, home: at, face, time: i * 2.3, wait: 2 + i * 1.7, waved: false, petting: false });
      who.position.set(at[0], 0, at[1]);
      who.rotation.y = Math.atan2(-(face[1] - at[1]), face[0] - at[0]);
      this.add(who);
      return who;
    });
  }

  byName(name) {
    return this.all.find((w) => w.name === name);
  }

  /** As if the pug had never been. */
  reset() {
    for (const who of this.all) {
      who.waved = who.petting = who.treated = false;
      who.want.pet = who.want.joy = who.joyful = 0;
    }
  }

  update(dt) {
    const { pug } = this.game, at = pug.position;
    for (const who of this.all) {
      const { position: p } = who, near = Math.hypot(at.x - p.x, at.z - p.z);
      who.want.pet = who.petting ? 1 : 0;
      if (who.petting || near < 3.6) who.turn(at.x - p.x, at.z - p.z, dt);
      else who.turn(who.face[0] - p.x, who.face[1] - p.z, dt);
      // Here, puggy! Arms up when it first comes near, and a little hop now and then anyway
      if (!who.petting && near < 3.6 && !who.waved) {
        who.waved = true;
        who.joyful = 1.1;
        this.game.sound.play('boing', { pitch: 1.6, volume: 0.4 * this.place.loudness(p.x, p.z) });
      }
      if (near > 5) who.waved = false;
      if ((who.wait -= dt) <= 0) {
        who.wait = 4 + Math.random() * 4;
        if (!who.petting) who.joyful = 0.6;
      }
      who.joyful = Math.max(0, (who.joyful ?? 0) - dt);
      who.want.joy = who.joyful > 0 && !who.petting ? 1 : 0;
      who.update(dt);
    }
  }
}

/**
 * Tapped somebody friendly: they'd love to see a trick. Do one near them and they
 * make a fuss of the pug (see petMe).
 */
export function meet(game, who, everyone) {
  if (who.petting) return;
  who.cheer(0.8);
  game.askForTrick(who, () => petMe(game, who, everyone));
}

/**
 * Pugs love attention: down it goes in front of `who`, for a good long pat, and a
 * biscuit (one each, each visit). A cheer the first time `everyone` here has had a go.
 */
export async function petMe(game, who, everyone) {
  const { pug, sound, fx, hud, story, popTreat, celebrate, faceYou } = game;
  // Face to you, side on to them, so both are seen
  const side = Math.sign((who.position.x - pug.position.x) || 1);
  await faceYou(side * 0.9);
  who.petting = true;
  sound.play('love');
  hud.think([who.name, 'heart', 'pug'], 2.4);
  pug.excite(0.6);
  const { x, z } = pug.position;
  const hearts = setInterval(() => fx.hearts.emit(5, new THREE.Vector3(x, 0.9, z), new THREE.Vector3(0, 1.1, 0), { wild: 0.9, life: 1.1 }), 400);
  await pug.perform('down');
  clearInterval(hearts);
  who.petting = false;
  if (!who.treated) {
    who.treated = true;
    who.cheer(1.2); // good dog!
    popTreat(who.localToWorld(new THREE.Vector3(0.35, who.grownUp ? 1.4 : 1.1, 0)));
  }
  const key = (w) => `petted_${story.place}_${w.name}`;
  if (story.did.has(key(who))) return;
  story.did.add(key(who));
  if (everyone.every((w) => story.did.has(key(w)))) {
    for (const w of everyone) w.cheer(2);
    sound.play('hooray', { volume: 0.6 });
    await celebrate();
  }
}

/** Got you! A quick cuddle, then the pug is back where this place starts. What it has done stays done. */
export async function sendBack(who, game, wait, { place, from }) {
  const { pug, walker, hud, sound, fx, setScripted, enter } = game;
  setScripted(true);
  walker.stop();
  hud.hush();
  pug.excite(0.3);
  sound.play('boing');
  sound.play('love');
  hud.think([who.name, 'heart', 'pug'], 2);
  const { x, z } = pug.position;
  fx.hearts.emit(18, new THREE.Vector3(x, 1, z), new THREE.Vector3(0, 1.3, 0), { wild: 1.1, life: 1.3 });
  await wait(1.3, () => who.turn(x - who.position.x, z - who.position.z, 0.016));
  await enter(place, from);
}
