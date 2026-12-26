import { MathUtils, Vector3 } from 'three';

// Plan in X/Z metres. Sample the real 3D arc length, including the flying
// guide between each lip and the receiver. Only the ship decides where to land.
const ease = (t) => MathUtils.smootherstep(t, 0, 1);
const sine = (t) => Math.sin(Math.PI * t);
function bezier(a, b, c, d, t) {
  const v = 1 - t;
  return v ** 3 * a + 3 * v * t * (v * b + t * c) + t ** 3 * d;
}

export function jackpotRoute() {
  const points = [],
    jumps = [],
    landmarks = {};
  let length = 0,
    x = 0,
    z = 0,
    y = 31;
  function add(east, south, height, bank = 0) {
    const position = new Vector3(east, height, south);
    if (points.length) length += points.at(-1).position.distanceTo(position);
    points.push({ position, distance: length, roll: MathUtils.degToRad(bank) });
  }
  function mark(name) {
    landmarks[name] = length;
  }
  function run(span, fn) {
    const n = Math.ceil(span);
    for (let i = 1; i <= n; i++) add(...fn(i / n));
    ({ x, y, z } = points.at(-1).position);
  }
  function bend(ax, az, bx, bz, dx, dz, height, bank) {
    const span =
      Math.hypot(x - ax, z - az) +
      Math.hypot(ax - bx, az - bz) +
      Math.hypot(dx - bx, dz - bz);
    run(span, (t) => [
      bezier(x, ax, bx, dx, t),
      bezier(z, az, bz, dz, t),
      y + (height - y) * ease(t),
      typeof bank === 'function' ? bank(t) : bank * sine(t) ** 2,
    ]);
  }
  function leap(id, receiver, sign, approach, tip, span, drop, runout) {
    run(approach, (t) => [x + sign * approach * t, z, y - tip * t * t]);
    mark(id);
    const takeoff = length;
    const slope = (2 * tip * span) / approach;
    run(span, (t) => [
      x + sign * span * t,
      z,
      y - bezier(0, slope / 3, drop, drop, t),
    ]);
    mark(receiver);
    const landingStart = length;
    run(runout, (t) => [x + sign * runout * t, z, y]);
    jumps.push({
      id,
      takeoff,
      landingStart,
      landingEnd: length,
      gap: span,
      drop,
    });
  }

  // The first half of the turn follows the real roulette rim, not a chord.
  mark('theatre');
  add(x, z, y);
  run(230, (t) => [
    0,
    230 * t,
    31 - 9 * ease(t),
    -12 * ease((t - 0.53) / 0.47),
  ]);
  mark('roulette');
  run(286, (t) => {
    const angle = (t * 2 * Math.PI) / 3;
    return [
      136 - 136 * Math.cos(angle),
      230 + 136 * Math.sin(angle),
      22,
      -12 + 12 * ease((t - 0.78) / 0.22),
    ];
  });
  mark('parade');
  bend(204 + 145 * Math.cos(Math.PI / 6), z - 72.5, 482, 285, 482, 460, 35, 34);
  bend(
    482,
    630,
    370,
    655,
    370,
    805,
    106,
    (t) => -34 * Math.sin(2 * Math.PI * t) * sine(t),
  );
  mark('canopy');
  bend(370, 959, 494, 1000, 600, 1000, 182, -36);
  leap('crown', 'neon', 1, 160, 16, 176, 106, 326);
  mark('pavilion');
  bend(1384, 1000, 1475, 907, 1475, 792, 42, -35);
  mark('slalom');
  bend(
    1475,
    595,
    1730,
    626,
    1730,
    407,
    118,
    (t) => 51 * Math.sin(2 * Math.PI * t) * sine(t),
  );
  mark('barrel');
  run(712, (t) => [
    1730 + 28 * sine(t) ** 2,
    407 - 712 * t,
    118 + 50 * sine(t) ** 2 - 42 * ease(t),
    360 * ease(t),
  ]);
  // Complete the roll at the upper arcade, then descend through the lower bowl.
  mark('casino');
  bend(1730, -418, 1638, -510, 1525, -510, 33, -34);
  bend(
    1353,
    -510,
    1307,
    -245,
    1135,
    -245,
    62,
    (t) => 45 * Math.sin(2 * Math.PI * t) * sine(t),
  );
  mark('horseshoe');
  bend(981, -245, 865, -351, 865, -495, 46, -46);
  bend(865, -639, 976, -760, 1120, -760, 85, -48);
  mark('vault');
  bend(1264, -760, 1380, -876, 1380, -1020, 186, (t) => -114 * ease(t));
  bend(1380, -1176, 1256, -1270, 1100, -1270, 252, (t) => -114 * (1 - ease(t)));
  leap('chute', 'terrace', -1, 175, 22, 235, 172, 407);
  mark('gardens');
  bend(99, -1270, -92, -1170, -110, -994, 36, -38);
  bend(
    -128,
    -818,
    -388,
    -782,
    -388,
    -599,
    78,
    (t) => 48 * Math.sin(2 * Math.PI * t) * sine(t),
  );
  mark('encore');
  bend(-388, -426, -193, -468, -88, -363, 53, -39);
  bend(17, -258, 0, -163, 0, -95, 31, 35);
  run(95, (t) => [0, z + 95 * t, 31]);

  // A roll can cross the angle wrap. Keep it continuous for interpolation.
  for (const p of points)
    if (p.distance > landmarks.casino) p.roll += 2 * Math.PI;
  return { points, landmarks, jumps, length };
}
