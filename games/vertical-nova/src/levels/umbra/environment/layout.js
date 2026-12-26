import * as T from 'three';

// Conservative Blender bounds in model metres. Near walls face +Z. Keeping
// the dimensions separate avoids the false clearance of a centreline check
// and lets the masonry approach the road through sharp, steep reversals.
const boxes = {
  terrace: [
    [-73, -69, -46],
    [72, 71, 45],
  ],
  gallery: [
    [-83, -80, -52],
    [83, 77, 52],
  ],
  pier: [
    [-30, -44, -26],
    [30, 39, 19],
  ],
  wall: [
    [-75, -68, -23],
    [75, 74, 27],
  ],
  wall_solid: [
    [-75, -68, -24],
    [76, 66, 26],
  ],
  wall_breach: [
    [-76, -67, -23],
    [75, 62, 26],
  ],
  lens: [
    [-91, -119, -29],
    [88, 90, 25],
  ],
  vault: [
    [-89, -26, -54],
    [89, 88, 54],
  ],
  rib: [
    [-41, -20, -12],
    [52, 50, 12],
  ],
  instrument: [
    [-47, -2, -47],
    [47, 187, 47],
  ],
};

export function routeClearance(track) {
  const corridor = [];
  for (let s = 0; s < track.length; s += 8) {
    const center = track.sample(s).position;
    const flight = track.jumps.some(
      (j) => s >= j.takeoff - 120 && s <= j.landingEnd + 85,
    );
    corridor.push({ center, flight });
  }
  const v = new T.Vector3();
  return (matrix, bounds, scale) => {
    const inverse = matrix.clone().invert();
    let margin = Infinity;
    for (const { center, flight } of corridor) {
      v.copy(center).applyMatrix4(inverse);
      const d = bounds.distanceToPoint(v) * scale;
      if (d < (flight ? 190 : 46)) return 0;
      margin = Math.min(margin, d);
    }
    return margin;
  };
}

export function galleryFrame(
  track,
  station,
  side,
  offset,
  height,
  scale = 1,
  tilt = 0,
) {
  const f = track.sample(station);
  const normal = new T.Vector3(f.tangent.z, 0, -f.tangent.x)
    .normalize()
    .multiplyScalar(side);
  const origin = f.position.clone().addScaledVector(normal, offset);
  origin.y += height;
  const yaw = Math.atan2(-normal.x, -normal.z);
  return new T.Matrix4()
    .makeRotationY(yaw)
    .multiply(new T.Matrix4().makeRotationZ(tilt))
    .scale(new T.Vector3().setScalar(scale))
    .setPosition(origin);
}

