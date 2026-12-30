// The yard and the street are free. One payment, made by a grown-up, opens the other six worlds.
// Only the phone apps ask: the website stays open to everyone.
import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { note } from './telemetry.js';

/** The one thing for sale. It has to be set up with this exact id in App Store Connect and the Play Console. */
export const PRODUCT = 'com.blindsignals.olliesadventure.allworlds';
export const FREE = ['yard', 'street'];
export const PRICE = '$1.99'; // shown only until the store says what it costs where they live
export const KEY = 'pug-unlocked';

/** Whether any of these purchases is the unlock, still paid for. */
export function owns(purchases, android = false) {
  return (purchases ?? []).some((p) => p.productIdentifier === PRODUCT && !p.revocationDate && (!android || p.purchaseState === '1'));
}

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/**
 * The grown-up check: a number written as a word, tapped from all nine digits. A child who can't read
 * yet can only guess, and a wrong guess means a new number.
 */
export function makeCheck(random = Math.random) {
  const answer = 1 + Math.floor(random() * 9);
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  return { word: WORDS[answer - 1], answer, digits };
}

/** The App Store or Google Play. */
function realStore() {
  const android = Capacitor.getPlatform() === 'android';
  const mine = async () => {
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP, onlyCurrentEntitlements: true });
    return owns(purchases, android);
  };
  return {
    async price() {
      const { product } = await NativePurchases.getProduct({ productIdentifier: PRODUCT, productType: PURCHASE_TYPE.INAPP });
      return product.priceString;
    },
    async buy() {
      const done = await NativePurchases.purchaseProduct({ productIdentifier: PRODUCT, productType: PURCHASE_TYPE.INAPP });
      return done?.productIdentifier === PRODUCT && (!android || done.purchaseState === '1') ? true : mine();
    },
    async restore() {
      await NativePurchases.restorePurchases();
      return mine();
    },
    owned: mine,
  };
}

/** For trying it all out in a browser: add ?store=pretend (only while building the game). */
export function pretendStore({ wait = 600, works = true } = {}) {
  let paid = false;
  const later = (v) => new Promise((done, fail) => setTimeout(() => (v instanceof Error ? fail(v) : done(v)), wait));
  return {
    price: () => later('$1.99'),
    buy: async () => later(works ? (paid = true) : new Error('cancelled')),
    restore: () => later(paid),
    owned: () => later(paid),
  };
}

export class Unlock {
  #storage;

  /** With no store, everything is open. */
  constructor(store, storage) {
    this.store = store;
    this.#storage = storage;
    this.open = !store || this.#read() === 'yes';
  }

  static forHere(storage) {
    if (Capacitor.isNativePlatform()) return new Unlock(realStore(), storage);
    if (import.meta.env?.DEV && new URLSearchParams(location.search).get('store') === 'pretend') return new Unlock(pretendStore(), storage);
    return new Unlock(null, storage);
  }

  locked(place) {
    return !this.open && !FREE.includes(place);
  }

  #read() {
    try {
      return this.#storage.getItem(KEY);
    } catch {
      return null;
    }
  }

  #keep(yes) {
    if (!yes) return false;
    this.open = true;
    try {
      this.#storage.setItem(KEY, 'yes');
    } catch {
      // the store still remembers: restoring brings it back
    }
    return true;
  }

  async price() {
    try {
      return (await this.store.price()) || PRICE;
    } catch {
      return PRICE;
    }
  }

  /** Can the store find the purchase at all? Not until it's set up and live in the store. */
  async offered() {
    try {
      return !!(await this.store.price());
    } catch {
      return false;
    }
  }

  async buy() {
    note('unlock tapped');
    try {
      const yes = this.#keep(await this.store.buy());
      note(yes ? 'unlock bought' : 'unlock not bought');
      return yes;
    } catch (e) {
      note('unlock failed', { why: String(e?.message ?? e).slice(0, 80) });
      throw e;
    }
  }

  async restore() {
    const yes = this.#keep(await this.store.restore());
    note(yes ? 'unlock restored' : 'nothing to restore');
    return yes;
  }

  /**
   * Bought on another phone, or before the app was put back? Quietly ask the store. It only ever opens
   * worlds: a store that can't be reached, or is slow to wake up, never takes them away mid-game.
   */
  async check() {
    if (this.open || !this.store) return;
    try {
      this.#keep(await this.store.owned());
    } catch {
      // try again next time
    }
  }
}
