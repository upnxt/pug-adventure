import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Loads the game's model files. The published game ships them squeezed small (meshopt, see
 * scripts/pack-models.mjs); the dev server serves them as they were built. Either way every
 * shape comes back as ordinary full-size numbers, so code that reads or bends a model's
 * points (the bakes, the waves, the pug's coat) never has to care which it got.
 */
export function modelLoader() {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
}

export async function loadModel(url) {
  const gltf = await modelLoader().loadAsync(url);
  gltf.scene.traverse((o) => {
    if (o.geometry) unpack(o.geometry);
    // A part in several colours is several meshes under one name: squeezing loses their own
    // names, so give back the ones the file had to begin with (cake_bite0_1, cake_bite0_2...)
    if (o.parent?.name && /^mesh_\d+(_\d+)?$/.test(o.name)) o.name = `${o.parent.name}_${o.parent.children.indexOf(o) + 1}`;
  });
  return gltf;
}

function unpack(geometry) {
  for (const [name, a] of Object.entries(geometry.attributes)) {
    if (name === 'skinIndex') continue; // bone numbers, not sizes
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || a.normalized) {
      const flat = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) flat[i * a.itemSize + k] = a.getComponent(i, k);
      geometry.setAttribute(name, new THREE.BufferAttribute(flat, a.itemSize));
    }
  }
  if (geometry.index && !(geometry.index.array instanceof Uint32Array) && !(geometry.index.array instanceof Uint16Array)) {
    geometry.setIndex(Array.from(geometry.index.array));
  }
}
