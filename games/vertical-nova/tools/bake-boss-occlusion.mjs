// node tools/bake-boss-occlusion.mjs goliath path/to/goliath.png
// Orthographic, linear ambient visibility. Rows run bow to stern. The left
// half is +Y looking down, followed by the +X and -X elevations. Elevations
// both run bottom to top along U. This is independent of material UVs.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { Matrix4, Vector3 } from 'three';
import { createBossTarget } from '../src/ships/boss-targets.js';
import { getBossHull } from '../src/ships/boss-hulls.js';

const [id, output] = process.argv.slice(2);
if (!output?.endsWith('.png'))
  throw Error('Usage: node tools/bake-boss-occlusion.mjs <boss> <output.png>');
const size = 1024;
const samples = 96;
const { min, max } = getBossHull(id).bounds;
const extent = new Vector3().fromArray(max).sub(new Vector3().fromArray(min));
const centerY = (min[1] + max[1]) / 2;

// Freeze the actual manufactured skin, including reflected and instanced
// parts. Omit the separate propulsion group and combat overlays.
function chassis() {
  const target = createBossTarget(id, { quality: 'high' });
  try {
    const body = target.group.children.find(
      (child) => child.userData.role === 'boss-body',
    );
    body.updateWorldMatrix(true, true);
    const parts = [];
    let count = 0;
    body.traverseVisible((mesh) => {
      if (!mesh.isMesh || mesh.material.transparent) return;
      for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
        const transform = new Matrix4();
        if (mesh.isInstancedMesh) mesh.getMatrixAt(i, transform);
        const part = mesh.geometry
          .clone()
          .applyMatrix4(transform.premultiply(mesh.matrixWorld));
        count += part.index?.count ?? part.attributes.position.count;
        parts.push(part);
      }
    });
    const points = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    let offset = 0;
    for (const part of parts) {
      const { position, normal } = part.attributes;
      for (let i = 0; i < (part.index?.count ?? position.count); i++) {
        const v = part.index?.getX(i) ?? i;
        points[offset] = position.getX(v);
        normals[offset++] = normal.getX(v);
        points[offset] = position.getY(v) - centerY;
        normals[offset++] = normal.getY(v);
        points[offset] = position.getZ(v);
        normals[offset++] = normal.getZ(v);
      }
      part.dispose();
    }
    return { points, normals };
  } finally {
    target.dispose();
  }
}

const { points, normals } = chassis();
const projected = new Float32Array(points.length);
// The same two-sided rasterizer captures the visible receiver and shadow
// depths. Integer coordinates represent pixel centres in every view.
function render(width, height, u, v, eye, capture) {
  const depth = new Float32Array(width * height).fill(-Infinity);
  const cx = (width - 1) / 2,
    cy = (height - 1) / 2;
  const p = projected;
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i],
      y = points[i + 1],
      z = points[i + 2];
    p[i] = u.x * x + u.y * y + u.z * z + cx;
    p[i + 1] = v.x * x + v.y * y + v.z * z + cy;
    p[i + 2] = eye.x * x + eye.y * y + eye.z * z;
  }
  for (let i = 0; i < p.length; i += 9) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    const left = Math.max(0, Math.ceil(Math.min(x, p[i + 3], p[i + 6])));
    const right = Math.min(
      width - 1,
      Math.floor(Math.max(x, p[i + 3], p[i + 6])),
    );
    if (left > right) continue;
    const top = Math.max(0, Math.ceil(Math.min(y, p[i + 4], p[i + 7])));
    const bottom = Math.min(
      height - 1,
      Math.floor(Math.max(y, p[i + 4], p[i + 7])),
    );
    if (top > bottom) continue;
    const bx = p[i + 3] - x,
      by = p[i + 4] - y,
      bz = p[i + 5] - z;
    const cx = p[i + 6] - x,
      cy = p[i + 7] - y,
      cz = p[i + 8] - z;
    const area = bx * cy - cx * by;
    if (Math.abs(area) < 1e-8) continue;
    const db = cy / area,
      dc = -by / area;
    for (let row = top; row <= bottom; row++) {
      let b = ((left - x) * cy - (row - y) * cx) / area;
      let c = ((row - y) * bx - (left - x) * by) / area;
      // Long, narrow strips can cover a tiny sliver of their bounding box.
      // Clip each scanline using the three nonnegative barycentric weights.
      let first = left,
        last = right;
      if (right - left > 16) {
        const a = 1 - b - c,
          da = -db - dc;
        const lo = Math.ceil(
          Math.max(
            0,
            da > 0 ? (-a - 1e-7) / da : 0,
            db > 0 ? (-b - 1e-7) / db : 0,
            dc > 0 ? (-c - 1e-7) / dc : 0,
          ),
        );
        const hi = Math.floor(
          Math.min(
            right - left,
            da < 0 ? (-a - 1e-7) / da : Infinity,
            db < 0 ? (-b - 1e-7) / db : Infinity,
            dc < 0 ? (-c - 1e-7) / dc : Infinity,
          ),
        );
        first += lo;
        last = left + hi;
        b += lo * db;
        c += lo * dc;
      }
      for (let col = first; col <= last; col++, b += db, c += dc) {
        if (b < -1e-7 || c < -1e-7 || b + c > 1.0000001) continue;
        const pixel = row * width + col;
        const d = z + b * bz + c * cz;
        if (d <= depth[pixel]) continue;
        depth[pixel] = d;
        if (capture) capture(pixel, i, b, c);
      }
    }
  }
  return depth;
}

