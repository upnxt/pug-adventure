import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaths } from '../src/game/paths.js';
import { SMELLS, Story } from '../src/game/story.js';

const yard = { minX: -5, maxX: 5, minZ: -5, maxZ: 5 };
const stays = (paths, from, path) => {
  let a = from;
  for (const b of path) {
    for (let i = 1; i <= 50; i++) assert.ok(paths.free(a.x + ((b.x - a.x) * i) / 50, a.z + ((b.z - a.z) * i) / 50), 'walked into something');
    a = b;
  }
};

test('an open lawn is one straight line', () => {
  const path = createPaths(yard, [], 0.3).find({ x: -4, z: 0 }, { x: 4, z: 1 });
  assert.deepEqual(path, [{ x: 4, z: 1 }]);
});

test('goes round a wall without touching it', () => {
  const paths = createPaths(yard, [{ x: 0, z: 1, hx: 0.3, hz: 4 }], 0.3);
  const from = { x: -3, z: 2 };
  const path = paths.find(from, { x: 3, z: 2 });
  assert.ok(path.length > 1);
  assert.deepEqual(path.at(-1), { x: 3, z: 2 });
  stays(paths, from, path);
});

test('tapping something solid walks up beside it', () => {
  const paths = createPaths(yard, [{ x: 2, z: 0, r: 1 }], 0.3);
  const end = paths.find({ x: -3, z: 0 }, { x: 2, z: 0 }).at(-1);
  const gap = Math.hypot(end.x - 2, end.z);
  assert.ok(gap >= 1.3 && gap < 1.6);
});

test('gives up when there is no way through', () => {
  assert.equal(createPaths(yard, [{ x: 0, z: 0, hx: 0.5, hz: 6 }], 0.3).find({ x: -3, z: 0 }, { x: 3, z: 0 }), null);
});

test('the amazing smell only arrives after the sausage and the duck', () => {
  const story = new Story();
  assert.deepEqual(story.trails, ['sausage', 'duck']);
  story.find('sausage');
  assert.deepEqual(story.trails, ['duck']);
  assert.equal(story.canEscape, false);
  story.find('duck');
  assert.deepEqual(story.trails, ['amazing']);
  assert.equal(story.canEscape, true);
  story.find('amazing');
  assert.deepEqual(story.trails, []);
});

test('a smell is only new once', () => {
  const story = new Story();
  assert.equal(story.find('tree'), true);
  assert.equal(story.find('tree'), false);
  assert.throws(() => story.find('the moon'));
  assert.ok(Object.keys(SMELLS).length >= 8);
});

test('the street goes cat, fish, skateboard, fish, cat, alley', () => {
  const story = new Story();
  story.place = 'street';
  const leads = [];
  const note = () => leads.push(story.trails.join('+'));
  note();
  story.did.add('metCat');
  note();
  story.find('fish');
  note();
  story.did.add('fishDown');
  note();
  story.did.add('carrying');
  note();
  story.did.delete('carrying');
  story.did.add('friends');
  note();
  assert.deepEqual(leads, ['cat+fish', 'fish', 'skateboard', 'fish', 'cat', 'alley']);
});

test('riding the skateboard before finding the fish still works out', () => {
  const story = new Story();
  story.place = 'street';
  story.did.add('fishDown');
  assert.deepEqual(story.trails, ['fish']);
  assert.deepEqual(story.thought, ['fish']);
});

test('the park goes dog, ball, ducks, bread, ducks, ball, dog, wall', () => {
  const story = new Story();
  story.place = 'park';
  const leads = [];
  const note = () => leads.push(story.trails.join('+'));
  note();
  story.did.add('metBig');
  note();
  story.find('ball');
  note();
  story.did.add('metDucks');
  note();
  story.did.add('hasBread');
  note();
  story.did.delete('hasBread');
  story.did.add('ballAshore');
  note();
  story.did.add('hasBall');
  note();
  story.did.add('bigFriend');
  note();
  assert.deepEqual(leads, ['bigdog', 'ball', 'ducks', 'bread', 'ducks', 'ball', 'bigdog', 'wall']);
});

test('taking the bread before meeting anyone still leads to the ducks', () => {
  const story = new Story();
  story.place = 'park';
  story.did.add('hasBread');
  assert.deepEqual(story.trails, ['ducks']);
});

test('the shops go sheep, wool, honey, honey, wool, sheep', () => {
  const story = new Story();
  story.place = 'shops';
  const leads = [];
  for (const step of ['', 'metSheep', 'triedWool', 'honeyDown', 'sticky', 'woolly']) {
    if (step) story.did.add(step);
    if (step === 'woolly') story.did.delete('sticky');
    leads.push(story.trails.join('+'));
  }
  assert.deepEqual(leads, ['sheep', 'wool', 'honey', 'honey', 'wool', 'sheep']);
});

