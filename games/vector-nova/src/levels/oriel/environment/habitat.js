import {
  createCylindricalLandscape,
  finishCylinderMaterial,
} from '@worldkit/environment/habitat';
import * as T from 'three';
import { createLcgRandom } from '../../../environment/random.js';
import { groundHeight, groundSlope } from './ground-field.js';
export { groundSlope };

export const HABITAT = Object.freeze({
  radius: 1000,
  centerY: 1000,
  halfLength: 2400,
});
export const TAU = Math.PI * 2;
export const clamp = T.MathUtils.clamp;
export function hubGateDistances(track) {
  return [
    track.sections.find((s) => s.id === 'sunline').showcase + 140,
    track.jumps[1].landingStart + 250,
  ];
}
export function civicExcluded(track, distance, margin = 0) {
  return (track.civicExclusions ?? []).some(
    (range) =>
      distance >= range.start - margin && distance <= range.end + margin,
  );
}
export function randomSource(seed = 61037) {
  return createLcgRandom(seed);
}

export function shellPoint(angle, z, height = 0) {
  const r = HABITAT.radius - height;
  return new T.Vector3(
    Math.sin(angle) * r,
    HABITAT.centerY - Math.cos(angle) * r,
    z,
  );
}

export function shellMatrix(angle, z, height = 0, yaw = 0, scale = 1) {
  const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle);
  q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw));
  const size =
    typeof scale === 'number' ? new T.Vector3(scale, scale, scale) : scale;
  return new T.Matrix4().compose(shellPoint(angle, z, height), q, size);
}

export function terrainHeight(angle, z) {
  return groundHeight(angle, z);
}

export function lakeAt(angle, z) {
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const basins = LAKE_BASINS;
  let value = 10;
  for (const [a, axial, width, length] of basins) {
    const da = wrap(angle - a) / width;
    const dz = (z - axial) / length;
    const shore =
      1 +
      0.055 * Math.sin(dz * 15 + da * 6) +
      0.04 * Math.sin(dz * 27 - da * 9);
    value = Math.min(value, Math.sqrt(da * da + dz * dz) / shore);
  }
  return value;
}

// Separate batches can be culled while the entire inhabited shell stays present.
export function sectorAt(angle, z) {
  return `${Math.floor(((((angle % TAU) + TAU) % TAU) / TAU) * 8)}:${z < 0 ? 0 : 1}`;
}

export function routeClearance(track) {
  const cells = new Map();
  const size = 100;
  for (let s = 0; s < track.length; s += 18) {
    const p = track.sample(s).position;
    const key = `${Math.floor(p.x / size)},${Math.floor(p.y / size)},${Math.floor(p.z / size)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(p);
  }
  return (point, radius = 80) => {
    const n = Math.ceil(radius / size),
      r2 = radius * radius;
    const x = Math.floor(point.x / size),
      y = Math.floor(point.y / size),
      z = Math.floor(point.z / size);
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (let k = -n; k <= n; k++) {
          for (const p of cells.get(`${x + i},${y + j},${z + k}`) ?? [])
            if (p.distanceToSquared(point) < r2) return false;
        }
    return true;
  };
}

/** The habitat's axial sun adds bounded radial bounce in every orientation. */
export function finishHabitatMaterial(material, { bounce = 0.32 } = {}) {
  return finishCylinderMaterial(material, { centerY: HABITAT.centerY, bounce });
}

export const LAKE_BASINS = [
  [0.03, -650, 0.34, 1080],
  [Math.PI - 0.16, 500, 0.29, 900],
  [-1.6, 1330, 0.24, 650],
  [1.8, -1600, 0.21, 540],
];
export const TOWN_CORES = [
  [0.48, -1200, 0.7, 950],
  [-0.42, 680, 0.6, 900],
  [1.45, -250, 0.64, 1100],
  [2.8, 700, 0.64, 1050],
  [3.75, -900, 0.52, 900],
  [4.68, 450, 0.7, 1000],
  [5.65, -1350, 0.45, 650],
];
export function townAt(angle, z) {
  let density = 0;
  for (const [a, az, aw, zw] of TOWN_CORES) {
    const da = Math.atan2(Math.sin(angle - a), Math.cos(angle - a)) / aw;
    density = Math.max(density, 1 - Math.hypot(da, (z - az) / zw));
  }
  return density;
}

export function createHabitatTerrain(own, authoredGeometries) {
  const land = own(
    createCylindricalLandscape({ ...HABITAT, basins: LAKE_BASINS }),
  );
  land.name = 'Oriel / planted inner landscape and reflecting reservoirs';
  const group = new T.Group();
  group.name = 'Oriel / continuous planted inner shell';
  if (authoredGeometries) {
    authoredGeometries.forEach((geometry, index) => {
      const mesh = new T.Mesh(geometry, land);
      mesh.name = `Oriel / authored garden terrace sector ${index}`;
      mesh.receiveShadow = true;
      mesh.renderOrder = 20;
      group.add(mesh);
    });
    return { group, materials: [land], water: land };
  }
  throw new Error('Oriel requires its authored ground geometry.');
}
