import * as T from 'three';
import { fabricate, v } from './works-fabrication.js';

// Stagger the two accumulators down the quarry ledge. The exposed return
// lines carry the eye down over the blind crest towards the press room.
export function buildPressurePlant({
  materials,
  staticPart,
  returnMatrix,
  outboard,
}) {
  function install(label, matrix, recipe) {
    const parts = fabricate(materials, label, recipe);
    for (const part of parts.children)
      staticPart(part.geometry.applyMatrix4(matrix), part.material, part.name);
  }
  function pipe(add, path, radius) {
    const curve = new T.CatmullRomCurve3(path.map((p) => v(...p)));
    add('steel', new T.TubeGeometry(curve, 26, radius, 12, false));
  }
  const bench = new T.Matrix4()
    .makeRotationY(-1.04)
    .setPosition(2150, 613, -1360);
  install('Downstroke / pressure plant', bench, ({ add, box, pin, beam }) => {
    for (const [x, top, base] of [
      [-63, 193, -100],
      [60, 128, -225],
    ]) {
      const head = top - 64;
      box('cast', [110, 30 - base, 108], [x, (30 + base) / 2, 0], 6);
      box('dark', [108, 20, 113], [x, 29, 0], 3);
      box('shell', [117, 19, 121], [x, 8, 0], 3);
      pin('machined', 33, head - 19, [x, (head + 19) / 2, 0], 'y', 36);
      pin('cast', 44, 76, [x, top - 35, 0], 'y', 36);
      pin('shell', 46, 45, [x, top - 27, 0], 'y', 36);
      for (const h of [43, head - 8, top]) {
        pin('steel', 48, 10, [x, h, 0], 'y', 36);
        pin('amber', 48.5, 3, [x, h - 3, 0], 'y', 36);
      }
      pin('dark', 30, 18, [x, top + 10, 0], 'y', 24);
      for (const sign of [-1, 1]) {
        const u = x + sign * 41;
        pin('steel', 5, top + 26, [u, (top - 16) / 2, 25], 'y', 12);
        for (const h of [36, head, top - 8])
          box('dark', [16, 18, 33], [u, h, 25], 2);
        box('shell', [21, top - base, 30], [u, (top + base) / 2, -43], 2);
        beam('cast', [u, base + 10, 52], [u, 26, 23], 17);
      }
      const line = x - 13;
      pipe(
        add,
        [
          [x, top + 17, 0],
          [x, top + 37, 0],
          [line, top + 47, 20],
          [line, top + 45, 68],
          [line, top + 21, 82],
          [line, 0, 82],
          [line, base + 26, 82],
          [line, base + 12, 42],
        ],
        10,
      );
      for (const h of [top - 11, 16, base + 32]) {
        box('cast', [29, 12, 58], [line, h, 62], 1.5);
        pin('shell', 14, 14, [line, h, 82], 'y', 16);
      }
    }
    box('steel', [53, 22, 56], [0, 12, 0], 2);
  });
  // The visible end of the receiving powerhouse faces the flight. A deep
  // extraction grille extends the ductwork around its otherwise blind wall.
  install('Return / exhaust hood', returnMatrix, ({ box, beam, pin }) => {
    const x = outboard * 187;
    box('dark', [79, 84, 13], [x, 54, -116], 4);
    for (const side of [-1, 1]) {
      const edge = x + side * 38;
      box('shell', [8, 90, 29], [edge, 54, -122], 2);
      pin('steel', 3.8, 124, [x + side * 27, 18, -128], 'y', 12);
      for (const h of [18, 71, 89])
        box('cast', [12, 10, 18], [x + side * 27, h, -125], 1);
      beam('steel', [edge, -39, -109], [edge, 9, -132], 7);
    }
    for (let i = 0; i < 7; i++) {
      const at = 27 + i * 9;
      box('steel', [59, 4, 13], [x, at, -124]);
      box('cast', [57, 3, 9], [x, at - 2, -128]);
    }
    box('shell', [88, 11, 36], [x, 95, -125], 2);
    box('amber', [59, 4, 22], [x, 89, -130]);
    box('cast', [83, 14, 48], [x, 10, -126], 3);
    box('dark', [77, 12, 24], [x, -38, -122], 2);
  });
}
