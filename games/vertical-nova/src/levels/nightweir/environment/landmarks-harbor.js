import * as T from 'three';
import { createQuayDerrick } from '@worldkit/environment/industrial';
import { POWER } from '../stations.js';
import { FERRY_STATION, ferryOffset } from './landmarks-motion.js';

const iron = 0x21353d,
  pressure = 0x12636b,
  oxide = 0xd25029;
const concrete = 0x6f7e7f,
  alloy = 0xbac2b0,
  stone = 0xa6aca5;
const enamel = 0xe6e0c9,
  glass = 0x152631;
const lamp = (at, intensity = 3.5, color = 0xffbf6b) => ({
  color,
  at,
  intensity,
});

function derrick({ add, box }, sign, size, at) {
  const paint = {
    iron,
    pressure,
    oxide,
    concrete,
    alloy,
    stone,
    signal: lamp(at, 5, 0xff5225),
    gallery: lamp(at, 1.6),
    workLight: lamp(at, 5),
  };
  // The boom and cab swivel inboard over the cargo apron. The hook is
  // outside the airborne envelope, even on the taller outer cranes.
  for (const { kind, geometry } of createQuayDerrick({ depth: 70 })) {
    geometry.scale(size, size, size);
    if (sign > 0) geometry.rotateY(Math.PI);
    add(paint[kind], geometry);
  }
  for (const [x, y] of [
    [-13, 73],
    [-6, 127],
    [86, 112],
  ]) {
    box(
      iron,
      -sign * x * size,
      y * size,
      -11 * size,
      10 * size,
      5 * size,
      4 * size,
      0.6,
    );
    box(
      lamp(at, 6, 0xffdb9e),
      -sign * x * size,
      (y - 0.6) * size,
      -13.4 * size,
      8.7 * size,
      3.4 * size,
      size,
    );
    box(
      lamp(at + 40, 5),
      -sign * x * size,
      (y - 0.6) * size,
      -8.6 * size,
      8.7 * size,
      3.4 * size,
      size,
    );
  }
}

