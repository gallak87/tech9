import { Vector3 } from 'three';
import { span, split } from '../bridges.js';

// World-space poses are shared by the instanced masonry and the static
// collision mesh. Each opening stays clear between the gallery columns.
export function visitBridgeMasonry(track, add) {
  const v = new Vector3(),
    blue = 0x0e4fa2,
    cream = 0xfff6df,
    gold = 0xffb432;
  // The two open galleries mark the slower line along the shipping lane.
  // Keep the cantilever on the landward edge, clear of the lifted leaf.
  for (const j of track.bridges) {
    let piece = 0;
    for (let s = j.takeoff - span + 28; s < j.landingStart - 10; s += 24) {
      const f = track.sample(s);
      const put = (x, y, z, a, b, c, color) =>
        add(
          'gallery-' + j.id + '-' + piece++,
          v.set(x, y, z).applyQuaternion(f.quaternion).add(f.position),
          f.quaternion,
          a,
          b,
          c,
          color,
        );
      put(23.45, 6, 0, 1.56, 16, 2.5, 0xc6b394);
      put(23.45, 2, 0, 1.94, 3.7, 2.95, 0xa39381);
      put(23.45, 11.8, 0, 1.93, 0.54, 2.92, cream);
      put(23.45, 13.56, 0, 2.72, 1.11, 3.4, 0xdccec0);
      put(21.61, 14.74, 0, 6.2, 0.83, 3.39, cream);
      put(18.79, 15.26, 0, 0.89, 0.75, 24.7, 0xc29952);
      put(21.4, 15.61, 0, 5.34, 0.87, 24.72, cream);
      put(24.19, 15.22, 0, 0.75, 1.76, 24.66, 0xcbb597);
    }
  }
  // All three approaches point to paired towers at the start of the catch
  // deck. Corniche returns in the opposite direction to the drawbridges.
  for (const j of track.jumps) {
    const f = track.sample(j.landingStart);
    for (const side of [-1, 1]) {
      let tier = 0;
      for (const [x, y, w, h, color] of [
        [25.6, 2, 4.4, 18, cream],
        [25.6, 10, 4.8, 6, blue],
        [25.6, 15, 4.5, 4.4, gold],
        [25.6, 17.5, 5, 0.9, cream],
      ]) {
        add(
          'tower-' + j.id + '-' + side + '-' + tier++,
          v
            .set(side * x, y, 1.3)
            .applyQuaternion(f.quaternion)
            .add(f.position),
          f.quaternion,
          w,
          h,
          w,
          color,
        );
      }
    }
  }
}

// The stationary housing is relative to the hinge, not the tilted leaf.
// Keep the central housing at the divider between the two approach lanes.
export function hingeHousing(side) {
  const x = side < 0 ? -25.6 : split + 0.65;
  const half = side < 0 ? 3.48 : 1.85;
  return {
    x,
    half,
    boxes: [
      [-21, 4, 2 * half, 41, 14, 0xf9f5ee],
      [-17, 7, half * 1.8, 17, 22, 0x333c49],
      [-3, 2, half * 2 + 0.3, 3.8, 19, 0x333c49],
      [1, 2, half * 1.9, 5.5, 17, 0x777e89],
    ],
  };
}
