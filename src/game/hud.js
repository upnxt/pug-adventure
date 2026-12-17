import * as THREE from 'three';
import { SMELLS } from './story.js';

const $ = (id) => document.getElementById(id);
const PLACES = ['yard', 'street', 'park', 'shops', 'farm', 'ocean', 'forest', 'home'];

/** A speech or thought bubble of pictures that follows something in the world. */
class Bubble {
  constructor(id, above) {
    Object.assign(this, { el: $(id), above, left: 0 });
  }

  /** items: picture names, { pic, missing: true } for a shadow of it, 'arrow', 'heart', 'mad' (the pug can't stand it) or 'no' (someone else says no) */
  show(items, pictures, seconds) {
    this.el.replaceChildren(...items.map((item) => {
      if (['arrow', 'heart', 'no'].includes(item)) {
        const mark = document.createElement('i');
        mark.className = item;
        return mark;
      }
      const img = new Image();
      img.src = pictures[item.pic ?? item];
      img.alt = '';
      if (item.missing) img.className = 'missing';
      if (item === 'mad') img.className = 'mad';
      return img;
    }));
    this.left = seconds;
    this.el.classList.add('on');
  }

  hide() {
    this.left = 0;
    this.el.classList.remove('on');
  }

  update(dt, toScreen) {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) return this.hide();
    const [x, y] = toScreen(this.above());
    const half = this.el.offsetWidth / 2 + 10;
    const at = Math.min(innerWidth - half, Math.max(half, x));
    this.el.style.left = `${at}px`;
    this.el.style.top = `${Math.max(this.el.offsetHeight + 78, y)}px`;
    this.el.style.setProperty('--tail', `${Math.max(-half + 34, Math.min(half - 34, x - at))}px`);
  }
}

export class Hud {
  constructor({ pictures, pug, sound, onSniff, onRestart }) {
    Object.assign(this, { pictures, sound });
    const above = new THREE.Vector3();
    this.thinker = () => above.copy(pug.position).setY(pug.position.y + 1.45);
    this.pugBubble = new Bubble('thought', () => this.thinker());
    this.speech = new Bubble('speech', () => this.speaker());
    this.finger = null;

    $('sniff-nose').src = pictures.pug;
    $('ending-pug').src = pictures.pug;
    $('ending-cake').src = pictures.partycake;
    $('sniff').addEventListener('click', onSniff);
    $('again').addEventListener('click', () => $('ending').close());
    // Starting over always asks first: small fingers press everything
    $('restart-pug').src = pictures.pug;
    $('restart-home').src = pictures.home;
    for (const id of ['restart', 'ending-restart']) $(id).addEventListener('click', () => this.askToRestart());
    $('restart-no').addEventListener('click', () => $('restarting').close());
    $('restart-yes').addEventListener('click', onRestart);
    $('book-button').addEventListener('click', () => this.toggleBook());
    for (const id of ['sniff', 'again', 'mute', 'music', 'restart', 'ending-restart', 'restart-no', 'restart-yes']) $(id).addEventListener('click', () => sound.play('tap'));
    $('music').addEventListener('click', () => {
      sound.setMusicOff(!sound.musicOff);
      this.#showMuted();
    });
    $('mute').addEventListener('click', () => {
      sound.setMuted(!sound.muted);
      this.#showMuted();
    });
    this.#showMuted();
  }

