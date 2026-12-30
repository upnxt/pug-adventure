import { Music } from './music.js';
import { SAMPLES } from './samples.js';
import { LOOPS, SOUNDS } from './synth.js';

const MUTED = 'pug-muted';
const NO_MUSIC = 'pug-no-music';
const SOFT = 0.3; // how loud the music is, next to everything else

/** Plays the sounds. Browsers only allow it after a first tap, so until then it's silent. */
export class Sound {
  #s = null;
  #loops = {};
  #master = null;
  #music = null;
  #tune = null;
  #nextBird = 3;
  #files = {}; // recordings, fetched straight away
  #clips = {}; // and decoded once sound is allowed

  constructor() {
    this.muted = recall(MUTED);
    this.musicOff = recall(NO_MUSIC);
    for (const { file } of Object.values(SAMPLES)) {
      // The iPhone app hands its own files back with no status at all, so 0 is fine as long as something came
      this.#files[file] ??= fetch(`./sounds/${file}`)
        .then((r) => (r.ok || r.status === 0 ? r.arrayBuffer() : Promise.reject(new Error(`${file}: ${r.status}`))))
        .then((bytes) => (bytes.byteLength ? bytes : Promise.reject(new Error(`${file}: empty`))));
      this.#files[file].catch((e) => console.warn('No recording', e.message));
    }
    addEventListener('visibilitychange', () => {
      if (document.hidden) this.#s?.ctx.suspend();
      else this.#revive();
    });
    // Half a swipe home and back again never hides the page, but iOS still cuts the sound off:
    // coming back to the app is a chance to start it again
    for (const type of ['focus', 'pageshow']) addEventListener(type, () => this.#revive());
    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => this.#wake(), { capture: true });
  }

  /** Sound that stopped by itself: ask for it back. */
  #revive() {
    const ctx = this.#s?.ctx;
    if (ctx && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  /**
   * After an interruption iOS can leave the sound stuck for good, however often it's asked to
   * carry on. Then a new one is made, on a tap (the only time it may start): same tune, same clips.
   */
  #restart() {
    const old = this.#s.ctx;
    this.#s = this.#music = null;
    this.#loops = {};
    old.close().catch(() => {});
    this.#wake();
  }

  #wake() {
    if (this.#s && !document.hidden && this.#s.ctx.state !== 'running') {
      if (this.#s.ctx.state === 'interrupted' || this.#s.stuck) return this.#restart();
      this.#s.stuck = true; // if this doesn't work, the next tap starts afresh
      this.#s.ctx.resume().then(() => { if (this.#s) this.#s.stuck = false; }, () => {});
      return;
    }
    if (!this.#s) {
      const ctx = new AudioContext();
      this.#master = ctx.createGain();
      this.#master.gain.value = this.muted ? 0 : 0.9;
      // Keeps a pile-up of sounds from getting harsh in small ears
      const limit = ctx.createDynamicsCompressor();
      Object.assign(limit.threshold, { value: -14 });
      Object.assign(limit.ratio, { value: 8 });
      Object.assign(limit.attack, { value: 0.003 });
      Object.assign(limit.release, { value: 0.15 });
      this.#master.connect(limit).connect(ctx.destination);
      this.#s = { ctx, out: this.#master };
      this.#music = new Music(ctx, this.#master);
      this.#music.setVolume(this.musicOff ? 0 : SOFT);
      this.#music.play(this.#tune);
      for (const [file, bytes] of Object.entries(this.#files)) {
        if (this.#clips[file]) continue; // already decoded, and good for any player
        bytes.then((b) => ctx.decodeAudioData(b.slice(0))).then((clip) => { this.#clips[file] = clip; }, () => {});
      }
    }
    if (this.#s.ctx.state !== 'running' && !document.hidden) this.#s.ctx.resume();
    this.#s.ctx.onstatechange = () => { if (this.#s?.ctx.state === 'running') this.#s.stuck = false; };
  }

  get ready() {
    return this.#s?.ctx.state === 'running';
  }

  setMuted(on) {
    this.muted = on;
    remember(MUTED, on);
    this.#master?.gain.setTargetAtTime(on ? 0 : 0.9, this.#s.ctx.currentTime, 0.02);
  }

  setMusicOff(off) {
    this.musicOff = off;
    remember(NO_MUSIC, off);
    this.#music?.setVolume(off ? 0 : SOFT);
  }

  /** Which tune to play: the name of a place, or null for none. */
  music(name) {
    this.#tune = name;
    this.#music?.play(name);
  }

  /** volume 0 to 1. pitch 1 is normal. */
  play(name, { volume = 1, pitch = 1 } = {}) {
    if (!SOUNDS[name] && !SAMPLES[name]) throw new Error(`No sound called ${name}`);
    this.onPlay?.(name);
    if (!this.ready || this.muted || volume <= 0.02) return;
    const { ctx } = this.#s;
    let out = this.#master;
    if (volume !== 1) {
      out = ctx.createGain();
      out.gain.value = volume;
      out.connect(this.#master);
    }
    const vary = pitch * (0.95 + Math.random() * 0.1);
    if (SAMPLES[name]) this.#playClip(SAMPLES[name], out, vary);
    else SOUNDS[name]({ ctx, out }, ctx.currentTime + 0.005, vary);
  }

  #playClip({ file, clips, gain, rate: natural }, out, vary) {
    const rate = natural * vary;
    const buffer = this.#clips[file];
    if (!buffer) return;
    const { ctx } = this.#s;
    const [from, to] = clips[Math.floor(Math.random() * clips.length)];
    const src = ctx.createBufferSource(), level = ctx.createGain();
    const t = ctx.currentTime + 0.005, length = (to - from) / rate;
    src.buffer = buffer;
    src.playbackRate.value = rate;
    // Soft edges, so cutting into a recording never clicks
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(gain, t + 0.012);
    level.gain.setValueAtTime(gain, t + length - 0.05);
    level.gain.linearRampToValueAtTime(0, t + length);
    src.connect(level).connect(out);
    src.start(t, from, to - from);
  }

  /** Set how loud an ongoing sound is, 0 to 1. */
  loop(name, amount) {
    if (!this.ready) return;
    if (!this.#loops[name]) {
      if (!amount) return;
      const made = SAMPLES[name] ? this.#loopClip(SAMPLES[name]) : LOOPS[name](this.#s);
      if (!made) return; // still loading
      this.#loops[name] = made;
    }
    this.#loops[name].set(amount);
  }

  #loopClip({ file, gain }) {
    const buffer = this.#clips[file];
    if (!buffer) return null;
    const { ctx } = this.#s;
    const src = ctx.createBufferSource(), level = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    level.gain.value = 0;
    src.connect(level).connect(this.#master);
    src.start();
    return { set: (amount) => level.gain.setTargetAtTime(amount * gain, ctx.currentTime, 0.15) };
  }

  hushLoops() {
    for (const l of Object.values(this.#loops)) l.set(0);
  }

  /** sleepy: the pug is napping, so play even more softly. */
  update(dt, sleepy = false) {
    if (this.#music) {
      this.#music.sleepy = sleepy;
      this.#music.update();
    }
    // A bird somewhere, now and then
    this.#nextBird -= dt;
    if (this.#nextBird > 0) return;
    this.#nextBird = 4 + Math.random() * 8;
    this.play('bird', { volume: 0.4 + Math.random() * 0.6, pitch: 0.85 + Math.random() * 0.3 });
  }
}

function recall(key) {
  try {
    return localStorage.getItem(key) === 'yes';
  } catch {
    return false; // private browsing
  }
}

function remember(key, on) {
  try {
    localStorage.setItem(key, on ? 'yes' : 'no');
  } catch {
    // It just won't be remembered
  }
}
