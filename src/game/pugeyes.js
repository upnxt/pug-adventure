import * as THREE from 'three';
import { ACTIONS } from '../pug/motions.js';
import { wrap } from './skating.js';

const { clamp, damp } = THREE.MathUtils;
const EYES = new THREE.Vector3(0.1, 0.25, 0); // from the head's origin
const SNOUT = /^(muzzle|nose|nostrils|jaw|chin|teeth|tongue)/; // all it can see of its own face
const TALL = 68, WIDE = 62; // degrees we want to see, at least, up and across
const LOOK = { up: 0.75, down: -0.8 };
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // unseen, but still has a shadow

/**
 * Seeing through the pug's eyes. The head bobs, shakes and spins about, so this
 * only follows it loosely: level, and never round and round.
 */
export class PugEyes {
  on = false;
  yaw = 0;
  pitch = 0;
  glance = { yaw: 0, pitch: 0 }; // where the player has dragged the view to, from straight ahead
  #ghosts = new Map();

  constructor(pug) {
    this.pug = pug;
    this.camera = new THREE.PerspectiveCamera(TALL, 1, 0.05, 130);
    this.camera.rotation.order = 'YXZ';
  }

  set(on) {
    this.on = on;
    this.pug.eyesAhead = on;
    this.snap();
    if (!on) this.#ghost(() => false);
  }

  /** Straight to wherever the pug is, no gliding. */
  snap() {
    this.glance.yaw = this.glance.pitch = 0;
    this.fresh = true;
  }

  fit() {
    const aspect = innerWidth / innerHeight, rad = Math.PI / 180;
    this.camera.aspect = aspect;
    EYES.x = aspect < 1 ? 0.19 : 0.1; // a tall screen sees further down, and that's all snout
    this.camera.fov = clamp((2 * Math.atan(Math.tan((WIDE * rad) / 2) / aspect)) / rad, TALL, 96);
    this.camera.updateProjectionMatrix();
  }

  /** Dragged across the screen, as fractions of its height. The world follows the finger. */
  drag(dx, dy) {
    this.glance.yaw += dx * 2.4;
    this.glance.pitch = clamp(this.glance.pitch + dy * 1.6, LOOK.down, LOOK.up);
  }

  get forward() {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** A spot floating in front of its face, for its thoughts. */
  get thoughts() {
    return this.camera.localToWorld(new THREE.Vector3(0, 0.45, -2));
  }

  /** Hide the parts of the pug that would be in the way. */
  #ghost(hide) {
    this.pug.traverse((o) => {
      if (!o.isMesh || o.material.visible === false) return;
      const own = this.#ghosts.get(o);
      if (hide(o) && !own) {
        this.#ghosts.set(o, o.material);
        o.material = GHOST;
      } else if (own && !hide(o)) {
        o.material = own;
        this.#ghosts.delete(o);
      }
    });
  }

  /**
   * heading: which way it's going, if that isn't the way it's facing
   * watch: something it can't take its eyes off
   * high: something above it that it's looking up at
   * free: whether it can turn round to follow the player's finger
   */
  update(dt, { heading = null, watch = null, high = null, free = false }) {
    const { pug, camera, glance } = this;
    const { head } = pug;
    const action = pug.action && ACTIONS[pug.action.name];
    const spinning = Boolean(action?.turns || action?.over) || pug.drowse > 0.2;

    if (free && Math.abs(glance.yaw) > 0.002) {
      const turn = glance.yaw * (1 - Math.exp(-14 * dt));
      pug.rotation.y += turn;
      this.yaw += turn;
      glance.yaw -= turn;
      if (Math.abs(glance.yaw) > 0.1) pug.wantSpeed = 0.3; // little steps while turning
    } else if (!free) glance.yaw = damp(glance.yaw, 0, 1.4, dt);
    if (!free) glance.pitch = damp(glance.pitch, 0, 1.4, dt);

    const ahead = heading ?? pug.rotation.y;
    const nose = new THREE.Vector3(1, 0, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
    let yaw = spinning ? this.yaw : ahead, pitch = spinning ? 0 : Math.asin(clamp(nose.y, -1, 1)) * 0.6 - 0.04;
    const at = pug.position.clone();
    const steady = !spinning && Math.cos(Math.atan2(-nose.z, nose.x) - this.yaw) > 0.8;
    if (steady) at.copy(head.localToWorld(EYES.clone()));
    else {
      // Where its eyes would be if it weren't going round and round
      at.addScaledVector(this.forward, heading === null ? 0.5 : 0);
      at.y = Math.max(pug.position.y + 0.2, head.getWorldPosition(new THREE.Vector3()).y + 0.2);
    }
    if (high && !watch) {
      const up = high.y - 0.1 - camera.position.y, far = Math.hypot(high.x - camera.position.x, high.z - camera.position.z);
      if (up > 0.4) pitch = Math.min(0.8, Math.atan2(up, Math.max(0.6, far)) * 0.85);
    }
    if (watch) {
      const d = watch.clone().sub(this.fresh ? at : camera.position);
      yaw = Math.atan2(-d.z, d.x);
      pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    }
    if (this.fresh) {
      this.yaw = ahead;
      this.pitch = pitch;
      camera.position.copy(at);
      this.fresh = false;
    }
    this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-(watch ? 4 : 12) * dt));
    this.pitch = damp(this.pitch, pitch, 5, dt);
    camera.position.x = damp(camera.position.x, at.x, 22, dt);
    camera.position.z = damp(camera.position.z, at.z, 22, dt);
    camera.position.y = damp(camera.position.y, at.y, 9, dt);
    camera.rotation.set(clamp(this.pitch + glance.pitch, -1.35, 1.35), this.yaw + glance.yaw - Math.PI / 2, 0);

    this.#ghost((o) => {
      if (!steady || watch) return true;
      for (let p = o; p && p !== pug; p = p.parent) {
        if (p === pug.held) return false;
        if (p === head) return !SNOUT.test(o.name);
      }
      return false;
    });
  }
}
