// Locally owned adaptation of Tech9 island-ocean procedural wind-ripple normals.
import * as THREE from 'three';

// Offset sixteen cells across the wrapping tile. The gap between the two
// nearest seeds traces the films between patches of receding whitewater.
function foamFilm() {
  const offsets = new Float32Array(16 * 16 * 2);
  let seed = 43693;
  for (let i = 0; i < offsets.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    offsets[i] = 0.12 + 0.76 * (seed / 4294967296);
  }
  return (u, v) => {
    const x = Math.floor(u);
    const y = Math.floor(v);
    let first = Infinity;
    let second = Infinity;
    for (let j = y - 1; j <= y + 1; j++)
      for (let i = x - 1; i <= x + 1; i++) {
        const index = ((j & 15) * 16 + (i & 15)) * 2;
        const dx = i + offsets[index] - u;
        const dy = j + offsets[index + 1] - v;
        const d = dx * dx + dy * dy;
        second = Math.min(second, Math.max(first, d));
        first = Math.min(first, d);
      }
    return 1 - THREE.MathUtils.smoothstep(second - first, 0.025, 0.24);
  };
}

export function createNacreOceanNormals(size = 256, { foam = false } = {}) {
  if (
    !Number.isInteger(size) ||
    size < 16 ||
    size > 512 ||
    (size & (size - 1)) !== 0
  )
    throw new RangeError(
      'Normal texture size must be a power of two from 16 to 512.',
    );
  const data = new Uint8Array(size * size * 4);
  const noise = (x, y, cells) => {
    const u = (x / size) * cells,
      v = (y / size) * cells,
      ix = Math.floor(u),
      iy = Math.floor(v);
    const hash = (a, b) => {
      const k =
        Math.sin(
          (((a % cells) + cells) % cells) * 127.1 +
            (((b % cells) + cells) % cells) * 311.7 +
            48.7,
        ) * 43758.5453;
      return k - Math.floor(k);
    };
    const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10),
      fx = ease(u - ix),
      fy = ease(v - iy);
    const a = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx,
      b = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
    return a * (1 - fy) + b * fy;
  };
  const height = (x, y) =>
    noise(x, y, 8) +
    noise(x, y, 16) * 0.48 +
    noise(x, y, 32) * 0.21 +
    noise(x, y, 64) * 0.08;
  // Each neighbour participates in four differences. Retain double
  // precision so surfaces borrowing the original RG ripples are unchanged.
  const heights = new Float64Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) heights[y * size + x] = height(x, y);
  const sample = (x, y) => heights[(y & (size - 1)) * size + (x & (size - 1))];
  const film = foam && foamFilm();
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4,
        dx = (sample(x + 1, y) - sample(x - 1, y)) * 3.8,
        dy = (sample(x, y + 1) - sample(x, y - 1)) * 3.8;
      data[i] = 128 + Math.max(-0.8, Math.min(0.8, dx)) * 127;
      data[i + 1] = 128 + Math.max(-0.8, Math.min(0.8, dy)) * 127;
      if (film) {
        const current = sample(x, y) - 0.88;
        const eddy = sample(y + (size >> 2), x) - 0.88;
        data[i + 2] =
          255 *
          film((16 * x) / size + current * 1.7, (16 * y) / size + eddy * 1.5);
        data[i + 3] = 255 * THREE.MathUtils.clamp(0.5 + current, 0, 1);
      } else {
        data[i + 2] = 255;
        data[i + 3] = 255;
      }
    }
  const normals = new THREE.DataTexture(data, size, size);
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  normals.magFilter = THREE.LinearFilter;
  normals.minFilter = THREE.LinearMipmapLinearFilter;
  normals.generateMipmaps = true;
  normals.needsUpdate = true;
  return normals;
}