test('every thought and smell has a picture', async () => {
  const { readFileSync } = await import('node:fs');
  const pictures = readFileSync('src/game/pictures.js', 'utf8');
  for (const { pic } of Object.values(SMELLS)) assert.ok(new RegExp(`['\\s]${pic}[':]`).test(pictures), pic);
});

test('the farm looks for each lamb, then mother, then the gate', () => {
  const story = new Story();
  story.place = 'farm';
  assert.deepEqual(story.trails, ['hay', 'mud', 'hen']);
  assert.equal(story.thought.filter((t) => t.pic === 'lamb').length, 3);
  story.did.add('lamb-mud');
  assert.deepEqual(story.trails, ['hay', 'hen']);
  story.did.add('lamb-hay');
  story.did.add('lamb-hen');
  assert.deepEqual(story.trails, ['ewe']);
  assert.deepEqual(story.thought, ['lamb', 'arrow', 'sheep']);
  story.did.add('lambsHome');
  assert.deepEqual(story.trails, ['gate']);
});

test('steering by hand slides along walls and never goes through', async () => {
  const { Walker } = await import('../src/game/walker.js');
  const pug = { position: { x: -3, z: 0.2 }, rotation: { y: 0.3 }, speed: 2.5, wantSpeed: 0, busy: false };
  const walker = new Walker(pug);
  const paths = createPaths(yard, [{ x: 0, z: 0, hx: 1, hz: 2 }], 0.3);
  walker.place = { paths, bounds: yard };
  for (let i = 0; i < 400; i++) {
    walker.drive(1, 0, 1 / 60);
    assert.ok(paths.free(pug.position.x, pug.position.z), `in a wall at ${pug.position.x}, ${pug.position.z}`);
  }
  assert.ok(pug.position.x > 1.3, 'slid round the end of it');
  walker.drive(0, 0, 1 / 60);
  assert.equal(walker.walking, false);
});

test('the ocean goes turtle, rod, turtle, turtle', () => {
  const story = new Story();
  story.place = 'ocean';
  const leads = [];
  for (const step of ['', 'metTurtle', 'hasCatch', 'turtleFed']) {
    if (step) story.did.add(step);
    leads.push(story.trails.join('+'));
  }
  assert.deepEqual(leads, ['turtle', 'rod', 'turtle', 'turtle']);
});

test('the forest goes hedgehog, fireflies, hedgehog, den, path', () => {
  const story = new Story();
  story.place = 'forest';
  assert.deepEqual(story.trails, ['hedgehog']);
  story.did.add('metHoglet');
  assert.deepEqual(story.trails, ['log', 'berries', 'toadstool']);
  assert.equal(story.thought.filter((t) => t.pic === 'firefly').length, 3);
  story.did.add('glow-berries');
  assert.deepEqual(story.trails, ['log', 'toadstool']);
  story.did.add('glow-log');
  story.did.add('glow-toadstool');
  assert.deepEqual(story.trails, ['hedgehog']);
  assert.deepEqual(story.thought, ['firefly', 'arrow', 'hedgehog']);
  story.did.add('hogletFollows');
  assert.deepEqual(story.trails, ['den']);
  story.did.add('hogletHome');
  assert.deepEqual(story.trails, ['path']);
});

test('home goes lanterns, cake, and then it is just a party', () => {
  const story = new Story();
  story.place = 'home';
  assert.deepEqual(story.trails, ['lamp-hall', 'lamp-lounge', 'lamp-kitchen']);
  story.did.add('lit-lounge');
  assert.deepEqual(story.trails, ['lamp-hall', 'lamp-kitchen']);
  assert.equal(story.thought.filter((t) => t.pic === 'lantern').length, 2);
  for (const step of ['lit-hall', 'lit-kitchen', 'surprised']) story.did.add(step);
  assert.deepEqual(story.trails, ['cake']);
  story.did.add('cakeEaten');
  assert.deepEqual(story.trails, []);
});

test('the sea gets deeper and deeper, and a pug never sinks', async () => {
  const { FLOAT, WATER, depthAt, sandAt } = await import('../src/game/sea.js');
  for (let z = -6; z <= 4.5; z += 0.5) {
    assert.equal(Math.abs(sandAt(-8, z)), 0);
    assert.equal(depthAt(-8, z), 0);
    assert.equal(depthAt(4, z), 1);
    for (let x = -9; x < 10; x += 0.25) assert.ok(sandAt(x + 0.25, z) <= sandAt(x, z) + 1e-9);
  }
  assert.ok(FLOAT < WATER && FLOAT > -1);
});
