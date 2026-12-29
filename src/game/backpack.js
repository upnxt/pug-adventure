// The snacks the pug is carrying for later: steaks off the grill, biscuits from the golden plane
// and the bushes, and a sandwich and some cheese out of the picnic basket.

export const SNACKS = ['steak', 'treat', 'sandwich', 'snackcheese'];

export class Backpack {
  items = [];

  add(kind) {
    if (SNACKS.includes(kind)) this.items.push(kind);
  }

  /** Takes one out, if there's one in there. */
  take(kind) {
    const i = this.items.indexOf(kind);
    if (i < 0) return false;
    this.items.splice(i, 1);
    return true;
  }

  count(kind) {
    return this.items.filter((k) => k === kind).length;
  }

  get empty() {
    return this.items.length === 0;
  }

  save() {
    return [...this.items];
  }

  restore(list) {
    this.items = (Array.isArray(list) ? list : []).filter((k) => SNACKS.includes(k)).slice(0, 99);
  }
}
