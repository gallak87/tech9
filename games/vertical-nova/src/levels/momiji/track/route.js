import { MathUtils, Vector3 } from 'three';

const ease = (t) => MathUtils.smootherstep(t, 0, 1);
const cubic = (a, b, c, d, t) =>
  a * (1 - t) ** 3 +
  3 * b * t * (1 - t) ** 2 +
  3 * c * t * t * (1 - t) +
  d * t ** 3;
const arc = (t) => Math.sin(Math.PI * t) ** 2;

// Plan in X/Z. Integrate the three-dimensional length of the ribbon,
// including the unsupported camera guides across both gaps.
export function momijiRoute() {
  const points = [],
    bells = [],
    landmarks = {};
  let winding = 0;
  let length = 0,
    x = 0,
    z = -750,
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
      typeof bank === 'function' ? bank(t) : bank * arc(t),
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
  function twist(dz, banks, heights, offset) {
    run(Math.abs(dz), (t) => [
      x + offset * arc(t),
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

  // The approach and receiver stay on one bearing. The unsupported
  // guide follows the lip tangent and levels off at the landing.
  function crossing(id, receiver, { dx, dz, span, tip, gap, drop, runout }) {
    const approach = length;
    function straight(metres, fall) {
      run(metres, (t) => [
        x + dx * metres * t,
        z + dz * metres * t,
        y - fall(t),
      ]);
    }
    straight(span, (t) => tip * t * t);
    const takeoff = mark(id);
    const slope = (2 * tip * gap) / span;
    straight(gap, (t) => cubic(0, slope / 3, drop, drop, t));
    const landingStart = mark(receiver);
    straight(runout, () => 0);
    return {
      id,
      approach,
      takeoff,
      landingStart,
      landingEnd: length,
      gap,
      drop,
    };
  }

  // One shallow bank over the crest, then a clear downhill view of
  // the gates. The first change of bank direction comes at the bells.
  mark('pass');
  add(x, z, y);
  run(475, (t) => [
    12 * arc(t),
    z + t * 475,
    y + 40 * ease(t) + 54 * arc(t),
    4 * arc(t),
  ]);
  mark('torii');
  sling('ichi', -1, 0, 150);
  sling('ni', 1, -220, 130);
  sling('san', -1, 38, 110);
  mark('cedars');
  run(60, (t) => [x, z - t * 60, y, bank * (1 - ease(t))]);
  // Carry the bank through the cedar bend instead of tipping upright
  // between two consecutive turns in the same direction.
  curve(-540, -131, -623, -199, -733, -199, 113, (t) => -47 * ease(t));
  curve(-845, -199, -915, -100, -915, 12, 87, (t) => -47 - 25 * ease(t));

  // Swing out over the caldera, hold the underside above the lake
  // and unwind the same way before cutting back toward the launch.
  mark('cascade');
  twist(
    510,
    [
      [0, -72],
      [0.39, -180],
      [0.61, -180],
      [1, -36],
    ],
    [
      [0, 87],
      [0.41, 123],
      [0.59, 123],
      [1, 96],
    ],
    -22,
  );
  curve(-915, 708, -788, 820, -446, 820, 90.4, (t) => -36 * (1 - ease(t)));
  mark('bridge');
  const lake = crossing('lake', 'pagoda', {
    dx: 1,
    dz: 0,
    span: 172,
    tip: 14.4,
    gap: 139,
    drop: 60,
    runout: 331,
  });
  mark('shore');

  // Climb away from the lake in a single sweep. Keep just a light
  // change of camber as the road threads the hot springs.
  curve(369, 820, 470, 778, 612, 778, 78, -6);
  curve(762, 778, 786, 648, 786, 538, 91, -65);
  mark('onsen');
  curve(
    786,
    430,
    690,
    376,
    690,
    249,
    68,
    (t) => -9 * Math.sin(2 * Math.PI * t) * arc(t),
  );
  curve(690, 68, 935, 68, 935, 249, 102, 46);
  curve(935, 413, 1180, 413, 1180, 227, 127, -48);
  curve(1180, 106, 1100, 86, 1100, -49, 146, -5);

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
      [0, 146],
      [0.64, 223],
      [1, 207],
    ],
    30,
  );
  mark('wall');
  curve(1100, -762, 1165, -801, 1165, -925, 187, (t) =>
    sweep(t, [
      [0, -270],
      [0.19, -270],
      [1, -360],
    ]),
  );
  winding -= 360;
  curve(1165, -1106, 1003, -1215, 839, -1215, 222, -42);
  mark('ridge');
  curve(
    580,
    -1215,
    482,
    -1510,
    253,
    -1510,
    237,
    (t) => 360 * MathUtils.smoothstep(t, 0, 1),
  );
  winding += 360;
  curve(116, -1510, 0, -1441, 0, -1310, 166.9, -33);
  mark('summit');
  const ravine = crossing('ravine', 'home', {
    dx: 0,
    dz: 1,
    span: 170,
    tip: 11.9,
    gap: 110,
    drop: 45,
    runout: 200,
  });
  run(80, (t) => [x, z + 80 * t, y]);
  return { points, length, bells, landmarks, jumps: [lake, ravine] };
}