// Hand-set galleries keep one side open to the next turn. World-up is fixed
// even when the ship's horizon rolls past the instrument. Positive side is
// driver's left before banking. A rejected position moves out from the race.
export function createUmbraSceneryLayout(track) {
  const entries = [];
  const clearance = routeClearance(track);
  function place(
    station,
    side,
    type,
    offset,
    y,
    scale,
    role = 'gallery',
    tilt = 0,
  ) {
    const [min, max] = boxes[type];
    const bounds = new T.Box3(new T.Vector3(...min), new T.Vector3(...max));
    for (const extra of [0, 18, 42, 76, 120, 180, 275]) {
      const matrix = galleryFrame(
        track,
        station,
        side,
        offset + extra,
        y,
        scale,
        tilt,
      );
      const margin = clearance(matrix, bounds, scale);
      if (!margin) continue;
      const position = new T.Vector3().setFromMatrixPosition(matrix);
      entries.push({
        type,
        role,
        station,
        matrix,
        scale,
        position: position.toArray(),
        routeMargin: margin,
      });
      return;
    }
  }
  // Broken Meridian. The triple overpass stays open, while the cool shaded
  // city-side apron rises with the first hill on the left.
  place(65, 1, 'gallery', 123, 0, 1.1);
  place(216, 1, 'wall_breach', 87, 41, 1.12);
  place(405, 1, 'terrace', 108, -14, 1.26);
  place(585, 1, 'pier', 73, -16, 0.96);
  place(776, 1, 'wall', 112, -22, 1.23);
  place(974, 1, 'gallery', 142, -7, 1.15);
  place(1125, -1, 'wall_solid', 84, 46, 0.86);
  place(1364, 1, 'wall', 94, 18, 1.08);
  place(1530, 1, 'pier', 80, -2, 1.08);
  place(1610, -1, 'gallery', 148, -21, 1.21);
  place(1740, 1, 'wall_breach', 145, -16, 1.4);
  // The open lens sits between a pair of larger buttresses. The first catch
  // looks straight into the gatehouse with room to sweep right around it.
  place(2150, 1, 'rib', 320, 128, 2.5, 'lensward-leap-flight-fragment', -0.33);
  place(2050, 1, 'gallery', 338, -113, 2.1);
  place(2380, -1, 'pier', 259, -13, 2.58);
  place(2580, 1, 'gallery', 334, -36, 2.65);
  place(2780, 1, 'wall', 114, 55, 1.27);
  place(2930, 1, 'gallery', 171, -8, 1.45);
  place(3145, 1, 'wall_breach', 110, 39, 1.6);
  place(3340, -1, 'terrace', 112, -24, 1.1);
  place(3500, -1, 'pier', 72, -15, 1.03);
  place(3680, 1, 'wall_solid', 128, 21, 1.57);
  place(3875, 1, 'wall_breach', 137, -17, 1.55);
  place(4070, 1, 'gallery', 157, -44, 1.35);
  place(4240, 1, 'terrace', 128, -20, 1.33);
  // The far walls of the Bearing trace the rapid loss of height.
  place(4480, 1, 'pier', 134, -25, 1.92);
  place(4710, 1, 'rib', 208, -84, 2.8, 'vault-transit', -0.63);
  place(5000, 1, 'vault', 304, -102, 2.5, 'inversion-vault');
  place(5420, 1, 'pier', 197, -106, 2.86);
  place(5710, 1, 'rib', 157, -46, 2.12, 'connector', 0.24);
  place(5940, 1, 'gallery', 146, -13, 1.48);
  // Dark Meridian. Closer shelters and a broken arc frame a sharp departure
  // from the lowest trench; the line opens again at the second transfer.
  place(6130, -1, 'wall', 116, -11, 1.3);
  place(6280, -1, 'pier', 85, 3, 1.03);
  place(6430, 1, 'gallery', 137, 12, 1.3);
  place(6600, -1, 'wall_solid', 129, -21, 1.15);
  place(6820, -1, 'gallery', 149, -35, 1.2);
  place(7000, -1, 'pier', 84, -10, 0.91);
  place(7200, -1, 'terrace', 113, -24, 1.12);
  place(7440, 1, 'wall_breach', 132, 12, 1.36);
  place(7690, -1, 'gallery', 134, -63, 1.14);
  place(8270, -1, 'rib', 272, -84, 2.37, 'knot-leap-flight-fragment', -0.46);
  // Return shelves. Leave the central crossover clear, then build the
  // exterior of the wall ride into the stone while the lens comes into view.
  place(9550, -1, 'pier', 86, 26, 1.11);
  place(9660, 1, 'wall_breach', 117, 36, 1.06);
  place(9890, 1, 'gallery', 163, 34, 1.52);
  place(10075, 1, 'wall_solid', 121, 23, 1.22);
  place(10440, 1, 'pier', 92, -11, 0.98);
  place(10650, -1, 'gallery', 149, -4, 1.24);
  place(10930, -1, 'wall', 112, 21, 1.19);
  place(11140, -1, 'wall_breach', 129, 29, 1.36);
  place(11350, -1, 'terrace', 108, -10, 1.15);
  place(11540, -1, 'pier', 80, -9, 1.09);
  place(11700, -1, 'wall_solid', 124, -35, 1.23);
  place(12045, 1, 'wall', 95, -18, 0.83);
  place(12240, 1, 'terrace', 118, -15, 1.31);
  place(12385, -1, 'gallery', 136, 1, 1.03);
  return entries;
}
