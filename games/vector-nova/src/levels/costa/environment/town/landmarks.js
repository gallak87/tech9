import { LOGGIA, CLOCK, MAIOLICA, PALAZZO, PORTICO } from './masonry.js';
import {
  limestone,
  cream,
  snow,
  cypress,
  flowering,
  canopy,
} from './houses.js';

function cupola(b, x, y, z, r, paint) {
  b.turn(
    x,
    y,
    z,
    [
      [r, 0],
      [r, r * 0.22],
    ],
    20,
    cream,
  );
  b.turn(
    x,
    y + r * 0.22,
    z,
    [
      [r, 0],
      [r * 0.95, r * 0.33],
      [r * 0.81, r * 0.61],
      [r * 0.57, r * 0.88],
      [r * 0.21, r * 1.08],
      [r * 0.18, r * 1.13],
    ],
    20,
    paint,
    MAIOLICA,
  );
  b.turn(
    x,
    y + r * 1.33,
    z,
    [
      [r * 0.2, 0],
      [r * 0.2, r * 0.25],
      [r * 0.27, r * 0.3],
      [0, r * 0.64],
    ],
    9,
    0xffdb68,
  );
}

// A nave, narrow aisles and glazed majolica drum. The clock faces out
// across town and inland drivers see the ogee cap above the chancel.
export function basilica(b, lot) {
  const { seed } = lot;
  const paint = seed % 2 ? 0xffc880 : 0xffe29e;
  const tile = seed % 4 < 2 ? 0x018d9e : 0x134796;
  const side = seed % 3 === 0 ? -1 : 1;
  const x = -4.2 * side;
  const pediment = (y, w, h, z, col) => {
    b.face([x - w, y, z], [x + w, y, z], [x, y + h, z], null, col);
  };
  b.box(x, 0, -1.5, 23, 13.45, 29, paint, PALAZZO, 2, 5, 5);
  b.box(x, 13.45, -1.5, 23.7, 0.8, 29.8, cream, 0, 1, 1, 1, true, true);
  b.roof(x, 14.25, -1.5, 23.92, 30, 3.2, 0xcb5834);
  b.box(x, 0, -1.5, 13.8, 22, 29.5, paint, LOGGIA, 3, 3, 5);
  b.roof(x, 22, -1.5, 14.8, 30.6, 3.8, 0xda5e28);
  b.box(x, 0, 13.45, 14, 22, 0.86, limestone);
  b.box(x, 0, 13.94, 6.8, 10.5, 0.31, cream, PORTICO, 1, 1, 1);
  b.box(x, 10.47, 14.01, 9, 0.67, 0.74, snow);
  b.box(x, 15.2, 13.99, 4, 4, 0.24, limestone, CLOCK);
  b.box(x, 21.66, 13.35, 16.2, 0.88, 2.39, snow, 0, 1, 1, 1, true, true);
  pediment(22.54, 8.1, 4.96, 14.52, cream);
  pediment(23.08, 5.66, 3.2, 14.55, paint);
  for (const a of [-1, 1]) {
    for (const offset of [4.49, 6.29]) {
      const col = x + a * offset;
      b.box(col, 0, 14.18, 0.76, 21.66, 0.9, cream);
      b.box(col, 0, 14.18, 1.09, 1.72, 1.34, snow);
      b.box(col, 20.56, 14.18, 1.22, 1.13, 1.31, snow);
    }
    cypress(b, x + a * 10.7, 15.83, 11, 1.26);
  }
  b.turn(
    x,
    21.4,
    -6.2,
    [
      [7.43, 0],
      [7.43, 6.23],
    ],
    20,
    cream,
  );
  cupola(b, x, 27.63, -6.2, 7.5, tile);
  // Stepped campanile with a clock stage beneath a pair of bell arcades.
  const tower = 12.2 * side;
  b.box(tower, 0, 7.5, 8.98, 29, 8.98, paint);
  for (const a of [-1, 1])
    for (const z of [-1, 1])
      b.box(tower + a * 4.23, 0, 7.5 + 4.23 * z, 0.96, 29, 0.96, cream);
  b.box(tower, 28.11, 7.5, 10.08, 0.91, 10.08, snow, 0, 1, 1, 1, true, true);
  b.box(tower, 29.02, 7.5, 8.69, 7, 8.69, paint, CLOCK);
  b.box(tower, 36.02, 7.5, 9.51, 0.77, 9.51, snow, 0, 1, 1, 1, true, true);
  b.box(tower, 36.79, 7.5, 8.21, 7, 8.21, cream, LOGGIA, 1, 2, 2);
  b.box(tower, 43.79, 7.5, 9.72, 1, 9.72, snow, 0, 1, 1, 1, true, true);
  cupola(b, tower, 44.79, 7.5, 4.23, tile);
  for (let i = 0; i < 3; i++)
    b.box(
      x,
      i * 0.21,
      16.95 - i * 0.5,
      9.3 - i * 0.4,
      0.21,
      4.4 - i,
      limestone,
    );
  for (const a of [-1, 1]) flowering(b, x + 8.2 * a, 1.29, 19.48, 1.93, seed);
}

