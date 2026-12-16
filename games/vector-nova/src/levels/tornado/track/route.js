import { MathUtils, Vector3 } from 'three';

const { degToRad, lerp } = MathUtils;
const ease = (u) => u * u * (3 - 2 * u);
const cubic = (a, b, c, d, t) => {
  const u = 1 - t;
  return u ** 3 * a + 3 * u * t * (u * b + t * c) + t ** 3 * d;
};
function sweep(t, keys) {
  for (let i = 1; i < keys.length; i++) {
    const [b, end] = keys[i];
    if (t > b) continue;
    const [a, start] = keys[i - 1];
    return lerp(start, end, ease((t - a) / (b - a)));
  }
  return keys.at(-1)[1];
}

// V2 plan coordinates are east (+X) and south (+Z). Y is elevation above
// the floodway. Recompute all stations in 3D metres, including gap guides.
export function tornadoRoute() {
  const points = [];
  const landmarks = {};
  let x = 840,
    z = 1400,
    y = 85,
    length = 0;
  const mark = (id) => {
    landmarks[id] = length;
  };
  function add(east, south, height, bank = 0) {
    const position = new Vector3(east, height, south);
    if (points.length) length += position.distanceTo(points.at(-1).position);
    points.push({ position, roll: degToRad(bank), distance: length });
  }
  function run(metres, evaluate) {
    const count = Math.ceil(metres);
    for (let i = 1; i <= count; i++) add(...evaluate(i / count));
    ({ x, y, z } = points.at(-1).position);
  }
  function straight(dx, dz) {
    run(Math.hypot(dx, dz), (t) => [x + dx * t, z + dz * t, y]);
  }
  function curve(ax, az, bx, bz, endX, endZ, height, bank) {
    const span =
      Math.hypot(x - ax, z - az) +
      Math.hypot(ax - bx, az - bz) +
      Math.hypot(bx - endX, bz - endZ);
    run(span, (t) => [
      cubic(x, ax, bx, endX, t),
      cubic(z, az, bz, endZ, t),
      lerp(y, height, ease(t)),
      typeof bank === 'function' ? bank(t) : bank * Math.sin(Math.PI * t),
    ]);
  }
  function gap(dx, dz, drop) {
    // Two quadratic arcs retain the plan's arc length but level the guide
    // at both ends. There is no support here. Flight is purely ballistic.
    const knee = 0.8;
    run(Math.hypot(dx, dz), (t) => [
      x + dx * t,
      z + dz * t,
      y - drop * (t < knee ? (t * t) / knee : 1 - (1 - t) ** 2 / (1 - knee)),
    ]);
  }
  function twist(dx, dz, banks, heights, offsets) {
    const span = Math.hypot(dx, dz);
    run(span, (t) => {
      const side = sweep(t, offsets);
      return [
        x + dx * t - (side * dz) / span,
        z + dz * t + (side * dx) / span,
        sweep(t, heights),
        sweep(t, banks),
      ];
    });
  }
  mark('freight');
  add(x, z, y);
  straight(400, 0);
  curve(1510, 1400, 1540, 1660, 1810, 1660, 60, 28.65);
  curve(1970, 1660, 2070, 1577.5, 2200, 1480, 155, -31.51);
  straight(120, -90);
  mark('boxcar');
  gap(120, -90, 65);
  mark('cut');
  straight(376, -282);
  mark('turbine');
  twist(
    592,
    -444,
    [
      [0, 0],
      [0.36, 115],
      [0.69, 0],
      [0.76, 0],
      [1, -65],
    ],
    [
      [0, 90],
      [0.4, 158],
      [0.8, 99],
      [1, 110],
    ],
    [
      [0, 0],
      [0.39, 68],
      [0.74, 24],
      [1, 0],
    ],
  );
  mark('silo');
  run(2150, (t) => {
    const angle = Math.atan2(4, 3) - 3 * Math.PI * t;
    const radius = lerp(297.5, 148.75, ease(t));
    return [
      3229.5 + radius * Math.cos(angle),
      336 + radius * Math.sin(angle),
      sweep(t, [
        [0, 110],
        [0.38, 210],
        [0.56, 170],
        [1, 265],
      ]),
      sweep(t, [
        [0, -65],
        [0.3, -28],
        [0.53, -61],
        [0.82, -42],
        [1, 0],
      ]),
    ];
  });
  straight(-144, 108);
  mark('highline');
  gap(-280, 210, 200);
  mark('lee');
  straight(-560, 420);
  mark('esses');
  // Split the first bend at 28% and align only its entry handle with the
  // receiver. The original plan kinked by 17.5° at the end of the straight.
  const ridgeBank = (t) => 38.96 * Math.sin(Math.PI * t);
  curve(2097.79, 998.85, 2012.57, 992.78, 1939.38, 995.03, 65, (t) =>
    ridgeBank(t * 0.28),
  );
  curve(1751.18, 1000.8, 1573.2, 931.8, 1530, 777, 65, (t) =>
    ridgeBank(0.28 + t * 0.72),
  );
  curve(1470, 562, 1790, 475, 1790, 290, 115, (t) =>
    sweep(t, [
      [0, 0],
      [0.24, 46],
      [0.77, -46],
      [1, 0],
    ]),
  );
  curve(1790, 55, 1580, 5, 1390, 30, 135, -42.4);
  mark('inversion');
  twist(
    -700,
    92,
    [
      [0, 0],
      [0.38, 180],
      [0.62, 180],
      [1, 0],
    ],
    [
      [0, 135],
      [0.38, 191],
      [0.62, 191],
      [1, 85],
    ],
    [
      [0, 0],
      [0.24, 38],
      [0.4, 0],
      [0.6, 0],
      [0.76, 38],
      [1, 0],
    ],
  );
  mark('wall');
  curve(380, 163, 215, 325, 225, 530, 145, -85);
  curve(235, 735, 395, 760, 545, 890, 240, -39.53);
  curve(695, 1020, 730, 1092.5, 820, 1160, 300, 18.33);
  straight(128, 96);
  mark('skyfall');
  gap(352, 264, 300);
  mark('floodway');
  straight(752, 564);
  mark('hairpin');
  curve(2300, 2270, 2110, 2485, 1800, 2415, 75, 50.42);
  mark('spillway');
  twist(
    -725,
    -163,
    [
      [0, 0],
      [0.73, 270],
      [1, 270],
    ],
    [
      [0, 75],
      [0.49, 155],
      [1, 63],
    ],
    [
      [0, 0],
      [0.28, 54],
      [0.78, -46],
      [1, 0],
    ],
  );
  curve(815, 2193.5, 890, 1950, 620, 1910, 80, (t) =>
    sweep(t, [
      [0, 270],
      [0.28, 270],
      [0.74, 400],
      [1, 360],
    ]),
  );
  mark('underpass');
  curve(
    350,
    1870,
    215,
    1840,
    255,
    1610,
    35,
    (t) => 360 + 45.84 * Math.sin(Math.PI * t),
  );
  curve(
    295,
    1380,
    510,
    1400,
    840,
    1400,
    85,
    (t) => 360 + 25.78 * Math.sin(Math.PI * t),
  );
  return { length, landmarks, points };
}
