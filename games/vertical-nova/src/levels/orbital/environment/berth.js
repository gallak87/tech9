import { CylinderGeometry } from 'three';
import { hullSection } from './geometry.js';
import { fuelDepot } from './stations.js';

const axial = [Math.PI / 2, 0, 0];
const across = [0, 0, Math.PI / 2];

// A dockside manipulator folded back on itself. Paired links straddle the
// bearings so the elbow reads against space even from the return road.
export function loadingArm(parts, x, y, z, side) {
  const { add, beam } = parts;
  const at = (u, v, w = 0) => [x + side * u, y + v, z + w];
  const joints = [
    [0, 10],
    [22, 54],
    [46, 33],
  ];
  add('tube', 'dark', at(0, 3), [16, 8, 16]);
  add('tube', 'ceramic', at(0, 7), [14, 3, 14]);
  for (const [u, v] of joints) {
    add('tube', 'dark', at(u, v), [10, 14, 10], axial);
    add('tube', 'ceramic', at(u, v), [7, 15, 7], axial);
    add('tube', 'amber', at(u, v), [3, 15.4, 3], axial);
  }
  for (const dz of [-4, 4]) {
    beam('titanium', at(-5, 6, dz), at(17, 54, dz), 2.5);
    beam('ceramic', at(0, 10, dz), at(22, 54, dz), 4);
    beam('dark', at(3, 6, dz), at(26, 51, dz), 2);
    beam('ceramic', at(22, 54, dz), at(46, 33, dz), 4);
    beam('titanium', at(26, 44, dz), at(46, 33, dz), 2);
    beam('dark', at(46, 33, dz), at(46, 19, dz), 2.4);
  }
  add('panel', 'dark', at(46, 18), [9, 6, 14]);
  for (const dz of [-6, 6]) {
    add('panel', 'ceramic', at(46, 14, dz), [7, 9, 3]);
    add('box', 'amber', at(46, 10, dz), [7.2, 1.5, 3.2]);
  }
  return parts;
}

// The hub faces the approach. The angled blades close over a pressure door
// inside a raised collar with four illuminated capture jaws.
export function dockingWheel(parts) {
  const { add, beam } = parts;
  for (const [x, d, length, role] of [
    [19, 25, 7, 'dark'],
    [27, 27, 4, 'ceramic'],
    [33, 26, 4, 'dark'],
    [35, 21, 1, 'titanium'],
    [35.8, 17, 1, 'black'],
  ])
    add('tube', role, [x, 0, 0], [d, length, d], across);
  add('ring', 'ivory', [36, 0, 0], [20, 20, 23], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const at = (x, r, turn = 0) => [
      x,
      r * Math.cos(a + turn),
      r * Math.sin(a + turn),
    ];
    beam('titanium', at(36.3, 3), at(36.3, 8.5, 0.48), 0.8);
    add('panel', 'ceramic', at(29, 12.5), [10, 3, 4.8], [a, 0, 0]);
    if (i % 3 === 0) {
      add('panel', 'dark', at(36, 11.5), [7, 6, 5], [a, 0, 0]);
      add('box', 'amber', at(39.5, 11.5), [1, 2, 4], [a, 0, 0]);
    } else add('box', 'amber', at(37.6, 10), [0.8, 0.9, 3.9], [a, 0, 0]);
    if (i % 4 === 0)
      for (const x of [-8, 8])
        add('panel', 'dark', at(x, 62), [6, 8, 7], [a, 0, 0]);
  }
  return parts;
}

