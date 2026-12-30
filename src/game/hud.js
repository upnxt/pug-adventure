import * as THREE from 'three';
import { SMELLS } from './story.js';
import { makeCheck } from './unlock.js';
import { LESSONS } from './tricks.js';
import { SNACKS } from './backpack.js';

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
    // A tap on the dimmed screen around any popup closes it, the same as its "not now":
    // small fingers find the popups by accident and don't know which button gets them out
    for (const dialog of document.querySelectorAll('dialog')) {
      let outside = false;
      const away = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener('pointerdown', (e) => { outside = e.target === dialog && away(e); });
      dialog.addEventListener('click', (e) => {
        if (outside && e.target === dialog && away(e)) dialog.close();
        outside = false;
      });
    }
    // Starting over always asks first: small fingers press everything
    $('restart-pug').src = pictures.pug;
    $('restart-home').src = pictures.home;
    for (const id of ['restart', 'ending-restart']) $(id).addEventListener('click', () => this.askToRestart());
    $('restart-no').addEventListener('click', () => $('restarting').close());
    $('restart-yes').addEventListener('click', onRestart);
    $('locked-pug').src = pictures.pug;
    $('locked-worlds').replaceChildren(...['slide', 'croissant', 'cow', 'turtle', 'hedgehog', 'partycake'].map((name) => Object.assign(new Image(), { src: pictures[name], alt: '' })));
    $('book-button').addEventListener('click', () => this.toggleBook());
    $('tab-tricks-pic').src = pictures.trick_sit;
    for (const id of ['tab-smells', 'tab-tricks']) {
      $(id).addEventListener('click', () => {
        this.sound.play('page');
        this.#showTab(id);
      });
    }
    for (const id of ['sniff', 'again', 'mute', 'music', 'restart', 'ending-restart', 'restart-no', 'restart-yes', 'locked-no', 'locked-grownup']) $(id).addEventListener('click', () => sound.play('tap'));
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
    if (open) this.togglePack(false);
    if (open && this.trickNews) this.#showTab('tab-tricks'); // straight to the new trick
    $('book').hidden = !open;
    $('book-button').setAttribute('aria-expanded', open);
    $('book-button').classList.remove('new');
  }

  /** Fill in the sticker page: a shadow for each smell still out there. */
  refresh(story) {
    const ids = Object.keys(SMELLS);
    $('book-button').style.setProperty('--full', `${(story.found.size / ids.length) * 360}deg`);
    $('book-button').setAttribute('aria-label', `Nose Book, ${story.found.size} of ${ids.length} smells`);
    // Always in the order you get to them: the yard first, home last
    const book = this.#pages();
    if (!$('book-smells').children.length) $('book-smells').append(...PLACES.map((p) => book.get(p).page));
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

  // --- The backpack, and the tricks it teaches ----------------------------------

  /**
   * onOpen() when the backpack opens, onSnack(kind) when one is picked out of it (true if
   * the pug took it), onTrick(trick) when a trick it knows is picked in the notebook.
   */
  offerPack(backpack, school, { onOpen, onSnack, onTrick }) {
    Object.assign(this, { backpack, onSnack, onTrick });
    $('pack-button').addEventListener('click', () => {
      this.sound.play('tap');
      if (backpack.empty) return this.#wiggle($('pack-button'), 'nope'); // nothing in there yet
      this.togglePack();
      if (this.packOpen) onOpen?.();
    });
    this.everPacked = !backpack.empty || school.learned > 0;
    this.showPack(backpack);
    this.refreshTricks(school);
  }

  togglePack(open = $('pack').hidden) {
    if (!this.backpack || (open && this.backpack.empty)) open = false;
    $('pack').hidden = !open;
    $('pack-button').setAttribute('aria-expanded', open);
    if (open) this.toggleBook(false);
  }

  get packOpen() {
    return !$('pack').hidden;
  }

  /** The button, and what's inside: one button for each kind of snack, with how many. */
  showPack(backpack) {
    const n = backpack.items.length;
    $('pack-button').hidden = !this.everPacked;
    $('pack-button').classList.toggle('empty', n === 0);
    $('pack-button').querySelector('.count').textContent = n || '';
    $('pack-button').setAttribute('aria-label', `Backpack, ${n} snacks`);
    $('pack').replaceChildren(...SNACKS.filter((k) => backpack.count(k) > 0).map((kind) => {
      const b = document.createElement('button'), img = new Image(), count = document.createElement('span');
      img.src = this.pictures[kind];
      img.alt = '';
      count.className = 'count';
      count.textContent = backpack.count(kind);
      b.setAttribute('aria-label', { steak: 'A steak', treat: 'A dog biscuit', sandwich: 'A sandwich', snackcheese: 'Some cheese' }[kind]);
      b.append(img, count);
      b.addEventListener('click', () => {
        this.sound.play('tap');
        if (this.onSnack?.(kind)) this.togglePack(false);
        else this.#wiggle(b, 'nope'); // not that one
      });
      return b;
    }));
    if (n === 0) this.togglePack(false);
  }

  /** Picked up: it flies from `from` (on screen) into the backpack. */
  collect(kind, from, backpack) {
    this.everPacked = true;
    $('pack-button').hidden = false;
    this.#fly(this.pictures[kind], from, $('pack-button'), () => {
      this.showPack(backpack);
      this.#wiggle($('pack-button'), 'bump');
    });
  }

  /** The tricks page: each it knows, the one it's learning (with a dot for every snack it takes), and the rest still to come. */
  refreshTricks(school, fresh = null) {
    if (fresh) this.trickNews = fresh;
    const next = school.next;
    $('book-tricks').replaceChildren(...LESSONS.map(([trick, snacks]) => {
      const li = document.createElement('li'), img = new Image();
      img.src = this.pictures[`trick_${trick}`];
      const known = school.knows(trick), learning = next?.trick === trick;
      li.className = (known ? 'got' : learning ? 'learning' : 'locked') + (trick === this.trickNews ? ' fresh' : '');
      img.alt = known ? trick : 'Not learned yet';
      li.append(img);
      if (known) { // tap it, and it does it
        li.setAttribute('role', 'button');
        li.tabIndex = 0;
        li.setAttribute('aria-label', `Do the trick: ${trick}`);
        li.addEventListener('click', () => {
          this.sound.play('tap');
          if (trick === this.trickNews) { // found it: no need to keep pointing
            this.trickNews = null;
            li.classList.remove('fresh');
          }
          this.toggleBook(false);
          this.onTrick?.(trick);
        });
      }
      if (learning) {
        const dots = document.createElement('div');
        dots.className = 'dots';
        for (let i = 0; i < snacks; i++) dots.append(Object.assign(document.createElement('i'), { className: i < next.had ? 'had' : '' }));
        li.append(dots);
      }
      return li;
    }));
    if (fresh) {
      $('tab-tricks').classList.add('new');
      this.#wiggle($('book-button'), 'new');
    }
  }

  #showTab(id) {
    for (const tab of ['tab-smells', 'tab-tricks']) $(tab).setAttribute('aria-selected', tab === id);
    $('book-smells').hidden = id !== 'tab-smells';
    $('book-tricks').hidden = id !== 'tab-tricks';
    $(id).classList.remove('new');
  }

  /** Where the finger shows a new trick: the notebook, then its tricks page, then the trick itself. */
  get packSpot() {
    const { left, top, width, height } = $('pack-button').getBoundingClientRect();
    return [left + width * 0.45, top + height * 0.4];
  }

  get trickNewsSpot() {
    const middle = (el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return [left + width * 0.45, top + height * 0.4];
    };
    if ($('book').hidden) return middle($('book-button'));
    if ($('book-tricks').hidden) return middle($('tab-tricks'));
    return middle(document.querySelector('#book-tricks li.fresh') ?? $('book-tricks'));
  }

  #wiggle(el, how) {
    el.classList.remove(how);
    void el.offsetWidth;
    el.classList.add(how);
    setTimeout(() => el.classList.remove(how), 600);
  }

  /** A picture flying across the screen, from [x, y] to the middle of `to`. */
  #fly(src, [x, y], to, done) {
    const end = to.getBoundingClientRect(), img = new Image();
    img.src = src;
    img.alt = '';
    img.className = 'flying';
    img.style.left = `${x}px`;
    img.style.top = `${y}px`;
    document.body.append(img);
    const dx = end.left + end.width / 2 - x, dy = end.top + end.height / 2 - y;
    const flight = img.animate(
      [{ transform: 'translate(-50%, -50%) scale(.7)' }, { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - 70}px)) scale(1.15)` }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.4)` }],
      { duration: 800, easing: 'ease-in-out' },
    );
    let landed = false;
    const land = () => {
      if (landed) return;
      landed = true;
      img.remove();
      done?.();
    };
    flight.onfinish = land;
    setTimeout(land, 1000); // even if the page was hidden and the animation never ran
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

  /**
   * The next world is locked. Resolves true once it's open (paid for, or restored), false if they
   * go back to playing.
   */
  askToUnlock(unlock) {
    this.toggleBook(false);
    const locked = $('locked');
    // One handler each, replaced every time, so nothing from an earlier visit is left listening
    return new Promise((settle) => {
      const leave = () => {
        locked.onclose = $('locked-no').onclick = $('locked-grownup').onclick = null;
        locked.close();
      };
      $('locked-no').onclick = () => (leave(), settle(false));
      // The Escape key, or Android's back button. A browser can deliver the close of an earlier visit late,
      // after this one has opened: that one is ignored
      locked.onclose = () => locked.open || (leave(), settle(false));
      $('locked-grownup').onclick = async () => {
        leave();
        settle(await this.grownUps(unlock));
      };
      locked.showModal();
    });
  }

  /** A key under the start-over button, so a grown-up can restore a purchase (or buy) at any time. */
  offerGrownUps(unlock) {
    if (!unlock.store) return; // the website is free
    const key = $('grownup-key');
    key.hidden = false;
    key.addEventListener('click', () => {
      this.sound.play('tap');
      this.toggleBook(false);
      this.grownUps(unlock);
    });
  }

  /** Words, for grown-ups only, behind a check. Resolves true if this opened everything. */
  grownUps(unlock) {
    const grown = $('grownup'), news = (text) => ($('grownup-news').textContent = text);
    return new Promise((settle) => {
      const finish = (open) => {
        grown.onclose = $('grownup-close').onclick = $('grownup-buy').onclick = $('grownup-restore').onclick = null;
        grown.close();
        settle(open);
      };
      const check = () => {
        const { word, answer, digits } = makeCheck();
        $('grownup-word').textContent = word;
        $('grownup-digits').replaceChildren(...digits.map((n) => {
          const b = document.createElement('button');
          b.textContent = n;
          b.onclick = () => {
            if (n === answer) return shop();
            const pad = $('grownup-digits');
            pad.classList.remove('wrong');
            void pad.offsetWidth; // shake again
            pad.classList.add('wrong');
            check();
          };
          return b;
        }));
      };
      const shop = async () => {
        $('grownup-check').hidden = true;
        $('grownup-shop').hidden = false;
        $('grownup-offer').hidden = unlock.open;
        $('grownup-paid').hidden = !unlock.open;
        if (!unlock.open) $('grownup-price').textContent = await unlock.price();
      };
      const ask = (how, sorry) => async () => {
        const buttons = [$('grownup-buy'), $('grownup-restore')];
        if (buttons[0].disabled) return;
        buttons.forEach((b) => (b.disabled = true));
        news('One moment…');
        try {
          if (await unlock[how]()) return finish(true);
          news(sorry);
        } catch {
          const missing = how === 'buy' && unlock.offered && !(await unlock.offered());
          news(missing ? 'The store can\'t find this purchase right now. Nothing was charged. Please try again later.'
            : how === 'buy' ? 'That didn\'t go through, and nothing was charged.' : sorry);
        }
        buttons.forEach((b) => (b.disabled = false));
      };
      news('');
      $('grownup-check').hidden = false;
      $('grownup-shop').hidden = true;
      check();
      $('grownup-close').onclick = () => finish(false);
      $('grownup-buy').onclick = ask('buy', 'That didn\'t go through, and nothing was charged.');
      $('grownup-restore').onclick = ask('restore', 'No earlier purchase was found for this account.');
      grown.onclose = () => grown.open || finish(false);
      grown.showModal();
    });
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
