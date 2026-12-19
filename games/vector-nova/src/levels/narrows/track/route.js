import { Vector3 } from 'three';

// Draw east along +Z and north along +X. Each deck owns its physical arc length.
const rad = Math.PI / 180;
const ease = (t) => t * t * (3 - 2 * t);
const wave = (t) => Math.sin(Math.PI * t) ** 2;
const bezier = (a, b, c, d, t) =>
  a * (1 - t) ** 3 +
  3 * b * t * (1 - t) ** 2 +
  3 * c * t * t * (1 - t) +
  d * t ** 3;

export function narrowsRoute(roof = false) {
  const points = [],
    marks = {};
  let e = 0,
    n = 0,
    h = 21,
    length = 0;
  function add(east, north, height, bank) {
    const prev = points.at(-1),
      position = new Vector3(north, height + (roof ? 44 : 0), east);
    if (prev) length += prev.position.distanceTo(position);
    points.push({
      position,
      roll: bank * rad + (roof ? Math.PI : 0),
      distance: length,
    });
  }
  function mark(name) {
    marks[name] = length;
  }
  function run(count, fn) {
    for (let i = 1; i <= count; i++) add(...fn(i / count));
    const end = points.at(-1).position;
    e = end.z;
    n = end.x;
    h = end.y - (roof ? 44 : 0);
  }
  function bend(a, b, c, d, x, y, top, bank) {
    run(
      Math.ceil(
        Math.hypot(e - a, n - b) +
          Math.hypot(a - c, b - d) +
          Math.hypot(c - x, d - y),
      ),
      (t) => [
        bezier(e, a, c, x, t),
        bezier(n, b, d, y, t),
        h + (top - h) * ease(t),
        typeof bank === 'function' ? bank(t) : bank * wave(t),
      ],
    );
  }
  function parallel(span) {
    run(span, (t) => [e + span * t, n, h, 0]);
  }
  add(e, n, h, 0);
  mark('market');
  run(210, (t) => [210 * t, 0, 21 - 5 * wave(t), 0]);
  bend(326, 0, 420, 94, 420, 210, 30, -24);
  mark('arcade');
  bend(420, 359, 541, 480, 690, 480, 58, 31);
  mark('train');
  parallel(340);
  mark('cut');
  const r = roof ? 205 : 305;
  bend(
    1030 + r,
    480,
    1540 - r,
    20,
    1540,
    20,
    55,
    (t) => 31 * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t),
  );
  mark('viaduct');
  parallel(350);
  // Orbit one climbing axis on opposite sides. At the crest the jade
  // deck hangs above the magenta deck. The dive undoes the half twist.
  // Use the horizontal normal of the bend, never a fixed world offset.
  function braid(east, north, de, dn, height, turn) {
    const bank = 180 * ease(Math.min(turn / 0.94, 1));
    const radius = (roof ? -1 : 1) * (22 + 10 * wave(turn));
    const offset = (radius * Math.sin(bank * rad)) / Math.hypot(de, dn);
    return [
      east - dn * offset,
      north + de * offset,
      height - radius * Math.cos(bank * rad) - (roof ? 44 : 0),
      bank,
    ];
  }
  mark('tower');
  run(1000, (t) => {
    const a = Math.PI * t;
    return braid(
      1890 + 245 * Math.sin(a),
      -225 + 245 * Math.cos(a),
      Math.cos(a),
      -Math.sin(a),
      77 + 204 * ease(t),
      t,
    );
  });
  mark('balconies');
  run(1000, (t) => {
    const u = 1 - t;
    return braid(
      bezier(1890, 1610, 1550, 1270, t),
      bezier(-470, -470, -800, -800, t),
      -280 * (u * u + t * t) - 120 * t * u,
      -660 * t * u,
      281 - 157 * ease(ease(t)),
      u,
    );
  });
  mark('junction');
  run(340, (t) => [1270 - 340 * t, -800, 102, 0]);
  mark('dragon');
  run(900, (t) => [
    930 - 830 * t,
    -800 + (roof ? -120 : 96) * wave(t),
    102 + (roof ? 5 : -16) * wave(t),
    (roof ? -1 : 1) * 24 * Math.cos(2 * Math.PI * t) * Math.sin(Math.PI * t),
  ]);
  mark('return');
  run(380, (t) => [100 - 380 * t, -800, 102, 0]);
  mark('spiral');
  run(1510, (t) => {
    const a = t * 450 * rad;
    return [
      -280 - 180 * Math.sin(a),
      -620 - 180 * Math.cos(a),
      102 + 246 * ease(t),
      44 * Math.min(ease(Math.min(1, t * 7)), ease(Math.min(1, (1 - t) * 7))),
    ];
  });
  mark('roofs');
  // Counter-roll across the ridge, then unwind down to Harbour Bend.
  bend(-460, -451, -594, -345, -735, -345, 315, (t) => -128 * ease(t));
  bend(-937, -345, -943, -520, -1125, -520, 185, (t) => -128 * ease(1 - t));
  mark('harbour');
  bend(-1258, -520, -1365, -413, -1365, -280, 174, 39);
  // The short downhill lip aims north over the harbour. Its guide curve
  // maintains the launch slope but is never built as a driving surface.
  run(120, (t) => [-1365, -280 + 120 * t, 174 - 9 * t * t, 0]);
  mark('leap');
  run(210, (t) => [-1365, -160 + 168 * t, bezier(165, 156.6, 71, 71, t), 0]);
  mark('quay');
  run(310, (t) => [-1365, 8 + 310 * t, 71, 0]);
  mark('hook');
  bend(-1365, 475, -1240, 578, -1075, 578, 49, 36);
  bend(-876, 578, -715, 430, -715, 192, 31, 32);
  mark('home');
  bend(-715, 48, -616, -86, -455, -86, 22, -35);
  bend(
    -281,
    -86,
    -312,
    0,
    -150,
    0,
    21,
    (t) => -18 * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t),
  );
  parallel(150);

  return { points, landmarks: marks, length };
}