// Ship in metres, pointed upstream. Transverse sections narrow into
// a raised bow, then broaden under the wraparound glazed wheelhouse.
function ferry({ add, box, beam }) {
  const power = POWER.ferry - 750;
  const stations = [
    [-113, 0.3, 23],
    [-94, 14, 21],
    [-68, 23, 16],
    [-43, 26, 15],
    [61, 26, 15],
    [94, 23, 15],
    [106, 18, 16],
  ];
  function plating(paint, a, b) {
    const vertices = [];
    for (let i = 1; i < stations.length; i++) {
      const prev = stations[i - 1],
        next = stations[i];
      const p = a(...prev),
        q = a(...next),
        r = b(...next),
        s = b(...prev);
      vertices.push(...p, ...q, ...r, ...p, ...r, ...s);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.computeVertexNormals();
    add(paint, g);
  }
  for (const side of [-1, 1]) {
    const keel = (z, w) => [side * w * 0.85, -8, z];
    const stripe = (z, w) => [side * w * 0.94, 3, z];
    const rub = (z, w, y) => [side * w, y - 1.2, z];
    const lip = (z, w, y) => [side * w, y, z];
    if (side > 0) {
      plating(oxide, stripe, keel);
      plating(pressure, rub, stripe);
      plating(enamel, lip, rub);
    } else {
      plating(oxide, keel, stripe);
      plating(pressure, stripe, rub);
      plating(enamel, rub, lip);
    }
    for (let i = 1; i < stations.length; i++) {
      const [z, w, y] = stations[i];
      const [z0, w0, y0] = stations[i - 1];
      beam(enamel, [side * w0, y0 + 1.25, z0], [side * w, y + 1.25, z], 0.34);
      beam(enamel, [side * w, y, z], [side * w, y + 1.25, z], 0.31);
    }
  }
  plating(
    iron,
    (z, w, y) => [-w, y, z],
    (z, w, y) => [w, y, z],
  );
  box(pressure, 0, 7.5, 105.5, 35, 16, 1);
  box(enamel, 0, 19, 10, 46, 9, 146, 1.2);
  for (let deck = 0; deck < 4; deck++) {
    const width = 46 - 2 * deck,
      length = 157 - deck * 14,
      y = 19.2 + deck * 5.1;
    box(iron, 0, y, 6, width, 3.6, length, 1);
    box(enamel, 0, y + 2.3, 6, width + 2, 1.3, length + 2, 0.5);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++)
        box(
          lamp(power + 18 * i, 1.35, 0xffc782),
          ((i - 3.5) * width) / 8,
          y,
          6 + (side * length) / 2,
          width / 8 - 1.15,
          2.31,
          0.5,
        );
      const count = Math.floor(length / 6);
      for (let i = 0; i < count; i++) {
        box(
          lamp(power + i * 7, 1.1 + ((i + deck) % 3) * 0.61),
          (side * width) / 2,
          y,
          6 + (i - (count - 1) / 2) * 5.85,
          0.55,
          2.3,
          4.4,
        );
      }
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-37, -14, 9, 32]) {
      box(oxide, side * 23, 26, z, 4.3, 4.1, 16, 1.8);
      for (const d of [-1, 1])
        box(enamel, side * 23, 29, z + d * 6, 4, 1.1, 1.1);
    }
    beam(enamel, [side * 17, 36, -24], [side * 11, 54, -24], 1.6);
    beam(enamel, [side * 8, 35, 33], [side * 8, 53, 39], 7.5, 12);
    box(oxide, side * 8, 52, 39, 8, 5, 14, 0.7);
    box(iron, side * 8, 55, 39, 8, 2, 14, 0.7);
    box(tealRoof, side * 8, 37, 33, 10, 2.2, 16, 0.42);
    box(iron, side * 8, 48, 37, 8, 1.5, 14, 0.37);
    const dish = new T.SphereGeometry(2.65, 12, 8);
    add(enamel, dish.translate(side * 12.4, 43, -43));
    for (let i = 0; i < 9; i++) {
      const z = i * 12 - 49;
      box(iron, side * 19.7, 37.3, z, 0.23, 2, 0.23);
    }
    box(enamel, side * 19.7, 38.3, -1, 0.28, 0.29, 96);
    box(
      lamp(power, 4, side > 0 ? 0xe54d33 : 0x84ebcc),
      side * 24.5,
      41.8,
      -48,
      0.9,
      1.2,
      1.6,
    );
  }
  box(pressure, 0, 38, -46, 48, 5.5, 26, 1);
  box(glass, 0, 39, -57, 48.2, 4.2, 5, 0.8);
  box(enamel, 0, 41, -47, 50, 1.1, 27, 0.38);
  for (let i = -4; i <= 4; i++)
    box(lamp(power, 1.65), 5 * i, 39, -59.6, 4.3, 2.9, 0.65);
  box(enamel, 0, 54, -24, 23, 1.2, 1.4);
  box(enamel, 0, 53.5, -24, 1.55, 36, 1.55);
  box(iron, 0, 39, -24, 4.5, 6, 4.5, 0.4);
  box(tealRoof, 0, 63, -24, 2.6, 3, 2.6);
  box(enamel, 0, 65, -24, 10, 0.62, 1.3);
  box(lamp(power, 5, 0xff4424), 0, 72, -24, 1.8, 2, 1.8);
  box(enamel, 0, 60, -24, 12, 1, 1.1);
  box(lamp(power, 4), 0, 24, -106, 1.9, 2.5, 1.9);
}

function cargo({ box, collision }, sign, at) {
  // Containers are stacked clear of the loading lanes. The long
  // reinforced apron continues beneath the fenders to the waterline.
  const colors = [0x315a67, 0x9d472f, 0xba6239, 0x347b7d, 0xa59967, 0x475b62];
  box(concrete, 0, -32, 0, 210, 64, 550, 1.6);
  box(iron, 0, -1, 0, 212, 2.5, 552, 0.4);
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < 12; i++) {
      const x = sign * (row * 22 - 65),
        z = i * 44 - 248;
      const count = 1 + ((5 * i + 7 * row + row * i) % 5);
      if (collision) {
        box(iron, x, count * 4.5, z, 18, count * 9, 38);
        continue;
      }
      for (let h = 0; h < count; h++) {
        const color = colors[(i + h * 3 + row * 7) % colors.length];
        box(color, x, 4.6 + 9 * h, z, 18, 8.9, 38);
        box(iron, x, 8.94 + 9 * h, z, 18.25, 0.46, 38.25);
        for (const side of [-1, 1])
          box(iron, x + 4 * side, 4.6 + 9 * h, z - 19, 0.45, 8.3, 0.55);
      }
    }
  }
  for (let i = 0; i < 22; i++) {
    const edge = -sign * 106;
    const z = i * 25 - 262;
    box(iron, edge, -7, z, 5, 19, 4);
    box(oxide, edge, 1.8, z, 5.3, 2.6, 4.3);
    box(lamp(at + i * 29, 4), edge, 3.6, z, 5.1, 1.1, 4.5);
  }
}

