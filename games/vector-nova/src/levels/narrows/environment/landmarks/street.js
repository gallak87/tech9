import * as T from 'three';
import { assembly, place } from './assembly.js';

const jade = 0x03e8c2,
  ruby = 0xff1836,
  amber = 0xff9b26;
const ivory = 0xffe6a3,
  frame = 0x424063,
  iron = 0x15172b;

function gantry() {
  const { box, stem, build, fit } = assembly();
  const elbow = new T.IcosahedronGeometry(0.216);
  elbow.setIndex(
    Array.from({ length: elbow.attributes.position.count }, (_, i) => i),
  );
  // Individual bent tubes, legible on hosts without an installed font.
  const letters = {
    N: '06004640',
    E: '40000646 0323',
    O: '011030414536160501',
    A: '060210304246 0343',
    R: '06003041423303 2346',
    W: '0006234640',
    S: '40100102133344453606',
  };
  const text = 'NEON NARROWS';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') continue;
    for (let stroke of letters[text[i]].split(' ')) {
      const points = [];
      for (let j = 0; j < stroke.length; j += 2) {
        const h = 6 - Number(stroke[j + 1]);
        points.push([
          (text.length * 0.5 - i) * 3.28 - Number(stroke[j]) * 0.59 - h * 0.097,
          33.8 + h * 0.61,
          -1.19,
        ]);
      }
      for (const p of points)
        fit(
          elbow,
          i < 4 ? jade : ivory,
          3.6,
          new T.Matrix4().makeTranslation(...p),
        );
      for (let k = 1; k < points.length; k++)
        stem(
          [points[k - 1], points[k]],
          0.193,
          i < 4 ? jade : ivory,
          3.6,
          0.193,
          1,
          6,
        );
    }
  }
  elbow.dispose();
  box(0, 35.6, 0, 54, 6.7, 2, iron);
  box(0, 35.6, 0.4, 56, 7.7, 1.8, frame, 0.3);
  for (let side of [-1, 1]) {
    for (let z of [-1, 1]) {
      box(
        0,
        35.6 + side * 3.31,
        z * 1.05,
        54,
        0.28,
        0.23,
        side === 1 ? jade : ruby,
        2.75,
      );
    }
    const x = side * 25.7;
    box(x, 25, 0, 3.8, 31, 4, frame);
    box(x, 26, -2, 2.7, 27, 0.56, iron);
    box(x, 26, -2.4, 1.8, 27, 0.28, 0xbb0b31, 0.7);
    box(x - 0.96 * side, 26, -2.4, 0.2, 27, 0.25, ruby, 2.7);
    for (let j = 0; j < 4; j++) {
      box(
        side * (21 + j * 1.37),
        35.6,
        -1.17,
        0.76,
        3.8,
        0.28,
        ruby,
        1.67,
        0,
        0,
        side * -0.3,
      );
    }
    // Paired launch lights.
    box(side * 12, 31.6, 0, 11, 1.62, 1.4, iron);
    for (let j = 0; j < 6; j++)
      box(
        side * (8 + j * 1.61),
        31.58,
        -0.7,
        1.34,
        0.82,
        0.2,
        j % 3 ? jade : ivory,
        3,
      );
    box(x, 9.5, 0, 5.8, 25, 5.8, iron);
    box(x, 40, 0, 4.3, 0.66, 4.3, amber, 2.5);
    box(x, 42, 0, 0.55, 4, 0.55, iron);
    box(x, 44, 0, 0.4, 1, 0.4, ruby, 3);
  }
  return build();
}

function lantern() {
  const { box, fit, build } = assembly();
  const bulb = new T.LatheGeometry(
    [
      [0.42, -1.06],
      [0.8, -0.81],
      [1, -0.36],
      [1, 0.36],
      [0.8, 0.81],
      [0.42, 1.06],
    ].map(([x, y]) => new T.Vector2(x, y)),
    8,
  );
  fit(bulb, ruby, 1.53);
  bulb.dispose();
  for (const y of [-1, 1]) {
    box(0, y, 0, 0.91, 0.33, 0.91, 0x781622, 0.65);
    box(0, y * 0.94, 0, 1, 0.13, 1, amber, 2.7);
  }
  box(0, -1.64, 0, 0.19, 1, 0.19, amber, 1.58);
  return build();
}

function crowd() {
  const { box, fit, build } = assembly();
  const head = new T.OctahedronGeometry(1, 0);
  head.setIndex(
    Array.from({ length: head.attributes.position.count }, (_, i) => i),
  );
  for (let i = 0; i < 8; i++) {
    const x = 2.4 * Math.sin(i * 2.75),
      z = (i % 8) * 1.05 - 3.7,
      a = 1 + 0.12 * Math.sin(i * 2.1);
    const clothes = [
      0xbf2239, 0x27536b, 0x795494, 0x273043, 0x945437, 0x6a3071, 0x50a0b4,
    ][i % 7];
    const m = new T.Matrix4().makeScale(0.17, 0.21, 0.19);
    fit(head, 0xab7053, 0.21, m.setPosition(x, 1.64 * a, z));
    fit(head, iron, 0.2, m.setPosition(x, 1.73 * a, z + 0.06));
    box(x, 1.13 * a, z, 0.54, 0.74 * a, 0.34, clothes, 0.24, 0, i, 0);
    for (let side of [-1, 1]) {
      box(
        x + side * 0.125,
        0.42 * a,
        z,
        0.18,
        0.82 * a,
        0.22,
        iron,
        0.22,
        0,
        i,
      );
      if (i % 2 === 0)
        box(
          x + side * 0.276,
          1.16 * a,
          z,
          0.15,
          0.62 * a,
          0.17,
          clothes,
          0.32,
          -i * 0.5,
          0,
          side * 0.2,
        );
    }
  }
  head.dispose();
  return build();
}

