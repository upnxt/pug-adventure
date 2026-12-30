import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { coat, paint, soil } from './coat.js';
import { Tickle } from './tickle.js';
import {
  ACTIONS, LEGS, SNEEZE_AT, SNORE_SECONDS, carry, dreamRun, emptyPose, idle, sleep, surf, surfStanding, swim, paddleSpeed, trot, wagSpeed, zoom, gaitFor, clamp01, smooth,
} from './motions.js';

const HEAD_AT = new THREE.Vector3(0.375, 0.79, 0); // top of the neck, where head.glb's origin goes
const NOSE_AT = new THREE.Vector3(0.376, 0.068, 0);
const SPINE = 0.5, FLAT = 0.31; // height of its middle, standing and lying on its back
const SIDE_DROP = 0.27; // how much lower its middle is lying on its side than mid-roll
const ROLLED = { belly: 0, side: 0.5, back: 1 }; // how far over, for each way of sleeping
/** Mostly on its back, legs in the air; sometimes on its side, dreaming; now and then curled on its belly. */
export const pickSleep = (not = null) => {
  const ways = [['back', 0.55], ['side', 0.3], ['belly', 0.15]].filter(([w]) => w !== not);
  let r = Math.random() * ways.reduce((sum, [, odds]) => sum + odds, 0);
  return ways.find(([, odds]) => (r -= odds) < 0)?.[0] ?? ways[0][0];
};
const turnAfter = () => 24 + Math.random() * 14; // seconds
const CROUCH = 0.022; // straight legs can't step, so the pug always stands slightly bent
const SPRAY_AT = SNEEZE_AT + 0.035; // once the head is on its way down

/** Bouncy follow-through for ears and the tag. */
class Spring {
  constructor(stiffness, damping) {
    Object.assign(this, { stiffness, damping, x: 0, v: 0 });
  }
  step(dt, push) {
    this.v += (-this.stiffness * this.x - this.damping * this.v + push) * dt;
    this.x = THREE.MathUtils.clamp(this.x + this.v * dt, -0.9, 0.9);
    return this.x;
  }
}

export async function loadPug(base = './models/') {
  const loader = new GLTFLoader();
  const [body, head, extras] = await Promise.all(
    ['body', 'head', 'extras'].map((n) => loader.loadAsync(`${base}${n}.glb`)),
  );
  return new Pug(body.scene, head.scene, extras.scene);
}

