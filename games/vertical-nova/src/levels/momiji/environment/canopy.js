import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';

// One mipmapped atlas for the spreading maple boughs, the distant cedar
// fans, bamboo sprigs and the opaque bark. Each stamp cuts its own outline.
export function canopyAtlas() {
  const side = 512,
    width = side * 2;
  const data = new Uint8Array(width * width * 4);
  const rand = seededRandom(78124);
  const { sin, cos, abs, sqrt, min, max, floor, ceil } = Math;
  function dab(tile, x, y, r, h, angle, shade) {
    const sn = sin(angle),
      cs = cos(angle);
    const dx = ceil(abs(r * cs) + abs(h * sn)),
      dy = ceil(abs(r * sn) + abs(h * cs));
    for (let j = max(4, floor(y) - dy); j < min(side - 4, y + dy); j++) {
      for (let i = max(4, floor(x) - dx); i < min(side - 4, x + dx); i++) {
        const a = ((i - x) * cs + (j - y) * sn) / r;
        const b = ((j - y) * cs - (i - x) * sn) / h;
        if (abs(a) + b * b > 1) continue;
        const idx =
          4 * ((j + (tile >> 1) * side) * width + i + (tile & 1) * side);
        const v = min(255, floor(shade * (a > 0 ? 228 : 191)));
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
  }
  for (let i = 0; i < 94; i++) {
    const t = i * 2.4,
      d = sqrt(rand());
    const x = 256 + cos(t) * 191 * d,
      y = 252 + sin(t) * 181 * d;
    const shade = (0.25 + rand() * 0.85) * (0.45 + y * 0.002);
    for (let j = 0; j < 55; j++) {
      const k = rand() * 6.28,
        a = sqrt(rand());
      const u = x + cos(k) * a * 60,
        v = y + sin(k) * a * 51;
      const tone = (0.51 + j * 0.014 + rand() * 0.52) * shade;
      const dir = rand() * 6.28;
      for (let n = -2; n <= 2; n++) {
        const angle = dir + 0.81 * n;
        dab(
          0,
          u - sin(angle) * 5,
          v + cos(angle) * 5,
          2.1,
          7.7 - abs(n),
          angle,
          tone,
        );
      }
    }
  }
  // Broken, drooping fans with tips clear of their neighbours and a
  // tapering leader. Avoid clipping the top at the atlas gutter.
  dab(1, 256, 253, 10, 247, 0, 0.29);
  for (let i = 0; i < 30; i++) {
    const t = i / 30,
      y = 64 + 443 * t;
    const spread = 228 * (1 - t) ** 1.09 * (0.73 + rand() * 0.27);
    for (const dir of [-1, 1]) {
      const reach = spread * (0.78 + rand() * 0.31);
      const sag = (0.34 + rand() * 0.12) * reach;
      for (let j = 0; j < 96; j++) {
        const u = rand(),
          x = 256 + dir * reach * u;
        const v = y - sag * (u - 0.37 * u * u) + rand() * 6;
        const shade = 0.2 + 0.25 * t + 0.47 * u + 0.42 * rand();
        dab(
          1,
          x,
          v,
          2.6 + 2 * rand(),
          (6 + rand() * 11) * (1.18 - u * 0.59) * (1 - 0.76 * t),
          dir * (1.9 + rand() * 0.87),
          shade,
        );
      }
    }
  }
  for (let i = 0; i < 78; i++) {
    const x = 256 + (rand() - 0.5) * 368,
      y = 246 + (rand() - 0.5) * 290;
    for (let j = 0; j < 8; j++) {
      const angle = (rand() - 0.5) * 2.76;
      dab(
        2,
        x + sin(angle) * 37,
        y - cos(angle) * 43,
        6,
        47,
        angle,
        0.53 + rand() * 0.84,
      );
    }
  }
  for (let y = side; y < width; y++)
    for (let x = side; x < width; x++) {
      const idx = 4 * (y * width + x);
      data.fill(255, idx, idx + 4);
    }
  const tex = new T.DataTexture(data, width, width);
  tex.name = 'Momiji / maple, cedar and bamboo';
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Paint in linear light. Light penetrates the canopy at its crown and
// through the upper leaf tips. No dynamic light per tree or floating sprite.
export function nursery() {
  const pos = [],
    col = [],
    uv = [],
    tri = [];
  const { sin, cos } = Math;
  function vertex(x, y, z, c, k, u, v) {
    pos.push(x, y, z);
    col.push(c.r * k, c.g * k, c.b * k);
    uv.push(u, v);
  }
  function quad() {
    const i = pos.length / 3;
    tri.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function spray(tile, x, y, z, w, h, yaw, tilt, color, k) {
    const cs = cos(yaw),
      sn = sin(yaw),
      ar = sin(tilt),
      alt = cos(tilt);
    quad();
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const u = w * a * 0.5,
        v = h * b * 0.5;
      vertex(
        x + cs * u + sn * v * ar,
        y + v * alt,
        z - sn * u + cs * v * ar,
        color,
        k * (1 + b * 0.6 + a * (0.21 * cs - 0.25 * sn)),
        0.25 + 0.5 * (tile & 1) + a * 0.248,
        0.25 + 0.5 * (tile >> 1) + b * 0.248,
      );
    }
  }
  // Fold the outer leaves down around a lit ridge. Offset that ridge
  // away from the trunk to give each branch a distinct tip in profile.
  function bough(x, y, z, w, h, yaw, pitch, c, k) {
    const cs = cos(yaw),
      sn = sin(yaw),
      dh = sin(pitch),
      reach = cos(pitch);
    const i = pos.length / 3;
    vertex(x, y, z, c, k * 1.3, 0.25, 0.25);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const u = w * 0.5 * a * (1 - 0.18 * b),
        v = h * 0.5 * b;
      vertex(
        x + cs * v * reach - sn * u,
        y + v * dh - h * 0.24,
        z + sn * v * reach + cs * u,
        c,
        k * (0.58 + b * 0.32 + a * 0.13),
        0.25 + 0.246 * a,
        0.25 + 0.246 * b,
      );
    }
    tri.push(
      i,
      i + 1,
      i + 2,
      i,
      i + 2,
      i + 3,
      i,
      i + 3,
      i + 4,
      i,
      i + 4,
      i + 1,
    );
  }
  function stem(x, y, z, dx, h, dz, r, s, c, sides = 5) {
    for (let i = 0; i < sides; i++) {
      quad();
      for (const [j, t] of [
        [i, 0],
        [i + 1, 0],
        [i + 1, 1],
        [i, 1],
      ]) {
        const a = (j * 6.283185) / sides,
          b = t ? s : r;
        vertex(
          x + dx * t + b * cos(a),
          y + h * t,
          z + dz * t + b * sin(a),
          c,
          0.38 + 0.21 * sin(a) + t * 0.43,
          0.75,
          0.75,
        );
      }
    }
  }
  function finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(tri);
    g.computeBoundingBox();
    return g;
  }
  return { spray, bough, stem, finish };
}
