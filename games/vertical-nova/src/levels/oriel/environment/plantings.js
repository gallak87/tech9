import * as T from 'three';
import {
  createGardenCluster,
  createGardenMaterial,
} from '@worldkit/environment/habitat';
import { framePoint } from '../../../track/frames.js';
import { orielIslandEdge } from '../hazards.js';
import {
  finishHabitatMaterial,
  randomSource,
  groundSlope,
  terrainHeight,
  lakeAt,
  shellMatrix,
  shellPoint,
  routeClearance,
} from './habitat.js';
import { boroughAt } from './land-use.js';

// Orchard plots occupy the open flanks of the corkscrew, reservoir, solar
// climb and return. Their axes follow the terraces in the authored height field.
const hillsidePlots = [
  [2.086, 79, 1.17],
  [2.16, 248, 0.81],
  [2.248, 165, 1.18],
  [1.88, 675, -0.51],
  [2.55, 1357, -0.65],
  [2.46, 1460, -0.63],
  [-2.5, 1585, 1.13],
  [-2.42, 1750, 0.54],
  [-2.34, 1430, 0.37],
  [-1.587, -1380, -1.12],
  [-1.73, -1200, -0.61],
  [-0.771, -857, 0.6],
  // Two rows of fruit trees crown the terrace above the sunken market.
  [-0.525, -2175, 0.04],
  [-0.301, -2166, 0.04],
];

function plantSlopes(track, reservations, areas, sector) {
  const ray = new T.Raycaster();
  ray.far = 24;
  const clear = routeClearance(track);
  const rand = randomSource(6769);
  for (const [i, [angle, z, yaw]] of hillsidePlots.entries()) {
    const items = [];
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    for (let row = -3; row <= 3; row++)
      for (let column = -7; column <= 7; column++) {
        if (
          (row / 4) ** 2 + (column / 8) ** 2 + rand() * 0.33 > 1 ||
          rand() < 0.14
        )
          continue;
        const x = (column + rand() * 0.35) * 16,
          y = (row + rand() * 0.24) * 19;
        const a = angle + (x * cos - y * sin) / 1000,
          axial = z + x * sin + y * cos;
        if (
          lakeAt(a, axial) < 1.08 ||
          (boroughAt(a, axial)?.distance ?? 1) < 0.97
        )
          continue;
        let h = terrainHeight(a, axial);
        const root = shellPoint(a, axial, h);
        if (sector.reservation.contains(root)) {
          // This flank carries an authored terraced surface up to 10 m
          // above the terrain. Use its real triangle and stay well away
          // from the existing pavilion arrival and planted crescent.
          if (a > 2.35 || !clear(root, 138)) continue;
          ray.set(
            shellPoint(a, axial, h + 19),
            new T.Vector3(Math.sin(a), -Math.cos(a), 0),
          );
          const [hit] = ray.intersectObject(sector.group, true);
          if (!hit || hit.face.normal.dot(ray.ray.direction) > -0.68) continue;
          if (
            sector.plantingAnchors.some(
              (t) => t.position.distanceToSquared(hit.point) < 28 ** 2,
            )
          )
            continue;
          h += 19 - hit.distance;
        } else if (
          !clear(root, 94) ||
          groundSlope(a, axial) > 0.72 ||
          reservations.some((r) => r.contains(root, 16))
        )
          continue;
        const w = 5.1 + rand() * 2.66;
        items.push(
          shellMatrix(
            a,
            axial,
            h - 0.29,
            rand() * Math.PI * 2,
            new T.Vector3(w, w * (1.04 + rand() * 0.45), w),
          ),
        );
      }
    if (items.length) areas.set('grove:' + i, { kind: 'orchard', items });
  }
}

/** The raised streets share a bearing at -8 m. The taper at each free
 * end is part of the retained foundation and must support every planting. */
