import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The fan hinge defines the local datum. Positive Y is plumb, the copper
// leaves open outboard towards +X, and the receiver faces -Z. Each batch
// belongs to the caller. mastHeight measures from the shoe to the datum.
export function createSolarLookout({ mastHeight }) {
  if (!(Number.isFinite(mastHeight) && mastHeight > 55))
    throw new RangeError(
      'A solar lookout requires more than 55 m under the hinge',
    );
  const batches = new Map();
  function part(kind, geometry, at, rotation) {
    if (rotation) geometry.applyQuaternion(rotation);
    geometry.translate(...at);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind).push(flat);
  }
  const turn = (axis, angle) =>
    new T.Quaternion().setFromAxisAngle(axis, angle);
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3(0, 0, 1);
  const box = (kind, size, at, rotation) =>
    part(kind, new T.BoxGeometry(...size), at, rotation);
  const drum = (kind, y, height, base, top = base, sides = 24) =>
    part(kind, new T.CylinderGeometry(top, base, height, sides), [0, y, 0]);
  function beam(kind, start, end, width, depth = width) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end);
    const dir = b.clone().sub(a);
    box(
      kind,
      [width, dir.length(), depth],
      a.lerp(b, 0.5).toArray(),
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    );
  }

  // A tensioned pressure column in four buttresses, with paired heat
  // returns carried up the outside into the lower service platform.
  const foot = -mastHeight;
  drum('graphite', foot + 5, 10, 23, 20, 12);
  drum('alloy', foot + 12, 5, 20, 18, 12);
  drum('shell', (foot + 14) / 2, mastHeight - 11, 13, 8);
  for (let i = 0; i < 4; i++) {
    const angle = (Math.PI * (i + 0.5)) / 2;
    const at = (r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];
    beam('graphite', at(15, foot + 10), at(10, 3), 3.8);
    beam('alloy', at(19, foot + 6), at(14, foot + 44), 3.2);
    beam('alloy', at(11, -20), at(16, 5), 2.6);
    beam('copper', at(11, foot + 11), at(8, 5), 3.3, 4.2);
  }
  for (let i = 1; i <= 3; i++) {
    const t = i / 4,
      radius = 18 - 5 * t;
    drum('graphite', foot * (1 - t), 5, radius);
    drum('alloy', foot * (1 - t) + 2.5, 1.2, radius + 0.7);
  }
  drum('graphite', 0, 9, 12, 16);
  drum('alloy', 5, 2.5, 18);
  drum('shell', 13, 14, 12, 11);
  drum('copper', 17, 1.8, 12.2);

  // Inhabited control drum with a recessed light strip behind genuine
  // mullions. The splayed glass meets the projecting roof brim.
  drum('graphite', 22, 6, 11, 18);
  drum('alloy', 25, 1.8, 19);
  drum('graphite', 31, 11, 13);
  drum('amber', 30.5, 2.4, 15.2);
  drum('window', 31, 11, 16, 18);
  drum('graphite', 37.8, 3, 20);
  drum('shell', 42, 6, 20, 12);
  drum('alloy', 46, 2.6, 13);
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9;
    const at = (r, y) => [r * Math.sin(a), y, r * Math.cos(a)];
    beam('graphite', at(16.2, 25), at(18.2, 37), 1.35);
    if (i % 3 === 0) {
      beam('alloy', at(12, 17), at(18, 24.8), 1.9);
      box('amber', [3.2, 0.85, 0.95], at(19.8, 37.8), turn(up, a));
    }
  }

  // Offset antenna farm and a short black optical aperture.
  drum('graphite', 53, 12, 6, 4.5);
  drum('alloy', 66, 16, 2.8, 2, 12);
  drum('copper', 78, 10, 1.4, 0.9, 10);
  drum('amber', 83, 2, 1.3, 1.3, 8);
  for (const sign of [-1, 1]) {
    beam('alloy', [0, 51, 0], [sign * 9, 59, 0], 1.8);
    box('graphite', [4, 7, 4], [sign * 9, 61, 0]);
    box('shell', [2, 13, 2], [sign * 9, 68, 0]);
  }
  const zAxis = turn(new T.Vector3(1, 0, 0), Math.PI / 2);
  const axle = (kind, x, y, z, radius, length, sides = 16) =>
    part(
      kind,
      new T.CylinderGeometry(radius, radius, length, sides),
      [x, y, z],
      zAxis,
    );
  axle('alloy', 0, 54, -6, 4, 9);
  axle('graphite', 0, 54, -10.7, 3, 0.6);
  axle('window', 0, 54, -11.1, 2, 0.4);

  // Load is carried between the two cheeks of the pivot. The narrow
  // tapered collector ends spread into separate, folded radiator leaves.
  const pivot = 26;
  for (const z of [-6, 6]) {
    beam('graphite', [8, 3, z], [pivot, 0, z], 4.5);
    beam('alloy', [10, -22, z], [pivot, 0, z], 3.6);
    axle('graphite', pivot, 0, z, 8, 4);
    axle('alloy', pivot, 0, z * 1.45, 5, 2);
    axle('copper', pivot, 0, z * 1.7, 3, 1.6);
  }
  axle('alloy', pivot, 0, 0, 6, 11);
  const lengths = [76, 90, 100, 103, 98, 87];
  for (const [i, length] of lengths.entries()) {
    const a = 0.08 + i * 0.229;
    const rotation = turn(normal, a);
    function blade(kind, from, to, width0, width1, depth, z) {
      const geometry = new T.BoxGeometry(to - from, 1, depth);
      const p = geometry.attributes.position;
      for (let j = 0; j < p.count; j++)
        p.setY(j, p.getY(j) * (p.getX(j) < 0 ? width0 : width1));
      geometry.computeVertexNormals();
      const mid = (from + to) / 2;
      part(
        kind,
        geometry,
        [pivot + mid * Math.cos(a), mid * Math.sin(a), z],
        rotation,
      );
    }
    blade('graphite', 3, length - 1, 1.4, length * 0.215, 3.6, 0);
    blade('alloy', 5, 24, 1.2, 2.8, 5.2, 0);
    for (let j = 0; j < 4; j++) {
      const from = 21 + (j * (length - 21)) / 4,
        to = 21 + ((j + 1) * (length - 21)) / 4 - 1;
      blade('copper', from, to, from * 0.178, to * 0.178, 4.3, 0);
    }
    blade('alloy', length - 1.4, length, length * 0.205, length * 0.21, 4.8, 0);
    // Heat bleeds through the slots in each end cap and the inlaid
    // section of the feed spine. Keep the exposed copper faces unlit.
    blade(
      'amber',
      length - 1.15,
      length - 0.31,
      length * 0.15,
      length * 0.15,
      5.1,
      0,
    );
    for (const sign of [-1, 1]) {
      blade('graphite', 18, length - 1, 0.75, 1.3, 1, sign * 2.25);
      blade('amber', 26, length - 7, 0.4, 0.68, 0.25, sign * 2.78);
    }
  }
  return Array.from(batches, ([kind, pieces]) => {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    geometry.computeBoundingSphere();
    return { kind, geometry };
  });
}
