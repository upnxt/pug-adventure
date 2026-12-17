import test from 'node:test';
import assert from 'node:assert/strict';
import { BUDGETS, Pace, ratioFor } from '../src/game/pace.js';
import { createPaths } from '../src/game/paths.js';

const play = (pace, seconds, cost) => {
  for (let t = 0; t < seconds; ) {
    const dt = cost(pace.level);
    pace.frame(dt);
    t += dt;
  }
  return pace.level;
};

test('a fast computer is left alone, hiccups and all', () => {
  const pace = new Pace();
  let n = 0;
  assert.equal(play(pace, 120, () => (n++ % 200 === 0 ? 0.12 : 1 / 60)), 0);
});

test('a slow one draws less until it keeps up, and then stops', () => {
  assert.equal(play(new Pace(), 120, (level) => [0.05, 0.03, 0.016, 0.01][level]), 2);
  assert.equal(play(new Pace(), 120, (level) => [0.2, 0.15, 0.1, 0.06][level]), BUDGETS.length - 1);
});

test('if drawing less does not help, it goes back to looking nice', () => {
  assert.equal(play(new Pace(), 120, () => 1 / 30), 0);
});

test('coming back from another tab is not slowness', () => {
  const pace = new Pace();
  for (let i = 0; i < 500; i++) pace.frame(5);
  assert.equal(pace.level, 0);
});

test('laptop screens stay sharp and huge ones are held back', () => {
  assert.equal(ratioFor(BUDGETS[0], 1512, 982, 2), 2);
  const r = ratioFor(BUDGETS[0], 2560, 1440, 2);
  assert.ok(r > 1.2 && r < 1.4);
  assert.equal(ratioFor(BUDGETS[0], 1280, 720, 1), 1);
});

test('finding a way is quick, even with everyone running about', () => {
  const solids = Array.from({ length: 30 }, (_, i) => ({ x: -10 + ((i * 7.3) % 20), z: -5 + ((i * 3.1) % 10), r: 0.4 }));
  const paths = createPaths({ minX: -11, maxX: 11, minZ: -6, maxZ: 5 }, solids, 0.36);
  paths.find({ x: -10.5, z: 4.5 }, { x: 10.5, z: -5.5 });
  const start = performance.now();
  for (let i = 0; i < 200; i++) paths.find({ x: -10.5, z: 4.5 - (i % 9) }, { x: 10.5, z: -5.5 + (i % 10) });
  const each = (performance.now() - start) / 200;
  assert.ok(each < 2.5, `${each.toFixed(2)} ms`);
});