function warehouse({ box, beam, collision }, sign, at) {
  box(concrete, 0, -30, 0, 188, 60, 334, 1);
  box(pressure, sign * 28, 35, 0, 128, 70, 310, 0.8);
  box(iron, -sign * 35, 24, 0, 12, 45, 302);
  box(stone, 0, 57, 0, 130, 22, 310);
  box(iron, sign * 10, 70, 0, 170, 5, 320, 0.7);
  box(tealRoof, sign * 14, 76, 0, 72, 12, 310, 1);
  const glassX = -66 * sign;
  for (let j = 0; j < 6; j++) {
    const z = j * 50 - 125;
    box(tealRoof, -sign * 52, 25, z - 23, 26, 50, 7);
    box(pressure, glassX, 30, z - 23, 6, 60, 7);
    box(lamp(at + 60 * j, 1.9), glassX, 58, z, 1.1, 11, 36);
    box(lamp(at + 60 * j, 4), glassX, 45, z, 4, 1.6, 32);
    if (collision) continue;
    beam(pressure, [glassX, 37, z - 23], [glassX - sign * 12, 49, z - 23], 1.5);
    for (let k = 0; k < 3; k++)
      box(lamp(at + 60 * j, 2), -sign * 52, 37, z - 10 + k * 10, 14, 1.3, 1.4);
  }
  box(iron, glassX, 49, 0, 28, 3, 319);
  for (const end of [-1, 1])
    for (let i = 0; i < 7; i++)
      box(lamp(at + 100, 2.3), i * 17 - 46, 57, end * 155, 14, 10, 1.8);
}
const tealRoof = 0x3b565f;

function rollerDoors({ box }, sign) {
  for (let j = 0; j < 6; j++) {
    const z = j * 50 - 125;
    box(stone, -sign * 60, 23, z, 1.5, 44, 38);
    for (let k = 0; k < 9; k++)
      box(iron, -sign * 61, 4 + k * 4.75, z, 0.6, 0.45, 38);
  }
}

