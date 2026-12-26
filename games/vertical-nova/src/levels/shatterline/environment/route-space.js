import * as T from 'three';
import { createRouteClearance } from '../../../environment/placement.js';

const spaces = new WeakMap();
const CELL = 320;
const RADIUS = 650;

/** Actual road branches are independent of the monotonic accelerator spine. */
export function shatterlineRouteSpace(track) {
  if (spaces.has(track)) return spaces.get(track);
  const excavation = new Map();
  // Excavate both tube bends as well as the exposed rolls and folds.
  const basinStart =
    (track.jumps.find((j) => j.id === 'horizon-transfer')?.landingStart ??
      Infinity) - 40;
  for (let s = 0; s < track.length; s += 28) {
    const a = track.sample(s).position,
      b = track.sample(Math.min(s + 28, track.length)).position;
    const receiver = s >= basinStart;
    const segment = {
      a,
      b,
      dx: b.x - a.x,
      dz: b.z - a.z,
      radius: receiver ? 1500 : RADIUS,
      flat: receiver ? 700 : 100,
      depth: receiver ? 250 : 220,
      grade: receiver ? 0.1 : 0.35,
      inner: receiver ? 900 : 350,
    };
    segment.denominator = Math.max(0.0001, segment.dx ** 2 + segment.dz ** 2);
    for (
      let ix = Math.floor((Math.min(a.x, b.x) - segment.radius) / CELL);
      ix <= Math.floor((Math.max(a.x, b.x) + segment.radius) / CELL);
      ix++
    ) {
      for (
        let iz = Math.floor((Math.min(a.z, b.z) - segment.radius) / CELL);
        iz <= Math.floor((Math.max(a.z, b.z) + segment.radius) / CELL);
        iz++
      ) {
        const key = `${ix}:${iz}`;
        if (!excavation.has(key)) excavation.set(key, []);
        excavation.get(key).push(segment);
      }
    }
  }
  let clearance;
  const space = {
    excavate(x, z, height) {
      const candidates = excavation.get(
        `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`,
      );
      let floor = height;
      for (const {
        a,
        b,
        dx,
        dz,
        denominator,
        radius,
        flat,
        depth,
        grade,
        inner,
      } of candidates ?? []) {
        const projection = ((x - a.x) * dx + (z - a.z) * dz) / denominator;
        // Do not pull the floor down to a much later, lower segment merely
        // because it falls inside the lateral valley radius. At a crossing both
        // branches still contribute where their real segment projections meet.
        const overshoot = Math.max(0, -projection, projection - 1);
        if (overshoot >= 12) continue;
        const t = T.MathUtils.clamp(projection, 0, 1);
        const distance = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
        if (distance >= radius) continue;
        const ceiling =
          T.MathUtils.lerp(a.y, b.y, t) -
          depth +
          Math.max(0, distance - flat) * grade;
        const influence =
          (1 - T.MathUtils.smoothstep(distance, inner, radius)) *
          (1 - T.MathUtils.smoothstep(overshoot, 1, 12));
        floor = Math.min(floor, T.MathUtils.lerp(height, ceiling, influence));
      }
      return floor;
    },
    clearsColumn(x, z, width, depth, bottom, top, yaw = 0) {
      clearance ??= createRouteClearance(track, {
        spacing: 8,
        sidePadding: 20,
        localVertical: [-20, 48],
      });
      return clearance.clears(x, z, width, depth, top, yaw, bottom);
    },
  };
  spaces.set(track, space);
  return space;
}
