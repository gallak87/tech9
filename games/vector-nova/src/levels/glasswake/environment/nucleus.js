import * as T from 'three';
import { cometSun } from '../cosmos/index.js';

// Closed surfaces over a volumetric union. The same cuts form the playable
// chasms, the mouth of Ice Crown and the physical faces at each jump.
const cache = new WeakMap();
const step = 22;
const up = new T.Vector3(0, 1, 0);
const frac = (v) => v - Math.floor(v);
export const variation = (n) => frac(Math.sin(n * 143.235 + 71.9) * 28365.57);

function build(track) {
  const bounds = new T.Box3();
  for (let s = 0; s < track.length; s += 25)
    bounds.expandByPoint(track.sample(s).position);
  bounds.expandByScalar(1000);
  const min = bounds.min,
    size = bounds.getSize(new T.Vector3());
  const [X, Y, Z] = size.toArray().map((x) => Math.ceil(x / step) + 1);
  const plane = X * Y;
  const field = new Float32Array(plane * Z).fill(900);
  // Deposit fractured plates and inclined masses in a bounded part of the
  // volume. Tilting adjacent beds in one direction ties them to one body.
  function rock(p, rx, ry, rz, lean, skew) {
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
  const leap = (s) =>
    track.jumps.find((j) => s >= j.takeoff - 62 && s <= j.landingStart + 72);
  for (let s = 0; s < track.length; s += 134) {
    const { position: p, tangent: t } = track.sample(s);
    const lateral = new T.Vector3().crossVectors(up, t).normalize();
    const n = variation(s + 21);
    const cave = s > 2650 && s < 3350;
    const horizon = s < 650 || s > 7700;
    const fall = s > 3680 && s < 5470;
    const open = leap(s) || (s > 5640 && s < 6800) || (s > 7270 && s < 7840);
    if (!open && !fall) {
      const base = p.clone().addScaledVector(up, horizon ? -601 : -465);
      rock(base, 364 + n * 120, 385 + n * 54, 485 - n * 125, 0.19, 0.05);
      if (horizon) continue;
      const side = variation(Math.floor(s / 400)) < 0.54 ? 1 : -1;
      const cliff = p.clone().addScaledVector(lateral, side * (237 + 100 * n));
      cliff.y += cave ? 37 : -154;
      rock(
        cliff,
        224 + n * 107,
        231 + variation(s + 4) * 360,
        268,
        0.36,
        -0.14,
      );
      if (cave)
        rock(p.clone().addScaledVector(up, 82), 298, 315, 350, 0.26, -0.05);
    }
    if (s % 268 === 0 && !open && !fall) {
      const side = variation(s + 83) < 0.5 ? -1 : 1;
      const pylon = p.clone().addScaledVector(lateral, side * (106 + 144 * n));
      pylon.y -= 130;
      rock(pylon, 93 + 80 * n, 111 + 217 * variation(s + 2), 117, 0.24, -0.26);
    }
  }
  // The plunge passes the broken end of a thrust sheet. Its leaning
  // buttresses give the pilot a continuous reference through both rolls.
  rock(new T.Vector3(2100, 78, 440), 623, 341, 356, 0.39, -0.17);
  rock(new T.Vector3(1920, 353, 420), 401, 453, 251, 0.29, -0.12);
  for (let i = 0; i < 11; i++) {
    const h = 155 + variation(i + 84) * 325;
    rock(
      new T.Vector3(1510 + i * 89, 130 + h * 0.46, 480 + i * 22),
      91 + variation(i) * 88,
      h,
      168,
      0.36,
      -0.08,
    );
  }
  // Fins of the sunward ridge protrude into space to the right of the grid.
  for (let i = 0; i < 7; i++) {
    const h = 261 + variation(i + 123) * 241;
    rock(
      new T.Vector3(330 + i * 43, 253 + i * 10, -119 - i * 103),
      125,
      h,
      135,
      0.13,
      -0.09,
    );
  }
  // Delaminated crown. Thin, steeply inclined beds are still part
  // of the mass, so the forked silhouettes cast real shadows.
  for (const [x, y, z, dir] of [
    [1110, 470, -800, 1],
    [2680, 686, 340, -1],
    [2230, 690, 352, 1],
    [-605, 238, -250, 1],
    [1690, 325, -710, 1],
    [1470, 232, 570, 1],
  ]) {
    for (let i = 0; i < 9; i++) {
      const h = 119 + variation(i + x) * 323;
      rock(
        new T.Vector3(x + i * 58, y - 110 + variation(i + z) * 125, z + i * 15),
        54 + h * 0.11,
        h,
        113,
        dir * (0.33 + 0.14 * variation(i)),
        0.19,
      );
    }
  }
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
        if (wx < 320 && wz < 260) {
          field[k + x] = Math.max(field[k + x], wy - 323 - 0.7 * wx);
        }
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
  for (let s = 0; s < track.length; s += 16) {
    const { position: p } = track.sample(s),
      j = leap(s);
    // Stock and upgraded craft can fly hundreds of metres beyond the lip.
    // Leave the receiver open until they are back on the ice.
    const sky = s < 2840 || s > 3490;
    if (s >= 2300 && s <= 3100 && s % 32 === 0) {
      const extra = 1 - T.MathUtils.smoothstep(s, 2560, 3080);
      clear(p.clone().addScaledVector(up, 140 * extra), 118, 116 + 125 * extra);
    }
    const radius = 95 + 15 * Math.sin(s / 88) + 11 * Math.cos(s / 160);
    clear(p, radius);
    if (s % 48 === 0) {
      if (sky) {
        clear(p.clone().addScaledVector(up, 253), radius * 2.08, 316);
        if (s > 3600 && s < 5490) clear(p, 140, 185);
      } else {
        const d = Math.sin(s * 0.042);
        clear(
          p.clone().add(new T.Vector3(5, 46 + d * 17, d * 33)),
          104 + 12 * d,
          146 + 22 * d,
        );
      }
    }
    if (j && s % 32 === 0) {
      const f = T.MathUtils.clamp(
        (s - j.takeoff) / (j.landingStart - j.takeoff),
        0,
        1,
      );
      const u = track
        .sample(j.takeoff)
        .position.clone()
        .lerp(track.sample(j.landingStart).position, f);
      clear(
        u.clone().addScaledVector(up, 203),
        155 + 103 * Math.sin(f * Math.PI),
        492,
      );
      if (f > 0.03 && f < 0.95)
        clear(u.clone().addScaledVector(up, -316), 173, 490);
    }
  }
  return triangulate(track, field, X, Y, Z, min);
}

// One vertex per cut voxel, shared by the three families of dual faces.
// Compute ambient occlusion from the original rock volume in a wider shell.
function triangulate(track, field, X, Y, Z, min) {
  const plane = X * Y,
    strides = [1, X, plane],
    cube = [0, 1, X, X + 1, plane, plane + 1, plane + X, plane + X + 1];
  // March the density field once along the fixed solar vector. Preserve
  // the blocked light behind tall ridges even outside the local shadow map.
  const sun = cometSun();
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
  outcrops(track, positions, indices, shade, sunlight, (p) => {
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
function outcrops(track, positions, indices, shade, sunlight, gradient) {
  const count = shade.length;
  const route = [],
    flights = [];
  for (let s = 0; s < track.length; s += 24) {
    const p = track.sample(s).position;
    route.push(p);
    if (track.jumps.some((j) => s >= j.takeoff - 60 && s <= j.landingEnd + 60))
      flights.push(p);
  }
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
    for (const p of route) {
      const r = origin.distanceToSquared(p);
      if (r < distance) {
        distance = r;
        outward.subVectors(p, origin);
      }
    }
    if (distance > 520 ** 2) continue;
    const normal = gradient(origin);
    if (
      !(normal.dot(outward) > 0.28 * Math.sqrt(distance)) ||
      Math.abs(normal.dot(pole)) > 0.89
    )
      continue;
    outward.copy(normal).projectOnPlane(pole).normalize();
    // Bound the entire rock fan, including the back and the outside ledges.
    let clearance = Math.sqrt(distance) - 56;
    for (const p of flights) {
      const r = (origin.x - p.x) ** 2 + (origin.z - p.z) ** 2;
      if (r < (clearance + 78) ** 2) clearance = Math.sqrt(r) - 78;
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

export function getCometTerrain(track) {
  if (!cache.has(track)) cache.set(track, build(track));
  const g = cache.get(track);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  mesh.name = 'Glasswake / split carbon nucleus';
  return mesh;
}