// The light sits off the outside of the port turn. Keep a clear stretch
// of open sea between the head of the mole and the ferry berth.
function channelLight({ add, box, beam, collision }) {
  const at = POWER.harbor + 560;
  const cast = (paint, profile) => {
    const path = profile.map(([r, y]) => new T.Vector2(r, y));
    add(paint, new T.LatheGeometry(path, collision ? 16 : 32));
  };
  // Scoured waterline, flared masonry drum, broad red daymark. The
  // overhanging keeper’s walk sits on a ring of steel corbels.
  cast(iron, [
    [39, -140],
    [39, -2],
    [35, 5],
    [34, 6],
  ]);
  cast(concrete, [
    [34, 6],
    [34, 10],
    [36, 11],
    [36, 13],
    [24, 13],
    [22, 22],
    [21, 23],
  ]);
  cast(enamel, [
    [21, 23],
    [19, 27],
    [16.2, 38],
    [14.5, 49],
  ]);
  cast(oxide, [
    [14.5, 49],
    [12.4, 67],
  ]);
  cast(enamel, [
    [12.4, 67],
    [11.4, 82],
    [11.8, 85],
    [14, 88],
  ]);
  cast(iron, [
    [13, 85],
    [14, 88],
    [18, 90],
    [18, 92],
    [11, 92],
    [11, 96],
  ]);
  cast(lamp(at, 4.3, 0xffd592), [
    [10.4, 95.8],
    [10.4, 107],
  ]);
  cast(pressure, [
    [10, 106],
    [13, 107],
    [13, 108],
    [9, 110],
    [4, 114],
    [1, 115],
  ]);
  if (!collision) {
    box(iron, 0, 117, 0, 1.7, 10, 1.7);
    box(oxide, 0, 122, 0, 2.4, 2.4, 2.4);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const radial = (r, h) => [r * Math.sin(a), h, r * Math.cos(a)];
      beam(iron, radial(11, 81), radial(17, 90), 1.3);
      box(iron, ...radial(10.5, 101), 0.82, 11, 0.82);
      box(alloy, ...radial(17.4, 94), 0.43, 4, 0.43);
      box(tealRoof, ...radial(34.5, 5), 3, 13, 3, 0.35);
    }
    for (const y of [94, 96]) {
      add(
        alloy,
        new T.TorusGeometry(17.4, 0.27, 5, 32)
          .rotateX(Math.PI / 2)
          .translate(0, y, 0),
      );
    }
    for (const [y, r] of [
      [32, 18.2],
      [43, 15.5],
      [59, 13.4],
      [75, 11.9],
    ]) {
      box(iron, 0, y, -r, 3.6, 6, 1.4, 0.4);
      box(lamp(at - 160 + y, 1.5), 0, y, -r - 0.75, 2.3, 4, 0.28);
    }
  }
  // A low string of caissons follows the channel to the eastern quay.
  // Cast lamp hoods hide the light sources from seaward approaches.
  for (let i = 0; i < 16; i++) {
    const x = 46 + i * 35.75;
    const z = -x * 0.232;
    const segment = (paint, y, w, h, d, shift = 0) => {
      const g = new T.BoxGeometry(w, h, d).rotateY(0.228);
      add(paint, g.translate(x + shift * 0.226, y, z + shift * 0.974));
    };
    segment(i % 3 === 0 ? tealRoof : concrete, -64, 36.8, 144, 25);
    segment(stone, 9, 36.45, 2, 27);
    if (collision) continue;
    segment(iron, 11, 36.8, 2.4, 3, 10);
    segment(iron, 3, 2, 14, 2, -13);
    if (i % 2 === 0) {
      const light = at - 460 + i * 28;
      segment(pressure, 15, 1.8, 11, 1.8, 4);
      segment(iron, 21, 7, 1.25, 5, 3);
      segment(lamp(light, 3.8), 19.8, 5, 1.4, 4, 2.7);
      segment(lamp(light, 0.45, 0xec924a), 10.1, 14, 0.15, 11);
      segment(lamp(light, 1.6), 6, 5, 1.35, 1, -12.65);
    }
  }
}

