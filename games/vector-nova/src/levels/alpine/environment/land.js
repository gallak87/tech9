import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three';
const { floor, abs, sin, max, min, hypot } = Math;
const { smoothstep, lerp, clamp } = MathUtils;
const tile = 48,
  step = 15,
  nx = 8 * tile,
  nz = 20 * tile,
  x0 = -3600,
  z0 = -12960;
const cache = new WeakMap();

// Sample the snow cut and all foundations against the very same triangles.
// A grid of short route spans also keeps tree placement off the banking.
function survey(track) {
  const bins = new Map();
  const key = (x, z) => x * 512 + z;
  for (let s = -105; s <= track.length; s += 10) {
    const {
      position: { x, y, z },
      up,
      right,
    } = track.sample(s);
    const p = {
      x,
      y,
      z,
      s,
      tilt: max(abs(right.y), 1 - smoothstep(up.y, -0.2, 0.7)),
    };
    const cx = floor(x / 150),
      cz = floor(z / 150);
    for (let i = cx - 2; i <= cx + 2; i++)
      for (let j = cz - 2; j <= cz + 2; j++) {
        const k = key(i, j);
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(p);
      }
  }
  return (x, z) => {
    let best = 300 ** 2,
      p = null;
    for (const q of bins.get(key(floor(x / 150), floor(z / 150))) ?? []) {
      const d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d < best) {
        p = q;
        best = d;
      }
    }
    return { p, d: Math.sqrt(best) };
  };
}
// Nested ridges share a tilted geological axis. Keeping the cell gradients
// linear gives the skyline broken ridgelines rather than smooth waves.
function rock(x, z) {
  const u = floor(x),
    v = floor(z);
  const noise = (i, j) => {
    let h = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const row = (j) => lerp(noise(u, j), noise(u + 1, j), x - u);
  return lerp(row(v), row(v + 1), z - v);
}
function relief(x, z, nearest) {
  const { p, d } = nearest(x, z);
  const u = x + 0.32 * z,
    v = z - 0.13 * x;
  const spur = 1 - abs(rock(u / 610, v / 490));
  const ridge = 1 - abs(rock(u / 205, v / 266));
  const crag =
    rock(u / 83, v / 106) +
    0.53 * rock(u / 37, v / 59) +
    0.24 * rock(u / 18, v / 29);
  const shoulder = abs(x + 835 + 365 * sin(0.0011 * z)) - 565;
  const backbone = max(85, 2630 + z * 0.245);
  const mass = clamp(shoulder * 0.4, 0, 570);
  const y =
    backbone -
    205 +
    mass * (0.32 + 0.69 * spur + 0.14 * ridge) +
    153 * (spur - 0.4) +
    101 * ridge +
    48 * crag;
  if (!p) return y;
  const gully =
    (1 - smoothstep(abs(p.s - 7160), 57, 229)) * 226 +
    (1 - smoothstep(abs(p.s - 2268), 45, 154)) * 124 +
    (1 - smoothstep(abs(p.s - 12530), 43, 202)) * 185;
  const apron = smoothstep(p.s, 7190, 7410) * (1 - smoothstep(p.s, 8120, 8470));
  const benches = p.y - 8 - 29 * p.tilt - gully;
  const mound =
    lerp(0.48 * sin(0.0027 * p.s + 0.25) + 0.27, 0.18, apron) * max(0, d - 32);
  const contour =
    benches + mound + crag * (1.1 + smoothstep(d, 35, 175) * (24 - 20 * apron));
  return lerp(contour, y, smoothstep(d, 108 + apron * 90, 295));
}
export function landscape(track) {
  if (cache.has(track)) return cache.get(track);
  const nearest = survey(track);
  const field = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0, k = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++)
      field[k++] = relief(x0 + i * step, z0 + j * step, nearest);
  // Settle abrupt cliff cuts where two switchback surveys meet.
  const stride = nx + 1;
  const mask = new Float32Array(field.length);
  for (let i = 0; i < mask.length; i++)
    mask[i] = smoothstep(
      nearest(x0 + (i % stride) * step, z0 + floor(i / stride) * step).d,
      43,
      120,
    );
  for (let pass = 0; pass < 3; pass++) {
    const prior = field.slice();
    for (let k = stride; k < field.length - stride; k++) {
      if (!mask[k] || k % stride === 0 || k % stride === nx) continue;
      const avg =
        (prior[k - 1] + prior[k + 1] + prior[k - stride] + prior[k + stride]) *
        0.25;
      field[k] = lerp(prior[k], avg, mask[k] * 0.55);
    }
  }
  function ground(x, z) {
    const u = clamp((x - x0) / step, 0, nx),
      v = clamp((z - z0) / step, 0, nz);
    const i = min(nx - 1, floor(u)),
      j = min(nz - 1, floor(v));
    const a = j * (nx + 1) + i,
      b = a + nx + 1,
      dx = u - i,
      dz = v - j;
    return dx + dz <= 1
      ? field[a] * (1 - dx - dz) + field[a + 1] * dx + field[b] * dz
      : field[b + 1] * (dx + dz - 1) +
          field[b] * (1 - dx) +
          field[a + 1] * (1 - dz);
  }
  function tiles(visit, physical = false) {
    for (let j = 0; j < nz; j += tile)
      for (let i = 0; i < nx; i += tile) {
        const positions = [],
          normals = [],
          indices = [];
        const x = x0 + i * step,
          z = z0 + j * step;
        if (
          physical &&
          !track.jumps.some((jump) => {
            const v = track.sample(
              (jump.takeoff + jump.landingEnd) / 2,
            ).position;
            return abs(v.x - x - 360) < 1200 && abs(v.z - z - 360) < 1200;
          })
        )
          continue;
        for (let b = 0; b <= tile; b++)
          for (let a = 0; a <= tile; a++) {
            const px = x + a * step,
              pz = z + b * step;
            const k = (j + b) * (nx + 1) + i + a;
            positions.push(px, field[k], pz);
            if (!physical) {
              const dx =
                (field[k - 1] ?? field[k]) - (field[k + 1] ?? field[k]);
              const dz =
                (field[k - nx - 1] ?? field[k]) -
                (field[k + nx + 1] ?? field[k]);
              const len = hypot(dx, 2 * step, dz);
              normals.push(dx / len, (2 * step) / len, dz / len);
            }
            if (a === tile || b === tile) continue;
            if (physical && nearest(px, pz).d >= 235) continue;
            const n = b * (tile + 1) + a;
            indices.push(
              n,
              n + tile + 1,
              n + 1,
              n + 1,
              n + tile + 1,
              n + tile + 2,
            );
          }
        if (!indices.length) continue;
        const geo = new BufferGeometry();
        geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
        if (!physical)
          geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
        geo.setIndex(indices);
        visit('snowfield-' + i + '-' + j, geo);
      }
  }
  const land = { ground, nearest, tiles };
  cache.set(track, land);
  return land;
}
