import * as T from 'three';
import { intakeBays } from './intake.js';
import { fabricate, repeat, tau, v } from './works-fabrication.js';
import { createBucket } from './excavator-bucket.js';
import { ROCKFALLS } from '../rockfall.js';

const centre = v(-192, 954, 244);
const drive = (-49 * tau) / 96;
export const seat = centre
  .clone()
  .add(v(105, 425 * Math.sin(drive), -425 * Math.cos(drive)));
export const toothPhase = drive + Math.PI + tau / 48;

// Pitch diameters 680 and 170. The 24 tooth casting turns four times for
// every revolution. The half-tooth initial phase is set at the line of centres.
export function teeth(plate, kind, pitch, count, depth, z) {
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count;
    plate(
      kind,
      [
        [-6, -6],
        [2, -5],
        [5, -4],
        [5, 4],
        [2, 5],
        [-6, 6],
      ],
      depth,
      [pitch * Math.cos(a), pitch * Math.sin(a), z],
      a,
    );
  }
}

function rotor(materials) {
  const drum = fabricate(materials, 'Crown wheel', ({ pin, ring, plate }) => {
    pin('dark', 112, 170, [0, 0, 0], 'z', 56);
    pin('steel', 74, 195, [0, 0, 0], 'z', 44);
    pin('amber', 55, 199, [0, 0, 0], 'z', 40);
    pin('dark', 33, 208, [0, 0, 0], 'z', 32);
    for (const sign of [-1, 1]) {
      ring('shell', 80, 117, 16, sign * 84);
      ring('dark', 293, 321, 17, sign * 53, 96);
      ring('cast', 475, 506, 26, sign * 57, 108);
      ring('amber', 485, 495, 9, sign * 70, 108);
      ring('steel', 502, 511, 28, sign * 55, 108);
    }
    ring('dark', 303, 327, 56, 78, 96);
    ring('amber', 311, 321, 6, 108, 96);
    ring('steel', 323, 335, 32, 105, 96);
    teeth(plate, 'steel', 340, 96, 30, 105);
  });
  const spoke = fabricate(
    materials,
    'Open web wheel spokes',
    ({ box, pin, beam, plate }) => {
      for (const sign of [-1, 1]) {
        const z = sign * 49;
        plate(
          'dark',
          [
            [74, -43],
            [163, -27],
            [465, -15],
            [477, -27],
            [491, -27],
            [491, 27],
            [477, 27],
            [465, 15],
            [163, 27],
            [74, 43],
          ],
          24,
          [0, 0, z],
        );
        plate(
          'shell',
          [
            [108, -29],
            [163, -18],
            [290, -10],
            [309, -24],
            [309, 24],
            [290, 10],
            [163, 18],
            [108, 29],
          ],
          11,
          [0, 0, z + 15 * sign],
        );
        plate(
          'shell',
          [
            [314, -24],
            [337, -12],
            [461, -9],
            [485, -23],
            [485, 23],
            [461, 9],
            [337, 12],
            [314, 24],
          ],
          11,
          [0, 0, z + 15 * sign],
        );
        for (const side of [-1, 1]) {
          beam('steel', [105, side * 19, z], [290, side * 95, z], 10, 18);
          beam('steel', [294, side * 92, z], [481, side * 9, z], 11, 14);
          pin('steel', 4, 16, [94, side * 12, sign * 90], 'z', 8);
          beam('cast', [320, side * 15, z], [463, side * 145, z], 9);
        }
      }
      for (let i = 0; i < 4; i++) {
        const z = i % 2 ? 48 : -48;
        beam('cast', [108 + i * 94, 0, z], [202 + i * 94, 0, -z], 13);
        box('steel', [12, 27, 92], [202 + i * 94, 0, 0]);
      }
    },
  );
  repeat(
    drum,
    spoke,
    Array.from({ length: 10 }, (_, i) =>
      new T.Matrix4().makeRotationZ((i * tau) / 10),
    ),
  );
  return drum;
}

