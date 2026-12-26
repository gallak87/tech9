import * as T from 'three';
import { fabricate } from './works-fabrication.js';

// Open along +Z. The 150 m cutter also appears at smaller scale as a
// tipping skip on the discharge line. Geometry is caller-owned.
export function createBucket(kit, openSide = false) {
  return fabricate(
    kit.materials,
    'excavator bucket',
    ({ add, box, beam, pin }) => {
      const profile = (kind, yz, width, x) => {
        const shape = new T.Shape(yz.map(([y, z]) => new T.Vector2(-z, y)));
        const g = new T.ExtrudeGeometry(shape, {
          depth: width,
          bevelEnabled: false,
        });
        add(kind, g.translate(0, 0, -width / 2).rotateY(Math.PI / 2), [
          x,
          0,
          0,
        ]);
      };
      // A rolled heel and deep concave back, with a replaceable cutting edge.
      profile(
        'dark',
        [
          [43, 15],
          [43, -42],
          [21, -62],
          [-13, -62],
          [-40, -37],
          [-40, 50],
          [-33, 50],
          [-33, -34],
          [-10, -55],
          [18, -55],
          [37, -39],
          [37, 15],
        ],
        138,
        0,
      );
      for (const sign of [-1, 1]) {
        const x = 69 * sign;
        if (openSide && sign < 0) {
          profile(
            'shell',
            [
              [45, 12],
              [45, -42],
              [21, -65],
              [-13, -65],
              [-43, -37],
              [-43, 50],
              [-28, 50],
              [-28, -30],
              [-7, -48],
              [15, -48],
              [29, -33],
              [29, 12],
            ],
            13,
            x,
          );
          profile(
            'amber',
            [
              [39, 14],
              [39, -41],
              [19, -59],
              [-11, -59],
              [-36, -35],
              [-36, 49],
              [-30, 49],
              [-30, -33],
              [-8, -51],
              [15, -51],
              [33, -35],
              [33, 14],
            ],
            15,
            x,
          );
          for (const side of [-1, 1])
            for (let i = 0; i < 6; i++)
              pin('dark', 2.4, 18, [x, side * 36, -31 + 14 * i], 'x', 6);
          continue;
        }
        profile(
          'shell',
          [
            [43, 15],
            [43, -42],
            [21, -62],
            [-13, -62],
            [-40, -37],
            [-40, 52],
            [-23, 52],
            [26, 31],
          ],
          8,
          x,
        );
        profile(
          'cast',
          [
            [34, 3],
            [34, -37],
            [14, -54],
            [-12, -54],
            [-31, -30],
            [-31, 36],
            [-22, 36],
            [17, 21],
          ],
          3,
          74 * sign,
        );
        pin('steel', 16, 17, [x, 0, -24], 'x');
        pin('amber', 8, 19, [x, 0, -24], 'x', 8);
        for (let i = 0; i < 3; i++)
          beam(
            'steel',
            [x + 6 * sign, 2, -21],
            [x + 6 * sign, i * 21 - 23, 31 - i * 6],
            3,
          );
        beam('amber', [x, -23, 53], [x, 26, 32], 5);
      }
      box('amber', [146, 7, 12], [0, 40, 10], 1);
      box('steel', [146, 13, 16], [0, -35, 45], 1.5);
      for (let i = -4; i <= 4; i++) {
        profile(
          'steel',
          [
            [-27, 39],
            [-27, 52],
            [-35, 69],
            [-43, 69],
            [-43, 39],
          ],
          10,
          15 * i,
        );
        profile(
          'cast',
          [
            [-33, 38],
            [-33, -34],
            [-10, -55],
            [18, -55],
            [35, -39],
            [35, -32],
            [15, -51],
            [-8, -51],
            [-30, -31],
            [-30, 38],
          ],
          5,
          15 * i,
        );
      }
      for (let i = -2; i <= 2; i++) {
        beam('steel', [i * 29, 22, -62], [i * 29, -13, -62], 6);
        box('shell', [7, 6, 75], [i * 29, -41, 4]);
      }
    },
  );
}
