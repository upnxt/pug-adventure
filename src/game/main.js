import * as THREE from 'three';
import { loadPug } from '../pug/pug.js';
import { Particles, sneezeMist, sprayFrom } from '../pug/spray.js';
import { Sound } from '../sound/sound.js';
import { createStage, fitCamera } from '../stage.js';
import { Beyond } from './beyond.js';
import { Farm } from './farm.js';
import { Forest } from './forest.js';
import { Home } from './home.js';
import { Hud } from './hud.js';
import { takePictures } from './pictures.js';
import { Ocean } from './ocean.js';
import { PugEyes } from './pugeyes.js';
import { Park } from './park.js';
import { BUDGETS, Pace } from './pace.js';
import { loadKit } from './place.js';
import { lineUp } from './people.js';
import { Planes } from './planes.js';
import { BLUE, YELLOW, makeBaby } from './puppy.js';
import { Save, drawer, pack, KEY } from './save.js';
import { keepSafe, startPhone } from './phone.js';
import { Unlock, KEY as UNLOCKED } from './unlock.js';
import { note, startTelemetry } from './telemetry.js';
import { School } from './tricks.js';
import { Backpack, SNACKS } from './backpack.js';
import { Shops } from './shops.js';
import { SMELLS, Story } from './story.js';
import { Squirrel } from './squirrel.js';
import { Street } from './street.js';
import { Trails } from './trails.js';
import { Treats, ZOOM } from './treats.js';
import { Walker } from './walker.js';
import { Yard } from './yard.js';

const HOLD = 420; // ms on the pug before it counts as a big sniff
const SLEEPY = 20; // seconds without a touch before the pug has a nap
const STUCK = 8; // seconds of nothing before the finger comes back
const REMIND = 11; // seconds of nothing before the pug thinks about what's next
const VIEW = new THREE.Vector3(20, 16.4, 20);
const SWIRL = '#ff5fa2';
const SUNSHINE = 1.7;
const AMBIENCE = 0.45; // the same as in stage.js
const DAYLIGHT = { sky: '#f4f8ff', ground: '#e2d3b8', strength: 1.7 };

// The loading screen's bar follows the models as they arrive, and creeps on in between
const loading = document.querySelector('#loading');
const bar = loading?.querySelector('.bar i');
let loaded = 0.04;
const showLoaded = (u) => {
  loaded = Math.max(loaded, Math.min(u, 1));
  if (bar) bar.style.width = `${(loaded * 100).toFixed(1)}%`;
  loading?.setAttribute('aria-valuenow', String(Math.round(loaded * 100)));
};
THREE.DefaultLoadingManager.onProgress = (_url, done, total) => showLoaded(0.05 + 0.8 * (done / total));
const creep = setInterval(() => showLoaded(loaded + (0.9 - loaded) * 0.03), 150);

startTelemetry(); // first, so it hears about anything that goes wrong while loading
const canvas = document.querySelector('#stage');
const { renderer, scene, camera, sun, ambient } = createStage(canvas, 11);
const [kit, pug, blue, yellow] = await Promise.all([loadKit(), loadPug(), loadPug(), loadPug()]);
const babies = { blue: makeBaby(blue, BLUE), yellow: makeBaby(yellow, YELLOW) };
const pictures = takePictures(kit, pug, babies, lineUp(kit));
scene.add(pug);

const story = new Story();
const sound = new Sound();
const walker = new Walker(pug);
const trails = new Trails();
const eyes = new PugEyes(pug);
const fx = {
  mist: sneezeMist(),
  dirt: new Particles(120, { color: '#8f6749', size: 0.05, gravity: 9, drag: 1 }),
  petals: new Particles(60, { color: '#b08fe0', size: 0.04, gravity: 1.4, drag: 3 }),
  water: new Particles(160, { color: '#d9f1fb', size: 0.03, gravity: 6, drag: 0.3 }),
  dust: new Particles(80, { color: '#e9e2d6', size: 0.07, gravity: 2, drag: 2.5 }),
  leaves: new Particles(90, { color: '#ffffff', size: 0.07, gravity: 2.2, drag: 2.4 }),
  sparks: new Particles(110, { color: '#ffd75e', size: 0.035, gravity: 2, drag: 3 }),
  hay: new Particles(120, { color: '#efcd62', size: 0.05, gravity: 4, drag: 2 }),
  mud: new Particles(80, { color: '#6d4a36', size: 0.055, gravity: 9, drag: 0.8 }),
  smoke: new Particles(50, { color: '#8f8a8c', size: 0.1, gravity: -0.5, drag: 1.5 }),
  confetti: new Particles(300, { color: '#ffffff', size: 0.06, gravity: 1.7, drag: 2.3, paper: true }),
  stink: new Particles(70, { color: '#ffffff', size: 0.13, gravity: -0.25, drag: 1.5 }),
  fluff: new Particles(110, { color: '#fffaf0', size: 0.06, gravity: 1.2, drag: 2.6 }),
  honey: new Particles(40, { color: '#f9ac2c', size: 0.05, gravity: 8, drag: 1 }),
  crumbs: new Particles(90, { color: '#ffffff', size: 0.032, gravity: 8, drag: 1 }),
  hearts: new Particles(30, { color: SWIRL, size: 0.07, gravity: -0.6, drag: 2 }),
};
scene.add(trails, ...Object.values(fx));
const hud = new Hud({ pictures, pug, sound, onSniff: () => bigSniff(), onRestart: () => startOver() });

// Snacks for later, and the tricks they teach
const backpack = new Backpack(), school = new School();

