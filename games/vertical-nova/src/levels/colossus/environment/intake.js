import * as T from 'three';
import { fabricate, repeat, tau, v } from './works-fabrication.js';

// Extraction fans face back down the approach. The tall polished tie bars
// carry the two duct collars from the bearing floor to the roof beam.
export function intakeBays(materials, track) {
  const group = new T.Group();
  group.name = 'Colossus / Dust extraction';
  const bay = fabricate(
    materials,
    'Intake bell',
    ({ box, plate, pin, ring }) => {
      pin('dark', 43, 27, [0, 0, -16], 'z', 56);
      ring('cast', 33.6, 45, 22, 3);
      ring('steel', 33, 35, 12, 14);
      ring('shell', 36, 44, 10, 13);
      ring('amber', 34.8, 37, 4, 18.4);
      pin('cast', 11, 25, [0, 0, 8], 'z', 28);
      pin('steel', 9, 5, [0, 0, 21], 'z', 28);
      pin('amber', 6, 3, [0, 0, 24], 'z', 28);
      pin('dark', 3, 5, [0, 0, 25], 'z', 8);
      for (let i = 0; i < 12; i++) {
        const a = (tau * i) / 12;
        const x = 40 * Math.cos(a),
          y = 40 * Math.sin(a);
        pin('steel', 1.95, 1, [x, y, 18.3], 'z', 12);
        pin('dark', 1.35, 2, [x, y, 19.4], 'z', 6);
      }
      for (const sign of [-1, 1]) {
        const x = sign * 51;
        pin('machined', 5.4, 106, [x, 0, 9], 'y', 20);
        pin('steel', 2, 104, [x + sign * 8, 0, 9], 'y');
        for (const side of [-1, 1]) {
          const y = side * 42;
          box('cast', [23, 20, 29], [x, y, 8], 2);
          box('shell', [20, 15, 17], [x, y, 18], 1);
          box('dark', [9, 6, 4], [x, y, 27], 0.5);
          box('seal', [6, 3, 2], [x, y, 29], 0.3);
          for (const offset of [-7, 7]) {
            pin('dark', 1.1, 2, [x + offset, y, 26.8], 'z', 6);
          }
          pin('cast', 8.5, 2, [x, side * 32, 9], 'y');
          pin('steel', 8, 6, [x, side * 30, 9], 'y');
          pin('amber', 7, 2, [x, side * 27, 9], 'y');
          if (sign > 0) box('cast', [99, 8, 28], [0, side * 46, 0], 1);
          plate(
            'shell',
            [
              [0, 0],
              [18 * sign, 0],
              [0, 19 * side],
            ],
            6,
            [sign * 46, side * 44, 13],
            Math.PI,
          );
        }
      }
    },
  );
  const rotor = fabricate(
    materials,
    'Extraction impeller',
    ({ plate, ring }) => {
      // The hub stays captive on the fixed axle. The longest tip turns
      // inside the 33 m throat with a little under one metre of clearance.
      ring('steel', 10.7, 12.8, 10, 7.5, 36);
      for (let i = 0; i < 12; i++) {
        const a = (tau * i) / 12;
        plate(
          'steel',
          [
            [7, -2],
            [27, -11],
            [31, -7],
            [32, -2],
            [27, -3],
            [9, 2],
          ],
          6,
          [0, 0, 6],
          a,
        );
        plate(
          'machined',
          [
            [7, 0],
            [27, -6],
            [31.2, -5],
            [31.6, -2.5],
            [26, -3.2],
            [9, 2],
          ],
          2,
          [0, 0, 9],
          a,
        );
      }
    },
  );
  const mounts = [105, 265].map((distance, i) => {
    const f = track.sample(distance);
    const up = v(0, 1, 0);
    const inward = up.clone().cross(f.tangent).normalize();
    const facing = inward.clone().applyAxisAngle(up, 0.22);
    return new T.Matrix4()
      .makeBasis(up.clone().cross(facing), up, facing)
      .setPosition(
        f.position
          .clone()
          .addScaledVector(inward, -110)
          .addScaledVector(up, i ? 39 : 34),
      )
      .scale(v(1, 1, 1).multiplyScalar(i ? 1.09 : 1));
  });
  repeat(group, bay, mounts);
  const impellers = new T.Group();
  repeat(impellers, rotor, mounts);
  group.add(impellers);
  const spin = new T.Matrix4();
  const pose = new T.Matrix4();
  // Drive both intakes at the same blade-tip speed. Absolute race time
  // gives identical poses on restarts, practice jumps and replays.
  function update(time) {
    for (let i = 0; i < mounts.length; i++) {
      spin.makeRotationZ((0.41 * time) / mounts[i].getMaxScaleOnAxis());
      pose.multiplyMatrices(mounts[i], spin);
      for (const mesh of impellers.children) mesh.setMatrixAt(i, pose);
    }
    for (const mesh of impellers.children)
      mesh.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
