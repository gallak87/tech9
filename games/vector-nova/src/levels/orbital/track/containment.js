import * as THREE from 'three';
import { transferBed } from './transfer.js';
import { framePoint } from '../../../track/frames.js';

// A rolled channel with two polished arrises. Each station carries an
// outward normal in the longitudinal / height plane of the U.
// One frame and its docked hardware share every 20 m bay. Spread the
// fractional remainder evenly around the lap so the seam never doubles up.
export const foot = 6.6;
export function containmentBays(track) {
  const count = Math.round(track.length / 20);
  return Array.from(
    { length: count },
    (_, index) => (index * track.length) / count,
  ).filter((distance) => !transferBed(track, distance, foot + 1));
}

const path = [[-foot, 0.2, -1, 0]];
for (const side of [-1, 1]) {
  for (let i = 0; i <= 2; i++) {
    const angle = ((side < 0 ? i : 2 - i) * Math.PI) / 4;
    const x = side * Math.cos(angle),
      y = Math.sin(angle);
    path.push([side * (foot - 1.4) + 1.4 * x, 3.2 + 1.4 * y, x, y]);
  }
  if (side < 0) path.push([0, 4.6, 0, 1]);
}
path.push([foot, 0.2, 1, 0]);

// Offset from the channel axis, depth across the shoulder, finish tint
// of the following face. The mounting blocks close both ends.
const channel = [
  [0.205, -0.32, 0.22],
  [-0.205, -0.32, 1.25],
  [-0.32, -0.19, 0.49],
  [-0.32, 0.32, 0.32],
  [0.32, 0.32, 0.87],
  [0.32, -0.19, 1.38],
];
// The entire inboard face is a single painted lens with a gasket.
// Share its edges with the bevels so distant arches cannot depth-fight.
const lens = channel.slice(0, 2);

export function containmentGeometry(track, emitter = false) {
  const section = emitter ? lens : channel;
  const positions = [],
    uv = [],
    distances = [],
    roadCoord = [],
    colors = [];
  for (const distance of containmentBays(track)) {
    const rows = path.map(([s, y, nx, ny]) =>
      section.map(([r, depth]) => {
        const station = distance + s + r * nx;
        const height = y + r * ny;
        return {
          station,
          height,
          offset: track.width / 2 + 0.8 + height * 0.18 + depth,
          frame: track.sample(station),
        };
      }),
    );
    for (const side of [-1, 1]) {
      for (let i = 1; i < rows.length; i++) {
        for (let j = emitter ? 0 : 1; j < (emitter ? 1 : section.length); j++) {
          const k = (j + 1) % section.length;
          const quad = [rows[i - 1][j], rows[i][j], rows[i][k], rows[i - 1][k]];
          const tint = section[j][2];
          for (const corner of side === 1
            ? [0, 2, 1, 0, 3, 2]
            : [0, 1, 2, 0, 2, 3]) {
            const { station, height, offset, frame } = quad[corner];
            positions.push(
              ...framePoint(frame, side * offset, height).toArray(),
            );
            // Do not interpolate across a wrapped distance at the start line.
            uv.push(emitter ? Number(corner >= 2) : height / 4, station / 16);
            distances.push(station);
            roadCoord.push(station, side * offset);
            if (!emitter) colors.push(tint, tint, tint);
          }
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute(
    'roadDistance',
    new THREE.Float32BufferAttribute(distances, 1),
  );
  geometry.setAttribute(
    'roadCoord',
    new THREE.Float32BufferAttribute(roadCoord, 2),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (!emitter)
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
