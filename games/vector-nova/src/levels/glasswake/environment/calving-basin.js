import * as T from 'three';
import { createSeracs } from '@worldkit/environment/ice';

// Shelf-local metres. The loose face extends to x=14. Side walls reach down
// into the basal layer and carry a continuous cornice over the exposed chamber.
export function buildCalvingBasin(shelf, material) {
  const { block, random, geometry } = createSeracs(701);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = side * (208 + i * 34),
        x = 78 + Math.sin(i * 1.7 + side) * 29;
      const crest = 195 + side * 26 + random() * 73 - i * 13;
      block(x, -318, z, 105, crest + 318, 92, -24 + random() * 48);
      block(x - 54, -195, z, 44, crest + 137 + random() * 54, 38, 12);
    }
  }
  // Interlock the upper shelf with wedges of blue ice. Erosion eats a
  // deeper arch over the trapped mineral and leaves two hanging fans.
  for (let i = 0; i < 34; i++) {
    const z = -223 + i * 13.5;
    const arch = Math.cos(z * 0.022);
    const base = 120 + 21 * arch + 9 * Math.sin(z * 0.075) + random() * 15;
    const crest = 214 + 12 * arch + random() * 24;
    const lip = -13 + 10 * Math.sin(z * 0.06) + random() * 17;
    block(53, base, z, 48, crest - base, 36, -12);
    block(19, base + 6, z, 31, crest - base - 15, 21, lip - 8);
    for (let j = 0; j < 4; j++) {
      const r = 2 + random() ** 2 * 10;
      const drop = 36 + r * 2.9 + random() * 18 + 12 * Math.sin(z * 0.058);
      block(
        lip + 10 + random() * 28,
        base + 24,
        z + random() * 15,
        r,
        -drop,
        r * 0.76,
        random() * 8 - 8,
        'pendant',
      );
    }
    // Crusted fragments tucked into the leading edge of the roof.
    const height = 20 + random() * 44;
    block(
      lip,
      base + 28 - height * 0.46,
      z,
      16 + random() * 18,
      height,
      15,
      -10 + random() * 19,
    );
  }
  block(94, -328, 0, 118, 275, 282, -14);
  for (let i = 0; i < 30; i++) {
    const z = -217 + i * 15;
    block(85, -71, z, 22 + random() * 18, 204 + random() * 37, 27, 8);
    block(27, -105, z, 24, 52 + random() * 59, 28, 11);
  }
  // A cleaved, nearly black meteor is revealed above the lower terrace.
  for (const [z, h, w] of [
    [-62, 94, 46],
    [-11, 131, 59],
    [33, 108, 47],
    [66, 79, 33],
  ]) {
    block(35, -26, z, 26, h, w, 4, 'mineral');
  }
  for (const child of shelf.children) {
    const name = child.name;
    if (!/^(calving_(back|roof|floor|ledge)|cavity_)/.test(name)) continue;
    const ledge = name.startsWith('calving_ledge');
    const id = Number(name.at(-1)) || 0;
    // Fold the authored terraces into the rear ice and bury their lit
    // mineral veins. Only short, discontinuous slivers catch the eye.
    child.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const g = mesh.geometry,
        { position: p, color } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const wave =
          9 * Math.sin(0.042 * z + 0.012 * y) +
          4 * Math.cos(0.082 * z - 0.14 * x);
        if (ledge) {
          p.setXYZ(
            i,
            x + 5 + wave + 18 * Math.sin(id * 2.7 + z * 0.023),
            y + wave + 0.09 * z * (id % 2 ? -1 : 1),
            z,
          );
        } else if (name === 'calving_roof') {
          const fold =
            8 * Math.sin(z * 0.16 + x * 0.033) +
            14 * Math.sin(0.054 * z + y * 0.026);
          p.setXYZ(
            i,
            x + 23 + wave * 1.4,
            y + wave + fold + Math.cos(z * 0.022) * 14,
            z,
          );
        } else if (name.startsWith('cavity_')) {
          p.setXYZ(i, x + 26, y + wave * 0.7, z);
        }
        if (color) {
          const shade = name === 'calving_back' ? 0.08 : ledge ? 0.48 : 0.82;
          color.setXYZ(
            i,
            color.getX(i) * shade * 0.59,
            color.getY(i) * shade * 0.82,
            color.getZ(i) * shade,
          );
        }
      }
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
    });
  }
  const basin = new T.Mesh(geometry(), material);
  basin.name = 'Glasswake / calving headwall and embedded meteor';
  basin.receiveShadow = true;
  shelf.add(basin);
}
