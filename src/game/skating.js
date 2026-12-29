import * as THREE from 'three';

const { euclideanModulo, damp } = THREE.MathUtils;
const DECK = 0.2; // height of a full-size board
const AIR = 0.42; // seconds in an ollie
export const wrap = (a) => euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI;

/** Which way to stand: whichever shows us the pug's face. 1 travels to its left. */
export function sideOn(heading, now = 0) {
  const shown = (s) => {
    const yaw = heading - (s * Math.PI) / 2;
    return Math.cos(yaw) - Math.sin(yaw);
  };
  if (now && shown(now) > -0.35) return now; // don't keep switching
  return shown(1) >= shown(-1) ? 1 : -1;
}

/**
 * A pug on a board. Each frame: push() it towards a speed, then roll() it along.
 * `place` needs heightAt(x, z), skateable(x, z, pug) and `curb`, the z of its curb.
 */
export class Skater {
  constructor({ pug, board, place, game, heading, size = 1 }) {
    const { x, z } = board.position;
    Object.assign(this, { pug, board, place, game, heading, size, x, z, vx: 0, vz: 0, side: sideOn(heading), air: 0, moved: 0, round: 0, bumped: 0, target: null });
  }

  /** How far up the pug's paws are. */
  get deck() {
    return DECK * this.size;
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }

  /** Wheels take a moment to come round. */
  push(dt, wx, wz, grip) {
    const k = 1 - Math.exp(-grip * dt);
    this.vx += (wx - this.vx) * k;
    this.vz += (wz - this.vz) * k;
  }

  // Glide round anything in the way: turn just enough to get past it
  #steerClear(dt) {
    const { place, speed, game, size } = this;
    if (speed <= 0.01) return;
    const stuck = !place.skateable(this.x, this.z, this.pug); // anywhere's better than in here
    const ok = (a) => stuck || place.skateable(this.x + Math.cos(a) * speed * dt, this.z + Math.sin(a) * speed * dt, this.pug);
    const way = Math.atan2(this.vz, this.vx);
    if (ok(way)) {
      this.bumped = Math.max(0, this.bumped - dt);
      if (!this.bumped) this.round = 0;
      return;
    }
    let clear = null;
    for (let turn = 0.15; turn < 2.4 && clear === null; turn += 0.15) {
      // Keep going round the same side, so it doesn't dither
      for (const side of [this.round || 1, -(this.round || 1)]) {
        if (!ok(way + turn * side)) continue;
        clear = way + turn * side;
        this.round = side;
        break;
      }
    }
    if (speed > 2.5 && !this.bumped) game.sound.play('thud', { volume: 0.35 * size, pitch: 1.5 / Math.sqrt(size) });
    this.bumped = 0.4;
    this.vx = clear === null ? 0 : Math.cos(clear) * speed * 0.985;
    this.vz = clear === null ? 0 : Math.sin(clear) * speed * 0.985;
  }

  roll(dt) {
    const { pug, board, place, game, size } = this;
    this.#steerClear(dt);
    const { speed } = this, was = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.moved += speed * dt;

    // Up or down the curb: ollie!
    if ((was < place.curb) !== (this.z < place.curb) && speed > 1.2 && this.air <= 0) {
      this.air = AIR;
      game.sound.play('boing', { volume: 0.7 * size, pitch: size < 1 ? 1.6 : 1 });
    }
    this.air = Math.max(0, this.air - dt);
    const hop = AIR * Math.sin((this.air / AIR) * Math.PI);

    if (speed > 0.35) this.heading += wrap(Math.atan2(-this.vz, this.vx) - this.heading) * (1 - Math.exp(-9 * dt));
    this.side = sideOn(this.heading, this.side);
    const y = place.heightAt(this.x, this.z) + hop;
    board.position.set(this.x, y, this.z);
    board.rotation.set(0, this.heading, 0.35 * hop, 'YZX');
    pug.position.set(this.x, y + this.deck + 0.006 * Math.sin(this.moved * 9), this.z);
    if (this.wild) { // crouched on all fours, facing the way it's going
      pug.rotation.y += wrap(this.heading - pug.rotation.y) * (1 - Math.exp(-12 * dt));
      pug.upright = 0;
    } else { // standing side-on, like a proper skater
      pug.rotation.y += wrap(this.heading - (this.side * Math.PI) / 2 - pug.rotation.y) * (1 - Math.exp(-12 * dt));
      pug.upright = damp(pug.upright, this.side, 10, dt) || 0.01;
    }
    pug.wind = Math.min(1, speed / 6);
    if (Math.random() < speed * 0.05 * size && this.air <= 0) {
      const back = 0.6 * size;
      game.fx.dust.emit(1, new THREE.Vector3(this.x - Math.cos(this.heading) * back, y + 0.05, this.z + Math.sin(this.heading) * back), new THREE.Vector3(0, 0.5, 0), { wild: 0.5, life: 0.4 });
    }
  }
}
