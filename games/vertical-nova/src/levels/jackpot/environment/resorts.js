import * as T from 'three';
import { resortFinish } from './resorts/facade.js';
import { createBlock } from './resorts/geometry.js';
import {
  starHotel,
  crescent,
  drum,
  palace,
  cabaret,
  skyline,
  tiara,
  observatory,
  forecourt,
} from './resorts/hotels.js';

// Primary lots are sighted from the racing line: first the marquee vista,
// then the arc of Fountain Parade, the two jumps and the casino return.
// x, z, bearing of doors, frontage, depth, roof height, light scheme.
const resorts = [
  [starHotel, 135, 610, -167, 313, 109, 190, 0],
  [crescent, -190, 585, 147, 224, 111, 119, 9],
  [drum, -325, 253, 108, 139, 119, 138, 2],
  [palace, 597, 156, -46, 192, 86, 159, 4],
  [crescent, 691, 555, -81, 218, 118, 128, 6],
  [drum, 193, 907, 105, 120, 119, 160, 1],
  [palace, 407, 1199, 174, 159, 96, 178, 2],
  [crescent, 637, 777, -22, 207, 122, 156, 8],
  [drum, 862, 1236, -129, 143, 134, 150, 0],
  // The arrival resorts frame the touchdown, leaving the jump itself open.
  [palace, 1106, 794, -23, 153, 105, 176, 9],
  [crescent, 1225, 1241, -158, 245, 125, 148, 4],
  [drum, 1633, 1100, -97, 159, 133, 193, 2],
  [crescent, 1323, 689, 75, 178, 91, 102, 7],
  [palace, 1765, 790, -139, 141, 94, 182, 0],
  [drum, 1511, 330, 47, 111, 110, 155, 3],
  [crescent, 2016, 464, -111, 241, 103, 191, 9],
  [palace, 1935, -200, -92, 192, 111, 142, 2],
  [drum, 1570, -187, 100, 142, 115, 188, 1],
  [tiara, 1736, -747, -12, 271, 139, 203, 7],
  [palace, 1349, -100, 177, 164, 72, 138, 9],
  // Horseshoe's centre is reserved for the independent showpiece.
  [drum, 1008, -31, 152, 139, 107, 130, 8],
  [crescent, 693, -483, 83, 208, 93, 127, 0],
  [palace, 862, -876, 30, 151, 109, 156, 2],
  [crescent, 1556, -959, -93, 188, 96, 156, 9],
  [drum, 1407, -1458, -17, 157, 149, 222, 3],
  [crescent, 1192, -987, 162, 171, 89, 177, 6],
  [palace, 810, -1483, 24, 194, 102, 198, 0],
  // From the top of the Vault the lower blocks step down towards the palms.
  [observatory, 605, -1023, 162, 151, 134, 175, 4],
  [tiara, 426, -1476, 23, 201, 99, 234, 4],
  [tiara, 172, -1041, 155, 176, 94, 194, 3],
  [crescent, -138, -1407, 54, 220, 119, 132, 9],
  [observatory, -372, -1107, 68, 125, 102, 254, 2],
  [crescent, -578, -601, 85, 204, 102, 163, 1],
  [palace, -395, -231, 173, 171, 105, 170, 4],
  [drum, -116, -580, -15, 131, 106, 118, 0],
  [crescent, 233, -380, -59, 191, 96, 143, 2],
  [palace, -160, -35, 93, 142, 83, 111, 2],
  [crescent, 221, -83, -85, 173, 84, 116, 4],
];

