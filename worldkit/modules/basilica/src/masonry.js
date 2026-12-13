import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function masonry() {
  const parts = [];
  function block(x, y, z, width, height, depth, tint) {
    const g = new T.BoxGeometry(width, height, depth).translate(x, y, z);
    const c = new T.Color(tint),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  return {
    block,
    build() {
      const g = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      return g;
    },
  };
}
const grey = '#7c6f60',
  sand = '#c5af92',
  ivory = '#eedbba',
  deep = '#362832',
  gilt = '#c18241';

// The three wings have different foundation lengths. Leave the inner court open.
export function createAbbeyUndercroft() {
  const { block, build } = masonry();
  for (const [x, z, w, d] of [
    [-38, 0, 54, 154],
    [38, 29, 53, 100],
    [0, 66, 113, 30],
  ]) {
    block(x, -12, z, w, 25, d, grey);
    for (const [y, h, b, tint] of [
      [-2, 2, 4, sand],
      [-4, 0.7, 2, gilt],
      [-18, 3, 3, sand],
      [-22, 6, 7, grey],
    ]) {
      block(x, y, z, w + b, h, d + b, tint);
    }
    const n = Math.round(d / 14);
    for (let j = 0; j < n; j++) {
      const c = z + ((j + 0.5) / n - 0.5) * d;
      for (const side of [-1, 1]) {
        const face = x + side * w * 0.5;
        block(face, -11, c, 0.6, 10, 7, deep);
        block(face, -10.3, c + 5, 4, 13, 3, sand);
        block(face, -9, c, 0.8, 1.3, 6, gilt);
        block(face, -11, c, 1, 10, 0.8, sand);
      }
    }
    for (const side of [-1, 1])
      for (let i = -1; i <= 1; i++)
        block(x + i * w * 0.39, -12, z + side * d * 0.5, 5, 21, 6, sand);
  }
  return build();
}

// Local origin is the centre of the outer aisle pier at pavement height.
// All attached mouldings fit within the aisle, clear of the transept.
export function createAisleShoe() {
  const { block, build } = masonry();
  block(0, -30, 0, 10, 36, 16, grey);
  for (const [y, w, h, d, shade] of [
    [-13, 13, 2.1, 18, ivory],
    [-15, 12, 1.5, 17, gilt],
    [-20, 14, 3, 20, sand],
    [-26, 12, 1, 18, gilt],
    [-39, 15, 4, 23, sand],
    [-43, 16, 4.1, 25, grey],
    [-49, 20, 10, 27, grey],
  ]) {
    block(0, y, 0, w, h, d, shade);
  }
  for (const side of [-1, 1]) {
    block(0, 3, side * 8.08, 6.3, 27, 0.75, deep);
    block(0, 3, side * 8.6, 3.3, 22, 0.4, gilt);
    for (const dx of [-4, 4]) block(dx, 3, side * 8.58, 1.3, 30, 1.6, sand);
    for (const y of [18, 21, 25]) block(0, y, 0, 11.5, 1.1, 18, ivory);
  }
  return build();
}

export function createCragBindings(radiusX, radiusZ) {
  const { block, build } = masonry();
  for (const side of [-1, 1])
    for (const z of [-radiusZ * 0.4, radiusZ * 0.36]) {
      const x = side * radiusX * 0.8;
      for (const y of [-16.35, -6.15])
        block(x, y, z, 14.6, 1.32, 17.3, '#956b4c');
      for (const end of [-1, 1]) {
        block(x, -11, z + end * 7, 14.15, 11.6, 1.3, '#40382f');
        block(x, -11, z + end * 8.3, 8.5, 9.2, 0.8, '#604431');
        block(x, -11, z + end * 9.1, 4.7, 6.4, 1.2, gilt);
        for (const dx of [-4.9, 4.9])
          block(x + dx, -11, z + end * 8.3, 1.3, 10.3, 1.9, gilt);
      }
      block(x + side * 6.65, -11, z, 0.65, 9, 11.2, deep);
      for (const dz of [-4, 0, 4])
        block(x + side * 7.13, -11, z + dz, 1.24, 10.5, 1.42, gilt);
    }
  return build();
}
