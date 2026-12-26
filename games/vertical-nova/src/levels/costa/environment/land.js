import { MathUtils } from 'three';
const { smoothstep } = MathUtils;
const { sin, cos, hypot, min, max } = Math;
const bell = (t) => Math.exp(-t * t);
// Broken coves leave a pair of deep channels and two headlands. Negative
// heights are submerged. The same cut serves the terraces and native solids.
export function shore(z) {
  return (
    22 +
    58 * sin(z * 0.0045) +
    33 * cos(z * 0.0102) +
    11 * sin(z * 0.029) +
    146 * bell((z - 1010) / 122) +
    168 * bell((z - 3160) / 174) -
    188 * bell((z - 1450) / 204) -
    304 * bell((z - 3850) / 312) -
    160 * bell((z + 170) / 220)
  );
}
const cache = new WeakMap();
export function costaLand(track) {
  if (cache.has(track)) return cache.get(track);
  const grid = new Map();
  const key = (a, b) => a * 10000 + b;
  const { corniche, coast, azur } = track.landmarks;
  // Open the ravine below the leap. Keep the bottom of this inland cut
  // clear of the sea plane, including where the guide meets the low road.
  const ravine = track.sample(coast).position.y - 35;
  for (let s = 0; s < track.length; s += 12) {
    const { position: p, roll } = track.sample(s);
    const i = Math.floor(p.x / 90),
      j = Math.floor(p.z / 90);
    let floor = p.y - 12 - 25 * Math.abs(sin(roll));
    if (s > corniche && s < coast)
      floor = max(ravine, floor - 50 - 80 * smoothstep(s - corniche, 0, 140));
    else if (track.isGap(s)) floor -= 50;
    // The lower receiver cuts through high limestone. Extend the flanks
    // until they meet the hillside so the houses sit on a continuous slope.
    const cells = s > corniche && s < azur ? 3 : 2;
    for (let a = i - cells; a <= i + cells; a++)
      for (let b = j - cells; b <= j + cells; b++) {
        const k = key(a, b);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push({ x: p.x, z: p.z, floor, reach: cells * 90 });
      }
  }
  function heightAt(x, z) {
    const d = x - shore(z);
    if (d < 0) return max(-70, d * 1.4);
    const stratum =
      sin(z * 0.023 + x * 0.008) +
      cos(z * 0.044 - x * 0.029) +
      sin(x * 0.043 + z * 0.01);
    let h =
      min(d * 1.68, 60 + 25 * sin(z * 0.014) + d * 0.305 + stratum * 9) +
      min(135, max(0, (d - 400) * 0.17));
    h +=
      min(1, d / 50) *
      (5 * sin(x * 0.11 + z * 0.057) + 3 * cos(x * 0.061 - z * 0.127));
    h = min(h, 420 + stratum * 58);
    const nearby = grid.get(key(Math.floor(x / 90), Math.floor(z / 90)));
    if (nearby)
      for (const p of nearby) {
        const dist = hypot(x - p.x, z - p.z);
        if (dist >= p.reach) continue;
        const rise = p.reach > 180 ? max(0, dist - 120) ** 2 * 0.01 : 0;
        h = min(h, p.floor + max(0, dist - 40) * 1.04 + rise);
      }
    return max(0, h) * smoothstep(d, 0, 9);
  }
  const land = { shore, heightAt };
  cache.set(track, land);
  return land;
}
