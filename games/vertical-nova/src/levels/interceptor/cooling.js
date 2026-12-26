import * as T from 'three';
import { createCoolingCradle } from '@worldkit/environment/industrial';
import { createProcessBuilder, seatProcessDistrict } from './construction.js';
import { emitFinishedCoolingBank } from './cooling-finish.js';

export function createDispatchCooling({ track, terrain, kit, palette }) {
  const b = createProcessBuilder(
    kit,
    'Dispatch / low-pressure cooling and induction exchange',
  );
  const { shell, steel, dark, cast, machined } = kit.materials;
  const { foundation, cavity, copper, warm } = palette;
  // The quarry drops to -72 m at the trackside corner. Sink the plinth
  // to -76 m in world space and key its top into the cast deck.
  b.box(foundation, [526, 54, 610], [-39, -79, 87], undefined, 3);
  b.box(cast, [480, 20, 564], [-39, -43, 87], undefined, 2);
  // The old deck swallowed the front rail and half the impeller. Raise
  // both banks on the Works saddles so the banked descent sees the throat.
  const cradle = createCoolingCradle();
  for (const [position, scale] of [
    [[44, 82, -29], 2.25],
    [[-164, 24, 217], 1.65],
  ]) {
    emitFinishedCoolingBank(b, kit, position, scale, palette.rotorMetal);
    b.modules(cradle, position, scale);
  }
  for (const part of cradle) part.geometry.dispose();
  b.box(cavity, [158, 142, 190], [-137, 44, -89], undefined, 2.5);
  b.box(shell, [172, 12, 205], [-137, 122, -89], undefined, 1.8);
  for (const x of [-203, -74])
    b.box(cast, [19, 159, 208], [x, 37, -89], undefined, 1.5);
  // A coarse, deep copper return heat pack connects the two fan chambers.
  for (let z = -160; z < 300; z += 25) {
    b.box(copper, [101, 5, 16], [-190, 153, z], undefined, 0.7);
    b.box(copper, [101, 5, 16], [-190, 184, z], undefined, 0.7);
  }
  for (const x of [-247, -132]) {
    b.box(dark, [18, 246, 499], [x, 90, 67], undefined, 1.2);
    b.box(steel, [23, 7, 514], [x, 214, 67], undefined, 1.1);
    for (const z of [-168, -35, 101, 302])
      b.box(shell, [28, 79, 13], [x, 174, z]);
  }
  b.box(cast, [113, 26, 36], [-190, 204, 98]);
  // Pipe centreline, stanchion caps and collars all use the same datum.
  // Each elbow terminates on a fan cheek outside the rotor circle.
  const lineY = 166;
  b.pipe(
    [
      [120, 149, -163],
      [145, 150, -163],
      [164, lineY, -138],
      [164, lineY, -99],
      [164, lineY, 236],
      [164, lineY, 267],
      [126, 127, 309],
      [-112, 88, 317],
    ],
    14.5,
  );
  b.pipe(
    [
      [44, 314, -24],
      [18, 314, 35],
      [-24, 315, 61],
      [-142, 315, 91],
      [-188, 288, 100],
      [-190, 215, 100],
    ],
    10.5,
    copper,
  );
  for (const z of [-99, 60, 236]) {
    b.box(cast, [45, 185, 35], [164, 56, z], undefined, 2);
    b.box(steel, [55, 13, 42], [164, lineY - 19, z]);
    const collar = new T.CylinderGeometry(20, 20, 24, 24);
    collar.setAttribute('industrialCoord', collar.attributes.position.clone());
    collar.rotateX(Math.PI / 2);
    b.add(collar, machined, [164, lineY, z]);
    b.box(dark, [14, 85, 19], [182, 86, z]);
    b.box(copper, [6, 76, 12], [189, 86, z]);
    b.box(shell, [10, 15, 37], [188, 137, z]);
    b.box(warm, [3, 4, 25], [193, 138, z]);
  }
  // Service deck joins machinery through deep supports; it stays out of the
  // race envelope and leaves the visible circular working cavities open.
  b.box(steel, [390, 15, 57], [-44, 65, 358], undefined, 1.5);
  b.box(shell, [398, 12, 12], [-44, 71, 325], undefined, 1);
  for (const x of [-206, -38, 123]) {
    b.box(cast, [32, 111, 43], [x, 9, 358], undefined, 1.8);
    b.beam(cast, [x, 43, 350], [x, 18, 307], 12, 17);
  }
  b.box(warm, [112, 3, 2], [54, 59, 321], undefined, 0.3);
  const result = seatProcessDistrict(b.finish(), track, {
    fraction: 0.76,
    side: -1,
    offset: 340,
    y: 30,
  });
  terrain.seat({
    position: result.group.position,
    quaternion: result.group.quaternion,
    width: 630,
    depth: 850,
    height: -57,
  });
  return result;
}
