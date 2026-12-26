import * as T from 'three';
import {
  district,
  lodgeMaterial,
  GLASS,
  PANEL,
  LIGHT,
} from './resort-batch.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';

const steel = 0x324454,
  pale = 0xa5b6c3,
  red = 0xe91d22,
  snow = 0xe3ebf5;
const yAxis = new T.Vector3(0, 1, 0);

// Both crossings run diagonally below the flight path. Measure from the
// actual lip, independent of the unsupported centreline through the gap.
function crossing(track, id) {
  const jump = track.jumps.find((j) => j.id === id);
  const f = track.sample(jump.takeoff);
  const axis = f.tangent.clone().setY(0).normalize();
  const origin = f.position
    .clone()
    .addScaledVector(axis, jump.hero ? 380 : 250);
  origin.y -= jump.hero ? 125 : 54;
  const yaw = Math.atan2(axis.x, axis.z) - Math.atan(0.23);
  const rotation = new T.Quaternion().setFromAxisAngle(yAxis, yaw);
  const point = (x, y, z = 0) =>
    new T.Vector3(x, y, z).applyQuaternion(rotation).add(origin);
  return { origin, yaw, rotation, point };
}
const height = (x) => -66 + 0.00079 * x * x;
const tram = 36;
export function visitCrossings(track, ground, box) {
  const line = crossing(track, 'lauber');
  box(
    'broadcast-car',
    line.point(tram, height(tram) - 12),
    line.rotation,
    19,
    8,
    8,
  );
  box(
    'broadcast-hanger',
    line.point(tram, height(tram) - 4),
    line.rotation,
    2,
    9,
    2,
  );
  const bridge = crossing(track, 'viaduct');
  box('railway', bridge.point(0, -76), bridge.rotation, 740, 8, 15);
  for (let k = -4; k <= 4; k++) {
    const top = bridge.point(k * 80, -76);
    const h = Math.max(0, top.y - ground(top.x, top.z)) + 20;
    box(
      'rail-pier-' + k,
      top.addScaledVector(yAxis, -h / 2),
      bridge.rotation,
      9,
      h,
      14,
    );
  }
}

// A stopped camera cabin overlooks the jump. The return service operates
// outside the competition corridor on the parallel haul rope.
function cabin(material) {
  const { place, box, mesh } = district();
  place({ x: 0, y: 0, z: 0, yaw: 0 });
  box(0, -16, 0, 17.8, 7.5, 7.6, red);
  box(0, -15.3, 0, 19, 6.42, 7.98, red);
  box(0, -16.3, 0, 15.6, 0.35, 6.65, steel);
  box(0, -14.3, 0, 19.07, 4.83, 8.05, 0x344b60, GLASS);
  box(0, -9.28, 0, 19.2, 0.38, 8.08, steel);
  box(0, -8.53, 0, 18.1, 0.36, 7.76, snow);
  for (const side of [-1, 1]) {
    for (let k = -4; k <= 4; k++)
      box(k * 2.24, -14.4, side * 4.04, 0.17, 5.1, 0.09, steel);
    box(0, -14.8, side * 4.02, 18.4, 0.22, 0.14, pale);
    box(side * 9.45, -15.17, 0, 0.4, 6.24, 0.24, red);
    box(side * 9.53, -15.2, 0, 0.14, 0.35, 6.12, pale);
    for (const s of [-1, 1])
      box(side * 9.54, -15.04, s * 2.89, 0.15, 0.38, 0.58, 0xffbc42, LIGHT);
    box(side * 0.62, -8.22, 0, 0.46, 8.5, 0.94, pale);
    box(0, -0.53, 0.4 * side, 6.2, 0.76, 0.42, steel);
    for (let j = -2; j <= 2; j++)
      box(j * 1.18, -0.18, 0.36 * side, 0.82, 0.65, 0.58, 0x8c988e);
  }
  box(0, -8.28, 0, 4.88, 1.1, 3.13, steel);
  const car = mesh(material, 'Alpine Rush / aerial tram');
  car.matrixAutoUpdate = true;
  return car;
}

