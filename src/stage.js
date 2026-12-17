import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { BUDGETS, ratioFor } from './game/pace.js';

export const SKY = '#bfe0d8';

/** Renderer, scene and light, shared by the game and the pug viewer. */
export function createStage(canvas, reach = 5) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.45;

  const sun = new THREE.DirectionalLight('#fff3de', 1.7);
  sun.position.set(7, 14, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 32 });
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  const ambient = new THREE.HemisphereLight('#f4f8ff', '#e2d3b8', 1.7);
  scene.add(sun, sun.target, ambient);

  // Isometric: no perspective, the same angle on every axis
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  return { renderer, scene, camera, sun, ambient };
}

/** Fit the view so at least this much is visible each way, whatever the screen shape. */
export function fitCamera(camera, renderer, halfHeight, halfWidth, budget = BUDGETS[0]) {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratioFor(budget, w, h, Math.min(devicePixelRatio, 2)));
  const half = Math.max(halfHeight, (halfWidth * h) / w);
  Object.assign(camera, { left: (-half * w) / h, right: (half * w) / h, top: half, bottom: -half });
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
