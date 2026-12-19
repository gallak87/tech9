import * as T from 'three';
import { cometVariation as variation } from './variation.js';

const step = 22;

// Sample a bounded volume in metres. The caller places positive masses,
// then cuts voids after erosion so weathering cannot refill them.
export function createCometNucleus({
  bounds,
  sun,
  deposit,
  carve,
  trim,
  outcrops: detail,
}) {
  if (
    bounds.isEmpty() ||
    !Number.isFinite(bounds.min.lengthSq() + bounds.max.lengthSq())
  )
    throw new RangeError('A comet requires finite, ordered bounds');
  const min = bounds.min,
    size = bounds.getSize(new T.Vector3());
  const [X, Y, Z] = size.toArray().map((x) => Math.ceil(x / step) + 1);
  const plane = X * Y;
  const field = new Float32Array(plane * Z).fill(900);
  // Deposit fractured plates and inclined masses in a bounded part of the
  // volume. Tilting adjacent beds in one direction ties them to one body.
  function rock(p, rx, ry, rz, lean = 0, skew = 0) {
    const start = p.clone().sub(min).divideScalar(step);
    const xa = Math.ceil((rx + ry * Math.abs(lean) + 65) / step),
      ya = Math.ceil((ry + 65) / step),
      za = Math.ceil((rz + ry * Math.abs(skew) + 65) / step);
    const scale = Math.min(rx, ry, rz);
    for (
      let z = Math.max(1, Math.floor(start.z - za));
      z <= Math.min(Z - 2, start.z + za);
      z++
    )
      for (
        let y = Math.max(1, Math.floor(start.y - ya));
        y <= Math.min(Y - 2, start.y + ya);
        y++
      ) {
        const dy = (y - start.y) * step,
          dz = ((z - start.z) * step + skew * dy) / rz;
        const v = dy / ry,
          k = z * plane + y * X;
        const base = v * v + dz * dz;
        if (base > 1.65) continue;
        for (
          let x = Math.max(1, Math.floor(start.x - xa));
          x <= Math.min(X - 2, start.x + xa);
          x++
        ) {
          const u = ((x - start.x) * step - lean * dy) / rx;
          const r = Math.max(
            (u * u + base - 1) * 0.51,
            Math.abs(v + 0.18 * u - 0.14 * dz) - 0.86,
            Math.abs(u * 0.92 + dz * 0.56 + 0.24 * v) - 0.88,
          );
          field[k + x] = Math.min(field[k + x], r * scale);
        }
      }
  }
  deposit(rock);
  // Abrade the complete volume before the final safety cut. Use correlated
  // ridges at three scales so even the detached peaks share the dip of the ice.
  for (let z = 1; z < Z - 1; z++)
    for (let y = 1; y < Y - 1; y++) {
      const k = z * plane + y * X;
      for (let x = 1; x < X - 1; x++) {
        if (field[k + x] > 95) continue;
        const a = x - 0.32 * y,
          b = z + 0.21 * y;
        const wx = min.x + x * step,
          wy = min.y + y * step,
          wz = min.z + z * step;
        if (trim) field[k + x] = Math.max(field[k + x], trim(wx, wy, wz));
        field[k + x] +=
          24 * Math.sin(0.24 * a + 0.13 * b + Math.cos(0.21 * y)) +
          22 * Math.cos(0.28 * b - 0.11 * a) +
          13 * Math.abs(Math.sin(0.63 * a + 0.26 * b + 0.17 * y)) * 2 -
          13 +
          8 * Math.sin(0.74 * b + 0.57 * y) +
          5 * Math.sin(a * 2.4 + b * 1.3) +
          5 * (variation(k + x) - 0.5);
      }
    }
  function clear(p, rx, ry = rx) {
    const c = p.clone().sub(min).divideScalar(step);
    const dx = (rx + 40) / step,
      dy = (ry + 42) / step;
    for (
      let z = Math.max(1, Math.floor(c.z - dx));
      z <= Math.min(Z - 2, c.z + dx);
      z++
    )
      for (
        let y = Math.max(1, Math.floor(c.y - dy));
        y <= Math.min(Y - 2, c.y + dy);
        y++
      ) {
        const yy = ((y - c.y) * rx) / ry,
          v = (z - c.z) ** 2 + yy * yy,
          k = z * plane + y * X;
        for (
          let x = Math.max(1, Math.floor(c.x - dx));
          x <= Math.min(X - 2, c.x + dx);
          x++
        ) {
          const d = rx - Math.sqrt(v + (x - c.x) ** 2) * step;
          if (d < -35) continue;
          field[k + x] = Math.max(
            field[k + x],
            d +
              Math.min(24, Math.abs(d)) *
                0.41 *
                Math.sin(x * 1.73 + z * 0.92 + y * 2.71) +
              12 * Math.sin(x * 0.57 + z * 0.42 + y * 0.25) +
              12 * Math.cos(y * 0.83 + z * 0.41 - x * 0.31),
          );
        }
      }
  }
  carve?.(clear);
  return triangulate(field, X, Y, Z, min, sun, detail);
}

