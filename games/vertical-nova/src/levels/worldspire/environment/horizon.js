import { Group, Mesh, Vector3 } from 'three';
import {
  createColumnarRidge,
  createCloudRidgeMaterial,
} from '@worldkit/environment/landscape';

// The solar disc sits on the horizon. Lift the directional key to include
// the band of bright sky above it and rake light across the ivory plates.
export const sunDirection = new Vector3(-0.643, 0.325, -0.766).normalize();

// Individual ridges fade into their own strata from below. Keep the sunrise
// open between the broken skyline above the sun and the salt-flat peaks.
// Bearing, radius, cloud base, tip, half-width and strike (radians).
const ranges = [
  [59, 11400, 7100, 10180, 2450, 0.45],
  [69, 12580, 7370, 9290, 1660, 0.27],
  [147, 11700, 7380, 9710, 1820, -0.62],
  [-110, 13260, 7050, 8990, 2700, 2.44],
  [-74, 9400, 5830, 8540, 1470, 2.85],
  [-62, 9800, 5800, 7740, 1180, 1.72],
  [-29, 13360, 3530, 7480, 2650, 2.16],
  [8, 10980, 3660, 6400, 1650, 1.55],
  [92, 12300, 3740, 5520, 2130, -0.68],
  [168, 9170, 3250, 5830, 1520, 1.1],
  [-178, 9630, 3220, 4980, 1290, 0.79],
  [-153, 11880, 1300, 4200, 2340, 0.76],
  [-53, 7980, 810, 3290, 1420, 2.48],
  [31, 8620, 680, 3150, 1840, -0.74],
  [128, 8800, 630, 2850, 1540, 0.53],
  [16, 9270, -1070, 1260, 2280, 1.58],
  [65, 10840, -1210, 1980, 2480, 0.44],
  [77, 10060, -1150, 1470, 1460, 0.14],
  [158, 8860, -1260, 1570, 1940, 0.76],
  [-96, 9840, -1190, 1530, 2850, 0.33],
  [-28, 8470, -1180, 980, 1380, 1.58],
];
export function createHorizon() {
  const group = new Group();
  group.name = 'Worldspire / cloudbound ridges';
  group.userData.aoExclude = true;
  const material = createCloudRidgeMaterial({ sunDirection });
  ranges.forEach(([bearing, radius, base, tip, width, yaw], i) => {
    const angle = (bearing * Math.PI) / 180;
    const ridge = new Mesh(
      createColumnarRidge({ seed: 271 + i * 479, columns: 24 + (i % 5) * 4 }),
      material,
    );
    ridge.position.set(
      Math.cos(angle) * radius,
      base,
      Math.sin(angle) * radius,
    );
    ridge.rotation.y = yaw;
    ridge.scale.set(width, tip - base, width);
    group.add(ridge);
  });
  return group;
}
