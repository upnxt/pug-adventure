// A turntable for looking at the pug and trying its animations. Not part of the game.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadPug } from './pug/pug.js';
import { sneezeMist, sprayFrom } from './pug/spray.js';
import { createStage, fitCamera } from './stage.js';

const LAWN = 3.6;
const canvas = document.querySelector('#stage');
const { renderer, scene, camera } = createStage(canvas);

const lawn = new THREE.Mesh(
  new THREE.CylinderGeometry(LAWN + 0.4, LAWN + 0.3, 0.3, 72),
  [
    new THREE.MeshStandardMaterial({ color: '#a9785a', roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: '#93bd68', roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: '#a9785a', roughness: 1 }),
  ],
);
lawn.position.y = -0.15;
lawn.receiveShadow = true;
scene.add(lawn);

camera.position.set(10, 8.2, 10);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.5, 0);
controls.enablePan = false;
controls.enableDamping = true;
controls.minZoom = 0.6;
controls.maxZoom = 4;
controls.maxPolarAngle = Math.PI * 0.49;

const resize = () => fitCamera(camera, renderer, 1.5, 1.5);
addEventListener('resize', resize);
resize();

const pug = await loadPug();
scene.add(pug);
const mist = sneezeMist();
scene.add(mist);
pug.onSneeze = () => sprayFrom(pug, mist);

// Where the pug is going
let goal = null;
let circling = false;

function steer(dt) {
  if (circling) {
    const a = Math.atan2(pug.position.z, pug.position.x) - 0.55;
    goal = new THREE.Vector3(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35);
  }
  pug.wantSpeed = 0;
  if (!goal) return;
  const dx = goal.x - pug.position.x, dz = goal.z - pug.position.z;
  const left = Math.hypot(dx, dz);
  if (left < 0.08) {
    goal = null;
    return;
  }
  const off = THREE.MathUtils.euclideanModulo(Math.atan2(-dz, dx) - pug.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
  if (!pug.busy) pug.rotation.y += off * (1 - Math.exp(-7 * dt));
  const facing = Math.max(0.12, Math.cos(off));
  pug.wantSpeed = (circling ? 1.5 : Math.min(1.9, 0.35 + left * 1.5)) * facing;
  // Don't walk past the spot while still slowing down
  const step = Math.min(left, pug.speed * dt);
  pug.position.x += Math.cos(pug.rotation.y) * step;
  pug.position.z -= Math.sin(pug.rotation.y) * step;
}

const trotButton = document.querySelector('[data-do=trot]');
function setCircling(on) {
  circling = on;
  if (!on) goal = null;
  trotButton.setAttribute('aria-pressed', on);
}
const actions = {
  sniff: () => pug.sniff(0.3),
  stinky: () => pug.sniff(1),
  sneeze: () => pug.sneeze(),
  excite: () => pug.excite(0.8),
  dig: () => pug.perform('dig'),
  eat: () => pug.perform('eat'),
  shake: () => pug.perform('shake'),
  bigSniff: () => pug.perform('bigSniff'),
  spin: () => pug.perform('spin'),
  belly: () => (pug.asleep ? pug.wake() : pug.sleep('belly')),
  back: () => (pug.asleep ? pug.wake() : pug.sleep('back')),
  wallow: () => pug.perform('wallow'),
  wool: () => pug.wear(pug.wearing === 'wool' ? null : 'wool'),
  honey: () => pug.wear(pug.wearing === 'honey' ? null : 'honey'),
  plane: () => pug.perform('barkAtPlane'),
  trot: () => setCircling(!circling),
};
document.querySelector('nav').addEventListener('click', (e) => actions[e.target.dataset.do]?.());

// A tap is a press that didn't turn into a drag
let press = null;
canvas.addEventListener('pointerdown', (e) => { press = e.isPrimary ? [e.clientX, e.clientY] : null; });
canvas.addEventListener('pointerup', (e) => {
  if (!press || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 8) return;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  if (ray.intersectObject(pug, true).length) {
    pug.excite(0.35);
    return;
  }
  const hit = ray.intersectObject(lawn)[0];
  if (!hit) return;
  setCircling(false);
  goal = hit.point.setY(0).clampLength(0, LAWN - 0.4);
});

const timer = new THREE.Timer();
function frame(dt) {
  steer(dt);
  pug.update(dt);
  mist.update(dt);
  controls.update();
  renderer.render(scene, camera);
}
renderer.setAnimationLoop((now) => {
  timer.update(now);
  frame(Math.min(timer.getDelta(), 0.05));
});

// For checking poses from the console: __pug.hold(), then __pug.frame(1/60)
if (import.meta.env.DEV) {
  window.__pug = { pug, camera, controls, scene, THREE, frame, hold: () => renderer.setAnimationLoop(null) };
}
