import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSolarLookout } from '@worldkit/environment/industrial';

// Pivots clear the outside of the bends and the open approach to the
// second vault. Face the arrays into the long sightline as the road banks.
const sights = [
  { distance: 502, lateral: 108, raise: 6, yaw: -0.72, scale: 0.95 },
  { distance: 1720, lateral: 111, raise: -8, yaw: 2.28, scale: 0.82 },
  { distance: 3180, lateral: -109, raise: 1, yaw: 4.17, scale: 1.06 },
];

export function createBreachLookouts({ track, materials }) {
  const group = new T.Group();
  group.name = 'Breach / solar lookout arrays';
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
  for (const { distance, lateral, raise, yaw, scale } of sights) {
    const f = track.sample(distance);
    const along = f.tangent.clone().setY(0).normalize();
    const right = new T.Vector3(along.z, 0, -along.x);
    const position = f.position.clone().addScaledVector(right, lateral);
    position.y += raise;
    const mastHeight = (position.y - track.groundY) / scale;
    const pose = new T.Matrix4()
      .makeRotationY(yaw)
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(position);
    for (const { kind, geometry } of createSolarLookout({ mastHeight })) {
      add(kind, geometry.applyMatrix4(pose));
    }
    // Pick up the nearest two longitudinal foundation shoes, matching the
    // offset supports under both the flight branch and the vaulted detour.
    const count = Math.ceil(track.length / 28);
    const site = Math.round((distance * count) / track.length);
    for (const side of [-1, 1]) {
      const s = ((site + side) * track.length) / count;
      const support = track.sample(s);
      const vault = track.jumps.some(
        (j) => s >= j.takeoff - 50 && s <= j.recovery + 70,
      );
      const start = support.position
        .clone()
        .addScaledVector(support.right, vault ? -28 : 0)
        .addScaledVector(support.up, -16)
        .setY(track.groundY - 5);
      const end = position
        .clone()
        .addScaledVector(along, side * 9)
        .setY(track.groundY + 4);
      beam('graphite', start, end, 8, 8);
      beam('alloy', start, position.clone().setY(track.groundY + 40), 4, 4);
    }
  }
  for (const [kind, pieces] of batches) {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, materials[kind]);
    mesh.name = 'Breach / lookout ' + kind;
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
