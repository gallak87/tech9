import { Color } from 'three';
import { seededRandom } from '../../../track/geometry.js';
import { extent } from './land.js';

const { floor, ceil, min, max, sin, cos } = Math;

// Accumulate broad contact shade in terrain space. The nearby moving
// shadow map adds the fine leaves. The distant slopes retain dark roots.
export function shadeMap(texture) {
  const { width, data } = texture.image;
  const scale = width / (2 * extent);
  return (x, z, radius) => {
    const u = x * scale + width / 2,
      v = z * scale + width / 2,
      r = radius * scale * 1.57;
    for (let j = max(0, floor(v - r)); j < min(width, ceil(v + r)); j++) {
      for (let i = max(0, floor(u - r)); i < min(width, ceil(u + r)); i++) {
        const k = max(0, 1 - ((i - u) ** 2 + (j - v) ** 2) / (r * r));
        const idx = j * width + i;
        data[idx] += floor((255 - data[idx]) * k * k * 0.97);
      }
    }
  };
}

export function rockGardens(track, land, plot, shadow) {
  const rand = seededRandom(731434);
  const moss = [0x586529, 0x465123, 0x64380c, 0x893323, 0x2e4824].map(
    (c) => new Color(c),
  );
  const rock = [0x4d4140, 0x695849, 0x484448].map((c) => new Color(c));
  function planting(x, z, scale) {
    const y = land.height(x, z);
    if (y < 1 || land.nearest(x, z).distance < 25) return;
    const { spray, stem, bough } = plot(x, z, true);
    const w = scale * (2 + rand() * 4);
    const h = (0.39 + 0.51 * rand()) * w;
    shadow(x, z, 1.45 * w);
    const shade = moss[floor(rand() * moss.length)];
    if (rand() < 0.48) {
      const base = rock[floor(rand() * rock.length)];
      stem(
        x,
        y - 1,
        z,
        rand() * 0.3,
        h * 0.32 + 1,
        rand() * 0.3,
        w * 0.56,
        w * 0.31,
        base,
        6,
      );
    }
    const yaw = rand() * 6.28;
    bough(x, y + h * 0.93, z, w * 1.95, w * 2, yaw, 0.13, shade, 1.38);
    for (let i = 0; i < 3; i++)
      spray(
        0,
        x,
        y + h * 0.47,
        z,
        w * 2.16,
        h * 1.67,
        yaw + i * 0.83,
        0.38,
        shade,
        0.77 + rand() * 0.57,
      );
  }
  for (const { center: c } of track.bells) {
    for (let i = 0; i < 140; i++) {
      const a = rand() * 6.28,
        r = 46 + rand() * 22;
      planting(c.x + cos(a) * r, c.z + sin(a) * r, 1.16);
    }
  }
  for (let s = 0; s < track.length; s += 5 + rand() * 5) {
    const f = track.sample(s);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    for (const side of [-1, 1]) {
      const d = side * (25 + rand() * 10);
      planting(f.position.x + d * cos(yaw), f.position.z - d * sin(yaw), 1.44);
    }
  }
}
