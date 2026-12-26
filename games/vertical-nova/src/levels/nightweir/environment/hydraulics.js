import { Matrix4, Vector3 } from 'three';
import { basinsFor, POWER } from '../stations.js';

const up = new Vector3(0, 1, 0);
export function plumb(track, s, x = 0, h = 0, yaw = 0) {
  const { position, tangent } = track.sample(s);
  const z = tangent.setY(0).normalize(),
    right = up.clone().cross(z);
  position.addScaledVector(right, x).y += h;
  return new Matrix4()
    .makeBasis(right, up, z)
    .multiply(new Matrix4().makeRotationY(yaw))
    .setPosition(position);
}
const sites = [
  // Station, distance from the centreline, height over the road, orientation.
  ['rise', 160, -103, 4, 0],
  ['spill', 340, 153, 74, 0.88],
  ['power', 615, -156, 14, -0.43, POWER.first],
  ['rise', 948, 118, 10, 0],
  ['spill', 1410, -126, 65, -0.9],
  ['spill', 2680, -123, 62, -0.4],
  ['spill', 2710, 123, 62, 0.4],
  ['spill', 3100, -223, 136, -1],
  ['spill', 3360, 193, 141, 0.9],
  ['power', 3940, 184, 80, 0.48, POWER.train],
  ['rise', 4140, -150, 18, 0],
  ['spill', 4500, -175, 112, -1.0],
  ['spill', 4680, 135, 74, 0.92],
  ['rise', 7310, -108, 8, 0],
  ['rise', 8110, -125, 0, 0],
  ['power', 9180, -158, 20, -0.5, POWER.works],
  ['rise', 10110, 111, 5, 0],
  ['rise', 10220, -119, 12, 0],
  ['spill', 10550, 204, 134, 0.7],
  ['spill', 10940, -161, 148, -0.9],
  ['power', 11230, 175, 70, 0.55, POWER.turbine],
  ['power', 11600, -156, 44, -0.7, POWER.turbine + 340],
  ['rise', 11910, 139, 8, 0],
  ['spill', 12820, -132, 62, -0.66],
  ['rise', 13890, -119, 8, 0],
  ['power', 15250, -165, 27, -0.48, POWER.locks],
  ['spill', 16690, -135, 65, -0.55],
  ['spill', 16760, 130, 61, 0.56],
  ['spill', 17010, 225, 70, 0.96],
  ['spill', 17380, -239, 121, -0.86],
];
const owners = new WeakMap();
export function hydraulics(track) {
  if (owners.has(track)) return owners.get(track);
  const basins = basinsFor(track);
  const bed = (z) => (basins.find((b) => z < b.end) ?? basins.at(-1)).y;
  const frames = sites.map(([kind, s, x, y, yaw, start]) => {
    const matrix = plumb(track, s, x, y, yaw);
    const p = new Vector3().setFromMatrixPosition(matrix);
    return {
      kind,
      s,
      matrix,
      depth: Math.max(40, p.y - bed(p.z) + 28),
      height: 157,
      start,
    };
  });
  const falls = [],
    turbines = [],
    turbineWater = [],
    lights = [];
  const gates = track.curtains.map(({ s }, sourceIndex) => ({
    distance: s,
    sourceIndex,
  }));
  for (const { matrix, s, kind, start } of frames) {
    const point = (x, y, z) =>
      new Vector3(x, y, z).applyMatrix4(matrix).toArray();
    const axis = (x, y, z) =>
      new Vector3(x, y, z).transformDirection(matrix).toArray();
    if (kind === 'spill') {
      const top = point(0, 2, -36);
      falls.push({
        kind,
        top,
        right: axis(1, 0, 0),
        width: 34,
        height: top[1] - bed(top[2]),
        distance: s,
        seed: 2 + falls.length,
      });
      lights.push({
        p: point(0, 8, -49),
        color: '#ffe0ad',
        power: 4300,
        distance: s,
      });
    }
    if (kind !== 'power') continue;
    const rotor = {
      p: point(0, 0, -45),
      radius: 37.6,
      axis: axis(0, 0, -1),
      distance: s,
      start,
    };
    turbines.push(rotor);
    const jet = Array.from({ length: 17 }, (_, i) =>
      point(0, -65 - 25 * (i / 16) ** 2, -30 - i * 2.5),
    );
    const center = point(0, -90, -72);
    const runoff = Array.from({ length: 10 }, (_, i) => {
      const p = point(0, -90, -110 - 3 * i);
      p[1] -= Math.max(16, center[1] - bed(p[2])) * (i / 9) ** 2;
      return p;
    });
    turbineWater.push({
      id: 'turbine-water-' + s,
      distance: s,
      rotor,
      discharge: {
        mouth: jet[0],
        impact: jet.at(-1),
        jet,
        width: 16,
        height: 10,
        axis: rotor.axis,
      },
      basin: {
        center,
        waterY: center[1],
        bedY: center[1] - 6,
        width: 55,
        length: 76,
        along: axis(-1, 0, 0),
        out: rotor.axis,
      },
      runoff: {
        width: 30,
        points: runoff,
        widths: runoff.map((_, i) => 30 + i),
      },
    });
    lights.push({
      p: point(0, 16, -79),
      color: '#ffbb76',
      power: 14700,
      distance: s,
      focusRange: [Math.max(start, s - 320), s + 80],
    });
  }
  // The dams step down the river. Let the water bow away from the wall.
  const dams = basins.slice(1).map((basin, i) => {
    const crest = basins[i].y,
      height = crest - basin.y,
      z = basin.start;
    let x = 0,
      best = Infinity;
    for (let s = 0; s < track.finishDistance; s += 35) {
      const p = track.sample(s).position;
      if (Math.abs(p.z - z) < best) {
        best = Math.abs(p.z - z);
        x = p.x;
      }
    }
    for (const side of [-1, 1])
      falls.push({
        kind: 'dam',
        top: [x + side * 128, crest, z + 5],
        height,
        right: [1, 0, 0],
        width: 93,
        seed: 40 + falls.length,
      });
    if (i === basins.length - 2) {
      for (const offset of [-598, -396, -267, 267, 396, 598]) {
        falls.push({
          kind: 'dam',
          top: [x + offset, crest, z + 5],
          height,
          right: [1, 0, 0],
          width: offset % 2 === 0 ? 83 : 52,
          seed: 40 + falls.length,
        });
      }
    }
    return { x, z, height, y: crest };
  });
  const kit = {
    frames,
    lights,
    basins,
    gates,
    falls,
    turbines,
    turbineWater,
    dams,
    bed,
  };
  owners.set(track, kit);
  return kit;
}