// What places can use to make things happen
const game = {
  // Turn round towards whoever's playing, `off` radians to one side
  faceYou: (off = 0) => {
    const toward = Math.atan2(VIEW.x, VIEW.z) + off;
    return Promise.race([pug.faceTo(Math.atan2(-Math.cos(toward), Math.sin(toward))), new Promise((ok) => setTimeout(ok, 2500))]);
  },
  askForTrick: (who, done) => askForTrick(who, done),
  school, collect: (kind, at) => collect(kind, at), popTreat: (at, kind, clear) => treats.pop(at, place, kind, clear), pug, babies, walker, story, hud, sound, fx, found, celebrate, showTrail, setScripted, enter, finish: () => (note('ending reached', { stickers: story.found.size }), hud.ending(story)), get scripted() { return scripted; } };
const places = { yard: new Yard(kit, game), street: new Street(kit, game), park: new Park(kit, game), shops: new Shops(kit, game), farm: new Farm(kit, game), ocean: new Ocean(kit, game), forest: new Forest(kit, game), home: new Home(kit, game) };
for (const p of Object.values(places)) p.bake();
// Past the street, one of the babies is hiding somewhere in each place
for (const [name, colour] of [['park', 'blue'], ['shops', 'yellow'], ['ocean', 'yellow'], ['forest', 'blue']]) { // the farm's is in the barn
  places[name].hideBaby(babies[colour], colour === 'blue' ? 'puppy' : 'puppy2');
}
let place = null;

const squirrel = new Squirrel(kit.getObjectByName('squirrel').clone(), { pug, sound, fx, onTap: () => chase() });
squirrel.settle(places.yard.things.tree, places.yard);
squirrel.onCaught = () => {
  pursuit = null;
  hud.think(['squirrel', 'heart'], 3);
  celebrate();
};
squirrel.onLeave = () => hud.think(['squirrel', 'heart'], 3);
scene.add(squirrel);
game.squirrel = squirrel;

const treats = new Treats(Object.fromEntries(['treat', 'sandwich', 'snackcheese'].map((k) => [k, kit.getObjectByName(k)])), { pug, sound, fx, onCollect: (kind, at) => collect(kind, at) });
const planes = new Planes({ plain: kit.getObjectByName('plane').clone(), golden: kit.getObjectByName('goldplane').clone() }, {
  sound,
  onPlane: () => hatePlane(),
  onGolden: () => lovePlane(),
  onDrop: (from) => treats.drop(from, place),
});
scene.add(planes.plain, planes.golden, treats);

// Each new order from the player replaces the one before it
let order = 0;
let scripted = false; // some moments play out by themselves
let errand = false; // on its way to something, or busy with it
let pursuit = null; // { left, again }: running after the squirrel
let untouched = 0; // how long since the player did anything
let lastTouch = performance.now(); // and when that was, by the clock
let dreaming = 0;
let quiet = 0; // how long since anything happened
let barking = false, sniffAfterBark = false; // at a plane, and whether a sniff is waiting till it's gone
let played = false; // whether they've found out how to get about

function setScripted(on) {
  scripted = on;
  hud.setSniffable(!on);
}

let daylight = DAYLIGHT.strength; // before any gloom

/** `at` is exactly where, for picking up from last time: [x, z, turn]. */
function arrive(name, from, at = null) {
  if (place) {
    place.left?.();
    scene.remove(place);
  }
  squirrel.home();
  pug.takeOff();
  pug.swimming = 0;
  treats.clear();
  pursuit = null;
  place = places[name];
  story.place = name;
  walker.stop();
  walker.place = place;
  scene.add(place);
  scene.background.set(place.sky);
  document.body.style.background = place.sky;
  sun.color.set(place.sun.color);
  const { sky, ground, strength } = place.ambient ?? DAYLIGHT;
  ambient.color.set(sky);
  ambient.groundColor.set(ground);
  daylight = strength;
  const start = at ? { x: at[0], z: at[1], turn: at[2] } : place.starts[from];
  pug.position.set(start.x, place.heightAt(start.x, start.z), start.z);
  pug.rotation.y = start.turn;
  trails.clear();
  sound.hushLoops();
  sound.music(name);
  hud.hush();
  hud.refresh(story);
  stopAsking();
  if (place.indoors) planes.away();
  place.refillNooks();
  place.arrived?.();
  eye.copy(eyeGoal());
  eyes.snap();
  showBeyond();
}

/** Go somewhere else, coming in from `from`. */
async function enter(name, from) {
  setScripted(true);
  if (unlock.locked(name) && !(await hud.askToUnlock(unlock))) {
    note('locked area turned back', { area: name });
    setScripted(false); // back to playing where they are
    quiet = 0;
    return;
  }
  order++;
  errand = false;
  await hud.fade(true);
  arrive(name, from);
  await drawn(); // the first look at somewhere new takes a moment, so keep it covered
  await hud.fade(false);
  setScripted(false);
  quiet = REMIND - 1.5;
  note('area reached', { area: name, stickers: story.found.size, tricks: school.known?.length ?? 0 });
}

/** Once a couple of frames have been drawn, or soon anyway if nobody's looking. */
const drawn = () => new Promise((done) => {
  setTimeout(done, 400);
  requestAnimationFrame(() => requestAnimationFrame(done));
});

/** After the squirrel! Good for a few seconds, then it needs another tap. */
function chase() {
  if (scripted || squirrel.state !== 'loose') return;
  order++;
  errand = false;
  pug.excite(0.15);
  pursuit = { left: 3.5, again: 0, order };
}

