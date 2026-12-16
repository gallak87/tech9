import { MathUtils, Vector3 } from 'three';

const ease = (t) => MathUtils.smootherstep(t, 0, 1);
const cubic = (a, b, c, d, t) =>
  a * (1 - t) ** 3 +
  3 * b * t * (1 - t) ** 2 +
  3 * c * t * t * (1 - t) +
  d * t ** 3;
const switchBank = (angle) => (t) =>
  angle * Math.sin(2 * t * Math.PI) * Math.sin(Math.PI * t);

// Survey the whole ribbon in world metres. Both sea lanes run due south.
// The return cuts back above the shoreline through the terraces.
export function costaRoute() {
  const points = [],
    jumps = [],
    landmarks = {};
  let x = 0,
    z = 0,
    y = 84,
    length = 0;
  function add(e, s, h, bank) {
    const position = new Vector3(e, h, s);
    if (points.length) length += position.distanceTo(points.at(-1).position);
    points.push({ distance: length, position, roll: MathUtils.degToRad(bank) });
  }
  function mark(name) {
    landmarks[name] = length;
  }
  function run(span, fn) {
    const count = Math.ceil(span);
    for (let i = 1; i <= count; i++) add(...fn(i / count));
    ({ x, y, z } = points.at(-1).position);
  }
  function turn(a, b, c, d, e, f, height, bank) {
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
  function channel(id, shore, lip, gap, drop, catchLength) {
    const approach = lip - z;
    run(approach, (t) => [x, z + approach * t, y, 0]);
    mark(id);
    const takeoff = length;
    run(gap, (t) => [x, z + gap * t, y - drop * ease(t), 0]);
    mark(shore);
    const landingStart = length;
    run(catchLength, (t) => [x, z + catchLength * t, y, 0]);
    jumps.push({ id, takeoff, landingStart, landingEnd: length, gap, drop });
  }
  mark('riviera');
  add(x, z, y, 0);
  turn(0, 145, 83, 215, 83, 330, 117, switchBank(-24));
  mark('lemon');
  turn(83, 496, -140, 502, -140, 717, 52, switchBank(46));
  channel('porto', 'regatta', 950, 162, 12, 390);
  mark('piazza');
  turn(-140, 1640, 15, 1630, 15, 1800, 92, switchBank(-48));
  turn(15, 1930, -85, 2010, -225, 2010, 145, 44);
  mark('orchid');
  turn(-388, 2010, -490, 2115, -490, 2270, 112, -52);
  turn(-490, 2490, -290, 2510, -290, 2790, 68, switchBank(-50));
  channel('regina', 'palace', 3080, 214, 33, 485);
  mark('capo');
  turn(-290, 4020, -74, 4100, 110, 4100, 134, (t) => -105 * ease(t));
  turn(353, 4100, 474, 3954, 474, 3770, 219, (t) => -105 * (1 - ease(t)));
  mark('pines');
  turn(474, 3560, 217, 3560, 217, 3350, 165, switchBank(45));
  mark('spire');
  // Arch over the vineyard ridge. Finish the twist before the next braking zone.
  run(765, (t) => [
    217 + 196 * ease(t),
    3350 - 765 * t,
    165 + 118 * Math.sin(Math.PI * t) ** 2 + 60 * ease(t),
    -360 * ease(t),
  ]);
  mark('limone');
  turn(413, 2370, 715, 2360, 715, 2120, 238, switchBank(-58));
  turn(715, 1910, 556, 1840, 404, 1840, 154, 52);
  mark('vineyard');
  turn(218, 1840, 204, 1650, 204, 1530, 112, -46);
  turn(204, 1390, 282, 1300, 427, 1300, 182, -51);
  mark('campanile');
  turn(582, 1300, 697, 1160, 697, 1010, 263, 57);
  turn(697, 789, 408, 740, 408, 530, 182, switchBank(54));
  mark('corniche');
  turn(408, 311, 655, 235, 655, 20, 191, switchBank(-42));
  turn(655, -206, 517, -435, 311, -435, 148, 64);
  mark('azur');
  turn(126, -435, 0, -313, 0, -135, 84, 50);
  run(135, (t) => [x, z + 135 * t, y, 0]);
  for (const p of points)
    if (p.distance > landmarks.limone) p.roll -= 2 * Math.PI;
  return { points, length, jumps, landmarks };
}