export class Pug extends THREE.Group {
  constructor(body, head, extras) {
    super();
    this.rotation.order = 'YZX'; // turn first, then tip up or down a slope
    this.tickle = new Tickle();
    this.time = 0;
    this.phase = 0;
    this.wagged = 0;
    this.speed = 0;
    this.wantSpeed = 0;
    this.action = null; // what it's doing now: { name, t, strength, onProgress, done }
    this.queue = [];
    this.held = null; // what's in its mouth
    this.asleep = null; // or 'belly' or 'back'
    this.drowse = 0; // how far down it has lain, 0 to 1
    this.flop = 0; // how far over onto its back, 0 to 1
    this.wearing = null; // 'mud', or one of LOOKS
    this.costume = [];
    this.slept = 0;
    this.dreamShift = 0;
    this.surfing = 0; // 1 when riding on something
    this.upright = 0; // standing up to do it: 1 heading left, -1 heading right
    this.surfPose = 0;
    this.swimming = 0; // out of its depth, 0 to 1
    this.wind = 0;
    this.zoomies = false;
    this.peeking = false; // tucked inside something, only the head out
    this.eyesAhead = false; // look exactly where it's going on a skateboard
    this.peekLook = 0; // and which way it's looking, to the side
    this.sneezesLeft = 0;
    this.nextBlink = 2;
    this.earL = new Spring(190, 11);
    this.earR = new Spring(170, 10);
    this.tagSwing = new Spring(120, 5);
    this.onSneeze = () => {};
    this.onCue = () => {}; // (sound, how loud 0 to 1) as it moves
    this.lastHead = null;
    this.lastHeadV = new THREE.Vector3();

    this.rig = new THREE.Group(); // everything, so it can roll right over
    this.add(this.rig);
    this.#buildSkeleton(body);
    this.#attachHead(head);
    this.#attachExtras(extras);
    this.#attachBubble();
    this.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false; // keeps the face soft, with no ear shadows across it
      o.frustumCulled = false;
    });
  }

  // The exported bones sit in a flat list with tilted axes. Each one gets an
  // upright joint above it, so every rotation in here is plain pitch, yaw or roll.
  #buildSkeleton(body) {
    body.updateMatrixWorld(true);
    const bones = [];
    body.traverse((o) => o.isBone && bones.push(o));
    this.joints = {};
    this.bones = {};
    const at = {};
    for (const bone of bones) {
      at[bone.name] = bone.getWorldPosition(new THREE.Vector3());
      this.bones[bone.name] = bone;
    }
    const turn = new THREE.Quaternion();
    for (const bone of bones) {
      bone.getWorldQuaternion(turn);
      const parent = bone.userData.bonedry_parent;
      const joint = new THREE.Group();
      joint.position.copy(at[bone.name]);
      if (parent) joint.position.sub(at[parent]);
      (parent ? this.joints[parent] : this.rig).add(joint);
      this.joints[bone.name] = joint;
      joint.userData.turn = turn.clone();
    }
    for (const bone of bones) {
      const joint = this.joints[bone.name];
      joint.add(bone);
      bone.position.set(0, 0, 0);
      bone.quaternion.copy(joint.userData.turn);
    }
    this.hips = this.joints.pelvis.position.clone();
    this.restAt = at;

    const skins = [];
    body.traverse((o) => o.isSkinnedMesh && skins.push(o));
    for (const skin of skins) {
      paint(skin, coat.body);
      this.rig.add(skin);
    }

    this.legs = {};
    for (const leg of LEGS) {
      const hip = at[`thigh_${leg}`], knee = at[`shin_${leg}`], ankle = at[`paw_${leg}`];
      this.legs[leg] = {
        ankle,
        upper: hip.distanceTo(knee),
        lower: knee.distanceTo(ankle),
        upperRest: knee.clone().sub(hip).normalize(),
        lowerRest: ankle.clone().sub(knee).normalize(),
        bend: leg[0] === 'F' ? -1 : 1, // elbows point back, knees point forward
      };
    }
  }

  #attachHead(head) {
    this.head = new THREE.Group();
    this.head.position.copy(HEAD_AT).sub(this.restAt.neck);
    this.head.scale.setScalar(1.1); // a big head is a cute head
    this.joints.neck.add(this.head);
    this.parts = {};
    for (const part of [...collect(head)]) {
      this.parts[part.name] = part;
      if (coat[part.name]) paint(part, coat[part.name]);
      this.head.add(part);
    }
  }

  #attachBubble() {
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#cfeefa', transparent: true, opacity: 0.55, roughness: 0.1 }),
    );
    this.bubble.visible = false;
    this.head.add(this.bubble);
  }

  #attachExtras(extras) {
    const owner = { tail: 'pelvis', collar: 'neck', tag: 'neck' };
    for (const part of [...collect(extras)]) {
      const bone = owner[part.name];
      if (coat[part.name]) paint(part, coat[part.name]);
      part.position.sub(this.restAt[bone]);
      this.joints[bone].add(part);
      this.parts[part.name] = part;
    }
  }

  get busy() {
    return this.action !== null || this.drowse > 0.2;
  }

  /**
   * Lie down and snore, until wake(). how: 'belly', 'side' (and dream of running) or 'back'.
   * Left alone, it turns over into another of them every half a minute or so.
   * mayRoll says whether it's free to roll over just now (not with a squirrel on its back).
   */
  sleep(how = pickSleep(), { mayRoll = () => true } = {}) {
    if (this.busy || this.asleep) return;
    this.asleep = mayRoll() ? how : 'belly';
    this.slept = 0;
    this.dreamShift = Math.random() * 30; // its own snores and dreams, out of step with anyone napping beside it
    this.mayRoll = mayRoll;
    this.turnAt = turnAfter();
  }

  wake() {
    if (!this.asleep) return;
    this.asleep = null;
    this.onCue('snort', 1);
  }

  /**
   * Do something from ACTIONS once free. Resolves when it's finished.
   * onProgress gets 0 to 1 while it happens.
   */
  perform(name, { strength = 0, onProgress = null } = {}) {
    return new Promise((done) => this.queue.push({ name, t: 0, strength, onProgress, done }));
  }

  /**
   * Turn on the spot to face this way (an angle, as rotation.y), whatever it's doing,
   * with little steps. Resolves once it's round.
   */
  faceTo(angle) {
    this.turnDone?.();
    this.turnTo = angle;
    return new Promise((done) => { this.turnDone = done; });
  }

  #turn(dt) {
    if (this.turnTo == null) return;
    const off = THREE.MathUtils.euclideanModulo(this.turnTo - this.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    this.rotation.y += off * (1 - Math.exp(-8 * dt));
    if (Math.abs(off) > 0.15) this.speed = Math.max(this.speed, 0.3); // shuffling round
    if (Math.abs(off) < 0.03) {
      this.turnTo = null;
      this.turnDone?.();
      this.turnDone = null;
    }
  }

  /** Held part way through something from ACTIONS, for a picture of it. pose(null) lets go. */
  pose(name, t = 0) {
    this.action = name ? { name, t } : null;
    this.update(0);
  }

  /** Sniff at something. Strong smells (towards 1) end in a sneeze. */
  sniff(strength = 0.3) {
    return this.perform('sniff', { strength });
  }

  /** Put something on its head: a helmet, sunglasses. Made to fit the head's origin. */
  putOn(object) {
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    this.head.add(object);
    (this.gear ??= []).push(object);
  }

  takeOff() {
    for (const object of this.gear ?? []) object.removeFromParent();
    this.gear = [];
  }

  /** Get covered in something: 'honey', 'wool', 'mud', 'muddywool', or null to be a plain pug again. */
  wear(what) {
    for (const bit of this.costume) bit.removeFromParent();
    this.costume = [];
    this.wearing = what;
    // Mud isn't worn, it's soaked in
    this.rig.traverse((o) => { if (o.isMesh && o.geometry.attributes.color && !/^ear/.test(o.name)) soil(o, what === 'mud'); });
    const look = LOOKS[what];
    if (!look) return;
    const material = new THREE.MeshStandardMaterial({ color: look.color, roughness: look.roughness, flatShading: true });
    const shape = new THREE.IcosahedronGeometry(1, 1);
    const add = (parent, x, y, z, size) => {
      const bit = new THREE.Mesh(shape, material);
      bit.position.set(x, y, z);
      bit.scale.set(size, size * look.flat, size);
      bit.castShadow = true;
      parent.add(bit);
      this.costume.push(bit);
    };
    look.bits.forEach(([x, y, z, size]) => {
      const bone = x < -0.14 ? 'pelvis' : x < 0.1 ? 'spine' : 'chest';
      const at = this.restAt[bone];
      add(this.joints[bone], x - at.x, y - at.y, z - at.z, size);
    });
    for (const [x, y, z, size] of look.hat) add(this.head, x, y, z, size);
  }

  /** Take something in its mouth. */
  hold(object) {
    this.held = object;
    this.head.add(object);
    object.position.set(0.375, -0.075, 0);
    object.rotation.set(0, Math.PI / 2, 0);
  }

  /** Let go of it, leaving it where it was in `parent`. */
  letGo(parent) {
    const object = this.held;
    this.held = null;
    parent.attach(object);
    return object;
  }

  sneeze(times = 1) {
    this.sneezesLeft = Math.min(2, Math.max(this.sneezesLeft, times));
  }

  excite(amount = 0.4) {
    this.tickle.excite(amount);
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.#think(dt);
    this.#turn(dt);

    const target = this.busy ? 0 : this.wantSpeed;
    this.speed = THREE.MathUtils.damp(this.speed, target, 9, dt);
    if (this.speed < 0.02 && target === 0) this.speed = 0;
    const stride = Math.floor(this.phase * 2);
    this.phase += gaitFor(this.speed).cadence * dt;
    if (Math.floor(this.phase * 2) !== stride) {
      if (this.swimming > 0.5) this.onCue('paddle', 0.5);
      else this.onCue('step', Math.min(1, 0.4 + this.speed * 0.3));
    }
    // One breath for each bob of the tongue
    const breath = (t) => Math.floor((t * 17) / (2 * Math.PI) + 0.25);
    if (!this.action && this.tickle.excitement > 0.45 && breath(this.time) !== breath(this.time - dt)) this.onCue('pant', 1);

    const pose = emptyPose();
    const wet = this.swimming, moving = smooth(0, 0.35, this.speed) * (1 - wet);
    const calm = (this.action ? 0.15 : 1) * (1 - this.drowse);
    this.wagged += wagSpeed(this.tickle.excitement) * dt;
    idle(pose, this.time, (1 - moving) * calm, this.tickle.excitement, this.wagged);
    if (moving > 0) trot(pose, this.phase, this.speed, moving);
    this.paddled = (this.paddled ?? 0) + paddleSpeed(this.speed) * dt;
    if (wet > 0) swim(pose, this.time, wet * (this.action ? 0.6 : 1), this.paddled);
    if (this.zoomies && moving > 0) zoom(pose, this.time, moving);
    this.#snooze(pose, dt);
    if (this.held) carry(pose, 1);
    this.surfPose = THREE.MathUtils.damp(this.surfPose, this.surfing, 10, dt);
    if (this.surfPose > 0.01) {
      if (this.upright) surfStanding(pose, this.time, this.surfPose, this.wind, this.upright);
      else surf(pose, this.time, this.surfPose, this.wind);
    }
    if (this.action) ACTIONS[this.action.name].pose(pose, this.action.t);
    this.#blink(pose, dt);
    this.#apply(pose, dt);
  }

  #think(dt) {
    this.sneezesLeft = Math.min(2, this.sneezesLeft + this.tickle.update(dt, this.busy || this.sneezesLeft > 0));
    const a = this.action;
    if (!a && this.drowse > 0.2) return; // not until it's on its feet
    if (!a) {
      if (this.sneezesLeft > 0) {
        this.sneezesLeft -= 1;
        this.action = { name: 'sneeze', t: 0 };
      } else if (this.queue.length) {
        this.action = this.queue.shift();
      }
      return;
    }
    const { seconds, turns = 0, back = 0, cues } = ACTIONS[a.name];
    const before = a.t;
    a.t = Math.min(seconds, a.t + dt);
    for (const [at, sound] of cues) if (before < at && a.t >= at) this.onCue(sound, 1);
    if (turns) this.rotation.y += turns * 2 * Math.PI * (smooth(0, seconds, a.t) - smooth(0, seconds, before));
    if (back) {
      const step = back * (smooth(0, 0.35, a.t) - smooth(0, 0.35, before));
      this.position.x -= Math.cos(this.rotation.y) * step;
      this.position.z += Math.sin(this.rotation.y) * step;
    }
    if (a.name === 'sneeze' && before < SPRAY_AT && a.t >= SPRAY_AT) this.onSneeze(this);
    a.onProgress?.(a.t / seconds);
    if (a.t >= seconds) {
      this.action = null;
      this.tickle.smell(a.strength ?? 0);
      a.done?.();
    }
  }

  #snooze(pose, dt) {
    const down = this.asleep ? 1 : 0;
    // Lies down on its belly first, then rolls over, slowly, to wherever it's comfiest
    const lying = this.slept > 2.2 ? ROLLED[this.asleep] ?? 0 : 0;
    this.drowse = THREE.MathUtils.damp(this.drowse, down, down ? 2.6 : 8, dt);
    this.flop = THREE.MathUtils.damp(this.flop, lying, down ? 1.6 : 9, dt);
    if (this.drowse < 0.003 && !down) this.drowse = this.flop = 0;
    if (this.asleep) {
      const beat = (t) => Math.floor(t / SNORE_SECONDS), before = this.slept + this.dreamShift;
      this.slept += dt;
      const now = this.slept + this.dreamShift;
      // Every so often, a sleepy grunt and a turn into another position
      if (this.slept > this.turnAt) {
        this.turnAt = this.slept + turnAfter();
        const next = this.mayRoll?.() === false ? 'belly' : pickSleep(this.asleep);
        if (next !== this.asleep) {
          this.asleep = next;
          this.onCue('snort', 0.45);
        }
      }
      // A little whimper as the dream gets going
      if (this.asleep === 'side' && this.flop > 0.4 && dreamRun(before) < 0.5 && dreamRun(now) >= 0.5) this.onCue('whine', 0.25);
      if (this.slept > 1.5) {
        if (beat(now) !== beat(before)) this.onCue('snoreIn', 1);
        if (beat(now + SNORE_SECONDS / 2) !== beat(before + SNORE_SECONDS / 2)) this.onCue('snoreOut', 1);
      }
    }
    if (this.drowse > 0) sleep(pose, this.slept + (this.dreamShift ?? 0), this.drowse, this.flop);

    // Rolls about its own middle, and comes to rest on the ground
    const over = Math.max(this.flop, this.action ? ACTIONS[this.action.name].over?.(this.action.t) ?? 0 : 0);
    const roll = Math.PI * over;
    this.rig.rotation.x = roll;
    // Halfway over it lies on its side, far lower than its back is high
    this.rig.position.set(0, THREE.MathUtils.lerp(SPINE, FLAT, over) + 0.16 * Math.sin(roll) - SPINE * Math.cos(roll) - SIDE_DROP * Math.sin(roll) ** 2, SPINE * -Math.sin(roll));

    // A bubble at the nose, bigger with every breath out
    const u = (this.slept % SNORE_SECONDS) / SNORE_SECONDS;
    const size = this.asleep && this.slept > 4 ? smooth(0.45, 0.85, u) * (1 - smooth(0.93, 1, u)) : 0;
    this.bubble.visible = size > 0.02;
    this.bubble.scale.setScalar(Math.max(0.001, 0.085 * size));
    this.bubble.position.set(0.4 + 0.075 * size, 0.055, 0.03);
  }

  #blink(pose) {
    const since = this.time - this.nextBlink;
    if (since > 0) pose.squint += Math.sin(Math.PI * clamp01(since / 0.16));
    if (since > 0.16) this.nextBlink = this.time + (Math.random() < 0.2 ? 0.1 : 1.6 + Math.random() * 3.5);
  }

  #apply(p, dt) {
    if (this.eyesAhead && !this.action) { // no gazing about while someone's looking through them
      p.headYaw *= 0.15;
      p.neckYaw *= 0.15;
      p.headRoll *= 0.3;
    }
    if (this.peeking) { // paws in
      for (const leg of ['FL', 'FR']) p.feet[leg] = [-0.14, 0.27, 0];
      for (const leg of ['BL', 'BR']) p.feet[leg] = [0.12, 0.24, 0];
    }
    const j = this.joints;
    j.pelvis.position.set(this.hips.x + p.bodyX, this.hips.y - CROUCH + p.bodyY, 0);
    j.pelvis.rotation.set(p.bodyRoll, p.bodyYaw, p.bodyPitch);
    j.spine.rotation.set(-p.bodyRoll * 0.4, p.spineYaw, 0);
    j.chest.rotation.set(-p.bodyRoll * 0.4, p.chestYaw, p.chestPitch);
    j.neck.rotation.set(0, p.neckYaw, p.neckPitch, 'YZX');
    this.head.rotation.set(p.headRoll, p.headYaw, p.headPitch, 'YZX');

    // Breathing only swells the skin, so the legs and head stay put. Squashing the
    // body moves its joints closer together too.
    const length = 1 - 0.36 * p.short, plump = 1 + 0.05 * p.short;
    const swell = (1 + p.breath * 0.013) * plump;
    this.bones.chest.scale.set(swell, swell, length);
    this.bones.spine.scale.set(swell, swell, length);
    this.bones.pelvis.scale.set(plump, plump, length);
    for (const name of ['chest', 'neck', 'thigh_FL', 'thigh_FR', 'thigh_BL', 'thigh_BR']) {
      const joint = j[name];
      joint.position.x = (joint.userData.x ??= joint.position.x) * length;
    }
    const { tail } = this.parts;
    tail.position.x = (tail.userData.x ??= tail.position.x) * length;

    const { parts } = this;
    const open = 1 - 0.93 * clamp01(p.squint);
    for (const side of ['L', 'R']) {
      for (const n of ['eye', 'iris', 'pupil', 'glint']) parts[`${n}_${side}`].scale.y = open;
      // Fully shut, only the dark rim shows
      for (const n of ['iris', 'pupil', 'glint']) parts[`${n}_${side}`].visible = open > 0.3;
    }
    parts.jaw.rotation.z = parts.chin.rotation.z = parts.teeth.rotation.z = -clamp01(p.jaw) * 0.75;
    parts.tongue.rotation.z = -clamp01(p.jaw) * 0.62;
    parts.tongue.position.x = this.tongueX ??= parts.tongue.position.x;
    parts.tongue.position.x += 0.11 * clamp01(p.tongue);
    const flare = 1 + 0.12 * p.nose;
    parts.nose.scale.setScalar(flare);
    parts.nose.position.copy(NOSE_AT).multiplyScalar(1 - flare); // swell in place
    parts.nostrils.scale.copy(parts.nose.scale);
    parts.nostrils.position.copy(parts.nose.position);

    this.updateMatrixWorld(true);
    if (this.upright && this.surfPose > 0.01) this.#levelHead();
    if (this.peeking) this.#peekHead();
    this.#solveLegs(p);
    this.#followThrough(p, dt);
  }

  /** However the body is stowed, face straight out the way it's turned. */
  #peekHead() {
    const neck = this.joints.neck.getWorldQuaternion(new THREE.Quaternion());
    const out = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12 * Math.sin(this.time * 2.2), this.rotation.y + this.peekLook, -0.05, 'YZX'));
    this.head.quaternion.copy(neck.invert().multiply(out));
    this.head.updateMatrixWorld(true);
  }

  /** Standing up, whatever the spine does: head straight, eyes where it's going. */
  #levelHead() {
    const toRig = this.rig.getWorldQuaternion(new THREE.Quaternion()).invert();
    const neck = this.joints.neck.getWorldQuaternion(new THREE.Quaternion()).premultiply(toRig);
    const ahead = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03 * Math.sin(this.time * 3.3), this.upright * (this.eyesAhead ? Math.PI / 2 : this.upright > 0 ? 1 : 0.55), 0.08, 'YZX'));
    this.head.quaternion.slerp(neck.invert().multiply(ahead), this.surfPose);
    this.head.updateMatrixWorld(true);
  }

  #solveLegs(p) {
    const toLocal = this.rig.matrixWorld.clone().invert();
    const own = this.rig.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const leg of LEGS) {
      const L = this.legs[leg];
      const thigh = this.joints[`thigh_${leg}`], shin = this.joints[`shin_${leg}`], paw = this.joints[`paw_${leg}`];
      const hip = thigh.getWorldPosition(new THREE.Vector3()).applyMatrix4(toLocal);
      const [fx, fy, fz] = p.feet[leg];
      const foot = L.ankle.clone().add(new THREE.Vector3(fx, fy, fz));

      const reach = foot.clone().sub(hip);
      const dist = THREE.MathUtils.clamp(reach.length(), 0.12, L.upper + L.lower - 0.001);
      reach.normalize();
      const cosHip = (L.upper ** 2 + dist ** 2 - L.lower ** 2) / (2 * L.upper * dist);
      const along = L.upper * THREE.MathUtils.clamp(cosHip, -1, 1);
      const side = Math.sqrt(Math.max(0, L.upper ** 2 - along ** 2));
      const pole = new THREE.Vector3(L.bend, 0, 0);
      pole.addScaledVector(reach, -pole.dot(reach)).normalize();
      const upperDir = reach.clone().multiplyScalar(along).addScaledVector(pole, side);
      const lowerDir = reach.clone().multiplyScalar(dist).sub(upperDir).normalize();
      upperDir.normalize();

      const parentQ = thigh.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(own);
      const upperQ = new THREE.Quaternion().setFromUnitVectors(L.upperRest, upperDir);
      const lowerQ = new THREE.Quaternion().setFromUnitVectors(L.lowerRest, lowerDir);
      thigh.quaternion.copy(parentQ.invert().multiply(upperQ));
      shin.quaternion.copy(upperQ.clone().invert().multiply(lowerQ));
      // Paws stay level on the ground and droop a little in the air
      const pawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -clamp01(fy / 0.1) * 0.45);
      paw.quaternion.copy(lowerQ.invert().multiply(pawQ));
    }
  }

  // Ears, tail and tag react to how the head and body actually moved
  #followThrough(p, dt) {
    const at = this.head.getWorldPosition(new THREE.Vector3());
    const v = this.lastHead && dt > 0 ? at.clone().sub(this.lastHead).divideScalar(dt) : new THREE.Vector3();
    const push = THREE.MathUtils.clamp(dt > 0 ? (v.y - this.lastHeadV.y) / dt : 0, -40, 40);
    this.lastHead = at;
    this.lastHeadV = v;

    const l = this.earL.step(dt, -push * 2.2), r = this.earR.step(dt, -push * 2.2);
    const { ear_L, ear_R, tail, tag } = this.parts;
    // Ears lie against the skull, so they can lift but not sink in
    ear_L.rotation.set(Math.max(-0.05, p.earsOut + l), 0, -0.5 * p.earsBack);
    ear_R.rotation.set(-Math.max(-0.05, p.earsOut + r), 0, -0.5 * p.earsBack);
    tail.rotation.set(p.tailWag * 0.8, p.tailWag * 0.45, -p.tailLift * 0.6);
    tag.rotation.z = Math.max(-0.05, this.tagSwing.step(dt, push * 1.6)) - p.neckPitch * 0.8;
  }
}