function keepChasing(dt) {
  if (!pursuit) return;
  pursuit.left -= dt;
  pursuit.again -= dt;
  if (pursuit.order !== order || pursuit.left <= 0 || squirrel.state !== 'loose') {
    pursuit = null;
    return;
  }
  if (pursuit.again > 0) return;
  pursuit.again = 0.3;
  walker.goTo(squirrel.position);
}

async function walkTo(point) {
  if (scripted) return;
  const mine = ++order;
  played = true;
  game.heading = null;
  errand = false;
  story.followed ||= story.sniffed;
  if (place.shortcut) { // some places have quicker ways down
    walker.stop();
    await place.shortcut(point);
    if (mine !== order) return;
  }
  walker.goTo(point);
}

// --- Snacks and tricks -----------------------------------------------------------

/** Into the backpack it goes, flying there from where it was. */
function collect(kind, at) {
  backpack.add(kind);
  sound.play('pop', { pitch: 1.25 });
  hud.collect(kind, toScreen(at), backpack);
  remember();
}

/** The backpack's open: it has a think about which snack it fancies, out of what's in there. */
let wanted = null;
function askForSnack() {
  const kinds = SNACKS.filter((k) => backpack.count(k) > 0);
  if (!kinds.length || tricking || scripted) return;
  wanted = kinds[Math.floor(Math.random() * kinds.length)];
  pug.wake();
  pug.excite(0.3);
  hud.think([wanted], 6);
}

/**
 * A snack out of the backpack. The one it asked for: a trick for it (sometimes a brand
 * new one), and then it's eaten. Any other: no thank you, it's still waiting for the one
 * it wants. Returns whether it was taken.
 */
let tricking = false;
function giveSnack(kind) {
  if (tricking || scripted || pug.swimming > 0 || place.riding || !backpack.count(kind)) return false;
  if (wanted && kind !== wanted) {
    sound.play('snort');
    pug.perform('flinch');
    hud.think([kind, 'no'], 1.6);
    const still = wanted;
    setTimeout(() => wanted === still && hud.think([still], 4, { quietly: true }), 1700);
    return false;
  }
  backpack.take(kind);
  wanted = null;
  tricking = true;
  hud.showPack(backpack);
  showOff(kind).finally(() => {
    tricking = false;
    remember();
  });
  return true;
}

/** A trick it already knows, picked from the notebook: no snack needed. */
function doTrick(trick) {
  if (tricking || scripted || pug.swimming > 0 || place.riding || !school.knows(trick)) return;
  tricking = true;
  perform(trick).finally(() => {
    tricking = false;
    audience();
  });
}

// Somebody wants to see a trick. The hand shows where to find one (or, with none
// learned yet, the backpack: a snack teaches one), and `done` once there's been a trick near them
let asking = null;
function askForTrick(who, done) {
  stopAsking();
  const { known } = school, trick = known.length ? known[Math.floor(Math.random() * known.length)] : null;
  hud.think([who.name, 'arrow', `trick_${trick ?? 'sit'}`], 3.5);
  asking = { who, done, trick, pointed: false };
  if (trick && !hud.trickNews) {
    hud.trickNews = trick;
    hud.refreshTricks(school);
    asking.pointed = true;
  }
}

function stopAsking() {
  if (asking?.pointed && hud.trickNews === asking.trick) {
    hud.trickNews = null;
    hud.refreshTricks(school);
  }
  asking = null;
}

/** Just done a trick: was anyone who asked for one watching? */
function audience() {
  const a = asking;
  if (!a || a.who.parent !== place && a.who.parent?.parent !== place) return;
  const { x, z } = a.who.getWorldPosition(new THREE.Vector3());
  if (Math.hypot(pug.position.x - x, pug.position.z - z) > 3) return;
  stopAsking();
  a.done();
}

const CONFETTI = ['#f2767a', '#ffcb55', '#6bb3e0', '#8fcf7f', '#c79be6', '#ffffff'];

/** Turns to whoever's watching and does it. */
async function perform(trick, learned = false) {
  ++order;
  game.heading = null;
  errand = false;
  walker.stop();
  pug.wake();
  pug.excite(0.6);
  // Turned a little to one side of whoever's watching, so a lifted paw isn't hidden behind its chest
  // (a paw held out reads best from one side, a paw waved up high from the other)
  if (!eyes.on) {
    const toward = Math.atan2(VIEW.x, VIEW.z) + (trick === 'wave' ? 0.4 : -0.4);
    await Promise.race([pug.faceTo(Math.atan2(-Math.cos(toward), Math.sin(toward))), new Promise((ok) => setTimeout(ok, 2500))]);
  }
  await pug.perform(trick);
  if (learned) { // something new! Confetti, and a cheer
    note('trick learned', { trick, area: story.place });
    sound.play('hooray');
    sound.play('found');
    for (const color of CONFETTI) fx.confetti.emit(12, pug.position.clone().setY(1.6), new THREE.Vector3(0, 2.2, 0), { wild: 4.5, life: 3, color });
  }
}

async function showOff(kind) {
  const { trick, learned } = school.feed();
  hud.think([kind, 'heart'], 1.8, { quietly: true }); // yes, that one!
  if (trick) await perform(trick, learned);
  await eatSnack(kind);
  hud.refreshTricks(school, learned ? trick : null);
  if (kind === 'treat') treats.boost(); // and a biscuit still gives you the zoomies
  if (!scripted) hud.think(learned ? [`trick_${trick}`, 'heart'] : ['heart'], learned ? 3.4 : 2.4);
  if (trick) audience();
}

