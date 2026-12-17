import { MathUtils, Vector3 } from 'three';

const ease = (t) => MathUtils.smootherstep(t, 0, 1);
const cubic = (a, b, c, d, t) =>
  a * (1 - t) ** 3 +
  3 * b * t * (1 - t) ** 2 +
  3 * c * t * t * (1 - t) +
  d * t ** 3;
const wave = (angle) => (t) =>
  angle * Math.sin(2 * t * Math.PI) * Math.sin(Math.PI * t);

// Plan in X/Z. Integrate the three-dimensional length of the ribbon,
// including the unsupported camera guide across the lake.
export function momijiRoute() {
  const points = [],
    bells = [],
    landmarks = {};
  let winding = 0;
  let length = 0,
    x = 0,
    z = -840,
    y = 110;
  function mark(id) {
    landmarks[id] = length;
    return length;
  }
  function add(east, south, height, bank = 0) {
    const position = new Vector3(east, height, south);
    if (points.length) length += position.distanceTo(points.at(-1).position);
    points.push({
      distance: length,
      position,
      roll: MathUtils.degToRad(winding + bank),
    });
  }
  function run(span, step) {
    const count = Math.ceil(span);
    for (let i = 1; i <= count; i++) add(...step(i / count));
    ({ x, y, z } = points.at(-1).position);
  }
  function curve(a, b, c, d, e, f, height, bank) {
    const span =
      Math.hypot(x - a, z - b) +
      Math.hypot(a - c, b - d) +
      Math.hypot(c - e, d - f);
    run(span, (t) => [
      cubic(x, a, c, e, t),
      cubic(z, b, d, f, t),
      y + (height - y) * ease(t),
      typeof bank === 'function' ? bank(t) : bank * Math.sin(Math.PI * t) ** 2,
    ]);
  }

  // Ease between bearings without wrapping at 180 degrees. Hold the
  // inverted or vertical section while the ship crosses the valley.
  function sweep(t, keys) {
    for (let i = 1; i < keys.length; i++) {
      const [end, b] = keys[i];
      if (t > end) continue;
      const [start, a] = keys[i - 1];
      return MathUtils.lerp(a, b, MathUtils.smoothstep(t, start, end));
    }
    return keys.at(-1)[1];
  }
  function twist(dz, banks, heights, offsets) {
    run(Math.abs(dz), (t) => [
      x + sweep(t, offsets),
      z + t * dz,
      sweep(t, heights),
      sweep(t, banks),
    ]);
  }

  // Each tether sweeps a true semicircle. Carry the banking across each
  // straight, so there's no roll impulse at capture or release.
  const bank = 6;
  function sling(id, side, entry, height) {
    const previous = (bells.at(-1)?.side ?? 0) * -bank;
    run(Math.abs(entry - z), (t) => [
      x,
      z + (entry - z) * t,
      y + (height - y) * ease(t),
      previous + (-side * bank - previous) * ease(t),
    ]);
    const start = mark(id);
    const radius = 90,
      center = new Vector3(x - radius, y - 5, z);
    run(Math.PI * radius, (t) => [
      center.x + radius * Math.cos(t * Math.PI),
      center.z - side * radius * Math.sin(t * Math.PI),
      y - 10 * ease(t),
      -side * bank,
    ]);
    bells.push({
      id,
      side,
      center,
      radius,
      start,
      end: length,
      captureStart: start - 74,
      captureEnd: start + 58,
    });
  }

  mark('pass');
  add(x, z, y);
  curve(0, -730, 96, -669, 96, -567, 133, wave(-56));
  curve(96, -460, 0, -388, 0, -275, 150, wave(60));
  mark('torii');
  sling('ichi', -1, 0, 150);
  sling('ni', 1, -220, 130);
  sling('san', -1, 38, 110);
  mark('cedars');
  run(60, (t) => [x, z - t * 60, y, bank * (1 - ease(t))]);
  curve(-540, -131, -623, -199, -733, -199, 97, -52);
  curve(-845, -199, -915, -100, -915, 12, 87, -103);

  // Swing out over the caldera, hold the underside above the lake
  // and unwind the same way before cutting back toward the launch.
  mark('cascade');
  twist(
    510,
    [
      [0, 0],
      [0.39, -180],
      [0.61, -180],
      [1, 0],
    ],
    [
      [0, 87],
      [0.41, 123],
      [0.59, 123],
      [1, 96],
    ],
    [
      [0, 0],
      [0.31, -31],
      [0.69, 15],
      [1, 0],
    ],
  );
  curve(-915, 632, -834, 694, -720, 694, 92, -53);
  curve(-602, 694, -562, 820, -446, 820, 90.4, wave(52));

  // The shorter run-up tips far enough to catch a fully boosted hull
  // before the first shoreline turn. No magnetic support in the channel.
  mark('bridge');
  const approach = 172,
    tip = 14.4,
    gap = 139,
    drop = 60;
  run(approach, (t) => [x + approach * t, z, y - tip * t * t]);
  const takeoff = mark('lake');
  const slope = (2 * tip * gap) / approach;
  run(gap, (t) => [x + gap * t, z, y - cubic(0, slope / 3, drop, drop, t)]);
  const landingStart = mark('pagoda');
  run(331, (t) => [x + 331 * t, z, y]);
  const landingEnd = mark('shore');

  curve(322, 820, 335, 721, 450, 721, 45, wave(-54));
  curve(548, 721, 601, 778, 694, 778, 52, wave(43));
  curve(829, 778, 832, 638, 832, 538, 76, -105);
  mark('onsen');
  curve(832, 399, 604, 398, 604, 249, 89, wave(-52));
  curve(604, 68, 855, 68, 855, 249, 103, 65);
  curve(855, 413, 1110, 413, 1110, 227, 123, -72);
  curve(1110, 106, 984, 86, 984, -49, 136, wave(-60));

  // The corkscrew ends on its side. Ride the wall into the next bend
  // before finishing the revolution. Carry the winding through the turn.
  mark('bamboo');
  twist(
    -620,
    [
      [0, 0],
      [0.78, -270],
      [1, -270],
    ],
    [
      [0, 136],
      [0.47, 174],
      [1, 141],
    ],
    [
      [0, 0],
      [0.3, 41],
      [0.71, -27],
      [1, 0],
    ],
  );
  mark('wall');
  curve(984, -762, 1105, -765, 1105, -890, 145, (t) =>
    sweep(t, [
      [0, -270],
      [0.19, -270],
      [0.85, -389],
      [1, -360],
    ]),
  );
  winding -= 360;
  curve(1105, -1035, 977, -1112, 839, -1112, 167, -62);
  mark('ridge');
  curve(
    580,
    -1112,
    482,
    -1250,
    253,
    -1250,
    155,
    (t) => 360 * MathUtils.smoothstep(t, 0, 1),
  );
  winding += 360;
  curve(120, -1250, 0, -1140, 0, -1010, 110, -64);
  run(170, (t) => [0, z + 170 * t, y]);
  return {
    points,
    length,
    bells,
    landmarks,
    jump: {
      id: 'lake',
      takeoff,
      landingStart,
      landingEnd,
      gap,
      drop,
    },
  };
}
