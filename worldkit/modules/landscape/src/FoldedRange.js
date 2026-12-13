import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three';

// A complete strike ridge. Each side drains away from the same irregular divide.
// The floor drops below the datum on all four sides for embedding in a heightfield.
export function createFoldedRange({
  seed = 1,
  segments = 312,
  slopes = 28,
} = {}) {
  if (![segments, slopes].every((n) => Number.isInteger(n) && n >= 4))
    throw new RangeError('A range needs at least four segments on each axis');
  const hash = (i) => {
    const n = Math.sin(i * 173.31 + seed * 34.7) * 45678.876;
    return n - Math.floor(n);
  };
  const noise = (x) => {
    const i = Math.floor(x);
    return MathUtils.lerp(hash(i), hash(i + 1), x - i);
  };
  const positions = [],
    colors = [],
    indices = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments,
      x = u * 9,
      bend = noise(x * 0.83 + 7) - 0.5;
    const z = bend * 0.39 + (noise(3 * x) - 0.5) * 0.14;
    const peak =
      0.22 +
      noise(x * 0.59 + 0.73) * 0.53 +
      noise(x * 2.6) * 0.19 +
      noise(x * 8.3) * 0.12 +
      hash(i) * 0.055;
    for (let j = 0; j <= slopes; j++) {
      const v = (2 * j) / slopes - 1,
        t = Math.abs(v);
      const y =
        x +
        0.4 * v * bend +
        0.087 * noise(8 * v + 2 * x) +
        0.04 * noise(x * 13 + v * 16);
      const spur = 1 - Math.abs(noise(y * 5.9) * 2 - 1);
      const ribs = 1 - Math.abs(noise(y * 14.3 + 7 * v * 0.07) * 2 - 1);
      const apron = Math.sin(Math.PI * t);
      const h =
        peak * Math.pow(1 - t, 1.42) +
        apron *
          ((spur - 0.4) * 0.21 +
            (ribs - 0.5) * 0.11 +
            (hash(i + j * 713) - 0.5) * 0.054);
      const bury = Math.max(Math.abs(u * 2 - 1) ** 18, t ** 7);
      positions.push(u - 0.5, h - bury * 0.38, v * 0.5 + z * (1 - t));
      const light = 0.64 + 0.3 * h + apron * (0.32 * spur + 0.15 * ribs - 0.28);
      colors.push(light * 0.89, light * 0.94, light);
      if (i && j) {
        const d = i * (slopes + 1) + j,
          a = d - slopes - 2;
        indices.push(a, a + 1, d, a, d, d - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