/** Little animations that run with the game's clock: fn gets 0 to 1. */
const tweens = new Set();
const tween = (seconds, fn) => new Promise((done) => tweens.add({ t: 0, seconds, fn, done }));
function runTweens(dt) {
  for (const tw of tweens) {
    tw.t = Math.min(tw.seconds, tw.t + dt);
    tw.fn(tw.t / tw.seconds);
    if (tw.t >= tw.seconds) {
      tweens.delete(tw);
      tw.done();
    }
  }
}

/** Where the backpack is, out in the world: the point under it on screen, about head height. */
function fromBackpack() {
  const { left, top, width, height } = document.getElementById('pack-button').getBoundingClientRect();
  aim(left + width / 2, top + height / 2);
  const out = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.3), new THREE.Vector3());
  return out ?? pug.position.clone().add(new THREE.Vector3(1.2, 1.3, 1.2));
}

/** Tossed out of the backpack to land in front of it, with a little bounce, and gone in a few bites. */
async function eatSnack(kind) {
  const food = kit.getObjectByName(kind).clone();
  for (const part of food.children) if (/_bite\d$/.test(part.name)) part.visible = /_bite0$/.test(part.name);
  const size = kind === 'steak' ? 1.15 : 1.35;
  const CRUMBS = { steak: ['#994a33', '#e57a73'], treat: ['#e3a152', '#ad6e38'], sandwich: ['#f2dca6', '#78bf54'], snackcheese: ['#f9d453', '#fbe7a0'] };
  food.scale.setScalar(size);
  const at = pug.localToWorld(new THREE.Vector3(0.62, 0, 0)), ground = place.surfaceAt(at.x, at.z) + 0.02;
  const from = fromBackpack(), spin = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2);
  food.rotation.y = pug.rotation.y + (kind === 'steak' ? Math.PI / 2 : Math.PI); // the rest end-on, to bite from the tip
  food.position.copy(from);
  scene.add(food);
  sound.play('pop', { pitch: 1.3 });
  const high = Math.max(from.y, ground) + 1.1;
  await tween(0.7, (u) => {
    food.position.set(THREE.MathUtils.lerp(from.x, at.x, u), (1 - u) * (1 - u) * from.y + 2 * u * (1 - u) * high + u * u * ground, THREE.MathUtils.lerp(from.z, at.z, u));
    food.rotation.x = spin * Math.PI * (1 - u) * 0.9;
  });
  sound.play('plop', { volume: 0.6 });
  fx.dust.emit(5, food.position.clone().setY(ground + 0.05), new THREE.Vector3(0, 0.4, 0), { wild: 0.6, life: 0.4 });
  await tween(0.4, (u) => {
    food.position.y = ground + 0.12 * Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u); // boing, boing
    food.rotation.x = 0;
  });
  food.position.y = ground;
  await pug.perform('eat', {
    onProgress: (t) => place.eat(food, t, { crumbs: CRUMBS[kind] }),
  });
  scene.remove(food);
}

async function bigSniff() {
  if (barking) return void (sniffAfterBark = true);
  if (scripted || pug.action?.name === 'bigSniff') return;
  order++;
  game.heading = null;
  errand = false;
  walker.stop();
  await pug.perform('bigSniff');
  story.sniffed = true;
  sound.play('scent');
  for (const id of story.trails) showTrail(id);
  hud.think(story.thought);
}

function showTrail(id, seconds) {
  const path = place.paths.find(pug.position, place.standBy(id, pug.position));
  if (!path) return;
  const { x, z } = place.things[id];
  trails.show(id, [{ x, z }, ...path.reverse(), pug.position], SMELLS[id]?.color ?? SWIRL, seconds);
}

/** Remember a smell. True if it's a new one. */
function found(id) {
  const isNew = story.find(id);
  trails.fade(id);
  if (isNew) {
    note('sticker found', { sticker: id, area: story.place, stickers: story.found.size });
    hud.sticker(id);
    hud.refresh(story);
  }
  return isNew;
}

/** The pug hates planes. Nothing else matters until it's gone. */
async function hatePlane() {
  pug.wake();
  game.heading = null;
  setScripted(true);
  order++;
  walker.stop();
  hud.think(['plane', 'mad'], 3.4);
  hud.setSniffable(true); // the button stays: a sniff tapped now happens once it's done barking
  barking = true;
  await pug.perform('barkAtPlane');
  sound.play('snort'); // and don't come back
  barking = false;
  setScripted(false);
  if (sniffAfterBark) {
    sniffAfterBark = false;
    bigSniff();
  }
}

/** ...but this one is different. */
function lovePlane() {
  pug.wake();
  pug.excite(0.5);
  sound.play('scent');
  sound.play('yip');
  hud.think(['goldplane', 'heart', 'treat'], 3.6);
}

async function celebrate() {
  pug.excite(0.45);
  await pug.perform('spin');
}

async function visit(id) {
  if (scripted) return;
  const mine = ++order;
  played = true;
  story.followed ||= story.sniffed;
  const here = place;
  errand = true;
  game.heading = id;
  try {
    await doErrand(id, here, mine);
  } finally {
    if (mine === order) errand = false;
    if (game.heading === id && mine === order) game.heading = null;
  }
}

