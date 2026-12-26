import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ROCK_FORMS_URL } from '@worldkit/environment/forest';

// Preserve the chipped silhouette of Worldkit's Blender boulders. Weld split
// face normals and group nearby vertices once on the two source forms. The
// river repeats these at two densities, with a separate shear and dip per bed.
function cluster(geometry, cells) {
  const { position } = geometry.attributes;
  const box = geometry.boundingBox;
  const scale = box.getSize(new T.Vector3());
  const point = new T.Vector3();
  const groups = new Map(),
    remap = [],
    vertices = [],
    weights = [],
    indices = [];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).sub(box.min).divide(scale);
    const key =
      Math.round(point.x * cells) +
      32 * Math.round(point.y * cells) +
      1024 * Math.round(point.z * cells);
    if (!groups.has(key)) {
      groups.set(key, vertices.length);
      vertices.push(new T.Vector3());
      weights.push(0);
    }
    const slot = groups.get(key);
    vertices[slot].add(point);
    weights[slot]++;
    remap.push(slot);
  }
  vertices.forEach((v, i) => {
    v.divideScalar(weights[i]);
    v.set(2 * v.x - 1, v.y, 2 * v.z - 1);
  });
  const faces = geometry.index.array;
  for (let i = 0; i < faces.length; i += 3) {
    const a = remap[faces[i]],
      b = remap[faces[i + 1]],
      c = remap[faces[i + 2]];
    if (a !== b && b !== c && a !== c) indices.push(a, b, c);
  }
  return { vertices, indices };
}

export async function loadRiverStone() {
  const { scene } = await new GLTFLoader().loadAsync(ROCK_FORMS_URL);
  const forms = [];
  const resources = new Set();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    resources.add(mesh.geometry);
    resources.add(mesh.material);
    forms.push(mesh.geometry);
  });
  try {
    return forms.map((geometry) => ({
      high: cluster(geometry, 8),
      low: cluster(geometry, 4),
    }));
  } finally {
    resources.forEach((r) => r.dispose());
  }
}
