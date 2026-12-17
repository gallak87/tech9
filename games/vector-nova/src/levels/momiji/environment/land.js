import { MathUtils, PlaneGeometry } from 'three';

const { smoothstep, lerp } = MathUtils;
const { abs, sin, cos, hypot, min, max, floor } = Math;
export const pagoda = Object.freeze({ x: 120, y: 16, z: 920 });
// Include a dry margin around every submerged triangle. Both the
// reflection pass and the collision plane end inside the banks.
export const lakeBed = Object.freeze({
  x: -154,
  z: 980,
  width: 1880,
  depth: 1620,
});
const cache = new WeakMap();

// Bin short spans of the road so the terrain cut, gardens and foundations
// all agree about which side of a switchback they are on.
function roadSurvey(track) {
  const bins = new Map();
  const index = (i, j) => i * 10000 + j;
  for (let station = 0; station < track.length; station += 8) {
    const f = track.sample(station);
    const { x, y, z } = f.position;
    const cx = floor(x / 100),
      cz = floor(z / 100);
    // On an inversion the driving line and the chase camera are
    // under the ribbon. Cut a valley through the entire turn.
    const tilt = max(abs(f.right.y), smoothstep(-f.up.y, -0.25, 0.6));
    const point = { x, y, z, station, tilt };
    for (let i = cx - 2; i <= cx + 2; ++i)
      for (let j = cz - 2; j <= cz + 2; ++j) {
        const k = index(i, j);
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(point);
      }
  }
  return (x, z) => {
    const choices = bins.get(index(floor(x / 100), floor(z / 100)));
    let near,
      best = 200 * 200;
    if (choices)
      for (const p of choices) {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < best) {
          best = d;
          near = p;
        }
      }
    return {
      distance: Math.sqrt(best),
      station: near?.station,
      y: near?.y,
      tilt: near?.tilt,
    };
  };
}

function basin(x, z, road) {
  const hummock =
    sin(0.012 * x + 0.005 * z) +
    cos(0.019 * z - 0.007 * x) +
    0.51 * sin(0.033 * x + 0.047 * z) +
    0.24 * sin(0.067 * x - 0.056 * z);
  // The lower valley opens north onto a caldera. Keep the far shore
  // below the snow line and the near bank open below the bell terraces.
  const shore = max(abs(x + 150) - 775, 300 - z, z - 1610) + 55 * hummock;
  const island = hypot(x - pagoda.x, z - pagoda.z);
  let height = min(shore * 0.61, 68 + 0.11 * shore + 27 * hummock);
  height = max(
    -26,
    height,
    pagoda.y - max(0, island - 62) * (0.39 + 0.09 * hummock),
  );
  if (z < 400) {
    const crest = max(abs(x) - 990, -z - 1230);
    const hill =
      138 + 32 * hummock + 0.28 * max(0, crest) + 32 * cos(z * 0.008);
    height = lerp(height, hill, smoothstep(320 - z, 0, 390));
  }
  if (road.distance < 200) {
    const d = road.distance;
    const floorY = road.y - 10 - 23 * road.tilt;
    // Carve shallow embankments, then open the lake viaduct to the water.
    const bench = floorY + max(0, d - 32) * 0.74;
    const mountain = 1 - smoothstep(z, 90, 370);
    const pad = lerp(
      height,
      floorY + min(0, hummock * 2),
      mountain * (1 - smoothstep(d, 31, 78)),
    );
    height = lerp(min(pad, bench), height, smoothstep(d, 115, 195));
  }
  return height;
}

// All heights sampled on the same two triangles as the rendered bed.
// Keep the CPU heightfield independent of the renderer's lifetime.
const step = 14,
  side = 128,
  count = side * 2;
export const extent = step * side;
export function landscape(track) {
  if (cache.has(track)) return cache.get(track);
  const nearest = roadSurvey(track);
  const { ravine, home } = track.landmarks;
  const gorge = track.sample((ravine + home) / 2).position;
  const heights = new Float32Array((count + 1) ** 2);
  for (let j = 0, k = 0; j <= count; ++j)
    for (let i = 0; i <= count; ++i) {
      const x = (i - side) * step,
        z = (j - side) * step;
      let y = basin(x, z, nearest(x, z));
      // Cut the valley across the jump, leaving the shoulders and piers
      // on the two projecting spurs. The flight guide has no embankment.
      const across = x - gorge.x;
      const depth = 1 - smoothstep(abs(z - gorge.z - 0.17 * across), 33, 121);
      y = lerp(
        y,
        min(y, 52 + 7 * sin(x * 0.037)),
        depth * (1 - smoothstep(abs(across), 80, 280)),
      );
      for (const { center } of track.bells) {
        const d = hypot(x - center.x, z - center.z);
        y = lerp(min(center.y - 5, y), y, smoothstep(d, 44, 82));
      }
      heights[k++] = y;
    }
  function height(x, z) {
    const u = MathUtils.clamp(x / step + side, 0, count);
    const v = MathUtils.clamp(z / step + side, 0, count);
    const i = min(count - 1, floor(u)),
      j = min(count - 1, floor(v));
    const a = j * (count + 1) + i,
      b = a + count + 1;
    const s = u - i,
      t = v - j;
    return s + t <= 1
      ? heights[a] * (1 - s - t) + heights[a + 1] * s + heights[b] * t
      : heights[b + 1] * (s + t - 1) +
          heights[b] * (1 - s) +
          heights[a + 1] * (1 - t);
  }
  function terrain() {
    const geo = new PlaneGeometry(2 * extent, 2 * extent, count, count).rotateX(
      -Math.PI / 2,
    );
    for (let i = 0; i < heights.length; ++i)
      geo.attributes.position.setY(i, heights[i]);
    geo.computeVertexNormals();
    return geo;
  }
  const land = { nearest, height, terrain, water: 0 };
  cache.set(track, land);
  return land;
}