async function doErrand(id, here, mine) {
  const { via } = here.things[id];
  if (via && pug.position.x < via.x - 0.5 && (!(await walker.goTo(via)) || mine !== order)) return;
  if (here.shortcut) {
    walker.stop();
    await here.shortcut(here.standBy(id, pug.position));
    if (mine !== order) return;
  }
  if (!(await walker.goTo(here.standBy(id, pug.position)))) return;
  if (mine !== order || !(await walker.face(here.things[id])) || mine !== order) return;
  if (here.special[id]) return here.special[id]();

  await pug.sniff(SMELLS[id].strength);
  if (!found(id)) hud.think([SMELLS[id].pic], 2);
}

let lastStep = 0;
pug.onCue = (name, volume) => {
  if (name === 'step') { // tiny feet can outrun the ear
    if (time - lastStep < 0.085) return;
    lastStep = time;
  }
  sound.play(name, { volume });
};
pug.onSneeze = () => {
  sprayFrom(pug, fx.mist);
  place.sneezed?.();
};

// --- Taps ---------------------------------------------------------------------

const ray = new THREE.Raycaster();
const pugHit = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
pugHit.position.set(0.15, 0.6, 0);
pug.add(pugHit);

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.17, 0.23, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0, depthWrite: false }),
);
ring.renderOrder = 3; // on top of water
scene.add(ring);

/** Point the ray at a spot on the screen. */
function aim(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), eyes.on ? eyes.camera : camera);
}

/** What's under the finger: the pug, a thing, or a spot on the ground. */
function under(e) {
  aim(e.clientX, e.clientY);
  const [hit] = ray.intersectObjects([pugHit, ...treats.hits, ...place.tappable], false);
  // A snack half hidden by its bush, or by the pug's bottom, is still the snack. Over the pug
  // it only wins when the tap is right on it, so patting him beside one still works
  const [snack] = hit && !hit.object.userData.onTap ? ray.intersectObjects(treats.hits, false) : [];
  const onIt = snack && ray.ray.distanceToPoint(snack.object.getWorldPosition(new THREE.Vector3())) < 0.35;
  if (snack && (hit.object !== pugHit || onIt)) return { tap: snack.object.userData.onTap };
  if (hit?.object.userData.onTap) return { tap: hit.object.userData.onTap };
  if (hit) return hit.object === pugHit ? { pug: true } : { thing: hit.object.userData.thing };
  const ground = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  const { minX, maxX, minZ, maxZ } = place.bounds;
  if (eyes.on) {
    // From down here most of the screen is far away, or sky: just head that way
    const { x, z } = pug.position, { direction } = ray.ray;
    const far = Math.min(12, ground ? Math.hypot(ground.x - x, ground.z - z) : 12), flat = Math.hypot(direction.x, direction.z) || 1;
    const to = far < 12 ? ground : new THREE.Vector3(x + (direction.x / flat) * far, 0, z + (direction.z / flat) * far);
    return { ground: to.set(THREE.MathUtils.clamp(to.x, minX, maxX), 0, THREE.MathUtils.clamp(to.z, minZ, maxZ)) };
  }
  const near = ground && ground.x > minX - 1.2 && ground.x < maxX + 1.2 && ground.z > minZ - 1.2 && ground.z < maxZ + 1.2;
  return near ? { ground } : {};
}

let press = null;
const endPress = () => {
  clearTimeout(press?.timer);
  press = null;
};

for (const type of ['pointerdown', 'keydown']) {
  addEventListener(type, () => {
    untouched = 0;
    lastTouch = performance.now();
    if (pug.asleep) hud.hush();
    pug.wake();
  }, { capture: true });
}

// On the skateboard the player steers just by sliding: the cursor for a mouse or
// trackpad, no button needed, or a finger on a touch screen. A tap hops off.
let slide = null; // where they're pointing, in pixels
let touch = null; // a press that might turn out to be a tap
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function steer() {
  if (!place.riding) return;
  if (keys.size && eyes.on) {
    // On and on, turning a little or a lot
    const { ahead, turn } = held(), way = place.skate.heading + turn * 1.1;
    const far = ahead < 0 ? 0 : ahead ? 3.2 : 1.6;
    return place.steer(new THREE.Vector3(place.skate.x + Math.cos(way) * far, 0, place.skate.z - Math.sin(way) * far));
  }
  if (!slide) return place.steer(null);
  if (eyes.on) {
    // Left and right to turn, up for faster, down at the bottom to stop
    const across = (slide.x / innerWidth) * 2 - 1, up = 1 - slide.y / innerHeight;
    const way = place.skate.heading - across * 1.2, far = THREE.MathUtils.clamp((up - 0.12) * 5.5, 0, 3.4);
    return place.steer(new THREE.Vector3(place.skate.x + Math.cos(way) * far, 0, place.skate.z - Math.sin(way) * far));
  }
  aim(slide.x, slide.y);
  place.steer(ray.ray.intersectPlane(floor, new THREE.Vector3()));
}

canvas.addEventListener('pointermove', (e) => {
  if (!e.isPrimary) return;
  slide = { x: e.clientX, y: e.clientY };
  if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 12) touch.moved = true;
});
canvas.addEventListener('pointerleave', () => { slide = null; });
addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') slide = null; // finger up: coast
});