// A single pierced yoke carries the axle behind the turning plane. The
// bottom of the cutter bites into the quarried bench in front of its feet.
function yoke(materials, quarry) {
  return fabricate(
    materials,
    'Excavator bearing yoke',
    ({ box, beam, pin, plate }) => {
      // Back the drive with a hanger from the crane runway. A stationary
      // shoulder leaves the spindle free for the hot ring to slide home.
      const px = 425 * Math.cos(drive),
        py = 425 * Math.sin(drive);
      const top = 1370 - centre.y;
      box('cast', [56, top - py, 12], [px, (top + py) / 2, 83], 2);
      for (const side of [-1, 1])
        beam('steel', [px, py + 90, 83], [px + side * 83, top, 83], 8);
      pin('dark', 47, 13, [px, py, 83], 'z', 32);
      pin('steel', 39, 45, [px, py, 104], 'z', 32);
      pin('dark', 28, 12, [px, py, 127], 'z', 24);
      pin('amber', 17, 6, [px, py, 135], 'z', 12);
      pin('steel', 86, 270, [0, 0, -147], 'z', 40);
      pin('dark', 148, 96, [0, 0, -171], 'z', 44);
      pin('shell', 138, 50, [0, 0, -220], 'z', 44);
      pin('cast', 105, 26, [0, 0, -252], 'z', 44);
      const floor =
        Math.min(
          ...[-1, 1].map((side) =>
            quarry.heightAt(centre.x - 182, centre.z + side * 332),
          ),
        ) -
        centre.y -
        88;
      for (const side of [-1, 1]) {
        const x = side * 332;
        const outline = [
          [0, 24],
          [118, 38],
          [371, floor + 85],
          [402, floor + 60],
          [402, floor + 21],
          [230, floor + 21],
          [230, floor + 65],
          [32, -241],
          [0, -213],
        ];
        plate(
          'cast',
          outline.map(([x, y]) => [x * side, y]),
          116,
          [0, 0, -183],
        );
        beam('shell', [side * 78, -101, -244], [x, floor + 68, -244], 77, 18);
        beam(
          'steel',
          [side * 42, -146, -128],
          [x * 0.83, floor + 64, -128],
          22,
          31,
        );
        box('dark', [217, 108, 168], [x, floor, -187], 6);
        box('steel', [184, 27, 148], [x, floor + 70, -187], 3);
        for (const z of [-244, -120])
          beam('steel', [x, floor + 50, z], [-x, -229, z], 16);
      }
      box('cast', [454, 48, 106], [0, -240, -182], 4);
      box('amber', [460, 9, 113], [0, -225, -182], 1);
      // Stationary concave feed box receiving ore behind the rotating rim.
      plate(
        'cast',
        [
          [-260, 155],
          [260, 155],
          [124, 35],
          [-95, 35],
        ],
        133,
        [0, 0, -169],
      );
      box('amber', [540, 15, 138], [0, 154, -169], 2);
    },
  );
}

function rubble(materials) {
  return fabricate(materials, 'Cut limestone loads', ({ add }) => {
    for (let i = 0; i < 29; i++) {
      const x = ((i % 5) - 2) * 24,
        z = (Math.floor(i / 5) - 2) * 16;
      const h = 25 - Math.abs(x) * 0.21 - Math.abs(z) * 0.29;
      const g = new T.IcosahedronGeometry(1, 0)
        .rotateY(i * 1.42)
        .rotateX(i * 3.23)
        .scale(26, h + 13, 24);
      const shade = 0.78 + 0.38 * Math.sin(2.68 * i);
      const colors = Array.from(
        g.attributes.position.array,
        (_, j) =>
          shade *
          (0.91 +
            0.29 *
              Math.sin(g.attributes.position.getY(Math.floor(j / 3)) * 0.46)),
      );
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      add('rock', g, [x, -3 + h, z]);
    }
  });
}

