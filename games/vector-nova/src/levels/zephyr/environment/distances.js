import * as T from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// Towers and cliffs in the next district span several kilometres. Farther
// out than the kit's reduced meshes, spend at most a couple of screen pixels
// on a geometric error, retaining the original vertex colours and relief.
export async function distantDistricts(surfaces, lods, clerestory = new Set()) {
  const skyline = new Map();
  if (!MeshoptSimplifier.supported) return skyline;
  try {
    await MeshoptSimplifier.ready;
  } catch {
    return skyline;
  }
  for (const source of new Set(surfaces)) {
    const lantern = clerestory.has(source);
    const g = lantern ? source : (lods.far.get(source) ?? source);
    const p = g.attributes.position;
    const count = g.index?.count ?? p.count;
    if (count < 1200) continue;
    const positions = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      positions[i * 3] = p.getX(i);
      positions[i * 3 + 1] = p.getY(i);
      positions[i * 3 + 2] = p.getZ(i);
    }
    const remap = MeshoptSimplifier.generatePositionRemap(positions, 3);
    const indices = new Uint32Array(count);
    for (let i = 0; i < count; i++)
      indices[i] = remap[g.index ? g.index.getX(i) : i];
    const target =
      (lantern ? 4000 : Math.floor(Math.min(1250, count / 26))) * 3;
    const tolerance = lantern ? 0.0016 : 0.011;
    const [reduced, error] = MeshoptSimplifier.simplify(
      indices,
      positions,
      3,
      target,
      tolerance,
      ['Sparse'],
    );
    if (
      error > tolerance ||
      reduced.length < 90 ||
      reduced.length > count * 0.8
    ) {
      if (lantern) {
        const retained = source.clone();
        retained.userData.clerestory = true;
        skyline.set(source, retained);
      }
      continue;
    }
    const far = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes))
      far.setAttribute(name, attr);
    far.setIndex(new T.BufferAttribute(reduced, 1));
    far.userData.clerestory = lantern;
    skyline.set(source, far);
  }
  return skyline;
}
