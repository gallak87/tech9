import * as T from 'three';
import { createRiverSlate } from './slate.js';

export function randomSource(seed) {
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed);
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (x) => x * x * (3 - 2 * x);
function noise(x, z) {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    fx = smooth(x - ix),
    fz = smooth(z - iz);
  const h = (a, b) => {
    let v = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  return T.MathUtils.lerp(
    T.MathUtils.lerp(h(ix, iz), h(ix + 1, iz), fx),
    T.MathUtils.lerp(h(ix, iz + 1), h(ix + 1, iz + 1), fx),
    fz,
  );
}
const RIVER_LEVEL = 0;
// Water escapes the hollow, rounds the grid, then flows under the return
// towards the plunge pool. Wider bends allow a single continuous water mesh.
const points = new T.CatmullRomCurve3(
  [
    [-910, 1590],
    [-450, 1490],
    [-55, 1220],
    [152, 900],
    [181, 635],
    [62, 315],
    [0, 0],
    [98, -226],
    [344, -326],
    [645, -373],
    [881, -244],
    [1030, -55],
    [1290, 25],
    [1640, 50],
    [2090, -172],
    [2560, -202],
    [2870, -70],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
)
  .getSpacedPoints(88)
  .map((p) => [p.x, p.z]);
const segments = points.slice(1).map(([x, z], i) => {
  const [a, b] = points[i],
    u = x - a,
    v = z - b;
  return { a, b, u, v, den: u * u + v * v };
});

export function createForestTerrain(track) {
  const route = [];
  for (let s = 0; s < track.length; s += 12)
    route.push(track.sample(s).position);
  const banks = route.filter((p) => p.y < 155);
  const height = (x, z) => {
    let d2 = Infinity;
    for (const { a, b, u, v, den } of segments) {
      const t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / den));
      d2 = Math.min(d2, (x - a - u * t) ** 2 + (z - b - v * t) ** 2);
    }
    const d = Math.sqrt(d2);
    const lake = Math.max(
      0,
      1 - ((x - 1030) ** 2 + (z + 55) ** 2) / 96000,
      1 - ((x + 55) ** 2 + (z - 1220) ** 2) / 90000,
    );
    const width = 74 + noise(x * 0.006, z * 0.006) * 34 + lake * 64;
    const bank = d - width;
    const fine = noise(x * 0.017, z * 0.017);
    const hill =
      noise(x * 0.002 + 9, z * 0.002 + 19) * 123 +
      noise(x * 0.007, z * 0.007) * 49 +
      fine * 14;
    let y = Math.min(
      46 + hill,
      bank * (0.46 + 0.45 * fine) +
        T.MathUtils.smoothstep(bank, 16, 165) * hill * 0.45,
    );
    // The river cuts through discontinuous shelves on its outside bends.
    const layers = 5.2 * Math.sin(y * 0.18 + fine * 0.95);
    y = Math.max(-32, y + layers * T.MathUtils.smoothstep(y, 6, 34));
    for (const p of banks) {
      const r2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (r2 < 145 ** 2)
        y = Math.min(y, p.y - 24 + Math.max(0, Math.sqrt(r2) - 40) * 1.25);
    }
    const heart = Math.hypot(x + 55, z - 1220);
    const room = T.MathUtils.smoothstep(heart, 410, 565);
    return Math.min(y, 6 + hill * 0.12 + room * 190);
  };
  const geometry = new T.PlaneGeometry(4600, 3900, 288, 244)
    .rotateX(-Math.PI / 2)
    .translate(900, 0, 600);
  const p = geometry.attributes.position,
    colors = [];
  const color = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = height(x, z);
    p.setY(i, y);
    const slope =
      Math.hypot(
        height(x + 4, z) - height(x - 4, z),
        height(x, z + 4) - height(x, z - 4),
      ) / 8;
    color.set(slope > 0.65 ? '#575f5b' : y < 2 ? '#435552' : '#506337');
    color.multiplyScalar(0.72 + noise(x * 0.045, z * 0.045) * 0.5);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const growth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    growth[i] = 0.35 + 0.65 * noise(p.getX(i) * 0.033, p.getZ(i) * 0.033);
  }
  geometry.setAttribute('moss', new T.BufferAttribute(growth, 1));
  const material = createRiverSlate(RIVER_LEVEL);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Living Forest / continuous river-cut terrain';
  mesh.receiveShadow = true;
  return {
    mesh,
    height,
    // Bake the soft contact below each large outcrop into the existing bed.
    // Overlapping outcrops keep the deepest shade without compounding it.
    shadeBank(center, theta, wide, deep, rise) {
      const radius = Math.max(wide, deep) * 1.76;
      const ux = Math.cos(theta),
        uz = Math.sin(theta);
      const x0 = Math.max(
        0,
        Math.ceil(((center.x - radius + 1400) * 288) / 4600),
      );
      const x1 = Math.min(288, ((center.x + radius + 1400) * 288) / 4600);
      const z0 = Math.max(
        0,
        Math.ceil(((center.z - radius + 1350) * 244) / 3900),
      );
      const z1 = Math.min(244, ((center.z + radius + 1350) * 244) / 3900);
      const tint = geometry.attributes.color;
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const i = z * 289 + x;
          const dx = p.getX(i) - center.x,
            dz = p.getZ(i) - center.z;
          const r = Math.hypot(
            (dx * ux + dz * uz) / wide,
            (dz * ux - dx * uz) / deep,
          );
          const exposure = T.MathUtils.smoothstep(
            center.y + rise - p.getY(i),
            0,
            18,
          );
          const shade =
            1 - 0.64 * exposure * (1 - T.MathUtils.smoothstep(r, 0.8, 1.76));
          if (tint.getX(i) > colors[i * 3] * shade)
            tint.setXYZ(
              i,
              colors[i * 3] * shade,
              colors[i * 3 + 1] * shade,
              colors[i * 3 + 2] * shade,
            );
        }
      }
    },
    // Exact barycentric height of the retained terrain triangles for water/bank contact.
    surfaceHeight(x, z) {
      const gx = (x + 1400) / (4600 / 288),
        gz = (z + 1350) / (3900 / 244);
      if (gx < 0 || gx > 288 || gz < 0 || gz > 244) return height(x, z);
      const ix = Math.min(287, Math.floor(gx)),
        iz = Math.min(243, Math.floor(gz));
      const a = iz * 289 + ix;
      const tx = T.MathUtils.clamp(
        (x - p.getX(a)) / (p.getX(a + 1) - p.getX(a)),
        0,
        1,
      );
      const tz = T.MathUtils.clamp(
        (z - p.getZ(a)) / (p.getZ(a + 289) - p.getZ(a)),
        0,
        1,
      );
      const ya = p.getY(a),
        yd = p.getY(a + 1),
        yb = p.getY(a + 289),
        yc = p.getY(a + 290);
      return tx + tz <= 1
        ? ya * (1 - tx - tz) + yd * tx + yb * tz
        : yb * (1 - tx) + yd * (1 - tz) + yc * (tx + tz - 1);
    },
    route,
    river: {
      points,
      halfWidth: 250,
      level: RIVER_LEVEL,
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