function gallery(track, ground, group, material, shade) {
  const { place, box, mesh } = district();
  // Open-sided snow sheds. The gaps between the timber ribs
  // preserve a view into the forest even on the inside of the curve.
  for (let offset = 0; offset <= 340; offset += 17) {
    const f = track.sample(track.galleryStart + offset);
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    place({ ...f.position, yaw });
    box(0, 22, 0, 66, 2.2, 18.5, 0x606973, PANEL);
    box(0, 24, 0, 66.5, 1.1, 18.8, snow);
    box(0, 20, 0, 64, 2.2, 2.8, 0x764027);
    for (const side of [-1, 1]) {
      const x = f.position.x + 29 * side * Math.cos(yaw),
        z = f.position.z - 29 * side * Math.sin(yaw);
      const base = ground(x, z) - f.position.y;
      const bottom = Math.min(-8, base - 7);
      shade(x, z, 9, 0.91);
      box(29 * side, bottom, 0, 5.7, base - bottom + 1.1, 5.7, steel);
      box(29 * side, base + 0.78, 0, 5.83, 0.52, 5.83, pale);
      for (const dy of [1, 14, 19]) {
        box(29 * side, dy, 0, 4.26, 0.58, 4.26, steel);
        box(29 * side, dy + 0.48, 0, 4.28, 0.14, 4.28, pale);
      }
      box(29 * side, 16, 0, 4.2, 1.25, 18.7, steel);
      box(side * 28, 12.4, 0, 2.3, 1.45, 2.25, red);
      box(side * 27, 12.83, 0, 0.46, 0.47, 1.66, 0xffc353, LIGHT);
      box(side * 22, 19.1, 0, 3.5, 0.45, 18.9, steel);
      box(29 * side, bottom, 0, 3.3, 22 - bottom, 3.4, 0x657180, PANEL);
      box(29 * side, 1, 0, 3.76, 19, 3.72, 0x985d38);
      box(29 * side, 15, 0, 4.05, 1.55, 4.05, steel);
      box(22 * side, 19, 0, 3.4, 1.3, 2.2, steel);
      box(22 * side, 18.7, 0, 2.6, 0.45, 1.3, 0xffb855, LIGHT);
      box(16 * side, 21, 0, 1.15, 1.26, 18.72, 0x713b24);
    }
  }
  group.add(mesh(material, 'Alpine Rush / avalanche gallery'));
}