const pixels = size * size;
const position = new Float32Array(pixels * 3);
const normal = new Float32Array(pixels * 3);
const visible = new Float32Array(pixels);
const weight = new Float32Array(pixels);
const down = new Vector3(0, 0, -size / extent.z);
const views = [
  [0, 512, new Vector3(512 / extent.x, 0, 0), new Vector3(0, 1, 0)],
  [512, 256, new Vector3(0, 256 / extent.y, 0), new Vector3(1, 0, 0)],
  [768, 256, new Vector3(0, 256 / extent.y, 0), new Vector3(-1, 0, 0)],
];
const mask = new Uint8Array(pixels);
for (const [start, width, across, eye] of views) {
  render(width, size, across, down, eye, (pixel, i, b, c) => {
    const dst = start + Math.floor(pixel / width) * size + (pixel % width);
    mask[dst] = 1;
    const interpolate = (a, j) =>
      (1 - b - c) * a[j] + b * a[j + 3] + c * a[j + 6];
    const n = new Vector3(
      interpolate(normals, i),
      interpolate(normals, i + 1),
      interpolate(normals, i + 2),
    ).normalize();
    if (!n.lengthSq()) n.copy(eye);
    if (n.dot(eye) < 0) n.negate();
    n.toArray(normal, dst * 3);
    for (let axis = 0; axis < 3; axis++)
      position[dst * 3 + axis] = interpolate(points, i + axis);
  });
}

// Integrate cosine-weighted visibility over a deterministic Fibonacci sphere.
// Orthographic depth maps include overhangs and the far wall of each pocket.
const density = (1.25 * size) / extent.z;
const bias = 0.84 / density;
for (let k = 0; k < samples; k++) {
  const y = (2 * k + 1) / samples - 1;
  const a = k * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - y * y);
  const light = new Vector3(r * Math.cos(a), y, r * Math.sin(a));
  const u = new Vector3(-light.z, 0, light.x).setLength(density);
  const v = new Vector3().crossVectors(light, u);
  const span = (axis) =>
    Math.ceil(
      Math.abs(axis.x) * extent.x +
        Math.abs(axis.y) * extent.y +
        Math.abs(axis.z) * extent.z,
    ) + 4;
  const width = span(u),
    height = span(v);
  const map = render(width, height, u, v, light);
  for (let pixel = 0; pixel < pixels; pixel++) {
    if (!mask[pixel]) continue;
    const i = pixel * 3;
    const nx = normal[i],
      ny = normal[i + 1],
      nz = normal[i + 2];
    const cosine = light.x * nx + light.y * ny + light.z * nz;
    if (cosine <= 0) continue;
    weight[pixel] += cosine;
    const x = position[i] + bias * nx;
    const y = position[i + 1] + bias * ny;
    const z = position[i + 2] + bias * nz;
    const col = Math.floor(u.x * x + u.z * z + width / 2);
    const row = Math.floor(v.x * x + v.y * y + v.z * z + height / 2);
    const d = light.x * x + light.y * y + light.z * z;
    if (map[row * width + col] <= d + 0.15 / density) visible[pixel] += cosine;
  }
}

// Small bilateral filter keeps the contact edge tight. Extrude the nearest
// valid texel into a gutter within each projection for filtered mips. Fade
// the gutter toward white so a thin dark joint cannot stripe an empty tile.
const image = new Uint8Array(pixels);
for (const [start, width] of views) {
  const queue = new Int32Array(size * width);
  let tail = 0;
  for (let row = 0; row < size; row++)
    for (let col = start; col < start + width; col++) {
      const p = row * size + col;
      if (!mask[p]) continue;
      let sum = 0,
        total = 0;
      for (
        let y = Math.max(0, row - 2);
        y <= Math.min(size - 1, row + 2);
        y++
      ) {
        for (
          let x = Math.max(start, col - 2);
          x <= Math.min(start + width - 1, col + 2);
          x++
        ) {
          const q = y * size + x;
          if (!mask[q]) continue;
          let distance = 0;
          for (let axis = 0; axis < 3; axis++)
            distance += (position[3 * p + axis] - position[3 * q + axis]) ** 2;
          const w = 1 / (1 + distance * density ** 2 * 0.6);
          sum += (w * visible[q]) / weight[q];
          total += w;
        }
      }
      image[p] = Math.round(255 * (0.18 + (0.82 * sum) / total));
      queue[tail++] = p;
    }
  const extend = (p, q) => {
    if (mask[q]) return;
    mask[q] = Math.min(24, mask[p] + 1);
    const fade = Math.max(0, (mask[q] - 12) / 12);
    image[q] = Math.round(image[p] + (255 - image[p]) * fade);
    queue[tail++] = q;
  };
  for (let head = 0; head < tail; head++) {
    const p = queue[head];
    if (p % size > start) extend(p, p - 1);
    if (p % size < start + width - 1) extend(p, p + 1);
    if (p >= size) extend(p, p - size);
    if (p < pixels - size) extend(p, p + size);
  }
}

// Linear 8-bit grayscale PNG, no gamma profile or alpha.
function chunk(type, data) {
  const bytes = Buffer.alloc(data.length + 12);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4);
  bytes.set(data, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}
const header = Buffer.alloc(13);
header.writeUInt32BE(size);
header.writeUInt32BE(size, 4);
header[8] = 8;
const rows = Buffer.alloc((size + 1) * size);
for (let y = 0; y < size; y++)
  rows.set(image.subarray(y * size, (y + 1) * size), y * (size + 1) + 1);
writeFileSync(
  output,
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);
