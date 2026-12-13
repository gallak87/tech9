import { Group, Mesh, Vector3 } from 'three';
import {
  createColumnarRidge,
  createCloudRidgeMaterial,
} from '@worldkit/environment/landscape';

export const sunDirection = new Vector3(-0.65, 0.5, 0.6).normalize();

// The horizon is well beyond the outermost flight. Break the cloud
// sea only in selected quadrants, keeping the monolith the tallest form.
// Bearing, radius, cloud base, tip, half-width and strike (radians).
const ranges = [
  [-44, 8550, 2080, 4810, 1870, 0.61],
  [-37, 8430, 2100, 4090, 720, 0.47],
  [-7, 7310, 1870, 4140, 1310, 1.74],
  [21, 11800, 1650, 3380, 2040, 1.15],
  [82, 8200, 1050, 3640, 940, 0.19],
  [135, 9690, 1610, 4760, 1680, 2.67],
  [-144, 10600, 1070, 3410, 1350, 1.03],
  [-101, 7400, 520, 2790, 1080, 1.74],
  [164, 5900, 230, 2390, 990, 0.99],
  [179, 4810, 120, 1530, 620, 1.81],
  [28, 5440, 180, 2650, 1420, 1.52],
  [2, 4800, -180, 1340, 610, 1.1],
  [75, 5210, -680, 1120, 838, 0.17],
  [96, 6120, -390, 840, 660, -0.18],
  [151, 6230, -735, 1150, 1160, -0.47],
  [-84, 5200, -620, 1060, 960, 1.44],
];
export function createHorizon() {
  const group = new Group();
  group.name = 'Worldspire / cloudbound ridges';
  group.userData.aoExclude = true;
  const material = createCloudRidgeMaterial({ sunDirection });
  ranges.forEach(([bearing, radius, base, tip, width, yaw], i) => {
    const angle = (bearing * Math.PI) / 180;
    const ridge = new Mesh(
      createColumnarRidge({ seed: 271 + i * 479, columns: 42 }),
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
