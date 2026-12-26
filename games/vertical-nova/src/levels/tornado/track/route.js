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

// Plan coordinates are east (+X) and south (+Z). Y is elevation above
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
  const jumps = [];
  function transfer(id, receiver, dx, dz, approach, fall, span, drop, runout) {
    // Tip the last few degrees of road into each descent. A boosted ship
    // can meet a shorter receiving deck without clipping the next turn.
    run(approach, (t) => [
      x + dx * approach * t,
      z + dz * approach * t,
      y - fall * t * t,
    ]);
    mark(id);
    const takeoff = length;
    const slope = (span * 2 * fall) / approach;
    // The two parabolas only guide route progress and the chase camera.
    // Match both lip tangents. The ship flies independently under gravity.
    const knee = 0.8;
    run(span, (t) => [
      x + dx * span * t,
      z + dz * span * t,
      y -
        (t < knee
          ? slope * t + ((drop - (slope * (1 + knee)) / 2) * t * t) / knee
          : drop - ((drop - (slope * knee) / 2) * (1 - t) ** 2) / (1 - knee)),
    ]);
    mark(receiver);
    const landingStart = length;
    straight(dx * runout, dz * runout);
    jumps.push({
      id,
      gap: span,
      drop,
      takeoff,
      landingStart,
      landingEnd: length,
    });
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
  straight(190, 0);
  curve(1180, 1400, 1200, 1560, 1350, 1560, 65, 39);
  curve(1490, 1560, 1556, 1514, 1636, 1454, 160, -41);
  transfer('boxcar', 'cut', 0.8, -0.6, 130, 12, 120, 58, 200);

  mark('turbine');
  twist(
    424,
    -318,
    [
      [0, 0],
      [0.36, 115],
      [0.69, 0],
      [0.76, 0],
      [1, -65],
    ],
    [
      [0, 90],
      [0.4, 153],
      [0.8, 99],
      [1, 110],
    ],
    [
      [0, 0],
      [0.39, 46],
      [0.74, 13],
      [1, 0],
    ],
  );
  mark('silo');
  // The 3:4 bearings are tangent to both ends of the spiral. The second
  // storey tightens around the grain bins as the road rises over the first.
  run(1460, (t) => {
    const angle = Math.atan2(4, 3) - 3 * Math.PI * t;
    const radius = lerp(180, 108, ease(t));
    return [
      2312 + radius * Math.cos(angle),
      722 + radius * Math.sin(angle),
      sweep(t, [
        [0, 110],
        [0.34, 197],
        [0.54, 160],
        [1, 270],
      ]),
      sweep(t, [
        [0, -65],
        [0.31, -31],
        [0.54, -64],
        [0.82, -49],
        [1, 0],
      ]),
    ];
  });
  // Give the driver time to straighten after the last tight turn. Carry
  // the landing farther into the first broad bend to keep the runout.
  transfer('highline', 'lee', -0.8, 0.6, 180, 19, 260, 186, 360);

  mark('esses');
  // Carry the incoming bank around the storm field, then fold back
  // through a rising right-left slalom ahead of the inversion.
  curve(1516, 1184, 1460, 1204, 1320, 1190, 80, 41);
  curve(1190, 1177, 1055, 1150, 1005, 1020, 58, 47);
  curve(955, 890, 1128, 812, 1130, 676, 112, (t) =>
    sweep(t, [
      [0, 0],
      [0.25, 41],
      [0.77, -48],
      [1, 0],
    ]),
  );
  curve(1132, 540, 1117, 417, 977, 432, 135, -54);
  mark('inversion');
  twist(
    -525,
    56.25,
    [
      [0, 0],
      [0.38, 180],
      [0.62, 180],
      [1, 0],
    ],
    [
      [0, 135],
      [0.38, 184],
      [0.62, 184],
      [1, 118],
    ],
    [
      [0, 0],
      [0.24, 19],
      [0.4, 0],
      [0.6, 0],
      [0.76, 19],
      [1, 0],
    ],
  );
  mark('wall');
  curve(284, 506.25, 201, 647, 240, 776, 174, -85);
  curve(273, 885.15, 460, 854, 540, 990, 240, (t) =>
    sweep(t, [
      [0, 0],
      [0.26, -42],
      [0.78, 36],
      [1, 0],
    ]),
  );
  curve(612, 1112.4, 664, 1166, 736, 1220, 300, -27);
  transfer('skyfall', 'floodway', 0.8, 0.6, 160, 23, 305, 272, 375);

  mark('hairpin');
  curve(1480, 1778, 1600, 1780, 1660, 1880, 39, (t) =>
    sweep(t, [
      [0, 0],
      [0.24, -25],
      [0.78, 36],
      [1, 0],
    ]),
  );
  curve(1750, 2030, 1569.75, 2220, 1410, 2184, 75, 54);
  mark('spillway');
  twist(
    -568,
    -128,
    [
      [0, 0],
      [0.76, 270],
      [1, 270],
    ],
    [
      [0, 75],
      [0.49, 148],
      [1, 75],
    ],
    [
      [0, 0],
      [0.28, 38],
      [0.78, -36],
      [1, 0],
    ],
  );
  curve(713, 2026.93, 714, 1912.8, 543, 1890, 80, (t) =>
    sweep(t, [
      [0, 270],
      [0.3, 270],
      [0.76, 399],
      [1, 360],
    ]),
  );
  mark('underpass');
  curve(
    348,
    1864,
    220,
    1810,
    255,
    1610,
    35,
    (t) => 360 + 48 * Math.sin(Math.PI * t),
  );
  curve(
    283,
    1450,
    370,
    1360,
    485,
    1396,
    50,
    (t) => 360 + 39 * Math.sin(Math.PI * t),
  );
  curve(
    577,
    1424.8,
    606,
    1465,
    684,
    1435,
    76,
    (t) => 360 - 28 * Math.sin(Math.PI * t),
  );
  curve(
    736,
    1415,
    765,
    1400,
    840,
    1400,
    85,
    (t) => 360 + 18 * Math.sin(Math.PI * t),
  );
  return { length, landmarks, points, jumps };
}
