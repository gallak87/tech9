import * as T from 'three';
import { createParts } from './geometry.js';

// The accelerator closes overhead at the lip. The catch is a cradle with
// no roof: a boosted ship can still be hundreds of metres up at this point.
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
      // A continuous illuminated rail inside a split, stepped mast. Seen
      // from the lip, the long chevrons point down to the blue deck keys.
      const x = radius;
      pod('box', 'dark', x, 91, 3, 8, 166, 14);
      pod('box', 'structure', x + 5, 77, 3, 5, 122, 17);
      pod('box', 'induction', x - 4.2, 94, 1, 1, 154, 9);
      for (let i = 0; i < 6; i++) {
        const h = 29 + i * 25;
        pod('panel', i === 4 ? 'vermilion' : 'ceramic', x, h, -5.3, 9, 23, 3.5);
        pod('box', 'black', x, h, -7.2, 7, 20, 0.8);
        pod('box', 'induction', x - 2.5, h, -7.8, 1.5, 19, 0.9);
        if (i < 5) {
          pod('box', 'titanium', x + 4.6, h, 2, 5, 4.8, 21);
          pod('panel', 'ivory', x + 7, h, 2, 4, 4, 22);
        }
        for (const dy of [-4, 2]) {
          for (const edge of [-1, 1])
            beam(
              'induction',
              [sign * (x + 1), h + dy, -8],
              [sign * (x + 1 + edge * 2), h + dy + 2.7, -8],
              1.2,
            );
        }
      }
      // The receiver is over 300 m below takeoff. Extend each fork past
      // the departure horizon so the target reads through the amber collar
      // before the pilot can see the actual deck. The sky slot stays open.
      pod('panel', 'ivory', x, 169, 2, 13, 11, 17);
      pod('box', 'induction', x, 169, -6.7, 10, 7, 1);
      for (const z of [-3, 6]) {
        beam('structure', [sign * x, 172, z], [sign * (x + 8), 221, z], 4);
        beam('dark', [sign * (x + 6), 164, z], [sign * (x + 16), 248, z], 3);
      }
      beam(
        'induction',
        [sign * (x - 2), 173, -5],
        [sign * (x + 6), 223, -5],
        2.5,
      );
      const fork = x + 9;
      pod('panel', 'dark', fork, 283, 2, 9, 144, 13);
      pod('panel', 'titanium', fork + 7, 275, 2, 6, 101, 10);
      pod('box', 'induction', fork - 4, 282, -2, 2, 133, 9);
      for (let i = 0; i < 4; i++) {
        const y = 228 + i * 34;
        pod('panel', 'ceramic', fork, y, -6, 11, 32, 4);
        pod('box', 'black', fork, y, -8, 8, 28, 2);
        pod('box', 'induction', fork, y, -9, 4, 26, 1);
        pod('box', 'vermilion', fork + 6, y - 12, 3, 7, 5, 15);
      }
      // A pair of inward hooks and descending lights bracket the centre.
      pod('panel', 'structure', fork, 356, 1, 14, 28, 18);
      pod('panel', 'ceramic', fork, 365, 1, 16, 12, 20);
      pod('box', 'induction', fork, 365, -9, 14, 7, 2);
      for (const z of [-5, 4])
        beam('ivory', [sign * fork, 366, z], [sign * (fork - 14), 389, z], 7);
      beam(
        'induction',
        [sign * fork, 368, -9],
        [sign * (fork - 13), 389, -9],
        4,
      );
      pod('panel', 'vermilion', fork - 14, 389, 0, 10, 8, 19);
      pod('box', 'induction', fork - 14, 389, -10, 8, 5, 2);
      for (let i = 0; i < 3; i++) {
        const y = 314 + i * 13;
        for (const edge of [-1, 1]) {
          const top = [sign * (fork + edge * 9), y + 7, -12];
          const bottom = [sign * fork, y, -12];
          beam('dark', bottom, top, 6);
          beam('induction', [bottom[0], y, -15], [top[0], y + 7, -15], 3);
        }
      }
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
      [landingStart + 15, true],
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
