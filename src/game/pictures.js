import * as THREE from 'three';

const SIZE = 192;

// Which way each model looks best. Everything else gets the game's own angle.
const TURN = { cat: 0.15, squirrel: 0.35, boots: -0.4, home: 0.45, mailbox: 0.5, car: 0.5, duck: 0.6, skateboard: 0.5, fish: 0.75, sausage: 0.75, steak: -0.5, drain: 0.5, bigdog: -0.35, mallard: 0.6, bread: 0.75, slide: 0.35, mole: -0.6, icecream: 0.75, cheese: 0.4, plane: 0.6, goldplane: 0.6, treat: 0.75, sheep: 0.3, pigeon: 0.6, truck: 0.5, croissant: -0.8, honey: -0.75, flour: -0.75, spice: -0.3, bubbler: -0.2, lamb: 0.3, tractor: 0.5, hen: 0.5, carrot: -2.4, cow: 0.35, turtle: -0.5, rod: -0.8, oldboot: -0.3, crab: -0.7, castle: -0.6, conch: -0.9, gull: 0.6, milk: -0.75, haystack: 0.3 };
const FACE = -0.35; // people look nicest turned a little
const FROM_KIT = ['boots', 'squirrel', 'barbecue', 'bed', 'sprinkler', 'sausage', 'steak', 'duck', 'mailbox', 'hydrant', 'car', 'home', 'drain', 'skateboard', 'fish', 'cat', 'bin', 'bigdog', 'ball', 'mallard', 'bread', 'slide', 'cheese', 'mole', 'icecream', 'plane', 'goldplane', 'treat', 'sheep', 'wool', 'honey', 'bubbler', 'croissant', 'spice', 'pigeon', 'flour', 'truck', 'lamb', 'haystack', 'mud', 'nest', 'milk', 'tractor', 'hen', 'carrot', 'cow', 'swan', 'merry', 'turtle', 'rod', 'oldboot', 'castle', 'crab', 'conch', 'beachball', 'buoy', 'gull', 'starfish'];

const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`)}`;

const DRAWN = {
  // The amazing smell
  swirl: svg('<g stroke="#ff5fa2" stroke-width="9"><path d="M14 66c16 12 30-10 46-2s22-6 22-6"/><path d="M14 44c18 12 28-12 44-3 10 5 20 0 20-10s-14-12-17-3"/></g><g fill="#ffc21a"><circle cx="24" cy="22" r="5"/><circle cx="44" cy="15" r="3.5"/><circle cx="76" cy="80" r="4.5"/></g>'),
};

/** Snapshots of the real models, so a picture of the duck is the duck. */
export function takePictures(kit, pug, babies, people) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff3de', 2);
  sun.position.set(6, 12, 5);
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#e2d3b8', 2.3));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const pictures = { ...DRAWN };

  const snap = (object, turn = 0, crop = null) => {
    const parent = object.parent;
    const stand = new THREE.Group();
    stand.add(object);
    stand.rotation.y = turn;
    scene.add(stand);
    stand.updateMatrixWorld(true);
    camera.position.set(20, 13, 20);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);

    // Fit the view to what the camera will actually see
    const box = new THREE.Box3(), v = new THREE.Vector3();
    (crop ?? object).traverse((o) => {
      if (!o.isMesh || !o.material.visible || !o.visible || !o.parent.visible) return;
      const { position } = o.geometry.attributes;
      for (let i = 0; i < position.count; i++) box.expandByPoint(v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
    });
    const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const half = (Math.max(size.x, size.y) / 2) * 1.06;
    Object.assign(camera, { left: mid.x - half, right: mid.x + half, top: mid.y + half, bottom: mid.y - half });
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    scene.remove(stand);
    stand.remove(object);
    parent?.add(object);
    return renderer.domElement.toDataURL('image/png');
  };

  for (const name of FROM_KIT) pictures[name] = snap(kit.getObjectByName(name).clone(), TURN[name] ?? 0);
  pictures.pug = snap(pug, -0.45, pug.head);
  for (const [name, who] of Object.entries(people)) pictures[name] = snap(who, FACE, who.head);
  for (const [name, baby] of [['puppy', babies.blue], ['puppy2', babies.yellow]]) {
    baby.visible = true;
    pictures[name] = snap(baby, -0.45);
    baby.visible = false;
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
