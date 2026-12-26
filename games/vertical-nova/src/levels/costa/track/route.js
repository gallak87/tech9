import { MathUtils, Vector3 } from 'three';

const ease = (t) => MathUtils.smootherstep(t, 0, 1);
const cornicheSlope = Math.tan(MathUtils.degToRad(5));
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
  function turn(a, b, c, d, e, f, height, bank, climb = ease) {
    const span =
      Math.hypot(x - a, z - b) +
      Math.hypot(a - c, b - d) +
      Math.hypot(c - e, d - f);
    run(span, (t) => [
      cubic(x, a, c, e, t),
      cubic(z, b, d, f, t),
      y + (height - y) * climb(t),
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
  function corniche() {
    // Ease into a five-degree fall and keep the final 100 m at a steady
    // pitch. The curve inside the gap is only a guide for route sampling.
    const slope = cornicheSlope;
    run(100, (t) => [x, z - 100 * t, y - 50 * slope * t * t, 0]);
    run(100, (t) => [x, z - 100 * t, y - 100 * slope * t, 0]);
    mark('corniche');
    const takeoff = length,
      gap = 320,
      drop = 210;
    run(gap, (t) => [
      x,
      z - gap * t,
      cubic(y, y - (slope * gap) / 3, y - drop, y - drop, t),
      0,
    ]);
    mark('coast');
    const landingStart = length;
    run(650, (t) => [x, z - 650 * t, y, 0]);
    jumps.push({
      id: 'corniche',
      takeoff,
      landingStart,
      landingEnd: length,
      gap,
      drop,
    });
  }

  mark('riviera');
  add(x, z, y, 0);
  turn(0, 145, 83, 215, 83, 330, 180, switchBank(-24));
  mark('lemon');
  turn(83, 478, -140, 486, -140, 660, 52, switchBank(41), (t) =>
    ease((t - 0.14) / 0.72),
  );
  channel('porto', 'regatta', 950, 162, 12, 390);
  mark('piazza');
  // Swing wide on entry, then tighten up towards the quay.
  turn(-140, 1670, 24, 1710, 24, 1845, 104, switchBank(-43));
  turn(24, 1962, -56, 2010, -225, 2010, 145, 57);
  mark('orchid');
  turn(-388, 2010, -490, 2115, -490, 2270, 112, -52);
  turn(-490, 2490, -290, 2510, -290, 2790, 100, switchBank(-50));
  channel('regina', 'palace', 3080, 240, 65, 500);

  mark('capo');
  turn(-290, 4055, -74, 4100, 110, 4100, 170, (t) => -105 * ease(t));
  turn(353, 4100, 474, 3954, 474, 3770, 320, (t) => -105 * (1 - ease(t)));
  mark('pines');
  // Unwind the wall before tipping over. Reverse the steering across the
  // steepest part of the descent and leave room for the pull-out.
  const diveBank = switchBank(-27);
  run(500, (t) => [
    x - 159 * MathUtils.smoothstep(t, 0, 1),
    z - 370 * t,
    y - 250 * ease((t - 0.12) / 0.76),
    diveBank(t),
  ]);
  mark('spire');
  // Two half rolls bracket the climbing, curved inverted section.
  run(930, (t) => [
    x + 98 * ease(t) + 75 * Math.sin(Math.PI * t) ** 2,
    z - 895 * t,
    y + 154 * ease(t),
    -180 * (ease(t / 0.32) + ease((t - 0.68) / 0.32)),
  ]);
  mark('limone');
  turn(413, 2310, 715, 2320, 715, 2100, 238, switchBank(-54));
  turn(715, 1950, 622, 1860, 416, 1860, 154, 47);
  mark('vineyard');
  turn(274, 1860, 225, 1760, 225, 1690, 112, (t) => -61 * ease(t));
  turn(225, 1580, 295, 1535, 412, 1535, 177, (t) => -61 * (1 - ease(t)));
  mark('campanile');
  turn(575, 1535, 700, 1490, 700, 1350, 265 + 150 * cornicheSlope, 51);
  corniche();

  mark('kink');
  turn(700, 44, 810, 26, 810, -112, 83, switchBank(-32));
  turn(810, -301, 680, -459, 490, -459, 136, (t) => 63 * ease(t));
  turn(322, -459, 288, -387, 218, -282, 146, (t) => 63 * (1 - ease(t)));
  mark('azur');
  turn(148, -177, 0, -258, 0, -103, 84, switchBank(44));
  run(103, (t) => [x, z + 103 * t, y, 0]);
  for (const p of points)
    if (p.distance > landmarks.limone) p.roll -= 2 * Math.PI;
  return { points, length, jumps, landmarks };
}