// Fuel flows from the pressure vessels under the service gallery, then up
// the loading mast to the ship. The tanker sits broadside to the uphill arc.
export function transferBerth() {
  const parts = fuelDepot();
  loadingArm(parts, 59, -15, -16, -1);
  const { add, beam } = parts;
  for (const z of [-103, -71]) add('box', 'dark', [0, -46, z], [125, 2, 3]);
  for (const z of [-26, -6]) {
    for (const y of [-37, -16]) add('box', 'dark', [209, y, z], [330, 4, 4]);
    for (let i = 0; i < 11; i++) {
      const x = 44 + i * 30;
      beam('titanium', [x, -37, z], [x + 15, -16, z], 2.3);
      beam('titanium', [x + 15, -16, z], [x + 30, -37, z], 2.3);
    }
  }
  for (const y of [-30, -23])
    add('tube', 'ivory', [209, y, -16], [6, 330, 6], across);
  add('panel', 'ivory', [209, -12, -16], [340, 6, 29]);
  for (let x = 89; x < 350; x += 42) {
    add('panel', 'dark', [x, -4, -15], [40, 12, 24]);
    add('panel', 'ceramic', [x, 3, -15], [41, 3, 28]);
    add('panel', 'vermilion', [x - 17, -4, -2], [5, 13, 5]);
    for (let j = 0; j < 5; j++) {
      add(
        'box',
        j === 2 ? 'black' : 'amber',
        [x - 10 + 6 * j, -3, -2.8],
        [4.6, 2, 1],
      );
    }
    for (const z of [-26, -6]) {
      add('box', 'titanium', [x, -27, z], [5, 27, 6]);
      add('box', 'dark', [x, -26, z], [7, 7, 8]);
    }
  }
  for (const x of [214, 339]) {
    for (const z of [-26, -6]) {
      add('panel', 'dark', [x, 42, z], [11, 110, 8]);
      add('panel', 'ceramic', [x, 61, z], [14, 56, 10]);
      add('panel', 'vermilion', [x, 81, z], [15, 7, 11]);
      beam('titanium', [x - 32, -12, z], [x, 38, z], 4);
      beam('titanium', [x + 31, -12, z], [x, 38, z], 4);
    }
    add('panel', 'ivory', [x, 95, -16], [16, 9, 36]);
    add('box', 'amber', [x, 100, -16], [5, 2, 8]);
    add('box', 'dark', [x, 72, -16], [12, 54, 9]);
    add('panel', 'ivory', [x, 85, -16], [25, 17, 32]);
    add('box', 'black', [x, 86, 0.5], [21, 8, 2]);
    for (const dx of [-7, 0, 7])
      add('box', 'amber', [x + dx, 86, 1.8], [5.5, 3, 1]);
  }
  add('tube', 'ivory', [277, 64, -16], [7.2, 126, 7.2], across);
  for (const y of [55, 73]) add('box', 'dark', [277, y, -16], [126, 3, 6]);
  // The static loading arm passes below the exhaust bells.
  add('panel', 'dark', [355, 3, -16], [44, 78, 32]);
  add('tube', 'ivory', [366, 6, 40], [12, 114, 12], axial);
  add('tube', 'ivory', [366, 18, 97], [12, 32, 12]);
  for (const z of [14, 71, 85])
    add('tube', 'vermilion', [366, 6, z], [14, 6, 14], axial);
  add('sphere', 'titanium', [366, 6, 97], [16, 16, 16]);
  add('tube', 'vermilion', [366, 17, 97], [14, 5, 14]);
  add('tube', 'dark', [366, 27, 97], [19, 7, 19]);

  tanker(parts, 366, 58);
  return parts;
}

