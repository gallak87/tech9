import * as T from 'three';
import { seededRandom } from '../../track/geometry.js';

// Pack four spatial scales, keeping the coarse melt pattern independent of
// the aggregate in the upper mips. Shared by snow, slate and baked enamel.
export function alpineGrain() {
  const random = seededRandom(601127),
    size = 256;
  const bytes = new Uint8Array(size * size * 4);
  for (const [c, n] of [6, 21, 69, 256].entries()) {
    const grid = Float32Array.from({ length: n * n }, random);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const u = (i * n) / size,
          v = (j * n) / size;
        const x = Math.floor(u),
          y = Math.floor(v);
        const row = (k) =>
          T.MathUtils.lerp(
            grid[k * n + x],
            grid[k * n + ((x + 1) % n)],
            T.MathUtils.smoothstep(u - x, 0, 1),
          );
        bytes[(j * size + i) * 4 + c] = Math.round(
          255 *
            T.MathUtils.lerp(
              row(y),
              row((y + 1) % n),
              T.MathUtils.smoothstep(v - y, 0, 1),
            ),
        );
      }
  }
  const map = new T.DataTexture(bytes, size, size);
  map.name = 'Alpine Rush / wind crust';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
