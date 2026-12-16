// Dev only: drive the game from the console with real pointer events, faster
// than real time. Loaded by main.js in development, never in a build.
export function playtest(game) {
  const canvas = document.querySelector('#stage');
  const run = async (seconds) => {
    game.hold();
    for (let i = 0; i < seconds * 60; i++) {
      game.frame(1 / 60);
      for (let k = 0; k < 4; k++) await null;
    }
  };
  const send = (type, [x, y]) => canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, isPrimary: true, button: 0, pointerId: 1, bubbles: true }));
  /** Tap a point in the world. False if it's off screen. */
  const tap = (x, y, z) => {
    const p = game.toScreen(new game.THREE.Vector3(x, y, z));
    if (p[0] < 0 || p[0] > innerWidth || p[1] < 0 || p[1] > innerHeight) return false;
    send('pointerdown', p);
    send('pointerup', p);
    return true;
  };
  const tools = {
    run,
    tap,
    tapThing: (id) => tap(...game.place.things[id].hit.position.toArray()),
    async until(check, limit = 25) {
      let t = 0;
      for (; !check() && t < limit; t += 0.1) {
        await run(0.1);
        await new Promise((r) => setTimeout(r)); // let fades and stickers finish
      }
      return +t.toFixed(1);
    },
    state: () => ({
      at: game.pug.position.toArray().map((v) => +v.toFixed(2)),
      found: [...game.story.found],
      place: game.story.place,
      did: [...game.story.did],
      action: game.pug.action?.name,
    }),
  };
  // Keep getters like `place` live
  return Object.defineProperties(tools, Object.getOwnPropertyDescriptors(game));
}
