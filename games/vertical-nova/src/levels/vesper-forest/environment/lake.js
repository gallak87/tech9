import * as T from 'three';
import { spill } from '../spill-phase.js';

// Tree planting stations index the same rim used to build the lake.
export const lakeTreeSites = [
  [43, 102],
  [46, 157],
  [49, 212],
  [53, 142],
  [55, 81],
  [59, 237],
  [61, 130],
  [64, 187],
  [68, 106],
  [71, 160],
  [75, 253],
  [77, 118],
  [91, 201],
  [94, 362],
  [97, 198],
  [100, 148],
];

// The southern fork dips at its lowest saddle. The lake, shoreline roots and
// collision fan use the very same perimeter and spillway.
export function crownShore() {
  const [x, level, z] = spill.source;
  const curve = new T.CatmullRomCurve3(
    [
      [x - 110, z],
      [x, z],
      [x + 110, z],
      [1320, 486],
      [1540, 567],
      [1675, 800],
      [1590, 937],
      [1620, 1060],
      [1510, 1290],
      [1280, 1360],
      [1130, 1510],
      [904, 1480],
      [682, 1550],
      [493, 1450],
      [410, 1200],
      [512, 1062],
      [485, 900],
      [682, 750],
      [731, 520],
      [925, 402],
    ].map(([px, pz]) => new T.Vector3(px, level, pz)),
    true,
  );
  return curve.getPoints(240);
}

export function makeCrownLake() {
  const shore = crownShore();
  const center = new T.Vector3(1080, spill.source[1], 938);
  const positions = center.toArray();
  const indices = [];
  const uv = [0, 0];
  for (let i = 0; i < shore.length; i++) {
    positions.push(...shore[i].toArray());
    uv.push(1, i / (shore.length - 1));
    if (i > 0) indices.push(0, i + 1, i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