export function hotel(b, lot) {
  const { seed } = lot;
  const color = [0xffdda6, 0xf89b77, 0xffecda, 0xe79985][seed % 4];
  const stripe = [0x004ba3, 0xe15a2b, 0x008e8d][seed % 3];
  b.box(0, 0, -3, 51, 6, 23, cream, LOGGIA, 1, 12, 6);
  b.box(0, 6, -3, 51.65, 0.66, 23.66, snow, 0, 1, 1, 1, true, true);
  b.box(0, 6.66, -5, 48, 13.95, 18, color, PALAZZO, 3, 11, 4);
  b.box(0, 20.61, -5, 48.65, 0.49, 18.63, cream, 0, 1, 1, 1, true, true);
  b.roof(0, 21.1, -5, 49, 19, 2.81, 0xc3583a);
  b.box(0, 21, -5, 21, 5.7, 15, cream, LOGGIA, 1, 5, 3);
  b.roof(0, 26.7, -5, 21.8, 15.8, 2.77, 0xc14e2e);
  for (const side of [-1, 1]) {
    const x = side * 20.35;
    b.box(x, 6.66, 2.84, 10, 15, 11.84, color, PALAZZO, 3, 2, 3);
    b.box(x, 21.66, 2.84, 10.6, 0.76, 12.41, cream, 0, 1, 1, 1, true, true);
    b.box(x, 22.42, 2.84, 9, 4.6, 10.41, cream, LOGGIA, 1, 2, 2);
    b.roof(x, 27.02, 2.84, 10.54, 11.84, 2.29, 0xca6647);
    for (let j = 0; j < 3; j++) {
      const y = 7.34 + j * 5;
      b.box(x, y, 9.6, 8.31, 0.38, 1.94, cream, 0, 1, 1, 1, true, true);
      b.box(x, y + 0.38, 10.29, 8.28, 0.86, 0.32, limestone);
      canopy(b, x, y + 4, 8.71, 8.1, 1.64, stripe);
    }
    cypress(b, side * 26.82, 10.3, 18.9, 1.47);
    cypress(b, side * 12, 12.92, 12.54, 1.29);
    for (let i = 0; i < 3; i++)
      flowering(b, (5 + i * 8.21) * side, 1.32, 15.52, 2.31, seed + i);
  }
  for (let i = -3; i <= 3; i++)
    b.box(i * 4.18, 6.66, 8.2, 0.32, 3.71, 0.34, cream);
  canopy(b, 0, 11.14, 3.9, 26.4, 4.65, stripe);
  canopy(b, 0, 5.44, 8.41, 18.37, 4.96, stripe);
}
