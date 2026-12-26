import * as T from 'three';
import { createBasaltField } from '@worldkit/environment/volcanic';

function fieldMesh(field, name, material) {
  const mesh = new T.Mesh(field.geometry(), material);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

// Grow split rock out of the actual apron, leaving dark gaps between
// the narrow stacks beside each plunge. Keep each group in wall space.
export function addFaultLedges(wall, material, seed, clearance) {
  const field = createBasaltField(seed),
    { random } = field;
  wall.updateMatrixWorld(true);
  const box = new T.Box3(),
    center = new T.Vector3(),
    size = new T.Vector3();
  function ledge(x, z, w, y, d, lean, heat = 0) {
    const foot = -58;
    box.min.set(x - w + Math.min(0, lean), foot, z - d);
    box.max.set(x + w + Math.max(0, lean), y, z + d);
    box.applyMatrix4(wall.matrixWorld);
    box.getCenter(center);
    box.getSize(size);
    if (
      clearance.clears(
        center.x,
        center.z,
        size.x,
        size.z,
        box.max.y,
        0,
        box.min.y,
      )
    ) {
      field.column(x, foot, z, w, y - foot, d, lean, heat);
    }
  }
  for (let i = 0; i < 65; i++) {
    const x = i * 8.6 - 276;
    const crest =
      202 + 63 * Math.cos(0.025 * x) + 32 * Math.sin(0.061 * x) + random() * 36;
    ledge(
      x,
      -34 - random() * 14,
      17 + random() * 29,
      crest,
      42,
      -16 + random() * 32,
    );
    const gap = Math.min(Math.abs(x + 105), Math.abs(x), Math.abs(x - 103));
    const h = crest * (0.57 + 0.42 * random());
    if (gap > 22)
      ledge(
        x,
        21 + random() * 28,
        11 + random() * 16,
        h,
        19 + random() * 23,
        12 * Math.sin(0.15 * x),
        0.4 * Math.exp(-gap * 0.041),
      );
    if (gap > 13)
      ledge(
        x,
        57 + random() * 27,
        10 + random() * 13,
        0.7 * h * (0.42 + 0.62 * random()),
        19 + random() * 14,
        -11 + random() * 22,
        0.54 * Math.exp(-gap * 0.058),
      );
    if (gap > 27)
      ledge(x, 88 + random() * 14, 19, 14 + random() * 42, 19, -7, 0.03);
  }
  for (const [x, h] of [
    [-105, 250],
    [0, 270],
    [103, 229],
  ]) {
    // Hard sills at different spill heights interrupt each run. They sit
    // inside the channel so the surviving flow wraps around the wedge.
    for (const [t, offset] of [
      [0.24, -5],
      [0.54, 7],
      [0.76, -4],
    ]) {
      const n = x === 0 ? 1 : x > 0 ? 2 : 0;
      const bend = x + Math.sin(t * 10 + n) * 8 + Math.sin(t * 25) * 2;
      const z = 29 + 57 * t * t + 7 * Math.sin(t * 7 + n);
      ledge(
        bend + offset,
        z + 6,
        x === 0 ? 9 : 6,
        h * (1 - t) + 5,
        9,
        offset * 0.3,
        0.124,
      );
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 13; j++) {
        const l = x + side * (16 + random() * 22);
        const y = h * (0.33 + 0.65 * random());
        ledge(
          l,
          21 + 52 * (1 - y / h) ** 2,
          8 + random() * 10,
          y,
          12 + random() * 19,
          side * 4,
          0.04 + random() * 0.23,
        );
      }
      for (let j = 0; j < 10; j++) {
        ledge(
          x + side * (12 + random() * 24),
          72 + random() * 42,
          6 + random() * 12,
          6 + random() * 21,
          10 + random() * 14,
          4,
          0.04 + random() * 0.21,
        );
      }
    }
  }
  wall.add(fieldMesh(field, 'Cindercoil / split plunge buttresses', material));
}

// Extend the old outcrops into their downhill slope. A broad buried toe
// carries the exposed, shear-fractured rubble fan above it.
export function addScree(group, poses, heightAt, material, clearance, coil) {
  const field = createBasaltField(812),
    { column, random } = field;
  for (const { position, scale } of poses) {
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4,
        r = scale.x * (j ? 12 + random() * 11 : 0);
      const x = position.x + r * Math.cos(a),
        z = position.z + r * Math.sin(a);
      const w = (j ? 4 + random() * 9 : 23) * scale.x;
      const bottom = Math.min(position.y, heightAt(x, z)) - 48;
      const top = position.y + (j ? 7 + random() * 12 : 7) * scale.y;
      const width = w * 2.5;
      if (!clearance.clears(x, z, width, width, top, 0, bottom)) continue;
      column(x, bottom, z, w, top - bottom, w, 0.14 * w * Math.cos(a));
    }
  }
  // Leave the centre of the open chimney hollow. This annulus, including
  // its chipped overhangs, fits inside the existing tower clearance radius.
  const [cx, , cz] = coil.center;
  for (let j = 0; j < 78; j++) {
    const a = j * 2.399,
      r = coil.towerRadius - 10 - random() * 3;
    const x = cx + Math.cos(a) * r,
      z = cz + Math.sin(a) * r,
      w = 3 + random() * 4;
    const top =
      j % 4 === 0
        ? coil.topY - 11 - random() * 47
        : coil.topY - 30 - random() * 210;
    const root = coil.baseY;
    column(x, root, z, w, top - root, w, 1.8 * Math.sin(a), 0.042 * random());
  }
  group.add(fieldMesh(field, 'Cindercoil / eroded basalt toes', material));
}
