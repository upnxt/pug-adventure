import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { Planes } from '../src/game/planes.js';

test('every fourth plane is golden, and only that one drops treats', () => {
  const log = [];
  let drops = 0;
  const planes = new Planes({ plain: new Group(), golden: new Group() }, {
    sound: { loop() {} },
    onPlane: () => log.push('plain'),
    onGolden: () => log.push('golden'),
    onDrop: () => drops++,
  });
  for (let i = 0; i < 8; i++) {
    planes.summon();
    do planes.update(1 / 30, true, new Vector3()); while (planes.t !== null);
  }
  assert.deepEqual(log, ['plain', 'plain', 'plain', 'golden', 'plain', 'plain', 'plain', 'golden']);
  assert.equal(drops, 6); // three biscuits each
  assert.equal(planes.golden.visible, false);
});

test('a plane waits until the pug is free', () => {
  const planes = new Planes({ plain: new Group(), golden: new Group() }, { sound: { loop() {} }, onPlane() {}, onGolden() {}, onDrop() {} });
  planes.summon();
  for (let i = 0; i < 100; i++) planes.update(1 / 30, false, new Vector3());
  assert.equal(planes.t, null);
  planes.update(1 / 30, true, new Vector3());
  assert.notEqual(planes.t, null);
});