canvas.addEventListener('pointerdown', (e) => {
  if (place.tapped?.()) return; // it's busy with a game of its own
  if (place.riding) {
    if (e.isPrimary) {
      touch = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false, on: under(e) };
      slide = { x: e.clientX, y: e.clientY };
    }
    return;
  }
  touch = null;
  hud.toggleBook(false);
  hud.togglePack(false);
  if (!e.isPrimary || e.button !== 0) return;
  endPress();
  press = { on: under(e), timer: 0, x: e.clientX, y: e.clientY, looking: false };
  if (press.on.tap) { // things like bubbles pop straight away
    press.on.tap();
    press = null;
    return;
  }
  if (press.on.pug) press.timer = setTimeout(() => { press = null; bigSniff(); }, HOLD);
});
canvas.addEventListener('pointerup', async () => {
  if (touch) {
    const { moved, at, on } = touch;
    touch = null;
    if (moved || performance.now() - at > 350 || !place.riding) return;
    await place.hopOff();
    if (on.thing && on.thing !== 'skateboard') visit(on.thing);
    return;
  }
  if (!press) return; // it was held, or never ours
  const { on, looking } = press;
  endPress();
  quiet = 0;
  if (looking) return;
  if (on.pug && !story.sniffed && !scripted) {
    bigSniff(); // what the finger is asking for, and a quick tap will do
  } else if (on.pug) {
    pug.excite(0.35);
    sound.play('snort');
    if (!scripted) hud.think(story.thought);
  } else if (on.thing) {
    sound.play('tap', { volume: 0.6 });
    visit(on.thing);
  } else if (on.ground) {
    walkTo(on.ground);
    if (!scripted) {
      sound.play('tap', { volume: 0.6 });
      ring.position.set(on.ground.x, place.surfaceAt(on.ground.x, on.ground.z) + 0.03, on.ground.z);
      ring.material.opacity = 1;
    }
  }
});
canvas.addEventListener('pointercancel', () => {
  endPress();
  touch = slide = null;
});
// From above, a finger dragged across the ground is followed: lots of kids slide rather than tap
const DRAG_EVERY = 120; // ms between new places to head for
function dragTo(e) {
  if (scripted) return;
  const now = performance.now();
  if (now - (press.led ?? 0) < DRAG_EVERY) return;
  aim(e.clientX, e.clientY);
  const to = ray.ray.intersectPlane(floor, new THREE.Vector3());
  if (!to) return;
  const { minX, maxX, minZ, maxZ } = place.bounds;
  to.set(THREE.MathUtils.clamp(to.x, minX, maxX), 0, THREE.MathUtils.clamp(to.z, minZ, maxZ));
  if (press.to && press.to.distanceTo(to) < 0.25) return; // still on its way there
  press.led = now;
  press.to = to;
  walkTo(to);
}
canvas.addEventListener('pointermove', (e) => {
  if (eyes.on || !press || !e.isPrimary || press.on.tap) return;
  if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 14) return;
  if (!press.dragging) {
    press.dragging = press.looking = true; // a slide, not a tap: the finger goes nowhere when it lifts
    clearTimeout(press.timer); // and no big sniff for a drag that started on the pug
  }
  dragTo(e);
  untouched = 0;
});

