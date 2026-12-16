// Finding a way round things. A fine grid says where the pug fits, A* finds a
// route, then corners that aren't needed are pulled straight.

const CELL = 0.2;

/**
 * bounds: { minX, maxX, minZ, maxZ }
 * solids: circles { x, z, r } and boxes { x, z, hx, hz }
 * girth: how much room the pug needs on each side
 */
export function createPaths(bounds, solids, girth) {
  const cols = Math.round((bounds.maxX - bounds.minX) / CELL) + 1;
  const rows = Math.round((bounds.maxZ - bounds.minZ) / CELL) + 1;

  const free = (x, z) => {
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false;
    return solids.every((s) => {
      if (s.r !== undefined) return Math.hypot(x - s.x, z - s.z) >= s.r + girth;
      const dx = Math.max(0, Math.abs(x - s.x) - s.hx), dz = Math.max(0, Math.abs(z - s.z) - s.hz);
      return Math.hypot(dx, dz) >= girth;
    });
  };

  const at = (i) => ({ x: bounds.minX + (i % cols) * CELL, z: bounds.minZ + Math.floor(i / cols) * CELL });
  const open = Array.from({ length: cols * rows }, (_, i) => free(at(i).x, at(i).z));

  /** The closest spot to a point where the pug fits. */
  const nearest = (x, z) => {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < open.length; i++) {
      if (!open[i]) continue;
      const p = at(i), d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) [best, bestD] = [i, d];
    }
    return best;
  };

  const clear = (a, b) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
    for (let s = 1; s < steps; s++) {
      if (!free(a.x + ((b.x - a.x) * s) / steps, a.z + ((b.z - a.z) * s) / steps)) return false;
    }
    return true;
  };

  /** Points to walk through, ending as near to the goal as the pug can get. Null if cut off. */
  function find(from, to) {
    const start = nearest(from.x, from.z), end = nearest(to.x, to.z);
    const cost = new Float32Array(open.length).fill(Infinity);
    const came = new Int32Array(open.length).fill(-1);
    const done = new Uint8Array(open.length);
    const goal = at(end);
    const guess = (i) => Math.hypot(at(i).x - goal.x, at(i).z - goal.z);
    const heap = new Heap();
    cost[start] = 0;
    heap.push(start, guess(start));

    while (heap.size) {
      const i = heap.pop();
      if (i === end) break;
      if (done[i]) continue;
      done[i] = 1;
      const c = i % cols, r = Math.floor(i / cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc, nr = r + dr, n = nr * cols + nc;
          if ((!dr && !dc) || nc < 0 || nr < 0 || nc >= cols || nr >= rows || !open[n]) continue;
          if (dr && dc && !(open[r * cols + nc] && open[nr * cols + c])) continue; // no squeezing past corners
          const next = cost[i] + CELL * Math.hypot(dr, dc);
          if (next < cost[n]) {
            cost[n] = next;
            came[n] = i;
            heap.push(n, next + guess(n));
          }
        }
      }
    }
    if (start !== end && came[end] < 0) return null;

    const cells = [free(to.x, to.z) ? { x: to.x, z: to.z } : goal];
    for (let i = came[end]; i >= 0 && i !== start; i = came[i]) cells.push(at(i));
    cells.reverse();

    const path = [];
    let here = { x: from.x, z: from.z };
    for (let i = 0; i < cells.length; ) {
      let far = i;
      for (let j = cells.length - 1; j > i; j--) {
        if (clear(here, cells[j])) {
          far = j;
          break;
        }
      }
      here = cells[far];
      path.push(here);
      i = far + 1;
    }
    return path;
  }

  return { find, free };
}

class Heap {
  #items = [];
  get size() {
    return this.#items.length;
  }
  push(value, rank) {
    const h = this.#items;
    h.push([rank, value]);
    for (let i = h.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if (h[up][0] <= h[i][0]) break;
      [h[up], h[i]] = [h[i], h[up]];
      i = up;
    }
  }
  pop() {
    const h = this.#items, top = h[0], last = h.pop();
    if (h.length) {
      h[0] = last;
      for (let i = 0; ; ) {
        let low = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < h.length && h[k][0] < h[low][0]) low = k;
        if (low === i) break;
        [h[low], h[i]] = [h[i], h[low]];
        i = low;
      }
    }
    return top[1];
  }
}
