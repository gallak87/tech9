import * as T from 'three';
import { createParts } from './geometry.js';

// Two docking collars share a construction system. The smaller accelerator
// is tight to the lip. The taller catch collar leaves room for boosted arcs.
function collar(parts, receiver) {
  const { add, beam } = parts;
  const radius = receiver ? 30 : 24;
  const centre = receiver ? 10 : 7;
  const light = receiver ? 'induction' : 'amber';
  const step = Math.PI / 12;
  const width = 2 * Math.tan(step / 2);
  // Radial carriers, recessed race lights and alternating armour panels.
  // The backing band closes the joints between individually removable plates.
  for (let i = 0; i < 24; i++) {
    const a = i * step;
    const sector = (shape, material, r, z, w, h, d, detail = false) => {
      add(
        shape,
        material,
        [r * Math.cos(a), centre + r * Math.sin(a), z],
        [h, w, d],
        [0, 0, a],
        detail,
      );
    };
    sector('box', 'dark', radius, 0, (radius + 1) * width, 3.1, 6.2);
    for (const side of [-1, 1]) {
      sector(
        'box',
        'structure',
        radius + 0.25,
        side * 3.2,
        radius * width - 0.09,
        3.6,
        0.72,
      );
      sector(
        'box',
        light,
        radius - 1,
        side * 3.64,
        radius * width - 0.88,
        0.42,
        0.23,
      );
    }
    sector(
      'panel',
      i % 6 === 1 ? 'vermilion' : 'ceramic',
      radius + 1.85,
      -0.14,
      radius * width - 0.2,
      2.8,
      8.5,
    );
    sector(
      'box',
      'dark',
      radius + 1.9,
      -4.4,
      radius * width * 0.62,
      0.93,
      0.18,
      true,
    );
    sector(
      'box',
      'structure',
      radius + 1.9,
      -4.55,
      radius * width * 0.48,
      0.42,
      0.18,
      true,
    );
    // Cooled copper bus connecting the two faces of each field winding.
    sector(
      'box',
      'vermilion',
      radius - 1.62,
      0,
      radius * width - 0.95,
      0.24,
      4.1,
    );
    sector('box', light, radius - 1.79, 0, radius * width - 2, 0.14, 0.68);
    if (i % 3 === 0) {
      sector('panel', 'dark', radius + 3.15, 0, 3.7, 2.4, 10);
      sector('box', 'ceramic', radius + 3.46, -4.94, 2.95, 1.68, 0.48);
      sector('box', light, radius + 3.46, -5.22, 1.7, 0.48, 0.22);
    }
  }

  for (const sign of [-1, 1]) {
    const pod = (shape, material, x, y, z, w, h, d, detail = false) => {
      add(shape, material, [sign * x, y, z], [w, h, d], undefined, detail);
    };
    // Dock the collar to the structural flange, outboard of the race rails.
    const length = radius - 16;
    pod('box', 'structure', 16 + length / 2, -0.84, 0, length, 1.5, 8);
    pod('panel', 'dark', radius - 2, -1.6, 0, 7, 6, 12);
    for (const face of [-1, 1]) {
      pod('panel', 'structure', radius - 2, -1.55, face * 6, 6.4, 5.2, 0.75);
      pod('panel', 'dark', radius - 2, -1.55, face * 6.36, 5.6, 4.55, 0.5);
      for (let i = -1; i <= 1; i++)
        pod(
          'box',
          i === 1 ? light : 'ceramic',
          radius - 2,
          -1.55 + i * 1.15,
          face * 6.65,
          4.38,
          0.52,
          0.42,
        );
    }
    for (const z of [-3.6, 3.6]) {
      beam(
        'structure',
        [sign * 16.7, -1, z],
        [sign * (radius - 5), -7, z],
        1.25,
      );
      beam('structure', [sign * 17.4, -0.55, z], [sign * radius, 7, z], 1.1);
    }
    // Long axial spindles and external feed lines break the circular profile.
    const reach = receiver ? 26 : 19;
    const x = radius + 4.2;
    pod('panel', 'structure', x, centre, 0, 7, 12, reach);
    pod('panel', 'ceramic', x, centre + 4, 0, 8, 4.6, reach + 1);
    pod('panel', 'vermilion', x, centre - 4, 0, 8, 4.5, reach + 1);
    for (const [r, z, d, mat] of [
      [6, 0, reach + 3, 'dark'],
      [4.6, 0, reach + 4, 'structure'],
      [3.3, 0, reach + 4.4, 'dark'],
      [1.7, 0, reach + 4.6, light],
    ]) {
      add('tube', mat, [sign * x, centre, z], [r, d, r], [Math.PI / 2, 0, 0]);
    }
    for (const y of [-1, 1]) {
      add(
        'tube',
        'structure',
        [sign * (x + 3.66), centre + y * 1.6, 0],
        [1.25, reach, 1.25],
        [Math.PI / 2, 0, 0],
        true,
      );
      for (const side of [-1, 1])
        pod(
          'box',
          'dark',
          x + 3.56,
          centre + y * 1.6,
          side * (reach / 2 - 2),
          1.8,
          2.1,
          1.1,
          true,
        );
    }
    for (let j = -3; j <= 3; j++)
      pod('box', 'dark', x, centre + 6.32, j * 1.58, 5, 0.23, 0.66, true);
  }

  // An asymmetric, occupied service gallery overlooking the loading cradle.
  const side = receiver ? -1 : 1;
  const x = side * (radius + 6);
  const height = centre + 15;
  add('panel', 'dark', [x, centre + 10, 0], [6.4, 10, 12]);
  add('panel', 'ceramic', [x, height - 1.8, 0], [12, 3, 17]);
  add('box', 'dark', [x, height + 0.6, 0], [11, 2.2, 16]);
  add('panel', 'ceramic', [x, height + 2.2, 0], [13, 1.45, 18]);
  for (let i = -3; i <= 3; i++) {
    add(
      'box',
      'interior',
      [x + 1.46 * i, height + 0.58, -8.04],
      [1.2, 1.28, 0.2],
    );
    add(
      'box',
      'interior',
      [x - side * 5.53, height + 0.58, i * 2],
      [0.2, 1.28, 1.7],
    );
  }
  for (const dx of [-2, 2]) {
    const h = dx === 2 ? 14 : 7;
    add(
      'tube',
      'structure',
      [x + dx, height + 2.7 + h / 2, 0],
      [0.42, h, 0.42],
    );
    add('box', 'amber', [x + dx, height + 2.7 + h, 0], [0.56, 0.9, 0.56]);
  }
}

// Keep both builds in the same local coordinates so the physics collector
// and the material batches use exactly the same transforms.
export function createGantryParts(track) {
  const { takeoff, landingStart } = track.jumps[0];
  const parts = createParts();
  for (const [distance, receiver] of [
    [takeoff - 18, false],
    [landingStart + 15, true],
  ]) {
    const frame = track.sample(distance);
    const matrix = new T.Matrix4()
      .makeRotationFromQuaternion(frame.quaternion)
      .setPosition(frame.position);
    const start = parts.entries.length;
    collar(parts, receiver);
    for (let i = start; i < parts.entries.length; i++) {
      parts.entries[i].matrix.premultiply(matrix);
      parts.entries[i].collar = receiver ? 'catch' : 'launch';
    }
  }
  return parts;
}