// Through its eyes, dragging looks around
canvas.addEventListener('pointermove', (e) => {
  if (!eyes.on || !press || !e.isPrimary) return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  if (!press.looking && Math.hypot(dx, dy) < 12) return;
  press.looking = true;
  clearTimeout(press.timer);
  eyes.drag(dx / innerHeight, dy / innerHeight);
  Object.assign(press, { x: e.clientX, y: e.clientY });
  untouched = 0;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// The page never zooms, however it's pinched or tapped: a pinch on a phone, a pinch on a laptop's
// trackpad (it comes as a wheel with ctrl held) or a double tap would leave the game half off the screen
const noZoom = (e) => e.preventDefault();
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(type, noZoom, { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const on = under(e);
  canvas.style.cursor = on.pug || on.thing || on.tap ? 'pointer' : '';
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hud.toggleBook(false);
});

// Through its eyes, the arrow keys or WASD walk and turn, and the space bar sniffs
// whatever is in front (or hops off the skateboard)
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const keys = new Map(); // the ones held down now
const held = () => {
  const on = new Set(keys.values());
  return { ahead: on.has('up') - on.has('down'), turn: on.has('left') - on.has('right') };
};

addEventListener('keydown', (e) => {
  if (!eyes.on || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (KEYS[e.code]) {
    e.preventDefault();
    keys.set(e.code, KEYS[e.code]);
    slide = null; // the mouse lets go
    hud.toggleBook(false);
  } else if (e.code === 'Space' && !e.repeat && !(document.activeElement instanceof HTMLButtonElement)) {
    e.preventDefault();
    if (place.riding) return place.hopOff();
    const id = inFront();
    if (id) visit(id);
    else bigSniff();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// A button that's been clicked shouldn't hang on to the space bar
addEventListener('click', (e) => { if (e.detail) document.activeElement?.blur(); });

/** The nearest thing ahead of the pug, if it's close. */
function inFront() {
  const { x, z } = pug.position, way = pug.rotation.y;
  let best = null;
  for (const t of Object.values(place.things)) {
    const dx = t.x - x, dz = t.z - z, far = Math.hypot(dx, dz);
    if (!t.hit.parent || far > t.reach + 1 || (dx * Math.cos(way) - dz * Math.sin(way)) / (far || 1) < 0.5) continue;
    if (!best || far < best.far) best = { id: t.id, far };
  }
  return best?.id;
}

/** Keys held down beat whatever the pug was up to, unless it's a moment that plays by itself. */
function drive(dt) {
  const { ahead, turn } = held();
  if (!eyes.on || scripted || place.riding || !(ahead || turn)) return walker.drive(0, 0, dt);
  if (!walker.driven) {
    order++;
    game.heading = null;
    errand = false;
    pursuit = null;
    walker.stop();
    story.followed ||= story.sniffed;
  }
  untouched = 0;
  walker.drive(ahead, turn, dt);
}

// --- Every frame --------------------------------------------------------------

const eyeGoal = () => {
  const { minX, maxX, minZ, maxZ } = place.view, at = place.focus ?? pug.position;
  return new THREE.Vector3(
    THREE.MathUtils.clamp(at.x, minX, maxX),
    0.6,
    THREE.MathUtils.clamp(at.z, scripted ? minZ - 3 : minZ, maxZ),
  );
};
const eye = new THREE.Vector3();
const pace = new Pace();
const resize = () => {
  fitCamera(camera, renderer, 3.5, 2.5, BUDGETS[pace.level]);
  eyes.fit();
};
addEventListener('resize', resize);
resize();

// --- Remembering ---------------------------------------------------------------

const kept = await keepSafe(drawer, [KEY, UNLOCKED]);
const save = new Save(kept);
const unlock = Unlock.forHere(kept);
note('game opened', { area: story.place, stickers: story.found.size, unlocked: unlock.open });
unlock.check(); // bought on another phone? Opens up in the background
hud.offerGrownUps(unlock);
let saveIn = 0;

/** Never in the middle of something that plays by itself: that would be half done. */
function remember() {
  if (scripted || place.lifted) return;
  const { position, rotation, wearing } = pug;
  save.write({ ...pack(story, { x: position.x, z: position.z, turn: rotation.y, wearing }), pack: backpack.save(), school: school.save() });
}

function pickUp() {
  const was = save.read(Object.keys(places));
  if (!was) {
    backpack.add('treat'); // one to start with, to learn sitting
    return arrive('yard', 'home');
  }
  backpack.restore(was.pack);
  school.restore(was.school);
  for (const id of was.found) story.found.add(id);
  for (const thing of was.did) story.did.add(thing);
  Object.assign(story, { place: was.place, sniffed: was.sniffed, followed: was.followed || was.found.length > 0 });
  for (const p of Object.values(places)) p.restore?.(story);
  if (was.wearing) pug.wear(was.wearing);
  if (unlock.locked(was.place)) return arrive('street', 'park'); // no longer paid for: as far as it's free
  const here = places[was.place], fits = was.at && here.paths.free(was.at[0], was.at[1]);
  arrive(was.place, Object.keys(here.starts)[0], fits ? was.at : null);
  played = was.sniffed || was.found.length > 0;
}

/** Right back to the yard, with nothing smelled yet. */
async function startOver() {
  note('started over', { area: story.place, stickers: story.found.size });
  save.clear();
  await hud.fade(true);
  location.reload();
}

pickUp();
hud.offerPack(backpack, school, { onOpen: () => askForSnack(), onSnack: (kind) => giveSnack(kind), onTrick: (trick) => doTrick(trick) });
addEventListener('pagehide', remember);
addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
startPhone({ remember, closeBook: () => (hud.toggleBook(false), hud.togglePack(false)), bookOpen: () => !document.getElementById('book').hidden || hud.packOpen });

const spot = new THREE.Vector3();
const toScreen = (at) => {
  if (eyes.on) {
    // Behind it, or way off to one side? Keep to that edge of the screen
    spot.copy(at).applyMatrix4(eyes.camera.matrixWorldInverse);
    if (spot.z > -0.1) return [spot.x < 0 ? 0 : innerWidth, innerHeight * 0.4];
  }
  spot.copy(at).project(eyes.on ? eyes.camera : camera);
  return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
};

// Shows how to play without a word: tap the pug, then tap where the scent leads.
// Anyone already getting about by themselves is left alone, unless they seem stuck
const lesson = new THREE.Vector3();
function teach() {
  if (place.riding) {
    const still = place.skate.moved < 2.5; // until they've got the hang of it
    const at = eyes.on ? () => [innerWidth / 2, innerHeight * 0.6] : () => lesson.copy(pug.position).setY(pug.position.y - 0.3);
    return hud.point(still ? at : null, 'slide');
  }
  if (place.pointing) return hud.point(place.pointing);
  // A new trick: where to find it, and that it can be done again any time
  if (hud.trickNews && !scripted && !tricking) return hud.point(() => hud.trickNewsSpot);
  // Someone wants a trick, and it doesn't know one yet: a snack will teach it
  if (asking && !asking.trick && !scripted && !tricking && !backpack.empty) return hud.point(() => hud.packSpot);
  const idle = !scripted && (pug.asleep || !pug.busy) && !walker.walking;
  if (story.sniffed ? story.followed : played && quiet < STUCK) hud.point(null);
  else if (idle && !story.sniffed && eyes.on) hud.point(() => hud.sniffSpot);
  else if (idle && !story.sniffed) hud.point(() => lesson.copy(pug.position).setY(0.75));
  else if (idle && !story.followed && story.place === 'yard') hud.point(() => lesson.set(place.things.duck.x, 0.1, place.things.duck.z));
  else hud.point(null);
}

/** Left alone, the pug lies down and snores, and dreams about what it was doing. */
function nap(dt) {
  if (pug.asleep) {
    dreaming += dt;
    if (dreaming > 8 && story.sniffed) {
      dreaming = -4;
      hud.think(story.thought, 4, { quietly: true });
    }
    return;
  }
  const resting = !scripted && pug.swimming < 0.3 && !errand && !pug.busy && !walker.walking && !document.querySelector('dialog[open]');
  untouched = resting ? untouched + dt : 0;
  if (untouched < SLEEPY) return;
  untouched = 0;
  dreaming = 0;
  pug.sleep(undefined, { mayRoll: () => !squirrel.riding }); // never rolls on top of a friend
}

/** Only worth having when we can see it, so only made then. */
function showBeyond() {
  if (eyes.on && !place.beyond) place.add(place.beyond = new Beyond(place, kit));
  if (place.beyond) place.beyond.visible = eyes.on;
}

/** Whoever's talking, or whatever the pug came to see, might be up high. */
function lookingUpAt() {
  if (walker.walking || place.riding) return null;
  const { x, z } = pug.position, near = (p) => Math.hypot(p.x - x, p.z - z) < 4;
  if (hud.speech.left > 0) {
    const at = hud.speaker();
    if (near(at)) return at;
  }
  const thing = place.things[game.heading];
  return thing && near(thing.hit.position) ? thing.hit.position : null;
}

const thinker = hud.thinker;
/** First person. There's no button for this now: `__game.seeThroughEyes(true)` in development. */
function seeThroughEyes(on) {
  keys.clear();
  eyes.set(on);
  hud.thinker = on ? () => eyes.thoughts : thinker;
  hud.setEyes(on);
  showBeyond();
}

let time = 0;
let shaded = 0, shadedIn = null;
renderer.shadowMap.autoUpdate = false;
function frame(dt) {
  time += dt;
  keepChasing(dt);
  pug.zoomies = treats.zooming;
  walker.boost = (treats.zooming ? ZOOM : 1) * (1 - 0.3 * pug.swimming);
  walker.update(dt);
  drive(dt);
  pug.update(dt);
  steer();
  place.update(dt, time);
  place.updateBaby(dt);
  if (!place.lifted) pug.position.y = place.heightAt(pug.position.x, pug.position.z);
  squirrel.update(dt, story.place === 'yard');
  treats.update(dt);
  runTweens(dt);
  if (planes.isGolden && planes.t !== null && Math.random() < 0.7) fx.sparks.emit(1, planes.model.position, new THREE.Vector3(0, -0.3, 0), { wild: 1.2, life: 1 });
  trails.update(dt);
  for (const f of Object.values(fx)) f.update(dt);
  sound.update(dt, Boolean(pug.asleep));
  planes.update(dt, !place.indoors && !scripted && !errand && (pug.asleep || !pug.busy) && !pug.held && story.followed && !document.querySelector('dialog[open]'), eye);

  nap(dt);
  quiet = scripted || pug.busy || walker.walking ? 0 : quiet + dt;
  if (quiet > REMIND && story.sniffed) {
    quiet = 0;
    hud.think(story.thought);
  }
  if ((saveIn -= dt) < 0) {
    saveIn = 2;
    remember();
  }
  ring.material.opacity = Math.max(0, ring.material.opacity - dt * 1.6);
  ring.scale.setScalar(1.5 - 0.5 * ring.material.opacity);

  eye.lerp(eyeGoal(), 1 - Math.exp(-3.5 * dt));
  camera.position.copy(eye).add(VIEW);
  camera.lookAt(eye);
  const jolt = place.shake ?? 0;
  camera.position.y += 0.16 * jolt * Math.sin(time * 60);
  camera.updateMatrixWorld();
  if (eyes.on) {
    eyes.update(dt, {
      heading: place.riding ? place.skate.heading : null,
      watch: pug.action?.name === 'barkAtPlane' && planes.t !== null ? planes.model.position : null,
      high: lookingUpAt(),
      free: !scripted && !errand && !pug.busy && (walker.driven || !walker.walking) && !place.riding,
    });
    eyes.camera.position.y += 0.05 * jolt * Math.sin(time * 60);
    eyes.camera.updateMatrixWorld();
    hud.setEyes(true, Math.round(pug.drowse * 20) / 20);
  }
  const light = 1 - (place.gloom ?? 0);
  ambient.intensity = daylight * light;
  sun.intensity = SUNSHINE * light;
  scene.environmentIntensity = AMBIENCE * light;
  // Shadows are most of the drawing, and from one frame to the next they hardly change: they're
  // redrawn every other frame. The sun only moves on those frames, so the old shadows still fit
  if (++shaded % 2 === 0 || eyes.on || shadedIn !== place) {
    sun.target.position.copy(eye);
    sun.position.set(...place.sun.from).add(eye);
    renderer.shadowMap.needsUpdate = true;
    shadedIn = place;
  }
  teach();
  hud.update(dt, toScreen);
  renderer.render(scene, eyes.on ? eyes.camera : camera);
}

const timer = new THREE.Timer();
const DOZING = 12000; // ms asleep and untouched before the game slows to half speed
let owed = 0, skip = false;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const took = timer.getDelta();
  // Fast asleep and nobody playing: every other frame is enough, which saves the battery
  if (pug.asleep && now - lastTouch > DOZING) {
    owed += took;
    if ((skip = !skip)) return;
    frame(Math.min(owed, 0.05));
    owed = 0;
    return;
  }
  owed = 0;
  if (pace.frame(took)) resize();
  frame(Math.min(took, 0.05));
});

// Everything's here and the first picture is on the screen: off comes the loading screen
clearInterval(creep);
showLoaded(1);
drawn().then(() => setTimeout(() => {
  loading?.classList.add('done');
  setTimeout(() => loading?.remove(), 600);
}, 120));

if (import.meta.env.DEV) {
  const { playtest } = await import('./playtest.js');
  window.__game = playtest({ ...game, backpack, giveSnack, chase, planes, treats, trails, camera, eyes, seeThroughEyes, THREE, frame, visit, walkTo, toScreen, places, get place() { return place; }, hold: () => renderer.setAnimationLoop(null) });
}
