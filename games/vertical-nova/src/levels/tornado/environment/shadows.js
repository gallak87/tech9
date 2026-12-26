import * as T from 'three';
import { sunlight } from '../sky.js';

// The sun's live frustum covers the racing line. Project the fixed bridges
// and farm silhouettes into a separate soft occlusion mask for the fields
// seen from the high transfers. Movable cars, rotors and debris stay out.
export function fieldShadows(track, land, solids) {
  const W = 2048,
    H = 1536;
  const depth = new Float32Array(W * H).fill(Infinity);
  const sy = -sunlight.y / sunlight.x,
    sz = -sunlight.z / sunlight.x;
  const u = (x, z) => (z + sz * x + 1100) / 2.6;
  const v = (x, y) => y + sy * x + 240;
  function vertex(p) {
    return new T.Vector3(u(p.x, p.z), v(p.x, p.y), p.x);
  }
  function face(a, b, c) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - a.x,
      ey = c.y - a.y;
    const det = dx * ey - ex * dy;
    if (Math.abs(det) < 0.001) return;
    const i0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
      i1 = Math.min(W - 1, Math.max(a.x, b.x, c.x));
    const j0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
      j1 = Math.min(H - 1, Math.max(a.y, b.y, c.y));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const s = ((i - a.x) * ey - (j - a.y) * ex) / det;
        const t = ((j - a.y) * dx - (i - a.x) * dy) / det;
        if (s < 0 || t < 0 || s + t > 1) continue;
        const k = j * W + i;
        depth[k] = Math.min(depth[k], a.z + (b.z - a.z) * s + (c.z - a.z) * t);
      }
  }
  const cube = new T.BoxGeometry(),
    pts = [],
    idx = cube.index;
  for (const { center, size, quaternion } of solids) {
    for (let i = 0; i < cube.attributes.position.count; i++) {
      const p = new T.Vector3()
        .fromBufferAttribute(cube.attributes.position, i)
        .multiply(size);
      if (quaternion) p.applyQuaternion(quaternion);
      pts[i] = vertex(p.add(center));
    }
    for (let i = 0; i < idx.count; i += 3)
      face(pts[idx.getX(i)], pts[idx.getX(i + 1)], pts[idx.getX(i + 2)]);
  }
  cube.dispose();
  for (const { start, end } of track.supportedRanges) {
    const steps = Math.ceil((end - start) / 8);
    let a, b;
    for (let i = 0; i <= steps; i++) {
      const { position: p, right } = track.sample(
        start + ((end - start) * i) / steps,
      );
      const c = vertex(p.clone().addScaledVector(right, 25)),
        d = vertex(p.addScaledVector(right, -25));
      if (i) {
        face(a, b, c);
        face(c, b, d);
      }
      a = c;
      b = d;
    }
  }
  // Resolve depth against the same triangles as the landing surface. A
  // ground-space mip chain filters both the narrow rail and the long spans.
  const data = new Uint8Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) * 2.5 - 780,
        z = (j + 0.5) * 2.5 - 640;
      const col = Math.round(u(x, z)),
        row = Math.round(v(x, land.heightAt(x, z)));
      if (col < 1 || col >= W - 1 || row < 1 || row >= H - 1) continue;
      const k = row * W + col,
        bias = x - 4;
      data[j * W + i] =
        50 *
        ((depth[k] < bias) +
          (depth[k - 1] < bias) +
          (depth[k + 1] < bias) +
          (depth[k - W] < bias) +
          (depth[k + W] < bias));
    }
  const mask = new T.DataTexture(data, W, H, T.RedFormat);
  mask.name = 'Tornado Alley / late sun on the floodplain';
  mask.generateMipmaps = true;
  mask.minFilter = T.LinearMipmapLinearFilter;
  mask.magFilter = T.LinearFilter;
  mask.needsUpdate = true;
  return mask;
}
