import * as THREE from 'three';

const SIZE = 192;

// Which way each model looks best. Everything else gets the game's own angle.
const TURN = { cat: 0.15, squirrel: 0.35, boots: -0.4, home: 0.45, mailbox: 0.5, car: 0.5, duck: 0.6, skateboard: 0.5, fish: 0.75, sausage: 0.75, steak: -0.5, drain: 0.5, bigdog: -0.35, mallard: 0.6, bread: 0.75, slide: 0.35, mole: -0.6, icecream: 0.75, cheese: 0.4, plane: 0.6, goldplane: 0.6, treat: 0.75, sandwich: 0.6, snackcheese: 0.6, sheep: 0.3, pigeon: 0.6, truck: 0.5, croissant: -0.8, honey: -0.75, flour: -0.75, spice: -0.3, bubbler: -0.2, lamb: 0.3, tractor: 0.5, hen: 0.5, carrot: -2.4, cow: 0.35, turtle: -0.5, rod: -0.8, oldboot: -0.3, crab: -0.7, castle: -0.6, conch: -0.9, gull: 0.6, milk: -0.75, haystack: 0.3, hedgehog: -0.35, hogmum: -0.35, firefly: 0.1, log: 0.5, owl: -0.6, skunk: -0.35, partycake: -0.6, photo: -0.35, petbed: -0.5, toybox: -0.4, sofa: -0.45, curtains: 0.7, present: 0.3 };
const FACE = -0.35; // people look nicest turned a little
const TRICK_AT = { sit: 1.2, paw: 1.5, stand: 1.5, wave: 1.25, down: 1.4, spin: 0.5, playDead: 1.6 }; // seconds in
const FROM_KIT = ['boots', 'squirrel', 'barbecue', 'bed', 'sprinkler', 'sausage', 'steak', 'duck', 'mailbox', 'hydrant', 'car', 'home', 'drain', 'skateboard', 'fish', 'cat', 'bin', 'bigdog', 'ball', 'mallard', 'bread', 'slide', 'cheese', 'mole', 'icecream', 'plane', 'goldplane', 'treat', 'sandwich', 'snackcheese', 'sheep', 'wool', 'honey', 'bubbler', 'croissant', 'spice', 'pigeon', 'flour', 'truck', 'lamb', 'haystack', 'mud', 'nest', 'milk', 'tractor', 'hen', 'carrot', 'cow', 'swan', 'merry', 'turtle', 'rod', 'oldboot', 'castle', 'crab', 'conch', 'beachball', 'buoy', 'gull', 'starfish', 'hedgehog', 'hogmum', 'firefly', 'log', 'toadstool', 'bramble', 'owl', 'skunk', 'strawberries', 'partycake', 'lantern', 'present', 'photo', 'petbed', 'toybox', 'sofa', 'curtains'];

const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`)}`;

const DRAWN = {
  // The amazing smell
  swirl: svg('<g stroke="#ff5fa2" stroke-width="9"><path d="M14 66c16 12 30-10 46-2s22-6 22-6"/><path d="M14 44c18 12 28-12 44-3 10 5 20 0 20-10s-14-12-17-3"/></g><g fill="#ffc21a"><circle cx="24" cy="22" r="5"/><circle cx="44" cy="15" r="3.5"/><circle cx="76" cy="80" r="4.5"/></g>'),
};

/** Put the pug in a terrible mood, for a picture. Returns how to cheer it up again. */
function makeMad(pug) {
  const { head, parts } = pug, dark = new THREE.MeshStandardMaterial({ color: '#33282b', roughness: 1, flatShading: true });
  const extra = [], add = (geometry, material, [x, y, z], [rx, ry, rz]) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz, 'YXZ');
    head.add(m);
    extra.push(m);
  };
  const brow = new THREE.CapsuleGeometry(0.02, 0.115, 3, 8).rotateX(Math.PI / 2);
  const lid = new THREE.SphereGeometry(0.079, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.36);
  const fur = new THREE.MeshStandardMaterial({ color: '#5f4f50', roughness: 1, flatShading: true });
  for (const s of [1, -1]) {
    // Down towards the nose, and heavy on the eyes
    add(brow, dark, [0.318, 0.178, s * 0.128], [-s * 0.5, -s * 0.5, 0]);
    add(lid, fur, [0.252, 0.107, s * 0.149], [-s * 0.42, 0, -0.5]);
  }
  const was = [['ear_L', -0.5], ['ear_R', -0.5]].map(([name, back]) => {
    const before = parts[name].rotation.clone();
    parts[name].rotation.z = back;
    return () => parts[name].rotation.copy(before);
  });
  const tilt = head.rotation.clone();
  head.rotation.z = -0.16; // glaring up from under them
  return () => {
    for (const m of extra) head.remove(m);
    was.forEach((undo) => undo());
    head.rotation.copy(tilt);
  };
}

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

  // The things from the places are drawn a few at a time once the game is going, not before it
  // starts: they're most of the pictures, and the first look at the yard shouldn't wait for them.
  // Anything asked for sooner is drawn there and then.
  const later = new Map(FROM_KIT.map((name) => [name, () => snap(kit.getObjectByName(name).clone(), TURN[name] ?? 0)]));
  for (const name of FROM_KIT) {
    Object.defineProperty(pictures, name, {
      enumerable: true,
      configurable: true,
      get() {
        const url = later.get(name)();
        later.delete(name);
        Object.defineProperty(pictures, name, { value: url, enumerable: true, writable: true });
        if (!later.size) done();
        return url;
      },
    });
  }
  const done = () => {
    renderer.dispose();
    renderer.forceContextLoss();
  };
  const drawSome = () => {
    for (const name of [...later.keys()].slice(0, 4)) void pictures[name];
    if (later.size) setTimeout(drawSome, 60);
  };
  setTimeout(drawSome, 1500); // after the yard is on screen
  pictures.pug = snap(pug, -0.45, pug.head);
  // Each trick, caught at its best moment
  for (const [trick, at] of Object.entries(TRICK_AT)) {
    pug.pose(trick, at);
    pictures[`trick_${trick}`] = snap(pug, trick === 'wave' ? -0.9 : -0.45);
  }
  pug.pose(null);
  const cheerUp = makeMad(pug);
  pictures.mad = snap(pug, -0.62, pug.head);
  cheerUp();
  for (const [name, who] of Object.entries(people)) pictures[name] = snap(who, FACE, who.head);
  for (const [name, baby] of [['puppy', babies.blue], ['puppy2', babies.yellow]]) {
    baby.visible = true;
    pictures[name] = snap(baby, -0.45);
    baby.visible = false;
  }
  return pictures;
}