// Outfeed is anchored to the exact open end of each tipping hopper. Walk
// the trusses across the quarry at roof height, clear of the road.
function discharge(materials, track) {
  const decks = ROCKFALLS.map(({ distance, feed: [x, y] }) => {
    const f = track.sample(distance);
    return f.position.addScaledVector(f.right, x).addScaledVector(f.up, y);
  });
  return fabricate(materials, 'Upper ore conveyor', ({ box, beam, pin }) => {
    function gallery(a, b) {
      const dir = b.clone().sub(a),
        n = Math.ceil(dir.length() / 57);
      const side = v(dir.z, 0, -dir.x).normalize();
      const at = (t, x, y) =>
        a
          .clone()
          .lerp(b, t)
          .addScaledVector(side, x)
          .add(v(0, y, 0))
          .toArray();
      for (const s of [-1, 1]) {
        for (const y of [0, 23])
          beam('steel', at(0, s * 11, y), at(1, s * 11, y), 4);
        for (let i = 0; i < n; i++) {
          beam('cast', at(i / n, s * 11, 0), at(i / n, s * 11, 23), 3);
          beam(
            'shell',
            at(i / n, s * 11, i % 2 ? 23 : 0),
            at((i + 1) / n, s * 11, i % 2 ? 0 : 23),
            3.8,
          );
        }
        beam('dark', at(0, s * 5, 9), at(1, s * 5, 9), 12);
      }
    }
    const tower = v(-6, 943, 492);
    gallery(v(centre.x, centre.y, centre.z), tower);
    const upper = [v(692, 599, 1890), v(323, 790, 1410), v(-6, 829, 549)];
    for (let i = 0; i < 3; i++) {
      const top = upper[i];
      gallery(upper[i + 1] ?? tower, top);
      gallery(top, decks[i]);
      box('cast', [55, 51, 54], top.toArray(), 3);
      box(
        'shell',
        [55, 21, 55],
        top
          .clone()
          .add(v(0, 8, 0))
          .toArray(),
        2,
      );
      pin('amber', 13, 61, top.toArray());
    }
  });
}

export function createExcavator(track, kit, materials, quarry) {
  const group = new T.Group(),
    wheel = new T.Group();
  group.name = 'Colossus / Excavation works';
  wheel.name = 'Colossus / Excavator axis';
  wheel.position.copy(centre);
  wheel.rotation.y = Math.PI / 2;
  const intake = intakeBays(materials, track);
  group.add(wheel, discharge(materials, track), intake.group);
  const drum = rotor(materials);
  wheel.add(drum, yoke(materials, quarry));
  const mount = new T.Matrix4()
    .makeBasis(v(0, 0, -1), v(-1, 0, 0), v(0, 1, 0))
    .setPosition(550, 0, 0);
  const sockets = Array.from({ length: 20 }, (_, i) =>
    new T.Matrix4().makeRotationZ((i * tau) / 20).multiply(mount),
  );
  repeat(drum, createBucket(kit, true), sockets);
  const loads = rubble(materials);
  repeat(drum, loads, sockets);
  const stones = drum.children.at(-1);
  const placement = new T.Matrix4(),
    shrink = new T.Matrix4();
  // Each scoop fills at the foot of the wheel and tips out at the head.
  // Leave the mouth clean until the wheel has actually passed through rock.
  function update(angle, time = 0) {
    intake.update(time);
    drum.rotation.z = angle;
    stones.visible = angle > 0;
    if (!stones.visible) return;
    stones.count = 0;
    for (let i = 0; i < sockets.length; i++) {
      const phase = T.MathUtils.euclideanModulo(
        (i * tau) / 20 + angle + Math.PI / 2,
        tau,
      );
      const load =
        T.MathUtils.smoothstep(phase, 0, 0.23) *
        (1 - T.MathUtils.smoothstep(phase, 2.73, 3.17)) *
        T.MathUtils.smoothstep(angle - phase, -0.32, 0);
      shrink.makeScale(load, load, load);
      if (load > 0)
        stones.setMatrixAt(
          stones.count++,
          placement.multiplyMatrices(sockets[i], shrink),
        );
    }
    stones.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
