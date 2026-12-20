import * as T from 'three';
import { createParts } from './geometry.js';

export const RECEIVER_HEIGHT = 96;
export const RECEIVER_INSET = 15;

// A closed amber accelerator gives way to a roofless blue receiver.
// Leave the space above the ribbon open to the fastest entries.
function collar(parts, receiver, half) {
  const { add, beam } = parts;
  const radius = half + (receiver ? 20 : 13);
  const centre = receiver ? 13 : 10;
  const light = receiver ? 'induction' : 'amber';
  const step = Math.PI / 12;
  const width = 2 * Math.tan(step / 2);
  // Radial carriers, recessed race lights and alternating armour panels.
  // The backing band closes the joints between individually removable plates.
  for (let i = 0; i < 24; i++) {
    if (receiver && i > 0 && i < 12) continue;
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
    const length = radius - half - 2;
    pod('box', 'structure', half + 2 + length / 2, -0.84, 0, length, 1.5, 8);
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
        [sign * (half + 2.7), -1, z],
        [sign * (radius - 5), -7, z],
        1.25,
      );
      beam(
        'structure',
        [sign * (half + 3.4), -0.55, z],
        [sign * radius, 7, z],
        1.1,
      );
    }
    if (receiver) {
      // The centre chevron sits at the departure horizon. The inner bus
      // leads the eye all the way down from the fork to the blue deck keys.
      const x = radius;
      pod('box', 'dark', x, 38, 3, 8, 60, 14);
      pod('box', 'structure', x + 5, 42, 3, 5, 48, 17);
      pod('box', 'induction', x - 4.2, 42, 1, 1.5, 50, 9);
      for (const h of [29, 44, 59]) {
        pod(
          'panel',
          h === 44 ? 'vermilion' : 'ceramic',
          x,
          h,
          -5.3,
          11,
          14,
          3.5,
        );
        pod('box', 'black', x, h, -7.2, 9.5, 12, 0.8);
        pod('box', 'titanium', x + 4.6, h + 5, 2, 5, 3.6, 21);
        pod('panel', 'ivory', x + 7, h + 5, 2, 4, 2.8, 22);
        for (const edge of [-1, 1])
          beam(
            'induction',
            [sign * x, h - 2.6, -8.3],
            [sign * (x + edge * 4), h + 2.6, -8.3],
            2,
          );
      }

      // Forks shoulder out before hooking inward. Lights stay on the
      // approach face, backed by two load-bearing members at each bend.
      const tip = RECEIVER_HEIGHT - 4;
      const elbow = x + 4;
      pod('panel', 'ivory', x, 68, 2, 13, 5, 17);
      pod('box', 'induction', x, 68, -6.7, 10, 2.5, 1);
      for (const z of [-4, 5]) {
        beam('structure', [sign * x, 68, z], [sign * elbow, 78, z], 5);
        beam('ivory', [sign * elbow, 78, z], [sign * (x - 8), tip, z], 6);
      }
      pod('panel', 'ceramic', elbow, 78, 1, 11, 7, 18);
      pod('box', 'induction', elbow, 78, -8.2, 9, 4, 1.5);
      beam('induction', [sign * x, 69, -7], [sign * elbow, 78, -7], 2.3);
      beam('induction', [sign * elbow, 78, -8], [sign * (x - 8), tip, -8], 3);
      pod('panel', 'vermilion', x - 8, tip, 0, 10, 8, 19);
      pod('box', 'induction', x - 8, tip, -10, 8, 5, 2);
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
  const x = side * (radius + (receiver ? 13 : 6));
  if (receiver)
    add('box', 'structure', [x - side * 4, centre + 6, 0], [9, 4, 10]);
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
  const parts = createParts();
  for (const { id, takeoff, landingStart } of track.jumps)
    for (const [distance, receiver] of [
      [takeoff - 18, false],
      [landingStart + RECEIVER_INSET, true],
    ]) {
      const frame = track.sample(distance);
      const matrix = new T.Matrix4()
        .makeRotationFromQuaternion(frame.quaternion)
        .setPosition(frame.position);
      const start = parts.entries.length;
      collar(parts, receiver, track.width / 2);
      for (let i = start; i < parts.entries.length; i++) {
        parts.entries[i].matrix.premultiply(matrix);
        parts.entries[i].collar = id + (receiver ? '-catch' : '-launch');
      }
    }
  return parts;
}
