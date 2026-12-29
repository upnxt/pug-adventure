import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, School, TRICKS } from '../src/game/tricks.js';
import { Backpack } from '../src/game/backpack.js';
import { ACTIONS, emptyPose } from '../src/pug/motions.js';

test('one snack teaches sit, two more shake, three more standing up', () => {
  const s = new School(() => 0);
  assert.deepEqual(s.known, []);
  assert.deepEqual(s.feed(), { trick: 'sit', learned: true });
  assert.deepEqual(s.feed(), { trick: 'sit', learned: false }); // a lesson, and it shows off what it knows
  assert.deepEqual(s.feed(), { trick: 'paw', learned: true });
  for (let i = 0; i < 2; i++) assert.equal(s.feed().learned, false);
  assert.deepEqual(s.feed(), { trick: 'stand', learned: true });
  assert.ok(s.knows('stand'));
  assert.deepEqual(s.next, { trick: 'wave', snacks: 4, had: 0 });
});

test('it takes 28 snacks to learn them all, and after that every snack is a show', () => {
  const s = new School();
  let learned = 0;
  for (let i = 0; i < 28; i++) learned += s.feed().learned;
  assert.equal(learned, LESSONS.length);
  assert.deepEqual(s.known, TRICKS);
  assert.equal(s.next, null);
  let last = s.last;
  for (let i = 0; i < 30; i++) {
    const { trick, learned: isNew } = s.feed();
    assert.equal(isNew, false);
    assert.notEqual(trick, last);
    last = trick;
  }
});

test('what it knows is kept, and nonsense in a save is not', () => {
  const s = new School();
  for (let i = 0; i < 4; i++) s.feed();
  const again = new School();
  again.restore(JSON.parse(JSON.stringify(s.save())));
  assert.deepEqual(again.save(), { learned: 2, lessons: 1 });
  again.restore({ learned: 'lots', lessons: -3 });
  assert.deepEqual(again.save(), { learned: 0, lessons: 0 });
  again.restore({ learned: 1, lessons: 50 }); // can't be part way past learning shake
  assert.deepEqual(again.save(), { learned: 1, lessons: 1 });
});

test('the backpack holds steaks and biscuits, and nothing else', () => {
  const b = new Backpack();
  b.add('steak');
  b.add('treat');
  b.add('steak');
  b.add('sock');
  assert.equal(b.count('steak'), 2);
  assert.equal(b.take('steak'), true);
  assert.equal(b.take('sock'), false);
  assert.deepEqual(b.save(), ['treat', 'steak']);
  b.restore(['treat', 'pizza', 'steak']);
  assert.deepEqual(b.items, ['treat', 'steak']);
});

test('every trick is something the pug knows, and comes back to standing', () => {
  for (const name of TRICKS) {
    const action = ACTIONS[name];
    assert.ok(action, name);
    const end = emptyPose();
    action.pose(end, action.seconds);
    for (const [k, v] of Object.entries(end)) if (typeof v === 'number') assert.ok(Math.abs(v) < 1e-6, `${name} ${k} = ${v}`);
    for (const foot of Object.values(end.feet)) for (const v of foot) assert.ok(Math.abs(v) < 1e-6, `${name} feet`);
  }
});
