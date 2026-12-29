import test from 'node:test';
import assert from 'node:assert/strict';
import { Save, pack, unpack } from '../src/game/save.js';
import { Story } from '../src/game/story.js';

const PLACES = ['yard', 'street', 'park', 'shops', 'farm', 'ocean', 'forest', 'home'];
const drawer = (items = {}) => ({ items, getItem: (k) => items[k] ?? null, setItem: (k, v) => { items[k] = v; }, removeItem: (k) => { delete items[k]; } });
const spot = { x: 1.234, z: -2, turn: 0.5, wearing: null };

test('a game comes back the way it was', () => {
  const story = new Story(), box = drawer();
  story.place = 'farm';
  story.find('sausage');
  story.did.add('lamb-hay');
  story.sniffed = true;
  new Save(box).write(pack(story, { ...spot, wearing: 'mud' }));
  assert.deepEqual(new Save(box).read(PLACES), { place: 'farm', at: [1.23, -2, 0.5], found: ['sausage'], did: ['lamb-hay'], sniffed: true, followed: false, wearing: 'mud' });
});

test('nothing saved, or nonsense, just starts a new game', () => {
  assert.equal(new Save(drawer()).read(PLACES), null);
  for (const text of ['', '{', 'null', '[]', '{"v":99,"place":"yard"}', '{"v":1,"place":"the moon"}']) assert.equal(unpack(text, PLACES), null, text);
  const odd = unpack('{"v":1,"place":"yard","at":[1,"2",3],"found":["sausage","unicorn",7,"toString"],"did":"lots","wearing":"hat"}', PLACES);
  assert.deepEqual(odd, { place: 'yard', at: null, found: ['sausage'], did: [], sniffed: false, followed: false, wearing: null });
});

test('the backpack and the tricks come back too', () => {
  const box = drawer();
  new Save(box).write({ ...pack(new Story(), spot), pack: ['steak', 'treat'], school: { learned: 2, lessons: 1 } });
  const was = new Save(box).read(PLACES);
  assert.deepEqual(was.pack, ['steak', 'treat']);
  assert.deepEqual(was.school, { learned: 2, lessons: 1 });
});

test('wool that was about to fall off has fallen off', () => {
  const make = (did) => unpack(JSON.stringify({ v: 1, place: 'shops', at: [0, 0, 0], found: [], did, wearing: 'wool' }), PLACES).wearing;
  assert.equal(make([]), null);
  assert.equal(make(['woolly']), 'wool');
});

test('starting over forgets, and leaving does not bring it back', () => {
  const box = drawer(), save = new Save(box);
  save.write(pack(new Story(), spot));
  assert.ok(save.read(PLACES));
  save.clear();
  save.write(pack(new Story(), spot));
  assert.equal(save.read(PLACES), null);
});

test('a browser that will not store things still plays', () => {
  const no = () => { throw new Error('not allowed'); };
  const save = new Save({ getItem: no, setItem: no, removeItem: no });
  save.write(pack(new Story(), spot));
  assert.equal(save.read(PLACES), null);
  save.clear();
});
