import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSolarLookout } from '@worldkit/environment/industrial';

// Pivots clear the outside of the bends and the open approach to the
// second vault. Face the arrays into the long sightline as the road banks.
const sights = [
  // Station, shoulder offset, hinge height, size, rotation about the mast.
  [360, -78, 28, 0.94, 0.24],
  [730, 76, 32, 0.8, -0.36],
  [1400, -101, 70, 1.24, -0.32],
  [2210, 90, 5, 1.08, -0.31],
  [2640, 72, 26, 0.74, 0.22],
  [3140, -86, 42, 1, 0.06],
  [3470, 76, 4, 0.76, 0.1],
  [3830, -87, 52, 1.24, -0.25],
  [4600, -82, 46, 0.91, -0.39],
  [5380, -79, 42, 1.22, 0.16],
  [6550, 76, 42, 0.94, -0.12],
  [6720, -94, 87, 1.28, -0.2],
  [7230, 84, 3, 0.92, 0.26],
  [7940, -87, 28, 1.04, 0.08],
  [8270, -92, 87, 1.23, -0.19],
  [9110, 90, 48, 0.88, -0.19],
  [10480, 78, 38, 0.85, 0.31],
  [11310, -92, 76, 1, -0.04],
];

export function createHelionLookouts({ track, materials }) {
  const group = new T.Group();
  group.name = 'Helion / solar lookout arrays';
  const batches = new Map();
  function add(kind, geometry) {
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind).push(geometry);
  }
  function beam(kind, a, b, width, depth) {
    const dir = b.clone().sub(a);
    const raw = new T.BoxGeometry(width, dir.length(), depth);
    const geometry = raw.toNonIndexed();
    raw.dispose();
    geometry.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      ),
    );
    geometry.translate(...a.clone().lerp(b, 0.5).toArray());
    add(kind, geometry);
  }
  // The solar face carries its instruments on the underside too. Load
  // each foot into the two nearest deck returns with triangulated booms.
  for (const [s, x, y, scale, yaw] of sights) {
    const f = track.sample(s);
    const pos = (x, y, z = 0) =>
      f.position
        .clone()
        .addScaledVector(f.right, x)
        .addScaledVector(f.up, y)
        .addScaledVector(f.tangent, z);
    const mastHeight = (y + 88) / scale;
    const turn = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      yaw + (x < 0 ? Math.PI : 0),
    );
    const pose = new T.Matrix4().compose(
      pos(x, y),
      f.quaternion.clone().multiply(turn),
      new T.Vector3(scale, scale, scale),
    );
    for (const { kind, geometry } of createSolarLookout({ mastHeight })) {
      add(kind, geometry.applyMatrix4(pose));
    }
    const sign = Math.sign(x);
    for (const side of [-1, 1]) {
      const shoe = pos(x, -84, side * 8);
      const mount = track.sample(s + side * 24);
      const tie = mount.position
        .clone()
        .addScaledVector(mount.right, 21 * sign)
        .addScaledVector(mount.up, -11);
      beam('graphite', shoe, tie, 9, 10);
      beam('copper', pos(x, -77, side * 12), tie, 4, 5);
      beam('alloy', pos(x, -34, side * 11), tie, 3, 4);
      beam(
        'graphite',
        pos(x, -17, side * 10),
        pos(19 * sign, -10, side * 5),
        6,
        5,
      );
    }
  }
  for (const [kind, pieces] of batches) {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, materials[kind]);
    mesh.name = 'Helion / lookout ' + kind;
    mesh.castShadow = kind !== 'window' && kind !== 'amber';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group,
    dispose() {
      for (const mesh of group.children) mesh.geometry.dispose();
      group.clear();
    },
  };
}
