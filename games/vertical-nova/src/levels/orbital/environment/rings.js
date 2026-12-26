import { Matrix4 } from 'three';
import { createParts } from './geometry.js';

// Ship-scale field windings. Short independent runs of copper surround a
// continuous inner bus. Four oversized service sockets interrupt the rim.
function winding(parts, radius, clock, outer) {
  const step = Math.PI / 16;
  const pitch = radius * 2 * Math.tan(step / 2);
  for (let i = 0; i < 32; i++) {
    const a = clock + i * step;
    const socket = i % 8 === 0;
    const facet = (finish, r, z, height, width, depth, bevel = false) => {
      parts.add(
        bevel ? 'panel' : 'box',
        finish,
        [r * Math.cos(a), r * Math.sin(a), z],
        [height, width, depth],
        [0, 0, a],
      );
    };
    facet('dark', radius, 0, 10, pitch + 0.18, 15);
    facet('ivory', radius + 5.2, 0, 2, pitch - 0.55, 17);
    facet('ceramic', radius + 0.6, -8.3, 8.5, pitch - 1.25, 2.25);
    facet('black', radius - 1.2, -9.7, 3.2, pitch - 2.1, 1);
    facet('induction', radius - 1.2, -10.3, 1.34, pitch - 3.2, 0.32);
    facet('vermilion', radius - 5.3, 0, 1.3, pitch - 2.2, 10);
    facet('induction', radius - 6.15, 0, 0.5, pitch - 2.8, 2.3);
    if (i % 4 === 2) facet('amber', radius + 3, -9.6, 1.45, pitch - 3, 0.5);
    if (outer) {
      facet('structure', radius + 17, 4, 3.6, pitch + 3, 6);
      facet('amber', radius + 16, 0, 1.2, pitch + 1, 2);
      if (i % 2 === 0) facet('ivory', radius + 10, 4, 12, 3, 4);
    }
    if (!socket) continue;
    facet('dark', radius + 6, 2, 22, 16, 35, true);
    facet('ceramic', radius + 11, -3, 20, 14, 30, true);
    facet('vermilion', radius + 11, -12, 20.4, 14.4, 5);
    facet('black', radius + 8, -18.4, 12, 12, 1);
    for (let j = 0; j < 3; j++)
      facet(
        j === 2 ? 'amber' : 'structure',
        radius + 5 + j * 3,
        -19.2,
        1.25,
        8,
        1,
      );
    facet('structure', radius + 2, 21, 10, 9, 14);
    facet('induction', radius + 2, 28, 7, 6, 1);
  }
}

export function inductionRings(track) {
  const parts = createParts();
  for (const [s, radius, phase, outer] of [
    [2480, 97, 0.08, true],
    [2730, 79, 0.55, false],
    [3010, 87, 0.36, true],
    [5170, 92, 0.25, true],
    [5350, 88, 0.67, false],
    [5570, 74, 0.27, false],
  ]) {
    const first = parts.entries.length;
    winding(parts, radius, phase, outer);
    const frame = track.sample(s);
    const transform = new Matrix4()
      .makeRotationFromQuaternion(frame.quaternion)
      .setPosition(frame.position);
    for (let i = first; i < parts.entries.length; i++)
      parts.entries[i].matrix.premultiply(transform);
  }
  return parts;
}
