import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createColumnarRidge } from '@worldkit/environment/landscape';
import { faultRibs } from './fault-ribs.js';
import { mineralLayout } from './mineral-layout.js';

import { carrierTransforms } from '../track/carriers.js';
import { roadIntervals } from '../track/road.js';

const plans = new WeakMap();
const up = new Vector3(0, 1, 0);

// The last few hundred metres are sheltered by two unequal growths of
// fractured obsidian. The long fingers flank the finish, with clusters
// of shorter jade needles reaching back towards the road.
export function rootPlan(track) {
  if (plans.has(track)) return plans.get(track);
  const gate = track.sample(track.finishDistance);
  const axis = gate.tangent.clone();
  axis.y = 0;
  axis.normalize();
  const side = up.clone().cross(axis);
  const shoulders = [
    [-434, 246, 697, 156, 159, 126],
    [-291, 158, 574, 105, 136, 95],
    [-220, 86, 440, 91, 84, 69],
    [-143, -35, 285, 55, 52, 47],
    [165, 46, 336, 59, 79, -44],
    [240, 165, 435, 102, 103, -62],
    [335, 275, 390, 120, 109, -64],
    [520, 229, 638, 148, 165, -42],
  ];
  const geodes = [
    [-157, -91, 217, 31, 39, 23],
    [-246, -32, 360, 39, 39, 29],
    [-108, -15, 196, 20, 28, 14],
    [110, -14, 232, 24, 32, -26],
    [189, 29, 320, 26, 35, -36],
  ];
  const { roots } = mineralLayout(track);
  const fans = [shoulders, geodes].map((fan, index) => {
    const jade = index === 1;
    const ridges = [];
    function ridge(origin, width, depth, peak, lean, size, seed, drift = 0) {
      const step = up
        .clone()
        .multiplyScalar(peak + 60)
        .addScaledVector(side, lean)
        .addScaledVector(axis, drift);
      const matrix = new Matrix4().makeBasis(
        side.clone().multiplyScalar(width),
        step,
        axis.clone().multiplyScalar(depth),
      );
      matrix.setPosition(origin.x, -60, origin.z);
      ridges.push({ matrix, seed, columns: size, origin, width, depth, peak });
    }
    fan.forEach(([x, z, peak, width, depth, lean], i) => {
      const origin = gate.position
        .clone()
        .addScaledVector(side, x)
        .addScaledVector(axis, z);
      ridge(
        origin,
        width,
        depth,
        peak,
        lean,
        jade ? 5 : 13,
        413 + i * 37 + index * 601,
      );
    });
    // Each root throws off low daughter veins along its buried strike.
    // These sit on the exposed playa rather than rising out of open air.
    roots.forEach(({ foot, size }, i) => {
      for (let j = 0; j < 7; j++) {
        const theta = 0.92 * j + i + index * 0.12;
        const x = Math.cos(theta),
          z = Math.sin(theta);
        const point = foot
          .clone()
          .addScaledVector(side, x * size * 1.14)
          .addScaledVector(axis, z * size * 1.09);
        if (point.distanceTo(gate.position) < 470) continue;
        const w = size * (jade ? 0.064 : 0.18);
        const h =
          (0.48 + 0.54 * Math.sin(theta * 37) ** 2) *
          size *
          (jade ? 0.57 : 1.04);
        ridge(
          point,
          w,
          w * 0.88,
          h,
          -x * w * 0.43,
          jade ? 4 : 8,
          630 + i * 51 + j * 251 + index * 77,
          -z * w * 0.35,
        );
      }
    });
    // Descending shelves on both sides of the catch let the pilot read
    // the long, curved silhouette of each leg behind the nearer scree.
    const terraces = [
      [1470, 1140, 814, 244, 203, -58],
      [1130, 960, 970, 158, 161, -72],
      [951, 1260, 564, 124, 98, -36],
      [800, 786, 437, 95, 132, -53],
      [-714, 1470, 877, 244, 242, 113],
      [-426, 1340, 1052, 184, 167, 99],
      [-118, 1140, 761, 154, 176, 84],
      [85, 1130, 481, 93, 143, 31],
      [664, -263, 891, 202, 197, 91],
      [562, 24, 589, 126, 169, 84],
      [437, 229, 431, 94, 107, 26],
      [-55, -513, 792, 237, 205, -73],
      [-163, -194, 603, 123, 137, -79],
      [-295, -52, 418, 103, 105, -60],
      [-310, 892, 687, 154, 162, 28],
      [-557, 745, 516, 133, 146, 26],
      [-734, 566, 345, 95, 128, 21],
      [-808, -341, 463, 169, 131, -42],
      [-1117, -571, 742, 221, 198, -96],
      [-1432, -639, 472, 204, 184, 114],
      [-2236, 178, 574, 154, 163, 55],
      [-2490, 395, 379, 113, 125, 32],
    ];
    terraces.forEach(([x, z, peak, width, depth, lean], i) => {
      const point = new Vector3(x, 0, z);
      if (jade) point.addScaledVector(side, -Math.sign(lean) * width * 0.66);
      const scale = jade ? 0.26 : 1;
      ridge(
        point,
        width * scale,
        depth * scale,
        peak * (jade ? 0.68 : 1),
        lean * scale,
        jade ? 4 : 9,
        173 + i * 315 + index * 88,
      );
    });
    return ridges;
  });

  // Mineral collars around the actual load-bearing piers follow the
  // slant of each arm, including the last few low ones on the runout.
  const { arms } = carrierTransforms(track, roadIntervals(track));
  for (let i = 0; i < arms.length; i += 3) {
    const a = new Vector3(0, -0.5, 0).applyMatrix4(arms[i]);
    if (a.y > 0) continue;
    const b = new Vector3(0, 0.5, 0).applyMatrix4(arms[i]);
    const direction = b
      .clone()
      .sub(a)
      .divideScalar(b.y - a.y);
    const origin = a.addScaledVector(direction, -a.y);
    const peak = Math.min(89 + 22 * Math.sin(i * 17), b.y * 0.45);
    const width = 31 + 0.41 * peak;
    const depth = width * 1.13;
    const matrix = new Matrix4().makeBasis(
      side.clone().multiplyScalar(width),
      direction.clone().multiplyScalar(peak + 18),
      axis.clone().multiplyScalar(depth),
    );
    matrix.setPosition(origin.clone().addScaledVector(direction, -18));
    fans[0].push({
      matrix,
      seed: 1907 + i * 13,
      columns: 6,
      origin,
      width,
      depth,
      peak,
    });
  }
  plans.set(track, fans);
  return fans;
}

function rootCrownGeometry(track) {
  return rootPlan(track).map((fan, index) => {
    const parts = fan.map(({ seed, columns, matrix }) =>
      createColumnarRidge({
        seed,
        columns,
        crown: index ? 0.62 : 0.53,
      }).applyMatrix4(matrix),
    );
    const geometry = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    return geometry;
  });
}

// The CPU world and the renderer share every silhouette and every opening.
export function mineralGeometries(track, visit) {
  const { points, colors, indices } = mineralLayout(track).surface;
  const body = new BufferGeometry();
  body.setAttribute('position', new Float32BufferAttribute(points, 3));
  body.setAttribute('color', new Float32BufferAttribute(colors, 3));
  body.setIndex(indices);
  visit('Monolith and Heart', body, 'stone');
  visit('Fluted mineral faults', faultRibs(track), 'blades');
  rootCrownGeometry(track).forEach((geometry, i) => {
    visit('Root crown ' + i, geometry, i ? 'jade' : 'stone');
  });
}