function tanker({ add, beam }, cx, cy) {
  const p = (x, y, z) => [cx + x, cy + y, z];
  const panel = (mat, x, y, z, w, h, d) =>
    add('panel', mat, p(x, y, z), [w, h, d]);
  const shell = (role, z0, z1, w0, w1, h0, h1) =>
    add(hullSection(z0, z1, w0, w1, h0, h1), role, p(0, 0, 0));

  // Forged drive block, exposed cargo midsection, long tapered bow.
  shell('dark', 60, 342, 26, 23, 23, 21);
  shell('dark', 342, 408, 30, 12, 20, 10);
  shell('ivory', 54, 83, 35, 45, 22, 32);
  shell('ceramic', 84, 126, 45, 39, 32, 30);
  shell('vermilion', 127, 137, 39, 38, 30, 29);
  shell('ceramic', 318, 353, 37, 36, 28, 27);
  shell('ivory', 354, 406, 36, 16, 27, 14);
  shell('ceramic', 407, 444, 16, 4, 14, 6);
  for (const side of [-1, 1]) {
    // Three independently clamped vacuum flasks per side. The roof is
    // carried by solid dividers at the knuckles between the tanks.
    for (const z of [168, 227, 286]) {
      const x = side * 28;
      add('tube', 'ivory', p(x, 0, z), [32, 39, 32], axial);
      for (const end of [-1, 1]) {
        add('sphere', 'ceramic', p(x, 0, z + end * 19), [32, 32, 14]);
        add('tube', 'dark', p(x, 0, z + end * 15), [34, 3, 34], axial);
      }
      add('tube', 'vermilion', p(x, 0, z), [32.8, 6, 32.8], axial);
      // Pressure returns run below each flask through reinforced saddles.
      for (const y of [-16, -12]) {
        add('tube', 'titanium', p(side * 44, y, z), [2.5, 60, 2.5], axial);
        for (const dz of [-21, 0, 21]) {
          add('tube', 'dark', p(side * 44, y, z + dz), [3.7, 2.4, 3.7], axial);
          add(
            'tube',
            'vermilion',
            p(side * 44, y, z + dz),
            [3.9, 1, 3.9],
            axial,
          );
        }
      }
      for (const dz of [-21, 21]) {
        panel('dark', side * 44, -14, z + dz, 4, 12, 4);
        add('box', 'amber', p(side * 46, -14, z + dz), [0.56, 5, 1.5]);
      }
      for (const y of [-1, 1]) {
        panel('ivory', x, y * 23, z, 32, 6, 51);
        panel('black', x, y * 26, z, 22, 1.4, 45);
        for (let j = -3; j <= 3; j++)
          add('box', 'titanium', p(x, y * 27, z + j * 6), [19, 2, 3]);
        beam(
          'titanium',
          p(side * 42.7, y * 20, z - 21),
          p(side * 43, 0, z - 14),
          2,
        );
        beam(
          'titanium',
          p(side * 42.7, y * 20, z + 21),
          p(side * 43, 0, z + 14),
          2,
        );
      }
    }
    for (const z of [139, 198, 257, 316]) {
      panel('dark', side * 31, 0, z, 25, 48, 6);
      panel('ceramic', side * 43, 0, z, 8, 52, 5);
      panel('vermilion', side * 47, 15, z, 2, 8, 3.5);
      add('box', 'amber', p(side * 47, -10, z), [1.4, 6, 1.5]);
    }
    for (const y of [-1, 1]) panel('dark', side * 18, y * 22, 223, 11, 7, 211);

    // Recessed service bays below the control room, between tank and bow.
    panel('dark', side * 35, 2, 336, 6, 21, 36);
    for (const y of [-8, 12]) panel('ivory', side * 36, y, 336, 7, 2.6, 38);
    for (let i = -2; i <= 2; i++) {
      panel('ceramic', side * 38, 1, 336 + i * 7, 4, 16, 1.8);
      if (i !== 2) {
        add('box', 'amber', p(side * 38.1, 8, 339.5 + i * 7), [0.5, 2.2, 4.8]);
        for (let k = 0; k < 4; k++)
          add(
            'box',
            'titanium',
            p(side * 38.3, 3 - k * 2.4, 339.5 + i * 7),
            [1, 1, 5.3],
          );
      }
    }

    panel('dark', side * 40, 1, 103, 7, 21, 42);
    for (const y of [-6, -2, 2, 6]) panel('ivory', side * 44, y, 103, 3, 2, 35);
    for (const z of [149, 196, 243, 290]) {
      panel('ceramic', side * 8, 25, z, 15, 8, 43);
      panel('ivory', side * 8, -25, z, 15, 8, 43);
    }
  }
  // Recessed annular bells with a dark central throat and axial stiffeners.
  for (const [x, y, size] of [
    [-24, 0, 1],
    [24, 0, 1],
    [0, 14, 0.68],
    [0, -14, 0.68],
  ]) {
    add('taper', 'ivory', p(x, y, 47), [32 * size, 38, 32 * size], axial);
    for (const [z, d, role] of [
      [28, 33, 'dark'],
      [26, 28, 'titanium'],
      [24, 25, 'black'],
      [23, 11, 'dark'],
    ])
      add('tube', role, p(x, y, z), [size * d, 2.5, size * d], axial);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const at = (r, z) =>
        p(x + Math.cos(a) * r * size, y + Math.sin(a) * r * size, z);
      beam('titanium', at(16, 29), at(13, 55), 1.6);
      if (i % 3 === 0) beam('amber', at(8, 22.4), at(11, 22.4), 1.2);
    }
  }

  // Raised crew galleries carry twin sun shades and an offset sensor mast.
  panel('ivory', -5, 34, 334, 36, 29, 62);
  for (const [y, w, d] of [
    [45, 52, 74],
    [57, 42, 53],
  ]) {
    panel('ceramic', -5, y - 4, 334, w, 5, d);
    panel('dark', -5, y + 1, 334, w - 5, 8, d - 4);
    panel('ivory', -5, y + 6, 334, w + 1, 3, d + 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < d - 13; i += 6)
        add(
          'box',
          i === 18 ? 'black' : 'amber',
          p(-5 + (side * (w - 4)) / 2, y + 1, 340 - d / 2 + i),
          [1.6, 2.5, 4],
        );
      for (let i = 0; i < w - 12; i += 6)
        add(
          'box',
          'amber',
          p(1 - w / 2 + i, y + 1, 334 + (side * (d - 3)) / 2),
          [4, 2.5, 1.5],
        );
    }
  }
  add('tube', 'dark', p(2, 75, 326), [4, 28, 4]);
  add('box', 'amber', p(2, 89, 326), [2, 2, 2]);
  add('dish', 'ivory', p(2, 81, 326), [27, 13, 27], [0, 0, 0.8]);
}