export function createHabitatPlantings({
  track,
  own,
  beds,
  reservations,
  sector,
}) {
  const group = new T.Group();
  group.name = 'Oriel / living parterres';
  const rand = randomSource(5227);
  const material = own(
    finishHabitatMaterial(createGardenMaterial(), { bounce: 0.23 }),
  );
  const types = new Map();
  const areas = new Map();
  const yAxis = new T.Vector3(0, 1, 0);
  const add = (kind, frame, x, y, w, h, d, sector) => {
    const point = framePoint(frame, x, y);
    if (reservations.some((r) => r.contains(point, 3))) return;
    const angle = kind === 'cypress' ? rand() * 6.28 : rand() * 0.25 - 0.125;
    const q = frame.quaternion
      .clone()
      .multiply(new T.Quaternion().setFromAxisAngle(yAxis, angle));
    const key = kind + ':' + sector;
    if (!areas.has(key)) areas.set(key, { kind, items: [] });
    areas
      .get(key)
      .items.push(new T.Matrix4().compose(point, q, new T.Vector3(w, h, d)));
  };
  for (const island of track.challenges) {
    if (island.kind !== 'garden') continue;
    let n = 0;
    for (let s = island.start + 15; s < island.end - 15; s += 5.2) {
      const a = orielIslandEdge(island, s) * island.side;
      if (a > 12.4) continue;
      const frame = track.sample(s);
      add(
        n % 9 < 6 ? 'wisteria' : 'marigold',
        frame,
        island.side * (a + 3.85),
        1.815,
        2.24,
        1.38 + rand() * 0.74,
        2.9,
        island.id,
      );
      if (n % 3 === 0 && a < 9)
        add(
          'cypress',
          frame,
          island.side * (a + 7.7),
          1.815,
          1.42,
          1.4 + rand() * 0.86,
          1.42,
          island.id,
        );
      if (a < 5)
        add(
          'wisteria',
          frame,
          island.side * 16.2,
          1.815,
          2.56,
          2 + rand(),
          3.16,
          island.id,
        );
      n++;
    }
  }
  for (const { start, end, side, joinedStart, joinedEnd } of beds) {
    for (let s = start + 7; s < end - 6; s += 9) {
      const fade = Math.min(
        joinedStart ? 1 : T.MathUtils.smoothstep(s - start - 5, 0, 80),
        joinedEnd ? 1 : T.MathUtils.smoothstep(end - s - 5, 0, 80),
      );
      if (fade < 0.31) continue;
      const frame = track.sample(s),
        sector = Math.floor(s / 850);
      add(
        'wisteria',
        frame,
        side * (32 + 3.92 * fade),
        -7.97,
        1.13,
        2.1 + rand(),
        4.7,
        sector,
      );
      if (Math.floor(s / 9) % 3 === 0 || fade < 0.55)
        add(
          'cypress',
          frame,
          side * (32 + 7 * fade),
          -7.94,
          2.45,
          2.21 + rand() * 1.7,
          2.45,
          sector,
        );
    }
  }
  plantSlopes(track, reservations, areas, sector);
  for (const { kind, items } of areas.values()) {
    // Both tiers share exact root transforms. Keep one instanced draw per
    // visible row and retain the skyline across the cylinder.
    const lod = new T.LOD();
    new T.Box3()
      .setFromPoints(items.map((m) => new T.Vector3().setFromMatrixPosition(m)))
      .getCenter(lod.position);
    for (const distant of [false, true]) {
      const key = kind + ':' + distant;
      if (!types.has(key))
        types.set(key, own(createGardenCluster(kind, 47, { distant })));
      const mesh = own(
        new T.InstancedMesh(types.get(key), material, items.length),
      );
      mesh.position.copy(lod.position).negate();
      mesh.name = 'Oriel / ' + kind + ' garden rows';
      for (const [i, m] of items.entries()) mesh.setMatrixAt(i, m);
      mesh.castShadow = !distant && kind === 'cypress';
      mesh.receiveShadow = true;
      mesh.visible = !distant;
      mesh.userData.aoExclude = true;
      lod.addLevel(mesh, distant ? (kind === 'orchard' ? 520 : 685) : 0, 0.08);
    }
    group.add(lod);
  }
  return group;
}
