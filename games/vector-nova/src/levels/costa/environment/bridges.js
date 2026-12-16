import { pennants } from './pennants.js';
import * as T from 'three';
import { batch } from '../batch.js';
import { piers } from './terrain.js';
import { visitBridgeMasonry } from './bridge-solids.js';

function arcade() {
  // A cross section of a segmental arch. Each instance carries its own
  // length, elevation gain and orientation over the ravine.
  const shape = new T.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(-0.5, -1);
  for (let i = 0; i <= 14; i++) {
    const a = (1 - i / 14) * Math.PI;
    shape.lineTo(0.475 * Math.cos(a), -1 + 0.91 * Math.sin(a));
  }
  shape.lineTo(0.5, -1);
  shape.lineTo(0.5, 0);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
  }).translate(0, 0, -0.5);
}
const archDepth = 4.5;

// The arch is straight, but the bank can steepen between piers. In the
// arch frame the deck is a line across each section. Its lower edge over
// the stone must leave at least a metre of road above the arch.
function archDrop(track, start, end, rotation) {
  const up = new T.Vector3(0, 1, 0).applyQuaternion(rotation);
  const across = new T.Vector3(0, 0, 1).applyQuaternion(rotation);
  const offset = new T.Vector3();
  const steps = Math.ceil((end.s - start.s) / 3);
  let clearance = 1;
  for (let i = 0; i <= steps; i++) {
    const { position, right } = track.sample(
      T.MathUtils.lerp(start.s, end.s, i / steps),
    );
    offset.subVectors(position, start.position);
    const slope = right.dot(up) / right.dot(across);
    const center = offset.dot(up) - offset.dot(across) * slope;
    clearance = Math.min(clearance, center - (Math.abs(slope) * archDepth) / 2);
  }
  return (1 - clearance) / up.y;
}

const blue = 0x0e4fa2,
  cream = 0xfff6df,
  gold = 0xffb432;
export function viaducts(group, track) {
  const stone = new T.MeshStandardMaterial({ roughness: 0.84 });
  const unit = new T.BoxGeometry();
  const box = batch(group, unit, stone, 'Costa / travertine piers');
  const arches = batch(group, arcade(), stone, 'Costa / arcade');
  const v = new T.Vector3(),
    q = new T.Quaternion(),
    e = new T.Euler();
  const rows = piers(track);
  for (const [i, p] of rows.entries()) {
    const top = p.position,
      h = top.y + 10;
    box.at(v.copy(top).setY(top.y - h * 0.5), p.q, 5.5, h, 7, 0xcabcab);
    box.at(p.capital, p.rotation, 7, 5.4, 8.5, 0xe2dace);
    box.at(v.copy(top).setY(top.y - 17), p.q, 6, 1.9, 8, cream);
    box.at(v.copy(top).setY(1), p.q, 8.2, 6.7, 10.3, 0x827660);
    const next = rows[i + 2];
    if (
      !next ||
      next.s - p.s > 74 ||
      Math.abs(p.bank) > 0.72 ||
      Math.abs(next.bank) > 0.72
    )
      continue;
    v.subVectors(next.position, top);
    const length = v.length();
    q.setFromEuler(
      e.set(0, Math.atan2(-v.z, v.x), Math.asin(v.y / length), 'YXZ'),
    );
    v.multiplyScalar(0.5).add(top);
    v.y -= archDrop(track, p, next, q);
    arches.at(v, q, length, 24, archDepth, 0xdcd1bc);
  }

  visitBridgeMasonry(track, (_id, ...args) => box.at(...args));
  box.finish();
  arches.finish();
}

export const gates = (track) => [
  0,
  track.landmarks.piazza,
  track.landmarks.orchid + 380,
  track.landmarks.palace + 375,
  track.landmarks.spire + 280,
  track.landmarks.spire + 355,
  track.landmarks.spire + 430,
  track.landmarks.campanile + 45,
];
export function wayfinding(group, track) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0.24 });
  const box = batch(
    group,
    new T.BoxGeometry(),
    mat,
    'Costa / regatta flags and gantries',
  );
  const q = new T.Quaternion(),
    v = new T.Vector3();
  function station(s) {
    const f = track.sample(s);
    return (x, y, a, b, c, paint, tilt = 0, z = 0) => {
      q.setFromAxisAngle(new T.Vector3(0, 0, 1), tilt).premultiply(
        f.quaternion,
      );
      box.at(
        v.set(x, y, z).applyQuaternion(f.quaternion).add(f.position),
        q,
        a,
        b,
        c,
        paint,
      );
    };
  }
  for (const s of gates(track)) {
    const put = station(s);
    for (const d of [-1, 1]) {
      put(24.12 * d, 6.7, 2.1, 18, 3.7, cream);
      put(24.12 * d, 5, 2.4, 9, 4.1, blue);
      put(24.12 * d, 9.5, 2.5, 1, 4.2, gold);
      put(20.42 * d, 15.9, 2.68, 11.33, 3.65, cream, d * 0.83);
      put(19.8 * d, 15.6, 1.56, 9.86, 3.88, blue, d * 0.83);
      for (let i = 1; i <= 4; i++) {
        put(
          d * (5 + i * 2.1),
          19,
          1.2,
          3,
          3.7,
          i === 4 ? gold : cream,
          -d * 0.37,
        );
      }
      put(d * 1.46, 19, 1.3, 4.74, 3.57, gold, -d * 0.73);
    }
    put(0, 19, 35, 3.3, 3.32, blue);
    put(0, 20.76, 35, 0.49, 3.74, cream);
    put(0, 17.13, 34, 0.35, 3.26, gold);
  }
  const breeze = pennants(group, track, box);
  box.finish();
  return breeze;
}