// A loading apron carried between two sealed orbital tugs. The empty end
// stays open for the crane, with the wider vessel behind its swing radius.
export function logisticsQuay(parts) {
  const { add, beam } = parts;
  for (const side of [-1, 1]) {
    const x = side === -1 ? -89 : 67;
    const offset = side === -1 ? 6 : -39;
    const radius = side === -1 ? 19 : 10;
    const length = side === -1 ? 177 : 119;
    const y = -15;
    const point = (dx, dy, z) => [x + dx, y + dy, offset + z];
    add(
      'tube',
      'ivory',
      point(0, 0, 0),
      [radius * 2, length, radius * 2],
      axial,
    );
    for (const end of [-1, 1]) {
      const z = (end * length) / 2;
      add('sphere', 'ceramic', point(0, 0, z), [
        radius * 2,
        radius * 2,
        radius * 1.2,
      ]);
      add(
        'tube',
        'dark',
        point(0, 0, z - end * 10),
        [radius * 2.2, 9, radius * 2.2],
        axial,
      );
      add(
        'tube',
        'vermilion',
        point(0, 0, z - end * 18),
        [radius * 2.03, 4, radius * 2.03],
        axial,
      );
      add(
        'tube',
        'dark',
        point(0, 0, z + end * radius * 0.62),
        [radius * 1.15, 8, radius * 1.15],
        axial,
      );
      add(
        'tube',
        'titanium',
        point(0, 0, z + end * (radius * 0.62 + 4)),
        [radius * 0.86, 4, radius * 0.86],
        axial,
      );
    }
    for (const z of [-32, 0, 32]) {
      add('panel', 'dark', point(0, radius, z), [radius * 1.28, 6, 29]);
      add('panel', 'ivory', point(0, radius + 3, z), [radius * 1.52, 4, 27]);
      add('box', 'black', point(0, radius + 5, z), [radius, 1, 16]);
      for (let i = -3; i <= 3; i++)
        add('box', 'titanium', point(0, radius + 5.7, i * 2.2 + z), [
          radius * 0.87,
          0.9,
          1.4,
        ]);
      add('panel', 'dark', point(-side * radius, 0, z), [39, 13, 14]);
      add('panel', 'ceramic', point(-side * radius, 7, z), [38, 3, 11]);
      add('panel', 'dark', point(side * radius, 0, z), [4, 9, 28]);
      for (let i = -2; i <= 2; i++)
        add(
          'box',
          'amber',
          point(side * (radius + 2), 0, z + i * 5),
          [1.3, 2, 3.5],
        );
    }
  }
  // The command deck bridges across the gap on the far side.
  add('panel', 'dark', [-75, 5, 27], [56, 15, 42]);
  add('panel', 'ivory', [-75, 17, 27], [48, 13, 38]);
  add('panel', 'dark', [-75, 26, 27], [54, 8, 40]);
  add('panel', 'ceramic', [-75, 31, 27], [57, 4, 43]);
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++)
      add('box', 'amber', [-75 + i * 5, 26, 27 + side * 20], [3.5, 3, 1]);
    for (let i = -3; i <= 3; i++)
      add('box', 'amber', [-75 + side * 27, 26, 27 + i * 5], [1, 3, 3.5]);
  }
  add('tube', 'dark', [-73, 44, 25], [2.4, 27, 2.4]);
  add('dish', 'ivory', [-73, 54, 25], [21, 9, 21], [0.9, 0, 0.4]);
  for (const z of [-75, 75]) {
    add('panel', 'dark', [12, -10, z], [86, 8, 12]);
    for (const x of [-19, 11, 41]) {
      add('panel', 'ivory', [x, -5, z], [25, 7, 14]);
      add('box', 'vermilion', [x, -2, z], [23, 2, 6]);
    }
  }
  for (const x of [27, 36]) {
    add('box', 'dark', [x, 4, 20], [2, 1, 93]);
    for (let i = 0; i < 16; i++)
      add('box', 'amber', [x, 4.7, i * 6 - 25], [1.2, 0.5, 2]);
  }
  for (const dir of [-1, 1]) {
    beam('titanium', [47, 55, -49], [47, 3, -49 + dir * 17], 2.6);
    add('panel', 'vermilion', [47, 14, -49 + dir * 14], [8, 7, 4]);
  }
  return parts;
}