// Measure the transfer lanes from the centre of the long container stack.
// The two yards have different clearances under the four crane booms.
function freightYard({ box, collision }, sign, origin) {
  const at = (z) => POWER.harbor + 410 + z * 0.57;
  function place(paint, x, y, z, w, h, d) {
    box(paint, x * sign, y, origin + z, w, h, d);
  }
  // Raised corner castings cast a dark rim around each painted roof.
  function loads(x, z, rows, seed) {
    const colors = [
      oxide,
      pressure,
      0xe2a63f,
      0x41788b,
      0x923932,
      enamel,
      0x2d5066,
    ];
    const width = rows.length * 25;
    if (!collision) {
      place(iron, x, 0.15, z, width + 7, 0.3, 64);
      for (const end of [-29, 29])
        place(0xe3a951, x, 0.36, z + end, width + 7, 0.2, 2);
    }
    rows.forEach((count, i) => {
      const u = x + (i + 0.5) * 25 - width / 2;
      if (collision) {
        place(iron, u, 6 * count, z, 22, 12 * count, 50);
        return;
      }
      for (let k = 0; k < count; k++) {
        place(
          colors[(seed + i * 3 + 5 * k) % colors.length],
          u,
          6 + 12 * k,
          z,
          22,
          12,
          50,
        );
        place(iron, u, 11.5 + 12 * k, z, 22.6, 1.1, 50.6);
      }
      place(
        colors[(seed + i * 3 + 5 * (count - 1)) % colors.length],
        u,
        12 * count,
        z,
        19,
        0.6,
        46,
      );
    });
  }
  // Yard tractors queue nose-first in the dark service lane.
  function tractor(x, z, paint) {
    if (collision) {
      place(iron, x, 8, z, 16, 16, 66);
      return;
    }
    place(iron, x, 5, z, 15, 3, 66);
    for (const axle of [-25, -10, 23]) place(glass, x, 3, axle + z, 17, 6, 6);
    place(oxide, x, 8, z - 25, 16, 6, 17);
    place(glass, x, 13, z - 25, 15, 6, 15);
    place(enamel, x, 16, z - 25, 16, 1.7, 16);
    for (const side of [-5, 5])
      place(lamp(at(z), 4), x + side, 8, z - 33.6, 4, 2, 1);
    place(paint, x, 12, z + 9, 16, 11, 45);
    place(alloy, x, 17.6, z + 9, 16, 1, 45);
  }
  function lane(x, z, length) {
    if (collision) return;
    place(0x34424a, x, 0.18, z, 35, 0.36, length);
    for (const side of [-16, 16])
      place(0xdca64b, x + side, 0.45, z, 2, 0.2, length);
    for (let d = 38; d < length; d += 90) {
      const stop = z + d - length / 2;
      place(iron, x - 21, 11, stop, 2, 22, 2);
      place(iron, x - 17, 22, stop, 11, 2, 5);
      place(lamp(at(stop), 4.5), x - 15, 20.8, stop, 7, 1.4, 4);
      place(lamp(at(stop), 0.42, 0xffae52), x - 9, 0.65, stop, 15, 0.2, 20);
    }
  }
  if (sign < 0) {
    lane(-67, 515, 460);
    tractor(-67, 418, oxide);
    tractor(-67, 654, pressure);
    loads(42, 328, [2, 4, 3, 2, 2, 1], 3);
    loads(55, 403, [1, 2, 3, 3, 4], 1);
    loads(66, 523, [2, 1, 3, 2], 5);
    loads(55, 638, [3, 3, 2, 1, 2], 4);
    loads(41, 707, [1, 2, 3, 2, 2, 3], 2);
    // A straddle carrier lifts a single box clear of the storage blocks.
    const x = -15,
      z = 521;
    place(oxide, x, 52, z, 46, 7, 67);
    place(pressure, x, 21, z, 21, 12, 50);
    for (const side of [-19, 19]) {
      place(iron, x + side, 6, z, 9, 12, 64);
      for (const d of [-23, 23]) {
        place(oxide, x + side, 30, z + d, 7, 42, 8);
        if (!collision) {
          place(glass, x + side, 5, z + d, 11, 10, 14);
          place(lamp(at(z), 4), x + side, 13, z + d, 8, 2, 9);
          place(iron, x + side * 0.45, 38, z + d, 1.4, 23, 1.4);
        }
      }
    }
    place(glass, x - 13, 60, z - 22, 16, 10, 17);
    place(enamel, x - 13, 66, z - 22, 18, 3, 20);
    if (!collision) place(lamp(at(z), 3), x - 13, 57, z - 31, 14, 2.5, 2);
  } else {
    lane(-68, -379, 181);
    tractor(-68, -412, enamel);
    loads(31, -433, [1, 2, 3, 2, 3], 4);
    loads(49, -340, [2, 1, 2, 2, 1], 0);
    lane(43, 414, 254);
    tractor(43, 451, oxide);
    loads(95, 344, [2, 3], 2);
    loads(95, 424, [3, 2], 4);
    loads(-37, 494, [1, 2, 2, 3], 0);
    lane(4, 1014, 212);
    tractor(4, 999, pressure);
    loads(77, 958, [2, 1, 3], 2);
    loads(77, 1053, [1, 3, 2], 1);
    loads(-66, 1053, [2, 3, 1], 4);
  }
}

// Landside cargo apron and waterside loading railway share a deck.
// Piled sections bridge the short spans between solid crane foundations.
function apron({ box, collision }, sign, span) {
  const sea = -sign;
  const edge = 130 * sea;
  box(concrete, 0, -4, 0, 258, 8, span, 1.1);
  box(iron, edge, -3, 0, 3, 6, span);
  if (!collision) box(iron, sea * 109, 0.1, 0, 26, 0.2, span);
  for (const rail of [100, 118]) box(alloy, sea * rail, 0.7, 0, 1.7, 1.4, span);
  const pitch = span / 32;
  for (let i = 0; i < 32; i++) {
    const z = (i - 15.5) * pitch;
    // Paired fenders stand proud of the coping and catch the waterline.
    box(iron, edge, -64, z, 7, 140, 7, 0.65);
    box(oxide, edge, 2, z, 7.5, 4.8, 7.5, 0.45);
    if (i % 2 === 0) {
      box(concrete, 0, -66, z, 33, 127, 14);
      box(concrete, 0, -11, z, 249, 10, 13);
    }
    if (collision) continue;
    const at = POWER.harbor + 350 + i * 23;
    box(alloy, edge, 5.2, z, 6.2, 1.4, 6.2, 0.3);
    box(lamp(at, 2.3), edge + sea * 3.9, 2, z, 1.1, 2, 5);
    if (i % 4 === 1) {
      const x = sea * 120;
      box(pressure, x, 18, z, 2.3, 36, 2.3);
      box(iron, x, 36, z, 7, 2.1, 19, 0.65);
      for (const dz of [-5, 5]) box(lamp(at, 4.8), x, 34.1, z + dz, 6, 1.9, 7);
      box(lamp(at, 0.5, 0xe49253), x, 0.32, z, 16, 0.18, 28);
    }
  }
}

