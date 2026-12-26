import * as T from 'three';
import { batch } from '../batch.js';
import { lift, span } from '../bridges.js';
import { hingeHousing } from '../environment/bridge-solids.js';
const up = new T.Vector3(0, 1, 0),
  east = new T.Vector3(1, 0, 0);
const identity = new T.Quaternion(),
  horizontal = new T.Quaternion().setFromUnitVectors(up, east);
const white = 0xf9f5ee,
  steel = 0x333c49,
  brass = 0xffae0c,
  edge = 0x777e89;
const cylinder = new T.Vector3();

export function machinery(group, j, pivot) {
  const base = new T.Group();
  base.position.copy(pivot.position);
  group.add(base);
  const metal = new T.MeshStandardMaterial({
    metalness: 0.58,
    roughness: 0.31,
  });
  const lantern = new T.MeshBasicMaterial({
    color: 0xff8206,
    toneMapped: false,
  });
  const piston = new T.CylinderGeometry(1, 1, 1, 24);
  const box = batch(base, new T.BoxGeometry(), metal, 'Bridge foundations');
  const hub = batch(base, piston, metal, 'Geared trunnions');
  const moving = batch(pivot, new T.BoxGeometry(), metal, 'Lift truss');
  const head = batch(pivot, piston, metal, 'Bascule cylinder eyes');
  const light = batch(base, piston, lantern, 'Amber launch beacons');
  const tips = batch(pivot, piston, lantern, 'Amber clearance lamps');
  const rams = [];
  for (const side of [-1, 1]) {
    const { x, half, boxes } = hingeHousing(side);
    const p = (y, z = 0, dx = 0) => new T.Vector3(x + side * dx, y, z);
    for (const [y, z, ...args] of boxes) box.at(p(y, z), identity, ...args);
    hub.at(p(1), horizontal, 6.06, 2 * half, 6.06, white);
    for (const i of [-1, 1]) {
      const dx = i * (half + 0.04);
      hub.at(p(1, 0, dx), horizontal, 5.58, 0.21, 5.58, steel);
      hub.at(p(1, 0, dx + i * 0.16), horizontal, 4.11, 0.26, 4.11, edge);
      hub.at(p(1, 0, dx + i * 0.3), horizontal, 3.45, 0.31, 3.45, brass);
      hub.at(p(1, 0, dx + i * 0.52), horizontal, 1.88, 0.34, 1.88, steel);
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        hub.at(
          p(1 + 4.76 * Math.sin(a), 4.76 * Math.cos(a), dx + i * 0.17),
          horizontal,
          0.24,
          0.27,
          0.24,
          white,
        );
      }
      box.at(p(1, -6.75, i * (half - 0.32)), identity, 0.28, 5.9, 1.25, steel);
    }
    for (let k = 0; k < 6; k++) {
      box.at(
        p(-0.6 + k * 0.73, -6.92),
        identity,
        half * 1.34,
        0.42,
        0.4,
        k % 2 ? brass : steel,
      );
    }
    for (const [y, r, h, color] of [
      [6.96, 1.44, 0.42, edge],
      [7.42, 1.09, 0.54, steel],
      [7.8, 1.03, 0.21, brass],
      [10.12, 0.96, 0.2, steel],
    ]) {
      hub.at(p(y), identity, r, h, r, color);
    }
    light.at(p(8.96), identity, 0.86, 2.05, 0.86, white);
    for (const y of [8.3, 9.56])
      hub.at(p(y), identity, 0.88, 0.09, 0.88, steel);
    for (const i of [-1, 1])
      hub.at(p(8.89, 0, i * 0.95), identity, 0.09, 2.34, 0.09, steel);
    // A short upper arm and a sleeved ram rotate at separate pins. The
    // moving eye travels with the leaf, the lower pin stays on the pier.
    hub.at(p(2, 8), horizontal, 2.18, 2 * half + 0.12, 2.18, steel);
    head.at(p(5.2, 53), horizontal, 2.12, 3.4, 2.12, brass);
    head.at(p(5.2, 53), horizontal, 1.25, 3.6, 1.25, steel);
    moving.at(p(2, 53), identity, 2.84, 6.7, 3.54, white);
    moving.at(p(-0.91, 41, -0.48), identity, 2.85, 3.25, span, white);
    for (let k = 0; k < 10; k++) {
      moving.at(
        p(-1.23, 4 + k * 8, -1.33),
        identity,
        3.7,
        1.8,
        6.9,
        k % 2 ? white : brass,
      );
    }
    moving.at(p(2.2, span - 1), identity, 2.8, 6.9, 2.9, steel);
    moving.at(p(3.17, span - 1), identity, 2.94, 3.39, 3.14, white);
    for (const y of [2.39, 3.02, 3.65])
      moving.at(p(y, span - 2.57), identity, 2.4, 0.33, 0.14, steel);
    head.at(p(5.97, span - 1), identity, 1.26, 0.58, 1.26, steel);
    head.at(p(7.92, span - 1), identity, 0.96, 0.22, 0.96, steel);
    moving.at(p(5.56, span - 1), identity, 2.42, 0.55, 2.51, steel);
    tips.at(p(6.85, span - 1), identity, 0.95, 2.11, 0.95, white);
    const a = p(2, 8),
      eye = p(5.2, 53),
      b = new T.Vector3();
    for (const [lo, hi, r, color] of [
      [0, 0.08, 1.81, steel],
      [0.08, 0.67, 1.48, brass],
      [0.64, 0.68, 1.69, edge],
      [0.68, 0.71, 1.65, steel],
      [0.71, 1, 0.96, white],
    ]) {
      const ram = new T.Mesh(
        piston,
        new T.MeshStandardMaterial({ color, metalness: 0.39, roughness: 0.24 }),
      );
      ram.castShadow = true;
      base.add(ram);
      rams.push(() => {
        b.copy(eye).applyMatrix4(pivot.matrix).sub(base.position);
        ram.position.lerpVectors(a, b, (lo + hi) / 2);
        ram.scale.set(r, (hi - lo) * cylinder.subVectors(b, a).length(), r);
        ram.quaternion.setFromUnitVectors(up, cylinder.normalize());
      });
    }
  }
  for (const parts of [box, hub, moving, head, light, tips]) parts.finish();
  return (time) => {
    lantern.color.setRGB(
      5 + lift(j, time) * 4,
      0.32 + lift(j, time) * 0.54,
      0.015,
    );
    pivot.updateMatrix();
    for (const r of rams) r();
  };
}