// Faceted primary mirrors, baffles and the three-legged camera cage face the
// driver on approach to the horizon dive.
export function horizonArray(parts) {
  const { add, beam } = parts;
  const mirror = new CylinderGeometry(0.5, 0.5, 1, 6);
  for (const [x, y, r] of [
    [-48, 28, 23],
    [42, 40, 17],
  ]) {
    const cell = r * 0.242;
    for (let row = -3; row <= 3; row++)
      for (let col = -3; col <= 3; col++) {
        const dx = (col + row / 2) * cell * 0.87;
        const dy = row * cell * 0.754;
        if (Math.hypot(dx, dy) > r * 0.66) continue;
        add(
          mirror,
          (row - col) % 3 ? 'solar' : 'titanium',
          [x + dx, y + dy, 32.1],
          [cell * 0.95, 0.6, cell * 0.95],
          axial,
        );
      }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const local = (distance, z) => [
        x + r * distance * Math.cos(a),
        y + r * distance * Math.sin(a),
        z,
      ];
      add('panel', 'dark', local(1.08, 18), [4, r * 0.26, 35], [0, 0, a]);
      add(
        'panel',
        i % 3 ? 'ivory' : 'vermilion',
        local(1.095, 34),
        [5, r * 0.33, 7],
        [0, 0, a],
      );
      if (i % 4 === 0) {
        beam('dark', local(0.98, 35), [x, y, 48], 1.25);
        beam('titanium', local(0.78, 34), local(1.06, 34), 1.2);
      }
    }
    for (const [d, z, role] of [
      [0.43, 48, 'ceramic'],
      [0.32, 50, 'dark'],
      [0.18, 51, 'amber'],
    ])
      add('tube', role, [x, y, z], [r * d, 2.5, r * d], axial);
    beam('titanium', [0, 3, 22], [x, y, -18], 3);
    beam('titanium', [0, 3, -18], [x, y, 22], 3);
  }
  add('panel', 'ivory', [0, -1, 32], [37, 21, 6]);
  add('tube', 'dark', [17, -60, 0], [3, 10, 3]);
  add('panel', 'black', [0, -1, 35], [31, 15, 3]);
  for (let i = -2; i <= 2; i++) {
    add('box', 'amber', [i * 5, 3, 37], [4, 2, 2]);
    add('box', 'titanium', [i * 5, -4, 37], [3, 6, 2]);
  }
  for (const z of [-24, -9, 6, 21]) {
    add('panel', 'ivory', [0, -10, z], [36, 9, 11]);
    add('box', 'black', [0, -15, z], [32, 3, 9]);
    for (let i = -4; i <= 4; i++)
      add('box', 'titanium', [i * 3.5, -17, z], [1, 2, 8]);
  }
  return parts;
}
