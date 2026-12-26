import * as T from 'three';
import {
  createHeatRecoveryStack,
  createSaltNoise,
  createStackVapourMaterial,
} from '@worldkit/environment/industrial';
import { createProcessBuilder, seatProcessDistrict } from './construction.js';

export function createDispatchRecovery({ track, terrain, kit, palette }) {
  const b = createProcessBuilder(kit, 'Dispatch / waste heat recovery');
  const { shell, steel, dark, cast } = kit.materials;
  const { foundation, copper, warm } = palette;

  // The outer edge of the quarry bench falls into the cut. Carry the
  // retaining wall below the floor so the exposed face meets solid rock.
  b.box(foundation, [202, 156, 366], [0, -83, 0], undefined, 3);
  b.box(cast, [198, 10, 362], [0, -4, 0], undefined, 1);
  for (const z of [-148, -74, 0, 74, 148])
    b.box(cast, [16, 146, 21], [98, -77, z]);

  // The two flues share a header across the outside of the plunge.
  const tall = { x: -50, z: 62, radius: 30, height: 262 };
  for (const { x, z, radius, height } of [
    { x: -36, z: -74, radius: 35, height: 205 },
    tall,
  ]) {
    const stack = createHeatRecoveryStack({ radius, height });
    b.modules(stack, [x, 0, z]);
    for (const { geometry } of stack) geometry.dispose();
  }

  // A walk on the road side runs across three Worldkit cast yokes. The
  // return curves over the nearest two exchanger ports onto their saddles.
  for (const z of [-106, 0, 106]) {
    b.assembly('serviceTower', [54, 11, z], 0.8);
    b.box(steel, [54, 5, 13], [59, 104, z]);
  }
  b.box(dark, [17, 6, 251], [49, 109, 0]);
  for (const z of [-62, 62]) b.assembly('serviceDeck', [74, 109, z], 62 / 70);
  b.pipe(
    [
      [-5, 121, -74],
      [34, 121, -74],
      [49, 121, -59],
      [49, 121, -38],
      [49, 121, 29],
      [49, 121, 47],
      [34, 121, 62],
      [-23, 121, 62],
    ],
    9.5,
    copper,
  );
  const axle = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(1, 0, 0),
    Math.PI / 2,
  );
  for (const z of [-36, 0, 28])
    b.add(new T.CylinderGeometry(11, 11, 3, 28), steel, [49, 121, z], axle);
  for (const z of [-110, -72, -35, 0, 35, 72, 110]) {
    b.add(new T.BoxGeometry(5, 5, 16), dark, [78, 105, z]);
    b.add(new T.BoxGeometry(1, 2, 12), warm, [80.6, 105, z]);
  }
  b.assembly('hydraulicBank', [13, 8, -4]);
  b.pipe(
    [
      [13, 31, -13],
      [13, 96, -13],
      [22, 121, -13],
      [42, 121, -13],
    ],
    5,
  );
  for (const z of [-144, 144]) {
    b.box(cast, [111, 55, 58], [7, 27, z], undefined, 2);
    b.box(shell, [115, 7, 62], [7, 58, z]);
    b.assembly('louverPanel', [65, 29, z], 0.66, -Math.PI / 2);
    b.assembly('motor', [27, 68, z], 1.4);
    b.pipe(
      [
        [-34, 56, z],
        [-34, 83, z],
        [-34, 91, z * 0.89],
        [-34, 91, z * 0.57],
      ],
      6,
    );
  }

  const result = seatProcessDistrict(b.finish(), track, {
    fraction: 0.516,
    side: -1,
    offset: 202,
    y: 62,
  });
  terrain.seat({
    position: result.group.position,
    quaternion: result.group.quaternion,
    width: 212,
    depth: 378,
    height: 49,
  });
  const noise = createSaltNoise();
  const vapour = new T.Mesh(
    new T.PlaneGeometry(1, 1, 1, 16),
    createStackVapourMaterial(noise),
  );
  vapour.position.set(tall.x, tall.height - 9, tall.z);
  vapour.scale.set(164, 212, 1);
  // Include wind displacement and the rotating section in the culling bounds.
  vapour.geometry.boundingSphere = new T.Sphere(
    new T.Vector3(-0.26, 0.5, 0),
    1,
  );
  result.group.add(vapour);
  return {
    group: result.group,
    update({ time = 0, settings = {} }) {
      vapour.material.uniforms.time.value = settings.reducedMotion ? 0 : time;
    },
    dispose() {
      vapour.geometry.dispose();
      vapour.material.dispose();
      noise.dispose();
      result.dispose();
    },
  };
}