export function lots(track) {
  const parcels = [];
  const corridor = [];
  for (let distance = 0; distance < track.length; distance += 8) {
    const { position, tangent } = track.sample(distance);
    const runway = track.jumps.some(
      (j) => distance > j.takeoff - 155 && distance < j.landingEnd + 105,
    );
    const roll =
      distance > track.landmarks.barrel - 60 &&
      distance < track.landmarks.casino + 60;
    corridor.push({
      x: position.x,
      z: position.z,
      y: position.y,
      direction: Math.atan2(tangent.x, tangent.z),
      clearance: runway ? 103 : roll ? 89 : 0,
    });
  }
  const wheel = track.roulette.center;
  const reserved = [
    [wheel.x, wheel.z, 165],
    [1100, -500, 145],
    [1130, -500, 145],
    ...[20, 100, 180, 260].map((x) => [x, 440, 50]),
  ];
  const separation = (x, z, p) => {
    const dx = x - p.x,
      dz = z - p.z;
    const u = Math.max(Math.abs(dx * p.cs - dz * p.sn) - p.w, 0);
    const v = Math.max(Math.abs(dx * p.sn + dz * p.cs) - p.d, 0);
    return u * u + v * v;
  };
  // Test each plot against the whole course, including second approaches on
  // the far side of a hairpin. A shadowed or distant road stays just as clear.
  function reserve(form, x, z, yaw, w, d, h, seed) {
    const p = {
      form,
      x,
      z,
      yaw,
      w: w * 0.5 + 4,
      d: d * 0.5 + 9,
      h,
      seed,
      sn: Math.sin(yaw),
      cs: Math.cos(yaw),
    };
    const lane = form === cabaret ? 44 : form === skyline ? 123 : 65;
    for (const [a, b, r] of reserved)
      if (separation(a, b, p) < r * r) return false;
    for (const s of corridor) {
      const keep = Math.max(lane, s.clearance);
      if (separation(s.x, s.z, p) < keep * keep) return false;
    }
    // Separating axes for the yawed hotel plans, including the entrance bays.
    for (const q of parcels) {
      const dx = p.x - q.x,
        dz = p.z - q.z;
      const a = Math.abs(p.cs * q.cs + p.sn * q.sn);
      const b = Math.abs(p.sn * q.cs - p.cs * q.sn);
      if (Math.abs(dx * p.cs - dz * p.sn) > p.w + a * q.w + b * q.d) continue;
      if (Math.abs(dx * p.sn + dz * p.cs) > p.d + b * q.w + a * q.d) continue;
      if (Math.abs(dx * q.cs - dz * q.sn) > q.w + a * p.w + b * p.d) continue;
      if (Math.abs(dx * q.sn + dz * q.cs) > q.d + b * p.w + a * p.d) continue;
      return false;
    }
    parcels.push(p);
    return true;
  }

  for (const [form, x, z, bearing, w, d, h, seed] of resorts)
    reserve(form, x, z, T.MathUtils.degToRad(bearing), w, d, h, seed);

  let state = 27317;
  const random = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  // Side-street cabarets track the curb rhythm. Keep the fountains and the
  // sightline through the roulette turn open all the way to the main facade.
  for (const side of [-1, 1]) {
    for (let i = 0; i < corridor.length; i += 12 + Math.floor(random() * 8)) {
      const s = corridor[i];
      if (i * 8 < 870 || i * 8 > track.length - 165 || s.clearance > 0)
        continue;
      const dist = side * (97 + random() * 19);
      const x = s.x + dist * Math.cos(s.direction),
        z = s.z - dist * Math.sin(s.direction);
      if (z > 370 && z < 515 && x < 400 && x > -155) continue;
      reserve(
        cabaret,
        x,
        z,
        s.direction - (side * Math.PI) / 2,
        62 + random() * 44,
        39 + random() * 19,
        Math.min(79, s.y * 0.57 + 17 + random() * 24),
        Math.floor(random() * 90),
      );
    }
  }

  // A deterministic perimeter of smaller high-rises. Density tapers off as
  // the towers reach the foothills to preserve the dark desert horizon.
  for (let row = -17; row <= 16; row++)
    for (let col = -13; col <= 23; col++) {
      const x = col * 150 + (random() - 0.5) * 56,
        z = row * 145 + (random() - 0.5) * 47;
      const extent = Math.hypot((x - 690) / 2770, (z + 110) / 2550);
      if (extent > 0.98 || random() < 0.14 + 0.42 * extent) continue;
      if (x > -280 && x < 460 && z > -230 && z < 765) continue;
      const h = (62 + Math.pow(random(), 1.84) * 176) * (1 - 0.5 * extent);
      reserve(
        skyline,
        x,
        z,
        Math.floor(random() * 4) * Math.PI * 0.5,
        58 + random() * 65,
        43 + random() * 39,
        h,
        Math.floor(random() * 90),
      );
    }
  return parcels;
}

export function createResorts({ track }) {
  const group = new T.Group();
  group.name = 'Jackpot Boulevard / hotel district';
  const material = resortFinish();
  const blocks = new Map();
  for (const p of lots(track)) {
    const zone = Math.floor(p.x / 780) + ':' + Math.floor(p.z / 780);
    if (!blocks.has(zone)) blocks.set(zone, []);
    blocks.get(zone).push(p);
  }
  for (const [zone, buildings] of blocks) {
    const b = createBlock();
    for (const p of buildings) {
      b.lot(p.x, p.z, p.yaw);
      if (p.form !== skyline) forecourt(b, 2 * p.w - 8, 2 * p.d - 18, p.form);
      p.form(b, 2 * p.w - 8, 2 * p.d - 18, p.h, p.seed);
    }
    group.add(b.mesh(material, 'Jackpot / boulevard resort block ' + zone));
  }
  return { group };
}
