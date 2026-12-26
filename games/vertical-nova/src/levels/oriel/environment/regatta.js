import * as T from 'three';
import { createReservoirCutter } from '@worldkit/environment/habitat';
import {
  finishHabitatMaterial,
  lakeAt,
  terrainHeight,
  routeClearance,
  shellMatrix,
  shellPoint,
  LAKE_BASINS,
} from './habitat.js';

// Off-centre fleets leave the line of the causeways and the mouth of each inlet open.
export function regattaSites(track) {
  const clear = routeClearance(track);
  const poses = [];
  for (const [i, basin] of LAKE_BASINS.entries()) {
    const [centre, axial, width, length] = basin;
    for (const [u, v, yaw, scale] of [
      [-0.28, -0.67, 0.44, 1.06],
      [0.17, -0.63, -0.82, 0.81],
      [0.51, -0.41, 0.87, 0.97],
      [-0.48, 0.29, -0.22, 1.29],
      [-0.32, 0.53, 0.72, 1.14],
      [0.11, 0.4, 0.15, 0.82],
      [0.02, 0.58, 1.42, 1.23],
      [0.38, 0.67, -0.77, 0.91],
      [-0.29, 0.63, -0.63, 1.47],
    ]) {
      const a = centre + width * u,
        z = axial + v * length,
        h = terrainHeight(a, z);
      if (lakeAt(a, z) > 0.91 || !clear(shellPoint(a, z, h), 80)) continue;
      poses.push(shellMatrix(a, z, h, yaw + i * 0.32, scale));
    }
  }
  return poses;
}

export function createRegatta(track, own) {
  const sites = regattaSites(track);
  const canvas = own(
    finishHabitatMaterial(
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        roughness: 0.72,
      }),
    ),
  );
  const boats = own(
    new T.InstancedMesh(own(createReservoirCutter()), canvas, sites.length),
  );
  boats.name = 'Oriel / reservoir regatta';
  boats.castShadow = true;
  boats.userData.aoExclude = true;
  for (const [i, m] of sites.entries()) boats.setMatrixAt(i, m);
  return boats;
}
