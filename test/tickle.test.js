import test from 'node:test';
import assert from 'node:assert/strict';
import { Tickle } from '../src/pug/tickle.js';
import { ACTIONS, emptyPose, footPath, gaitFor, idle, wagSpeed } from '../src/pug/motions.js';

const run = (t, seconds, busy) => {
  let sneezes = 0;
  for (let i = 0; i < seconds * 60; i++) sneezes += t.update(1 / 60, busy);
  return sneezes;
};

test('a strong smell always sets off a sneeze, however the dice fall', () => {
  for (const roll of [0, 0.5, 0.999]) {
    const t = new Tickle(() => roll);
    t.smell(1);
    assert.ok(run(t, 1) >= 1);
  }
});

test('a faint smell does not', () => {
  const t = new Tickle(() => 0);
  t.smell(0.3);
  assert.equal(run(t, 5), 0);
});

test('getting very excited leads to a sneeze within a few seconds', () => {
  for (const roll of [0, 0.999]) {
    const t = new Tickle(() => roll);
    t.excite(0.8);
    assert.equal(run(t, 1.5), 0);
    assert.ok(run(t, 12) >= 1);
  }
});

test('however excited it gets, never more than two sneezes in a row', () => {
  for (const roll of [0, 0.1, 0.5, 0.999]) {
    const t = new Tickle(() => roll);
    const fits = []; // [when, how many]
    let sneezing = 0;
    for (let now = 0; now < 180; now += 1 / 60) {
      t.excite(0.35 / 30); // patted about twice a second, for three minutes
      sneezing = Math.max(0, sneezing - 1 / 60);
      const n = t.update(1 / 60, sneezing > 0);
      if (n) {
        fits.push([now, n]);
        sneezing = n * 1.45;
      }
    }
    assert.ok(fits.length > 2);
    assert.ok(fits.every(([, n]) => n <= 2));
    for (let i = 1; i < fits.length; i++) assert.ok(fits[i][0] - fits[i - 1][0] > 12, 'fits ran together');
  }
});

test('it is usually just one', () => {
  let ones = 0;
  for (let i = 0; i < 400; i++) {
    const t = new Tickle();
    t.smell(1);
    if (t.update(1 / 60) === 1) ones++;
  }
  assert.ok(ones > 300 && ones < 385);
});

test('left alone, a pug does not sneeze', () => {
  assert.equal(run(new Tickle(), 120), 0);
});

test('the sneeze waits while the pug is busy', () => {
  const t = new Tickle(() => 0.5);
  t.smell(1);
  assert.equal(run(t, 1, true), 0);
  assert.ok(run(t, 1) >= 1);
});

test('planted feet move back exactly as fast as the pug moves forward', () => {
  for (const speed of [0.3, 0.8, 1.5, 2]) {
    const { stride, duty, cadence } = gaitFor(speed);
    const dt = 0.001;
    const [a] = footPath(0.1, stride, 0.1, duty), [b] = footPath(0.1 + cadence * dt, stride, 0.1, duty);
    assert.ok(Math.abs((a - b) / dt - speed) < 1e-6);
  }
});

test('the tail never wags at light speed, however long the game has been going', () => {
  const dt = 1 / 60;
  for (const start of [0, 3600]) {
    let wagged = 0, before = null, most = 0;
    const t = new Tickle(() => 0.5);
    t.excite(1);
    for (let i = 0; i < 60 * 12; i++) {
      t.update(dt, true);
      wagged += wagSpeed(t.excitement) * dt;
      const p = emptyPose();
      idle(p, start + i * dt, 1, t.excitement, wagged);
      if (before !== null) most = Math.max(most, Math.abs(p.tailWag - before) / dt);
      before = p.tailWag;
    }
    assert.ok(most < 10, `${most} radians a second`);
  }
  for (const [name, { seconds, pose }] of Object.entries(ACTIONS)) {
    if (name === 'shake') continue; // all of it shakes
    let turns = 0, last = 0, lastStep = 0;
    for (let at = 0; at < seconds; at += dt) {
      const p = emptyPose();
      pose(p, at);
      const step = Math.sign(Math.round((p.tailWag - last) * 1e6));
      if (step && step !== lastStep) turns++;
      if (step) lastStep = step;
      last = p.tailWag;
    }
    assert.ok(turns / 2 / seconds < 5, `${name}: ${turns / 2 / seconds} wags a second`);
  }
});
