import { Vector3, BufferGeometry, Float32BufferAttribute } from 'three';
import { mineralLayout } from './mineral-layout.js';

// Split plates share a broad buried foot and shear to unequal heights.
// Reject entire growths near a carrier's working surface or a flight's
// ballistic envelope, including the deep views through the upper ledges.
export function faultRibs(track) {
  const {
    surface: { points, indices },
    anchors,
  } = mineralLayout(track);
  const clear = [];
  for (let s = 0; s < track.length; s += 52) {
    const p = track.sample(s).position;
    clear.push(p);
    const jump = track.jumps.find((j) => s > j.takeoff && s < j.landingEnd);
    if (!jump) continue;
    const { position: q, tangent: t } = track.sample(jump.takeoff);
    const high =
      q.y + (Math.hypot(q.x - p.x, q.z - p.z) * t.y) / Math.hypot(t.x, t.z);
    for (let dy = 55; p.y + dy < high + 55; dy += 55)
      clear.push(p.clone().add(new Vector3(0, dy, 0)));
  }
  for (const [from, to] of [
    [13900, 7200],
    [5000, 4050],
  ]) {
    const p = track.sample(from).position,
      q = track.sample(to).position;
    for (let i = 0; i < 75; i++) clear.push(p.clone().lerp(q, i / 75));
  }
  const sockets = anchors.map((a) => new Vector3(...a.center));
  const xyz = [],
    colors = [];
  let seed = 107;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function triangle(a, b, c) {
    for (const { p, ao, tone } of [a, b, c]) {
      xyz.push(p.x, p.y, p.z);
      colors.push(ao, tone, 0);
    }
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < indices.length; i += 3 * 121) {
    a.fromArray(points, 3 * indices[i]);
    b.fromArray(points, 3 * indices[i + 1]);
    c.fromArray(points, 3 * indices[i + 2]);
    const origin = a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3);
    if (
      origin.y < 120 ||
      sockets.some((p) => origin.distanceToSquared(p) < 88 * 88)
    )
      continue;
    const z = b.sub(a).cross(c.sub(a)).normalize();
    const x = up.clone().cross(z).normalize();
    const y = z.clone().cross(x);
    if (Math.abs(z.y) > 0.95) continue;
    let d = 1e10;
    for (const p of clear) d = Math.min(d, p.distanceToSquared(origin));
    d = Math.sqrt(d);
    if (d > 1360 || d < 125) continue;
    const vault = origin.y > 4300 && origin.y < 8120;
    const height = Math.min(
      (d - 79) * 0.81,
      (120 + random() * 300) * (vault ? 0.66 : 1),
    );
    const width = height * (0.09 + 0.19 * random());
    const phase = random() - 0.5;
    const count = 2 + Math.floor(2 * random());
    for (let j = 0; j < count; j++) {
      const w = j ? width * (0.28 + random() * 0.4) : width;
      const h = j ? height * (0.3 + random() * 0.56) : height;
      const turn = phase * 0.46 + j * 0.047;
      const hue =
        j && random() < 0.48 ? (vault ? 0.9 : 0.64) : 0.08 + random() * 0.24;
      const offset = j === 0 ? 0 : width * (j === 1 ? 0.66 : -0.59);
      function vertex(u, v, l, ao, tone) {
        const p = origin
          .clone()
          .addScaledVector(x, w * u + offset + v * turn * h)
          .addScaledVector(y, v * h)
          .addScaledVector(z, w * l);
        return { p, ao, tone };
      }
      const top = vertex(0.28, 0.93, 0.65, 1, hue);
      const foot = vertex(-0.28, -0.72, -0.62, 0.33, 0);
      function ring(t, scale, depth) {
        return [
          [0.95, -0.28],
          [0.87, 0.48],
          [0.38, 0.94],
          [0.13, 0.85],
          [-0.34, 0.96],
          [-1, 0.49],
          [-0.89, -0.21],
          [-0.22, -0.71],
        ].map(([u, l], k) =>
          vertex(
            u * scale,
            t + 0.18 * (random() - 0.5),
            l * scale + depth,
            0.52 + 0.39 * l,
            k === 3 ? hue : hue * 0.24,
          ),
        );
      }
      const lo = ring(-0.2, 1, -0.05),
        hi = ring(0.56, 0.68, 0.31);
      for (let k = 0; k < 8; k++) {
        const n = (k + 1) % 8;
        triangle(foot, lo[k], lo[n]);
        triangle(lo[k], hi[k], lo[n]);
        triangle(hi[k], hi[n], lo[n]);
        triangle(hi[k], top, hi[n]);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}
