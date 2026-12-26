import { townBlock } from './town/blocks.js';
import { CLOCK, LOGGIA, PORTICO, PIETRA } from './town/masonry.js';
import { cream, limestone } from './town/houses.js';

// High above the harbour the old signal fort is the outside marker of
// Via Limone. Its clock faces up the hill, visible before the descent.
export function signalFort(group, material) {
  const b = townBlock(),
    terra = 0xba4824,
    ochre = 0xd58b45;
  b.place({ x: 533, y: 232, z: 1693, cs: Math.cos(0.34), sn: Math.sin(0.34) });
  b.box(0, -85, 0, 88, 85, 64, 0xab9272, PIETRA);
  for (const side of [-1, 1]) {
    b.box(0, -6, side * 32, 82, 3, 3.3, limestone);
    b.box(0, -27, side * 32, 80, 19, 1.45, 0xc2a07a, PORTICO, 1, 8, 1);
    for (let i = -3; i <= 3; i++) {
      b.box(i * 10, -65, side * 32, 2.9, 58, 4.8, 0xb4997d, PIETRA);
    }
  }
  b.box(0, -1, 0, 92, 2, 67, cream);
  b.box(0, 0, 0, 82, 11, 60, limestone, PORTICO, 1, 11, 8);
  b.box(0, 11, 0, 83, 1, 61, cream);
  b.box(0, 12, 0, 81, 7, 59, 0xe0af77, PIETRA);
  for (let i = -10; i <= 10; i++) {
    for (const side of [-1, 1])
      b.box(i * 3.86, 19, side * 29, 2.24, 2.3, 1.89, limestone);
  }
  for (const x of [-39, 39])
    for (const z of [-29, 29]) {
      const depth = 79;
      b.turn(
        x,
        -depth,
        z,
        [
          [10, 0],
          [10, depth + 12],
          [8, depth + 17],
          [8, depth + 31],
          [9.4, depth + 33],
          [9.4, depth + 36],
        ],
        12,
        0xc8a67f,
        PIETRA,
      );
      b.turn(
        x,
        36,
        z,
        [
          [9.5, 0],
          [9.5, 1.4],
          [8.6, 1.9],
        ],
        12,
        cream,
      );
      b.turn(
        x,
        37.86,
        z,
        [
          [9, 0],
          [0, 10],
        ],
        12,
        terra,
      );
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * i) / 6;
        b.box(
          x + 8.88 * Math.cos(a),
          37,
          z + 8.88 * Math.sin(a),
          1.86,
          3,
          1.87,
          limestone,
        );
      }
    }
  b.box(-9, 12, -7, 43, 24, 35, ochre, LOGGIA, 3, 7, 5);
  b.roof(-9, 36, -7, 45, 37, 8, terra);
  const x = 7;
  b.box(x, 17, 7, 21, 26, 21, 0xe4b377, PIETRA);
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      b.box(x + u * 9.7, 18, 7 + v * 9.7, 2, 64, 2, limestone);
    }
  b.box(x, 42, 7, 22.6, 1.4, 22.6, cream);
  b.box(x, 43.4, 7, 21.12, 17, 21.12, ochre, CLOCK);
  b.box(x, 60.4, 7, 23.5, 1.2, 23.5, cream);
  b.box(x, 61.6, 7, 21, 14, 21, limestone, PORTICO, 1, 3, 3);
  b.box(x, 75.6, 7, 24.5, 2, 24.5, cream);
  b.box(x, 77.6, 7, 21, 5, 21, ochre);
  b.box(x, 82.32, 7, 23.4, 0.76, 23.4, cream);
  b.roof(x, 83, 7, 23, 23, 14, terra);
  b.turn(
    x,
    96,
    7,
    [
      [0.73, 0],
      [0.73, 9],
      [0, 13],
    ],
    8,
    0xffc347,
  );
  b.box(x + 5, 100, 7, 9.7, 5, 0.33, 0xb82831);
  group.add(b.mesh(material, 'Costa / Castello delle Ore'));
}
