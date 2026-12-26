import * as T from 'three';
import { seededRandom } from '../../track/geometry.js';

// Periodic value noise. Sample the coarse, wind and grit bands separately
// so a distant surface falls back to its average colour through the mips.
export function costaNoise() {
  const n = 256,
    random = seededRandom(372881);
  const v = Float32Array.from({ length: n * n }, random);
  const data = new Uint8Array(n * n * 4);
  function band(x, y, d) {
    const a = Math.floor(x / d),
      b = Math.floor(y / d);
    const at = (i, j) => v[(i % (n / d)) * n + (j % (n / d))];
    const u = T.MathUtils.smoothstep(x / d - a, 0, 1),
      w = T.MathUtils.smoothstep(y / d - b, 0, 1);
    return T.MathUtils.lerp(
      T.MathUtils.lerp(at(a, b), at(a + 1, b), u),
      T.MathUtils.lerp(at(a, b + 1), at(a + 1, b + 1), u),
      w,
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      data[i] = 255 * band(x, y, 32);
      data[i + 1] = 255 * band(x, y, 8);
      data[i + 2] = 255 * band(x, y, 3.2);
      data[i + 3] = 255 * random();
    }
  const texture = new T.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipMapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