export function createCrossings({ track, ground, group, shade }) {
  const material = lodgeMaterial();
  const line = crossing(track, 'lauber');
  const { place, box, mesh, face } = district();
  place({ ...line.origin, yaw: line.yaw });
  for (const sign of [-1, 1]) {
    const x = sign * 285;
    const p = line.point(x, 0);
    const bottom = ground(p.x, p.z) - p.y - 16;
    for (const z of [0, 16]) {
      box(x, bottom, z, 7, height(x) - bottom, 5, pale, PANEL);
      box(x, height(x) - 3, z, 13, 3, 4, red);
      box(x, height(x), z, 11, 1, 4, snow);
    }
    box(x, height(x) - 5, 8, 6, 2, 27, steel);
  }
  for (let x = -285; x < 285; x += 5)
    for (const z of [0, 16]) {
      const p = (i, k) => [i, height(i) + k, z];
      face(p(x, -0.22), p(x + 5, -0.22), p(x + 5, 0.22), p(x, 0.22), steel);
      face(p(x, 0.22), p(x + 5, 0.22), p(x + 5, -0.22), p(x, -0.22), steel);
    }
  group.add(mesh(material, 'Alpine Rush / summit cables'));
  const car = cabin(material);
  car.position.copy(line.point(tram, height(tram)));
  car.rotation.y = line.yaw;
  const service = car.clone();
  group.add(car, service);

  const bridge = crossing(track, 'viaduct');
  const deck = district();
  deck.place({ ...bridge.origin, yaw: bridge.yaw });
  deck.box(0, -80, 0, 740, 7, 15, 0x616877, PANEL);
  deck.box(0, -73, 0, 740, 1.1, 15.4, snow);
  for (const sign of [-1, 1]) {
    deck.box(0, -78, sign * 7.65, 740, 2.3, 0.48, red);
    deck.box(0, -72, sign * 1.7, 740, 0.42, 0.28, steel);
  }
  for (let k = -4; k <= 4; k++) {
    const p = bridge.point(k * 80, -76);
    const h = Math.max(0, p.y - ground(p.x, p.z)) + 20;
    deck.box(k * 80, -76 - h, 0, 9, h, 14, 0x808083, PANEL);
    deck.box(k * 80, -85, 0, 17, 6, 14, steel);
  }
  group.add(deck.mesh(material, 'Alpine Rush / rack railway'));
  const rail = district();
  rail.place({ x: 0, y: 0, z: 0, yaw: 0 });
  for (let i = -2; i <= 2; i++) {
    rail.box(i * 24, -71.7, 0, 22.9, 6.1, 5.6, red);
    rail.box(i * 24, -70.2, 0, 23, 3.45, 5.69, 0x223c5b, GLASS);
    rail.box(i * 24, -65.68, 0, 22.5, 0.5, 5.48, snow);
  }
  const train = rail.mesh(material, 'Alpine Rush / valley express');
  train.matrixAutoUpdate = true;
  train.rotation.y = bridge.yaw;
  group.add(train);
  gallery(track, ground, group, material, shade);
  slalom(track, group, material);
  const clock = createAmbientClock();
  return (frame) => {
    const t = frame.settings?.reducedMotion ? 0 : clock(frame);
    const x = -190 + 76 * Math.sin(t * 0.15);
    service.position.copy(line.point(x, height(x), 16));
    train.position.copy(bridge.point(230 + 65 * Math.sin(t * 0.28), 0));
  };
}

// Snow poles pick out the high side of tightening banks. Mount each one
// to the local guard so the direction remains readable through a roll.
function slalom(track, group, material) {
  const b = district();
  b.place({ x: 0, y: 0, z: 0, yaw: 0 });
  for (let s = 180; s < track.finishDistance; s += 27) {
    const f = track.sample(s);
    if (Math.abs(f.bank) < 0.49 || Math.abs(f.bank) > 1.31) continue;
    if (s > track.galleryStart - 45 && s < track.galleryStart + 365) continue;
    const sign = Math.sign(f.bank);
    const point = (x, y, z) =>
      f.position
        .clone()
        .addScaledVector(f.right, sign * (track.width / 2 + 0.53 + x))
        .addScaledVector(f.up, 1.76 + y)
        .addScaledVector(f.tangent, z)
        .toArray();
    function slab(bottom, top, r, w, color, kind = 0) {
      const corners = [
        [-r, -w],
        [r, -w],
        [r, w],
        [-r, w],
      ];
      if (sign < 0) corners.reverse();
      const path = (y) => corners.map(([x, z]) => point(x, y, z));
      const low = path(bottom),
        high = path(top);
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        b.face(low[k], high[k], high[j], low[j], color, kind);
      }
      b.face(...high.reverse(), color, kind);
    }
    slab(-0.11, 0.38, 0.37, 0.48, steel);
    slab(0.34, 3.7, 0.13, 0.19, red);
    slab(2.09, 2.5, 0.18, 0.2, snow);
    slab(3.36, 3.82, 0.23, 0.24, 0xffb83f, LIGHT);
    if (Math.abs(f.bank) < 0.73) continue;
    const p = (x, y) => point(x, y, x * sign * 1.32);
    const banner = (a, c, d, e) => {
      b.face(a, c, d, e, red);
      b.face(e, d, c, a, red);
    };
    banner(p(0.03, 0.7), p(1.6, 0.7), p(1.6, 3.21), p(0.03, 3.21));
  }
  group.add(b.mesh(material, 'Alpine Rush / slalom wands'));
}
