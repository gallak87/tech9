import * as T from 'three';
import { mountainNoise } from '../sky.js';
import { seededRandom } from '../../../track/geometry.js';

function tile(data, size, name) {
  const map = new T.DataTexture(data, size, size);
  map.name = 'Momiji / ' + name;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function patina() {
  const map = mountainNoise();
  map.anisotropy = 4;
  map.name = 'Momiji / cast and polished grain';
  return map;
}

// A seven-pointed kaede silhouette rasterized into a small seamless decal
// tile. Premultiply the colours so even the long mips stay free of halos.
export function leafLitter() {
  const n = 512;
  const random = seededRandom(91502);
  const data = new Uint8Array(n * n * 4);
  const colours = [0xb3210c, 0xf78a14, 0xd03311, 0xff4318, 0x9b1317, 0xf6b732];
  for (let leaf = 0; leaf < 32; leaf++) {
    const cx = random() * n,
      cy = random() * n;
    const theta = random() * Math.PI * 2,
      r = 7 + random() * 11;
    const c = new T.Color(colours[Math.floor(random() * colours.length)]);
    // Sweep the outline in polar order, including a short stem.
    const knots = [];
    for (let i = -3; i <= 3; i++) {
      const span = 1 - 0.052 * i * i;
      knots.push(
        [i * 0.72 - 0.36, 0.29 * span],
        [i * 0.72 - 0.16, 0.68 * span],
        [i * 0.72, span],
        [i * 0.72 + 0.16, 0.63 * span],
      );
    }
    knots.push(
      [2.52, 0.14],
      [3.04, 0.12],
      [Math.PI, 0.66],
      [3.24, 0.12],
      [Math.PI * 2 - 2.52, 0.14],
    );
    for (let i = 0; i < knots.length - 1; i++) {
      const corner = (k) => [
        r * k[1] * Math.cos(k[0] + theta),
        r * k[1] * Math.sin(k[0] + theta),
      ];
      const [x1, y1] = corner(knots[i]),
        [x2, y2] = corner(knots[i + 1]);
      const det = x1 * y2 - x2 * y1;
      for (
        let y = Math.floor(cy + Math.min(0, y1, y2));
        y <= cy + Math.max(0, y1, y2);
        y++
      ) {
        for (
          let x = Math.floor(cx + Math.min(0, x1, x2));
          x <= cx + Math.max(0, x1, x2);
          x++
        ) {
          const dx = x - cx,
            dy = y - cy;
          const a = (dx * y2 - dy * x2) / det,
            b = (dy * x1 - dx * y1) / det;
          if (a < 0 || b < 0 || a + b > 1) continue;
          const offset = 4 * (((x + n) % n) + n * ((y + n) % n));
          const value = 255 * (0.77 + 0.23 * b - 0.13 * a);
          data[offset] = c.r * value;
          data[offset + 1] = c.g * value;
          data[offset + 2] = c.b * value;
          data[offset + 3] = 255;
        }
      }
    }
  }
  return tile(data, n, 'fallen leaves');
}
