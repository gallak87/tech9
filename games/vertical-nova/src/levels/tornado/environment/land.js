import { railwayY, railwayZ } from './farms.js';
// A single continuous terrain surface under bridges, farms and the dry spillway.
// Distances are world metres. Terrain contacts use the same grid diagonals as the
// render mesh, including the lowered shoulders beside inverted sections.
import * as T from 'three';
const grids = new WeakMap();
const step = 12,
  left = -840,
  top = -840,
  cols = 441,
  rows = 349;
const ss = T.MathUtils.smoothstep;
function base(x, z) {
  const roll =
    9 * Math.sin(x * 0.008 + Math.sin(z * 0.01)) +
    5 * Math.cos(z * 0.017 + x * 0.004) +
    14 * Math.sin(z * 0.004 - x * 0.002);
  let h =
    50 +
    roll +
    28 * Math.exp(-(((x - 1090) / 470) ** 2 + ((z - 1400) / 350) ** 2));
  // The railway is on a trestle above a shallow cut at either end.
  h = Math.min(
    h,
    43 + Math.hypot((x - 2380) * 0.07, (z - 1340) * 0.15),
    44 + Math.hypot((x - 290) * 0.08, (z - 1570) * 0.075),
  );
  const edge = Math.max(-x, x - 3550, -z, z - 2450);
  h +=
    ss(edge, 300, 1800) *
    (80 + 58 * Math.sin(0.0027 * x + 0.0016 * z) + roll * 1.8);
  return Math.min(
    h,
    railwayY(x) - 5 + Math.max(0, Math.abs(railwayZ(x) - z) - 20) * 0.22,
  );
}
export function prairieLand(track) {
  if (grids.has(track)) return grids.get(track);
  const heights = new Float32Array(cols * rows),
    shade = new Float32Array(cols * rows),
    clearance = new Float32Array(cols * rows).fill(500);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      heights[j * cols + i] = base(left + i * step, top + j * step);
  for (let s = 0; s < track.length; s += 8) {
    const { position: p, right, up } = track.sample(s);
    const gap = track.isGap(s);
    const low = p.y - 26 * Math.abs(right.y) - Math.max(0, -up.y) * 24 - 6;
    const ix = Math.round((p.x - left) / step),
      iz = Math.round((p.z - top) / step);
    for (let j = iz - 15; j <= iz + 15; j++)
      for (let i = ix - 15; i <= ix + 15; i++) {
        const dx = left + i * step - p.x,
          dz = top + j * step - p.z,
          d2 = dx * dx + dz * dz;
        if (d2 > 180 * 180) continue;
        const k = j * cols + i,
          d = Math.sqrt(d2);
        heights[k] = Math.min(
          heights[k],
          low + Math.max(0, d - 40) ** 1.42 * 0.065,
        );
        clearance[k] = Math.min(
          clearance[k],
          Math.hypot(d, Math.max(0, low - heights[k]) * 0.75),
        );
        if (!gap)
          shade[k] = Math.max(
            shade[k],
            (1 - ss(d, 18, 54)) * (1 - ss(p.y - heights[k], 6, 110)),
          );
      }
  }
  function field(a, x, z) {
    const u = T.MathUtils.clamp((x - left) / step, 0, cols - 1.000001),
      v = T.MathUtils.clamp((z - top) / step, 0, rows - 1.000001);
    const i = Math.floor(u),
      j = Math.floor(v),
      fx = u - i,
      fz = v - j,
      k = j * cols + i;
    return fx + fz <= 1
      ? a[k] * (1 - fx - fz) + a[k + 1] * fx + a[k + cols] * fz
      : a[k + cols + 1] * (fx + fz - 1) +
          a[k + 1] * (1 - fz) +
          a[k + cols] * (1 - fx);
  }
  const heightAt = (x, z) => field(heights, x, z);
  const roadDistance = (x, z) => field(clearance, x, z);
  const land = {
    heights,
    heightAt,
    shade,
    roadDistance,
    step,
    left,
    top,
    cols,
    rows,
  };
  grids.set(track, land);
  return land;
}

export function* fieldSolids(track) {
  const { heights } = prairieLand(track);
  // Continue past the flat catch, including the first curved runout and
  // a coasting miss at full boost. Clip in the launch plane, not a world AABB.
  for (const jump of track.jumps) {
    const { position: p, tangent: t } = track.sample(jump.takeoff);
    const span = jump.gap + jump.landingEnd - jump.landingStart + 540;
    const id = 'floodplain-' + jump.id;
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const x = left + i * step,
          z = top + j * step,
          dx = x - p.x,
          dz = z - p.z;
        const along = dx * t.x + dz * t.z;
        if (along < -180 || along > span || Math.abs(dx * t.z - dz * t.x) > 205)
          continue;
        const k = j * cols + i,
          a = [x, heights[k], z],
          b = [x + step, heights[k + 1], z],
          c = [x, heights[k + cols], z + step],
          d = [x + step, heights[k + cols + 1], z + step];
        yield { id, kind: 'terrain', points: [a, c, b] };
        yield { id, kind: 'terrain', points: [b, c, d] };
      }
  }
}