  #showMuted() {
    $('mute').setAttribute('aria-pressed', this.sound.muted);
    $('music').setAttribute('aria-pressed', this.sound.musicOff);
  }

  /** Show which way we're looking at the world. `drowse` is how far its eyes have closed. */
  setEyes(on, drowse = 0) {
    document.body.classList.toggle('through-eyes', on);
    $('lids').style.setProperty('--shut', on ? drowse : 0);
  }

  /** Where a finger should point at the sniff button, on screen. */
  get sniffSpot() {
    const { left, top, width, height } = $('sniff').getBoundingClientRect();
    return [left + width * 0.3, top + height * 0.05];
  }

  toggleBook(open = $('book').hidden) {
    if (open === $('book').hidden) this.sound.play('page');
    $('book').hidden = !open;
    $('book-button').setAttribute('aria-expanded', open);
    $('book-button').classList.remove('new');
  }

  /** Fill in the sticker page: a shadow for each smell still out there. */
  refresh(story) {
    const ids = Object.keys(SMELLS);
    $('book-button').style.setProperty('--full', `${(story.found.size / ids.length) * 360}deg`);
    $('book-button').setAttribute('aria-label', `Nose Book, ${story.found.size} of ${ids.length} smells`);
    // Where the pug is now comes first
    const book = this.#pages();
    if (this.opensAt !== story.place) $('book').prepend(...[story.place, ...PLACES.filter((p) => p !== story.place)].map((p) => book.get(p).page));
    this.opensAt = story.place;
    for (const { stickers } of book.values()) {
      for (const [id, li] of stickers) {
        const got = story.found.has(id);
        if (li.classList.contains('got') === got) continue;
        li.classList.toggle('got', got);
        li.firstChild.alt = got ? SMELLS[id].name : 'Not smelled yet';
      }
    }
  }

  /** The pages are only made once: it's a lot of pictures. */
  #pages() {
    this.book ??= new Map(PLACES.map((place) => {
      const page = document.createElement('ul'), stickers = new Map();
      for (const [id, { pic, color }] of Object.entries(SMELLS).filter(([, s]) => s.place === place)) {
        const li = document.createElement('li'), img = new Image();
        img.src = this.pictures[pic];
        img.alt = 'Not smelled yet';
        li.style.setProperty('--smell', color);
        li.append(img);
        page.append(li);
        stickers.set(id, li);
      }
      return [place, { page, stickers }];
    }));
    return this.book;
  }

  think(items, seconds = 3.6, { quietly = false } = {}) {
    if (!quietly) this.sound.play('pop');
    this.pugBubble.show(items, this.pictures, seconds);
  }

  /** Someone else says something in pictures. `at` gives the spot above their head. */
  speak(items, at, seconds = 4) {
    this.speaker = at;
    this.speech.show(items, this.pictures, seconds);
  }

  askToRestart() {
    $('ending').close();
    this.toggleBook(false);
    // What would be gone
    $('restart-stickers').replaceChildren(...[...document.querySelectorAll('#book li.got img')].map((i) => {
      const img = new Image();
      img.src = i.src;
      img.alt = '';
      return img;
    }));
    $('restarting').showModal();
  }

  hush() {
    this.pugBubble.hide();
    this.speech.hide();
  }

  /** A new smell: show it over the pug, then fly the sticker into the book. */
  sticker(id) {
    const { pic, name } = SMELLS[id];
    this.think([pic], 1.9);
    this.sound.play('found');
    $('news').textContent = name;
    setTimeout(() => {
      const from = $('thought').getBoundingClientRect(), to = $('book-button').getBoundingClientRect();
      const img = new Image();
      img.src = this.pictures[pic];
      img.alt = '';
      img.className = 'flying';
      document.body.append(img);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
      img.style.left = `${from.left + from.width / 2}px`;
      img.style.top = `${from.top + from.height / 2}px`;
      const flight = img.animate(
        [{ transform: 'translate(-50%, -50%)' }, { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - 60}px)) scale(1.25)` }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.4)` }],
        { duration: 750, easing: 'ease-in-out' },
      );
      flight.onfinish = () => {
        img.remove();
        this.sound.play('sticker');
        $('book-button').classList.add('new');
        setTimeout(() => $('book-button').classList.remove('new'), 600);
      };
    }, 1300);
  }

  /** A finger showing what to do at a spot, in the world or [x, y] on screen: 'tap', 'hold' or 'slide'. */
  point(at, how = 'tap') {
    this.finger = at;
    $('finger').classList.toggle('on', Boolean(at));
    for (const other of ['hold', 'slide']) $('finger').classList.toggle(other, how === other);
  }

  setSniffable(on) {
    $('sniff').hidden = !on;
  }

  async fade(on) {
    $('fade').classList.toggle('on', on);
    await new Promise((r) => setTimeout(r, 380));
  }

  ending(story) {
    this.hush();
    const got = Object.keys(SMELLS).map((id) => {
      const img = new Image();
      img.src = this.pictures[SMELLS[id].pic];
      img.alt = '';
      img.className = story.found.has(id) ? '' : 'missing';
      return img;
    });
    $('ending-stickers').replaceChildren(...got);
    $('ending').showModal();
    this.sound.play('hooray');
  }

  update(dt, toScreen) {
    this.pugBubble.update(dt, toScreen);
    this.speech.update(dt, toScreen);
    if (!this.finger) return;
    const at = this.finger();
    const [x, y] = Array.isArray(at) ? at : toScreen(at);
    $('finger').style.translate = `${x}px ${y}px`;
  }
}
