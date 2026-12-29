// Remembers the game between visits, in this browser only. Nothing is sent anywhere.
import { SMELLS } from './story.js';

export const KEY = 'pug-save';
const VERSION = 1;
const WORN = ['honey', 'wool', 'mud', 'muddywool'];

/** Where browsers keep things. Some refuse as soon as you look at it, so only look when needed. */
export const drawer = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k),
};

/** Everything worth keeping, as plain data. */
export const pack = (story, { x, z, turn, wearing }) => ({
  v: VERSION,
  place: story.place,
  at: [x, z, turn].map((n) => +n.toFixed(2)),
  found: [...story.found],
  did: [...story.did],
  sniffed: story.sniffed,
  followed: story.followed,
  wearing: wearing ?? null,
});

/** What was saved, or null. Anything that doesn't make sense is left out. */
export function unpack(text, places) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (data?.v !== VERSION || !places.includes(data.place)) return null;
  const list = (a) => (Array.isArray(a) ? a.filter((s) => typeof s === 'string') : []);
  const at = Array.isArray(data.at) && data.at.length === 3 && data.at.every(Number.isFinite) ? data.at : null;
  const did = list(data.did);
  let wearing = WORN.includes(data.wearing) ? data.wearing : null;
  if (/wool/.test(wearing) && !did.includes('woolly')) wearing = null; // it was about to fall off
  // The backpack and the tricks are checked by whoever restores them
  return { place: data.place, at, found: list(data.found).filter((id) => Object.hasOwn(SMELLS, id)), did, sniffed: data.sniffed === true, followed: data.followed === true, wearing, ...(data.pack !== undefined && { pack: data.pack }), ...(data.school !== undefined && { school: data.school }) };
}

export class Save {
  #last = null;
  #over = false;

  constructor(storage) {
    this.storage = storage;
  }

  read(places) {
    try {
      return unpack(this.storage.getItem(KEY), places);
    } catch {
      return null; // private browsing: it just won't be remembered
    }
  }

  write(data) {
    if (this.#over) return;
    const text = JSON.stringify(data);
    if (text === this.#last) return;
    this.#last = text;
    try {
      this.storage.setItem(KEY, text);
    } catch {
      // as above
    }
  }

  /** Forget everything, and don't write it straight back on the way out. */
  clear() {
    this.#over = true;
    try {
      this.storage.removeItem(KEY);
    } catch {
      // as above
    }
  }
}