// One vertex per cut voxel, shared by the three families of dual faces.
// Compute ambient occlusion from the original rock volume in a wider shell.
function triangulate(field, X, Y, Z, min, sun, detail) {
  const plane = X * Y,
    strides = [1, X, plane],
    cube = [0, 1, X, X + 1, plane, plane + 1, plane + X, plane + X + 1];
  // March the density field once along the fixed solar vector. Preserve
  // the blocked light behind tall ridges even outside the local shadow map.
  const rays = [2, 3, 4, 6, 8, 11, 15, 20, 26, 33, 42].map((t) => ({
    x: Math.round(sun.x * t),
    y: Math.round(sun.y * t),
    z: Math.round(sun.z * t),
    spread: 13 + t * 1.4,
  }));
  const sunlight = [];
  const ids = new Int32Array(field.length);
  const positions = [],
    indices = [],
    shade = [];
  for (let z = 0; z < Z - 1; z++)
    for (let y = 0; y < Y - 1; y++)
      for (let x = 0; x < X - 1; x++) {
        const i = x + y * X + z * plane,
          sign = field[i] < 0;
        let j = 1;
        while (j < 8 && field[i + cube[j]] < 0 === sign) j++;
        if (j === 8) continue;
        let sx = 0,
          sy = 0,
          sz = 0,
          count = 0;
        for (let a = 0; a < 3; a++)
          for (let c = 0; c < 8; c++) {
            if (c & (1 << a)) continue;
            const first = field[i + cube[c]],
              other = field[i + cube[c] + strides[a]];
            if (first < 0 === other < 0) continue;
            const t = first / (first - other);
            count++;
            sx += a === 0 ? t : c & 1;
            sy += a === 1 ? t : (c & 2) / 2;
            sz += a === 2 ? t : (c & 4) / 4;
          }
        const id = positions.length / 3;
        ids[i] = id;
        positions.push(
          min.x + (x + sx / count) * step,
          min.y + (y + sy / count) * step,
          min.z + (z + sz / count) * step,
        );
        let covered = 0;
        for (const s of strides)
          for (const h of [-7, -3, 3, 7]) if (field[i + s * h] < 0) covered++;
        shade.push(1 - covered / 12);
        let direct = 1;
        for (const r of rays) {
          const xx = x + r.x,
            yy = y + r.y,
            zz = z + r.z;
          if (xx < 0 || xx >= X || yy < 0 || yy >= Y || zz < 0 || zz >= Z)
            break;
          const d = field[xx + yy * X + zz * plane];
          direct = Math.min(
            direct,
            T.MathUtils.smoothstep(d, -r.spread, r.spread),
          );
          if (direct === 0) break;
        }
        sunlight.push(direct);
        for (let a = 0; a < 3; a++) {
          if (field[i + strides[a]] < 0 === sign) continue;
          const b = strides[(a + 1) % 3],
            c = strides[(a + 2) % 3];
          const u = ids[i - b],
            v = ids[i - b - c],
            w = ids[i - c];
          if (sign) indices.push(id, u, v, id, v, w);
          else indices.push(id, w, v, id, v, u);
        }
      }
  if (detail)
    outcrops(detail, positions, indices, shade, sunlight, (p) => {
      const v = p.clone().sub(min).divideScalar(step).round();
      const i = v.x + X * v.y + plane * v.z;
      return new T.Vector3(
        field[i + 1] - field[i - 1],
        field[i + X] - field[i - X],
        field[i + plane] - field[i - plane],
      ).normalize();
    });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('exposure', new T.Float32BufferAttribute(shade, 1));
  g.setAttribute('sunlight', new T.Float32BufferAttribute(sunlight, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Anchor fractured buttresses in the mesh, following the local slope
// and the prevailing dip of the ice. Keep their faces in the same mesh
// so the collider and the visible cliffs always agree.
function outcrops(
  { path, columns = [], radius = 56, columnRadius = 78, reach = 520 },
  positions,
  indices,
  shade,
  sunlight,
  gradient,
) {
  const count = shade.length;
  const pole = new T.Vector3(0.21, 1, 0.29).normalize();
  const origin = new T.Vector3(),
    outward = new T.Vector3(),
    along = new T.Vector3();
  const random = variation;
  // Share the surface normals across the frost. The material restores
  // the sharp component of each face using its geometric normal.
  function face(a, b, c, d) {
    indices.push(a, b, c);
    if (d !== undefined) indices.push(a, c, d);
  }
  for (let i = 0; i < count; i++) {
    if (random(i + 783) > 0.036) continue;
    origin.fromArray(positions, 3 * i);
    let distance = Infinity;
    for (const p of path) {
      const r = origin.distanceToSquared(p);
      if (r < distance) {
        distance = r;
        outward.subVectors(p, origin);
      }
    }
    if (distance > reach ** 2) continue;
    const normal = gradient(origin);
    if (
      !(normal.dot(outward) > 0.28 * Math.sqrt(distance)) ||
      Math.abs(normal.dot(pole)) > 0.89
    )
      continue;
    outward.copy(normal).projectOnPlane(pole).normalize();
    // Bound the entire rock fan, including the back and the outside ledges.
    let clearance = Math.sqrt(distance) - radius;
    for (const p of columns) {
      const r = (origin.x - p.x) ** 2 + (origin.z - p.z) ** 2;
      if (r < (clearance + columnRadius) ** 2)
        clearance = Math.sqrt(r) - columnRadius;
    }
    const size = Math.min(0.61 * clearance, 22 + random(i + 117) ** 1.6 * 114);
    if (size < 9) continue;
    outward.applyAxisAngle(pole, (random(i + 300) - 0.5) * 0.4);
    along.crossVectors(pole, outward);
    const vertical = new T.Vector3()
      .crossVectors(normal, along)
      .normalize()
      .lerp(pole, 0.35)
      .normalize();
    const slope = (random(i + 14) - 0.5) * 0.69,
      skew = (random(i + 32) - 0.5) * 0.63;
    const width = 0.48 + 0.52 * random(i + 17),
      lip = 0.35 + 0.39 * random(i + 52);
    const points = [
      [0.82, -0.65],
      [1, 0.31],
      [0.42, 1],
      [-0.39, 0.91],
      [-0.98, 0.5],
      [-0.76, -0.51],
    ];
    const rows = [
      [-0.93, 0.42, -0.27],
      [-0.51, 0.84, -0.06],
      [0.37, 1, 0],
      [0.73, 0.64, -0.17],
    ].map(([height, scale, inset], j) =>
      points.map(([x, z], k) => {
        const seed = i * 67 + j * 6 + k;
        const u = width * x * scale + skew * height;
        const h = height + 0.38 * (random(seed) - 0.5) + slope * u;
        const d = lip * z * scale + inset + 0.23 * (random(seed + 56) - 0.5);
        const offset = along
          .clone()
          .multiplyScalar(u)
          .addScaledVector(vertical, h)
          .addScaledVector(outward, d);
        const p = origin
          .clone()
          .addScaledVector(offset.clampLength(0, 1.6), size);
        const edge = T.MathUtils.clamp(0.61 + 0.35 * h + 0.62 * d, 0.13, 1);
        const id = shade.length;
        positions.push(p.x, p.y, p.z);
        shade.push(Math.min(1, 0.14 + shade[i] * edge));
        sunlight.push(sunlight[i] * edge);
        return id;
      }),
    );
    for (let a = 0; a < points.length; a++) {
      const b = (a + 1) % points.length;
      for (let j = 1; j < rows.length; j++) {
        const lo = rows[j - 1],
          hi = rows[j];
        face(lo[a], hi[a], hi[b], lo[b]);
      }
      if (a > 0 && b > 0) {
        face(rows[0][0], rows[0][a], rows[0][b]);
        face(rows[3][0], rows[3][b], rows[3][a]);
      }
    }
  }
}