// Costumes, as blobs placed on the standing pug: [forward, up, sideways, size]
const around = (step, spread, out, size) => {
  const bits = [];
  for (let i = 0; i * step <= 0.82; i++) {
    const x = -0.44 + i * step;
    for (let a = -spread; a <= spread + 0.01; a += spread / 3) {
      const turn = a + (i % 2 ? spread / 6 : 0), wobble = 0.5 + 0.5 * Math.sin(i * 5.1 + a * 7.7);
      const round = out - 0.05 * Math.max(0, Math.abs(x) - 0.34) * 10 * 0.4;
      bits.push([x, 0.49 + round * Math.cos(turn), round * Math.sin(turn), size * (0.85 + 0.35 * wobble)]);
    }
  }
  return bits;
};
const LOOKS = {
  honey: {
    color: '#f9ac2c', roughness: 0.15, flat: 0.45,
    bits: around(0.2, 1.5, 0.235, 0.062),
    hat: [[0.08, 0.335, 0.05, 0.06], [-0.02, 0.33, -0.08, 0.045], [0.2, 0.29, -0.02, 0.04]],
  },
  wool: {
    color: '#fffaf0', roughness: 1, flat: 1,
    bits: around(0.135, 2.05, 0.245, 0.125),
    hat: [[0.08, 0.36, 0, 0.12], [0, 0.34, 0.11, 0.1], [0, 0.34, -0.11, 0.1], [0.17, 0.33, 0.07, 0.085], [0.17, 0.33, -0.07, 0.085], [-0.09, 0.28, 0.06, 0.1], [-0.09, 0.28, -0.08, 0.1]],
  },
};

LOOKS.muddywool = { ...LOOKS.wool, color: '#b08860' };

/** The named parts of a sculta model, whatever wrapper they came in. */
function collect(root) {
  const found = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => o.isMesh && found.push(o));
  return found;
}
