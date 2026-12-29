import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAUSE, TAPS, TRICKS, Tricks } from '../src/game/tricks.js';
import { ACTIONS, emptyPose } from '../src/pug/motions.js';

const pat = (tricks, times, from = 0) => {
  let got = null;
  for (let i = 0; i < times; i++) got = tricks.tap(from + i * 0.3) ?? got;
  return got;
};

test('five pats for a trick, and any trick can come first', () => {
  const t = new Tricks(() => 0);
  for (let i = 0; i < TAPS - 1; i++) assert.equal(t.tap(i * 0.3), null);
  assert.ok(TRICKS.includes(t.tap(2)));
  const firsts = new Set(TRICKS.map((_, k) => pat(new Tricks(() => (k + 0.5) / TRICKS.length), 5)));
  assert.equal(firsts.size, TRICKS.length);
});

test('never the same trick twice running', () => {
  let r = 0;
  const t = new Tricks(() => (r = (r + 0.37) % 1));
  let last = pat(t, 10);
  for (let i = 0; i < 40; i++) {
    const next = pat(t, 5, 10 + i * 3);
    assert.ok(TRICKS.includes(next));
    assert.notEqual(next, last);
    last = next;
  }
});

test('a long pause starts the count again', () => {
  const t = new Tricks();
  pat(t, 4);
  assert.equal(t.tap(1 + PAUSE + 0.5), null);
});

test('every trick is something the pug knows, and comes back to standing', () => {
  for (const name of TRICKS) {
    const action = ACTIONS[name];
    assert.ok(action, name);
    const end = emptyPose();
    action.pose(end, action.seconds);
    for (const [k, v] of Object.entries(end)) if (typeof v === 'number') assert.ok(Math.abs(v) < 1e-6, `${name} ${k} = ${v}`);
    for (const foot of Object.values(end.feet)) for (const v of foot) assert.ok(Math.abs(v) < 1e-6, `${name} feet`);
    const mid = emptyPose();
    action.pose(mid, action.seconds / 2);
    assert.ok(Object.values(mid).every((v) => typeof v !== 'number' || Number.isFinite(v)));
  }
});
