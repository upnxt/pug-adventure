import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FREE, KEY, PRODUCT, Unlock, makeCheck, owns, pretendStore } from '../src/game/unlock.js';

const shelf = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m };
};

test('only the yard and the street are free', () => {
  const u = new Unlock(pretendStore({ wait: 0 }), shelf());
  assert.deepEqual(FREE, ['yard', 'street']);
  for (const p of ['yard', 'street']) assert.equal(u.locked(p), false);
  for (const p of ['park', 'shops', 'farm', 'ocean', 'forest', 'home']) assert.equal(u.locked(p), true);
});

test('with no store (the website) nothing is locked', () => {
  assert.equal(new Unlock(null, shelf()).locked('home'), false);
});

test('paying opens everything, and it is remembered', async () => {
  const s = shelf();
  const u = new Unlock(pretendStore({ wait: 0 }), s);
  assert.equal(await u.buy(), true);
  assert.equal(u.locked('home'), false);
  assert.equal(s.getItem(KEY), 'yes');
  assert.equal(new Unlock(pretendStore({ wait: 0 }), s).locked('home'), false);
});

test('a purchase that fails leaves it locked', async () => {
  const u = new Unlock(pretendStore({ wait: 0, works: false }), shelf());
  await assert.rejects(u.buy());
  assert.equal(u.locked('park'), true);
  assert.equal(await u.restore(), false);
  assert.equal(u.locked('park'), true);
});

test('a store that cannot be reached never locks a paid game', async () => {
  const s = shelf();
  s.setItem(KEY, 'yes');
  const u = new Unlock({ owned: () => Promise.reject(new Error('offline')) }, s);
  await u.check();
  assert.equal(u.locked('farm'), false);
});

test('a refunded or unfinished purchase does not count', () => {
  assert.equal(owns([{ productIdentifier: PRODUCT }]), true);
  assert.equal(owns([{ productIdentifier: PRODUCT, revocationDate: '2026-01-01' }]), false);
  assert.equal(owns([{ productIdentifier: 'something.else' }]), false);
  assert.equal(owns([{ productIdentifier: PRODUCT, purchaseState: '2' }], true), false); // Android: still pending
  assert.equal(owns([{ productIdentifier: PRODUCT, purchaseState: '1' }], true), true);
  assert.equal(owns(undefined), false);
});

test('the grown-up check asks for one of all nine digits, in words', () => {
  for (let i = 0; i < 50; i++) {
    const { word, answer, digits } = makeCheck();
    assert.deepEqual([...digits].sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.equal(['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][answer - 1], word);
  }
});