export const channelLightPosition = new T.Vector3(565, 0, 17703);
export function apronLayout(track, side) {
  const point = (s) =>
    track.sample(s).position.add(new T.Vector3(side * 327, 0, 0));
  return { start: point(side > 0 ? 17810 : 18010), end: point(19630) };
}
export function buildHarbor(track, batch) {
  batch(
    'Port / east mole and channel light',
    channelLightPosition,
    channelLight,
  );
  const home = track.sample(FERRY_STATION).position;
  // The harbor is level even as the road drops another two hundred metres.
  function quay(s, dx) {
    const p = track.sample(s).position;
    return new T.Vector3(p.x + dx, 15, p.z);
  }
  for (const [s, dx, size] of [
    [17920, 353, 2.32],
    [18120, -334, 2.16],
    [18880, 303, 1.32],
    [19410, 247, 1.08],
  ]) {
    const sign = Math.sign(dx);
    const at = POWER.harbor + (s - 17920) * 0.71;
    batch('Port / lattice derrick ' + s, quay(s, dx), (b) =>
      derrick(b, sign, size, at),
    );
  }
  for (const sign of [-1, 1]) {
    const dx = sign * 350;
    const { start, end } = apronLayout(track, sign);
    const center = start.clone().lerp(end, 0.5);
    center.y = 13;
    batch('Port / pile-supported apron ' + sign, center, (b) => {
      apron(b, sign, end.z - start.z);
      freightYard(b, sign, quay(18495, dx).z - center.z);
    });
    const at = POWER.harbor + (sign > 0 ? 210 : 310);
    batch('Port / cargo stack ' + sign, quay(18495, dx), (b) =>
      cargo(b, sign, at),
    );
    const dock = quay(sign > 0 ? 19220 : 19420, dx);
    batch('Port / freight hall ' + sign, dock, (b) =>
      warehouse(b, sign, at + 340),
    );
    const rise = new T.Vector3();
    batch(
      'Port / loading doors ' + sign,
      dock,
      (b) => rollerDoors(b, sign),
      (s, reduced) =>
        rise.set(
          0,
          reduced ? 34 : 34 * T.MathUtils.smoothstep(s, at + 410, at + 1700),
          0,
        ),
    );
  }
  const berth = new T.Vector3(home.x - 277, 11, home.z);
  batch('Port / ferry pier', berth, ({ box, beam }) => {
    box(concrete, 0, -32, 0, 56, 64, 335, 1.2);
    box(iron, 0, 0, 0, 58, 3, 337);
    for (let i = -7; i <= 7; i++) {
      const z = i * 22;
      box(iron, 29, -5, z, 3, 19, 4.5);
      box(oxide, 29, 4, z, 3.2, 2.6, 4.6);
      box(lamp(POWER.ferry - 180 + i * 24), 29, 5.55, z, 3.3, 1.35, 4.7);
      box(pressure, -11, 15, z, 1.75, 31, 1.75);
      beam(pressure, [-11, 22, z], [8, 31, z], 1.5);
      box(lamp(POWER.ferry - 320 + i * 19), 10, 30, z, 4, 0.9, 11);
    }
    box(tealRoof, 0, 32, 0, 38, 3.5, 320, 0.5);
    box(oxide, 19.2, 31, 0, 1.65, 3.5, 320);
  });
  const trip = new T.Vector3();
  batch(
    'Port / cross-channel ferry',
    new T.Vector3(home.x, 0, home.z),
    ferry,
    (s, reduced) => trip.set(ferryOffset(s, reduced), 0, 0),
    1.48,
  );
}
