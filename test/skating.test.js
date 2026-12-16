import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Skater } from '../src/game/skating.js';

const setup = (skateable, x = 0) => {
  const board = new THREE.Group(), pug = new THREE.Group();
  pug.upright = 1;
  board.position.set(x, 0, 0);
  const played = [];
  const game = { sound: { play: (n) => played.push(n) }, fx: { dust: { emit() {} } } };
  const place = { heightAt: () => 0, curb: 3, skateable };
  return { played, s: new Skater({ pug, board, place, game, heading: 0, size: 0.5 }) };
};

test('a skateboard goes round things, never through them', () => {
  const { s } = setup((x, z) => Math.hypot(x - 3, z) > 0.8);
  for (let i = 0; i < 240; i++) {
    const dx = 7 - s.x, dz = -s.z, far = Math.hypot(dx, dz) || 1;
    s.push(1 / 60, (dx / far) * 4, (dz / far) * 4, 5);
    s.roll(1 / 60);
    assert.ok(Math.hypot(s.x - 3, s.z) > 0.79, `went through at ${s.x}, ${s.z}`);
  }
  assert.ok(Math.hypot(s.x - 7, s.z) < 1);
});

test('a skateboard that starts somewhere tight can still get out', () => {
  const { s } = setup((x) => x > 1);
  for (let i = 0; i < 60; i++) {
    s.push(1 / 60, 4, 0, 5);
    s.roll(1 / 60);
  }
  assert.ok(s.x > 1.5);
});

test('it jumps the curb', () => {
  const { s, played } = setup(() => true);
  for (let i = 0; i < 90; i++) {
    s.push(1 / 60, 0, 4, 5);
    s.roll(1 / 60);
  }
  assert.deepEqual(played, ['boing']);
});
