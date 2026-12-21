import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finishZephyrMaterial } from './materials.js';

// Both copper roofs are stacked on narrow open lanterns. Keep a continuous
// inner frame spanning the authored drum, arcade, cornice and pyramid, even
// when the distant surface reduction drops an isolated strip of pale trim.
export function createAbbeyLanterns(stoneTexture) {
  const shells = [];
  for (const [x, y, z] of [
    [-42, 141, -61],
    [43, 104, 66],
  ]) {
    const block = (dx, dy, dz, w, h, d) =>
      shells.push(new T.BoxGeometry(w, h, d).translate(x + dx, y + dy, z + dz));
    block(0, -12, 0, 19, 11, 19);
    block(0, -1, 0, 29, 2, 31);
    block(0, 10, 0, 21, 4, 21);
    block(0, 20, 0, 14, 3, 14);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        block(sx * 12, -6, sz * 13, 3.1, 15, 3.1);
        block(sx * 11, 10, sz * 11, 2.3, 5, 2.3);
        block(sx * 7.1, 15, sz * 7.1, 2.8, 10, 2.8);
        // Smaller finials rise at each corner of the first copper cap.
        block(sx * 11, 8, sz * 12, 3.2, 2, 3.2);
      }
    block(0, 14, 0, 8.5, 10, 8.5);
  }
  const geometry = mergeGeometries(shells);
  shells.forEach((g) => g.dispose());
  const material = new T.MeshStandardMaterial({
    name: 'Zephyr / abbey lantern drums',
    color: '#877660',
    roughness: 0.73,
  });
  finishZephyrMaterial(material, { stoneTexture });
  const frame = new T.Mesh(geometry, material);
  frame.name = 'Zephyr / paired open lanterns';
  frame.receiveShadow = true;
  return frame;
}

// Each chapel has paired ridge points and four corner pinnacles. Carry the
// copper cones through to their capitals with flared octagonal stone shafts.
export function createChapelPinnacles(material) {
  const pieces = [];
  for (const z of [-69, 69]) {
    for (const x of [-60, 0, 60]) {
      const height = x === 0 ? 31 : 24;
      const top = x === 0 ? 157 : 133;
      const radius = x === 0 ? 2.1 : 3.3;
      pieces.push(
        new T.CylinderGeometry(
          radius * 0.8,
          radius * 1.38,
          height,
          8,
        ).translate(x, top - height / 2, z),
        new T.CylinderGeometry(radius * 1.15, radius * 1.2, 2.4, 8).translate(
          x,
          top - 0.6,
          z,
        ),
        new T.CylinderGeometry(radius * 1.24, radius * 1.32, 2.4, 8).translate(
          x,
          top - height * 0.63,
          z,
        ),
      );
    }
  }
  const geometry = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  const pinnacles = new T.Mesh(geometry, material);
  pinnacles.name = 'Zephyr / chapel pinnacle shafts';
  pinnacles.receiveShadow = true;
  return pinnacles;
}