export function createMarket(group, material, sign) {
  group.add(new T.Mesh(gantry().translate(0, 3, 0), material));
  const bulbs = [],
    pedestrians = [],
    { box, stem, build } = assembly();
  const hang = (x, y, z, size) => {
    bulbs.push(
      new T.Matrix4().makeScale(size, size, size).setPosition(x, y, z),
    );
  };
  for (const [z, height, sag] of [
    [-88, 42, 5],
    [-51, 45, 6],
    [49, 45, 7],
    [68, 42, 6],
    [122, 44, 8],
    [150, 42, 7],
    [201, 43, 7],
  ]) {
    const cable = [];
    for (let i = 0; i <= 14; i++) {
      const x = (i - 7) * 5.5,
        y = height - sag * (1 - (i / 7 - 1) ** 2);
      cable.push([x, y, z]);
      if (i > 0 && i < 14) hang(x, y - 1.18, z, i % 2 === 0 ? 1.24 : 0.94);
    }
    stem(cable, 0.094, iron, 0.2, 0.094, 28, 5);
    for (let side of [-1, 1]) {
      box(
        side * 38.5,
        (height + 2) / 2,
        z,
        0.51,
        height + 2,
        0.55,
        frame,
        0.18,
      );
      box(side * 38.5, height + 1, z, 0.64, 0.41, 0.63, ivory, 2);
    }
  }
  for (let side of [-1, 1]) {
    // Street level, then a raised market promenade just below the freeway.
    box(34 * side, 6.96, 62, 19, 13.92, 330, iron, 0.29);
    box(34 * side, 14, 62, 19.2, 0.48, 330, 0x975658, 0.4);
    box(24.4 * side, 14.14, 62, 0.28, 0.2, 330, amber, 1.63);
    for (let i = 0; i < 35; i++) {
      const z = -96 + i * 9.25;
      const x = (v) => v * side;
      const cloth = [0xbb162b, 0x962559, 0xeb4934, 0x147064, 0xe43426][
        (i + (side + 1)) % 5
      ];
      const h = 20.6 + Math.sin(i * 7.2 + side);
      box(x(40.8), h - 3.2, z, 4, 6.6, 9, 0x74403f, 0.35);
      box(x(39.12), h - 3.1, z, 1.1, 4.8, 7.9, ivory, 0.78);
      box(x(35.01), 15.1, z, 1.68, 1.7, 8.91, cloth, 0.36);
      box(x(34.7), 16.08, z, 2.58, 0.26, 8.95, ivory, 0.81);
      for (let j = 0; j < 6; j++) {
        box(
          x(34.74),
          16.41,
          z - 3.3 + j * 1.27,
          1.8,
          0.5,
          1.12,
          [0x882323, amber, 0x286a39, 0xfd3212][j % 4],
          0.38,
        );
      }
      box(x(36.7), h, z, 9.8, 0.39, 9.2, cloth, 0.78, 0, 0, side * 0.25);
      box(x(32), h - 1.34, z, 0.28, 1, 9.2, cloth, 0.67);
      box(x(34), h - 1.11, z, 0.43, 0.2, 8.73, ivory, 2);
      box(x(35), 17.36, z + 4.3, 0.28, 6.4, 0.23, frame);
      hang(x(31.8), h - 2.35, z + 2, 0.68);
      hang(x(31.8), h - 2.35, z - 2, 0.68);
      if (Math.abs(z) > 6.5)
        pedestrians.push(
          new T.Matrix4()
            .makeRotationY((i % 2 ? Math.PI : 0) + 0.19 * Math.sin(i * 21))
            .setPosition(x(29.3 + 0.63 * Math.cos(i)), 14.22, z),
        );
      if (i % 3 === (side === 1 ? 2 : 1) && Math.abs(z) > 6) {
        const y = 28 + 3.18 * Math.sin(3.8 * i + side),
          width = 4.31 + 0.91 * Math.cos(4.1 * i + side),
          dx = 32.48 + 1.68 * Math.sin(i * 5.47);
        box(x(37), 26, z, 0.7, 26, 0.7, frame, 0.18);
        box(x(34), y + width, z, 6, 0.48, 0.37, frame, 0.18);
        box(
          x(dx),
          y,
          z,
          width + 0.35,
          width * 3 + 0.4,
          1.1,
          iron,
          0.21,
          0,
          side * 0.22,
        );
        sign(
          (i + (side === 1 ? 3 : 0)) % 8,
          width,
          new T.Matrix4()
            .makeRotationY(Math.PI + 0.22 * side)
            .setPosition(x(dx - 0.15), y, z - 0.62),
        );
      }
    }
  }
  group.add(new T.Mesh(build(), material));
  place(group, lantern(), material, bulbs);
  place(group, crowd(), material, pedestrians);
}
