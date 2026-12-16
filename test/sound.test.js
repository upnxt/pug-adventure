import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { ACTIONS } from '../src/pug/motions.js';
import { SAMPLES } from '../src/sound/samples.js';
import { LOOPS, SOUNDS } from '../src/sound/synth.js';
import { TUNES } from '../src/sound/tunes.js';

const exists = (name) => Boolean(SOUNDS[name] || SAMPLES[name]);

test('every cue is a real sound that happens during its action', () => {
  for (const [name, { seconds, cues }] of Object.entries(ACTIONS)) {
    assert.ok(cues.length, `${name} is silent`);
    for (const [at, sound] of cues) {
      assert.ok(exists(sound), `${name} wants a sound called ${sound}`);
      assert.ok(at > 0 && at < seconds, `${name}: ${sound} at ${at}s never plays`);
    }
  }
});

test('every sound the game asks for exists', () => {
  const dirs = ['src/game', 'src/pug'];
  const code = dirs.flatMap((d) => readdirSync(d).map((f) => readFileSync(`${d}/${f}`, 'utf8'))).join('\n');
  const asked = [...code.matchAll(/(?:sound\.play|onSound|#catSound|onCue)\('(\w+)'/g)].map((m) => m[1]);
  assert.ok(asked.length > 15);
  for (const name of asked) assert.ok(exists(name), name);
  for (const [, name] of code.matchAll(/sound\.loop\('(\w+)'/g)) assert.ok(LOOPS[name] || SAMPLES[name]?.loop, name);
});

test('every recording is there, sourced, and has clips in order', () => {
  for (const [name, { file, clips, from }] of Object.entries(SAMPLES)) {
    assert.ok(existsSync(`public/sounds/${file}`), file);
    assert.match(from, /https:/, `${name} needs a source`);
    for (const [a, b] of clips) assert.ok(a >= 0 && b > a);
    assert.ok(!SOUNDS[name] && !LOOPS[name], `${name} is both recorded and made in code`);
  }
});

test('every tune is in key, in time, and lands on its chords', () => {
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  for (const [name, { key, beats, chords, arp, melody }] of Object.entries(TUNES)) {
    const inKey = (n) => MAJOR.includes((((n - key) % 12) + 12) % 12);
    assert.equal(melody.length, chords.length, name);
    assert.equal(arp.length, beats * 2, name);
    chords.forEach((notes, bar) => {
      for (const n of notes) assert.ok(inKey(n), `${name} bar ${bar + 1}: chord note ${n}`);
      let free = 0;
      for (const [at, n, lasts] of melody[bar]) {
        assert.ok(inKey(n), `${name} bar ${bar + 1}: melody note ${n}`);
        assert.ok(at >= free && at + lasts <= beats, `${name} bar ${bar + 1}: overlapping or too long`);
        free = at + lasts;
      }
      // The first note of a bar belongs to its chord, or is a gentle 6th, 7th or 9th
      const step = (((melody[bar][0][1] - notes[0]) % 12) + 12) % 12;
      assert.ok([0, 2, 3, 4, 5, 7, 9, 10, 11].includes(step), `${name} bar ${bar + 1} starts on a clash`);
      assert.ok(!notes.some((n) => Math.abs(melody[bar][0][1] - n) % 12 === 1), `${name} bar ${bar + 1}: a semitone off its chord`);
    });
  }
});

test('every place has a tune', () => {
  const places = new Set([...readFileSync('src/game/story.js', 'utf8').matchAll(/place: '(\w+)'/g)].map((m) => m[1]));
  assert.ok(places.size >= 5);
  for (const p of places) assert.ok(TUNES[p], p);
});

test('every riff and beat fills its bar', async () => {
  const code = readFileSync('src/sound/metal.js', 'utf8');
  const riffs = [...code.matchAll(/^    '([x0-9~. ]+)',$/gm)].map((m) => m[1].split(' '));
  assert.equal(riffs.length, 12);
  for (const r of riffs) assert.equal(r.length, 16, r.join(' '));
  for (const [, hits] of code.matchAll(/(?:kick|snare|hat): '([x.]+)'/g)) assert.equal(hits.length, 16, hits);
});
