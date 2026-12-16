import * as T from 'three';
import { groundFrame } from '../../../environment/placement.js';
import { indexedTriangles } from '../../../physics/collision-world.js';
import { facadeGeometry } from './geometry.js';

// The lower road passes diagonally beneath this block. Two offset lift cores
// carry a raised station on either side of East Cascade, clear of its pylons.
const lifts = [
  { x: 63, z: 25, height: 104, finish: 'silverGlass' },
  { x: -74, z: 103, height: 53, finish: 'ribbonGlass' },
];
function landingFrame(track) {
  return groundFrame(track, track.jumps[0].landingStart);
}

export function foundrySites(track) {
  const frame = landingFrame(track);
  return lifts.map(({ x, z }) => {
    const p = frame.position
      .clone()
      .addScaledVector(frame.right, x)
      .addScaledVector(frame.tangent, z);
    return { x: p.x, z: p.z, radius: 29 };
  });
}

// Local +Z points down the receiving straight. The viaduct's three transverse
// beams sit on the roof at -8 m. Never extend the roof into the open span.
export function buildFoundry(track, emit) {
  const { position, tangent, right } = landingFrame(track);
  const yaw = Math.atan2(tangent.x, tangent.z);
  const base = track.groundY - position.y;
  const box = new T.BoxGeometry();
  function part(g, surface, x, y, z, w = 1, h = 1, d = 1) {
    const p = position
      .clone()
      .addScaledVector(right, x)
      .addScaledVector(tangent, z);
    emit(g, surface, p.x, p.y + y, p.z, w, h, d, yaw);
  }
  function block(surface, ...args) {
    part(box, surface, ...args);
  }
  function rooms(surface, x, low, z, w, h, d) {
    const walls = facadeGeometry(w, d, h, 1, 0.09);
    part(walls, surface, x, low, z);
    walls.dispose();
    block('dark', x, low + h + 0.32, z, w + 0.9, 0.64, d + 0.9);
  }

  rooms('industrial', 0, -340, 61, 38, 326, 111);
  block('steel', 0, -341, 61, 40, 2, 113);
  block('steel', 0, -11.65, 61, 40, 3.42, 114);
  block('concrete', 0, -9, 65, 42, 2, 110);
  for (const x of [-15, -6, 6, 15]) {
    block('steel', x, -176, 5.15, 1.6, 324, 1.9);
    block('dark', x, -176, 4.14, 0.9, 324, 0.2);
  }
  for (const y of [-328, -253, -161, -79, -32]) {
    block('dark', 0, y, 61, 40.2, 3, 114.5);
    block('stone', 0, y + 1.72, 61, 40.7, 0.44, 115);
  }
  // The illuminated public concourse wraps the front of the building.
  block('dark', 0, -15.2, 6.7, 35, 11, 4);
  for (let x = -15; x <= 15; x += 3) {
    block('roomWarm', x, -12, 4.65, 2.76, 3.1, 0.22);
    block('steel', x, -12, 4.18, 0.24, 4, 0.9);
  }
  block('copper', 0, -9.69, 4.5, 36, 0.5, 3.4);
  block('warm', 0, -10, 3.6, 34, 0.24, 0.65);
  block('steel', 0, -14.5, 4.5, 37, 1, 4);
  for (const { x, z, height, finish } of lifts) {
    const side = Math.sign(x);
    const edge = x - side * 14;
    rooms(finish, x, base, z, 27, -95 - base, 31);
    rooms('industrial', x, -94.4, z, 26, 24, 30);
    rooms(finish, x, -69.8, z, 27, 51, 32);
    // Occupied setbacks cantilever towards the raceway. Leave a slot
    // between their lit floor plates and the dark vertical service core.
    const width = Math.abs(x) - 33;
    const wing = side * (23 + width / 2);
    rooms('ceramicWindows', wing, -58, z, width, 57, 27);
    rooms('ribbonGlass', wing, -0.4, z, width - 4, height * 0.41, 24);
    rooms(finish, x, -18.2, z, 25, height + 17, 29);
    block(
      'dark',
      x + side * 10,
      base / 2 + height / 2,
      z - 14.8,
      6,
      height - base,
      6,
    );
    for (const dx of [-1.9, 1.9])
      block(
        'stone',
        x + side * 10 + dx,
        height / 2 - 44,
        z - 18,
        1.15,
        height + 88,
        1.6,
      );
    for (const y of [-300, -223, -144, -71, -21]) {
      const end = Math.abs(edge) + 2;
      block('steel', (side * (end + 17)) / 2, y, z, end - 17, 7, 22);
      block('dark', (side * (end + 17)) / 2, y - 4, z, end - 16, 1.4, 24);
    }
    for (const y of [-48, -30, -12, 4, 17]) {
      const w = y < 0 ? width : width - 4;
      const d = y < 0 ? 29 : 26;
      block('dark', wing, y, z, w + 2, 1.5, d);
      block('copper', wing, y + 0.9, z, w + 2.5, 0.4, d + 0.5);
      block('warm', wing, y - 0.4, z - d / 2 - 0.07, w - 1, 0.32, 0.25);
      block('warm', wing - side * (w / 2 + 1.06), y - 0.4, z, 0.23, 0.32, d);
      for (let j = -2; j <= 2; j++) {
        const pane = (j + y) % 3 ? 'roomWarm' : 'roomCool';
        block(
          pane,
          wing - side * (w / 2 + 0.12),
          y + 3,
          z + j * 3.6,
          0.3,
          3.5,
          3.3,
        );
        block(
          'steel',
          wing - side * (w / 2 + 0.45),
          y + 3,
          z + j * 3.6 - 1.76,
          1,
          4.7,
          0.24,
        );
        block(pane, wing + j * 3.7, y + 3, -d / 2 + z + 0.91, 3.38, 3.5, 0.24);
      }
    }
    for (let i = 0; i < 7; i++) {
      const dx = wing + side * (i - 3) * Math.min(3, (width - 9) / 6);
      block('stone', dx, 0, z - 12.5, 0.68, 37, 1.6);
    }
    for (const dx of [-9, -5, 5, 9]) {
      block('steel', x + dx, height / 2 - 8, z - 14.8, 1.1, height + 20, 1.9);
    }
    for (const y of [height - 13, height - 5, height - 1]) {
      block('dark', x, y, z, 27, 1.4, 31);
      block('warm', x, y + 0.21, z - 15.58, 19, 0.48, 0.22);
    }
    block('stone', x, height + 0.4, z, 20, 2, 23);
    block('dark', x, height + 4, z, 14, 6, 12);
    for (let i = 0; i < 4; i++)
      block('steel', x, height + 2 + i * 1.45, z - 6.18, 14, 0.5, 0.56);
    block('steel', x + 5, height + 14, z, 0.68, 16, 0.68);
    block('red', x + 5, height + 22, z, 1, 1, 1);
  }
  box.dispose();
}

// Emit the actual station into the static collision collector, independently
// of window textures, LOD and the browser. Only solid structural members
// in reach of a flight need faces, down to the collector's lower extent.
export function foundrySolids(track) {
  const triangles = [];
  const deckY = landingFrame(track).position.y;
  const matrix = new T.Matrix4();
  buildFoundry(track, (g, mat, x, y, z, w, h, d, yaw) => {
    if (
      mat === 'warm' ||
      mat === 'red' ||
      mat === 'roomWarm' ||
      mat === 'roomCool'
    )
      return;
    g.computeBoundingBox();
    if (
      y + g.boundingBox.max.y * h < deckY - 160 ||
      y + g.boundingBox.min.y * h > deckY + 50
    )
      return;
    matrix
      .makeRotationY(yaw)
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    triangles.push(
      ...indexedTriangles(
        g.attributes.position.array,
        g.index.array,
        { id: 'foundry-station', kind: 'structure' },
        matrix,
      ),
    );
  });
  return triangles;
}
