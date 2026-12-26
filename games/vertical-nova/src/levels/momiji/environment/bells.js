import * as T from 'three';
import { disposeGroup } from '../../../pickups/geometry.js';
import { patina } from '../track/patina.js';
import { createTether } from './tether.js';
import { castBell, bronzeMaterial } from './bonsho.js';
import { landscape } from './land.js';
import { createWard } from './carpentry.js';
import {
  villageMaterial,
  GOLD,
  LACQUER,
  STONE,
  LAMP,
} from './village-material.js';

const red = 0xb9331a,
  dark = 0x462322,
  gold = 0xeeb767;
const pillars = [-1, 1];

// Stone tōrō paired down the temple approach. The wide hats and feet
// still read as separate tiers when the light is only a few pixels.
function toro(ward, x, y, z) {
  const rock = 0x60585b;
  ward.lathe(
    x,
    y,
    z,
    [
      [0, 1.62],
      [0.43, 1.62],
      [0.8, 0.68],
      [2.34, 0.48],
      [2.68, 1.42],
      [3, 1.42],
      [3, 0.83],
    ],
    8,
    rock,
    STONE,
  );
  ward.lathe(
    x,
    y + 3,
    z,
    [
      [0, 0.8],
      [1.32, 0.8],
    ],
    8,
    0xff953d,
    LAMP,
  );
  ward.lathe(
    x,
    y + 4.32,
    z,
    [
      [0, 0.78],
      [0.12, 1.94],
      [0.4, 1.94],
      [0.54, 1.35],
      [1.18, 0.53],
      [1.3, 0.27],
      [1.55, 0.41],
      [2, 0.02],
    ],
    8,
    rock,
  );
  for (const sign of [-1, 1])
    ward.box(x + sign * 0.78, y + 3, z, 0.16, 1.35, 0.83, rock);
}

function garden(block, ward, bottom) {
  // Two moss-edged retaining shelves wrap the hardwood plinth. The
  // stairs lead into the valley garden rather than onto the race surface.
  for (const [i, w, y] of [
    [0, 60, -3.14],
    [1, 55, -1.65],
  ]) {
    block('plinth-' + i, 0, bottom, 0, w, y - bottom, w, 0x58515a, STONE);
    block('trim-' + i, 0, y, 0, w + 0.56, 0.29, w + 0.56, 0x978071, STONE);
    if (!ward) continue;
    for (const sign of pillars) {
      ward.box(21.1 * sign, y + 0.29, w / 2 - 1.15, 12.6, 0.21, 1.9, 0x667637);
      ward.box(
        sign * (w / 2 - 1),
        y + 0.29,
        -2.05,
        1.9,
        0.24,
        w - 5.25,
        0x647234,
      );
    }
  }
  for (let j = 0; j < 16; j++) {
    const y = -(j + 1) * 0.305;
    const z = 25.47 + j * 1.19;
    const w = 21 + 0.34 * j;
    block(
      'stair-' + j,
      0,
      bottom,
      z,
      w,
      y - bottom,
      1.195,
      j % 2 ? 0x968276 : 0x89766a,
      STONE,
    );
    if (!ward) continue;
    for (const sign of pillars) {
      ward.box((w / 2 - 0.39) * sign, y, z, 0.78, 0.35, 1.2, 0x50464c);
      ward.box(
        (w / 2 - 0.39) * sign,
        y + 0.35,
        z,
        0.26,
        0.057,
        1.19,
        gold,
        GOLD,
      );
    }
  }
  if (ward)
    for (const sign of pillars) {
      toro(ward, 23 * sign, 0, 22);
      toro(ward, 13.4 * sign, -1.36, 26);
      for (const j of [8, 13]) {
        const y = -(j + 1) * 0.305,
          z = 25.47 + j * 1.19,
          x = sign * (12.65 + 0.17 * j);
        ward.box(x, bottom, z, 3.93, y - bottom, 3.91, 0x71605a, STONE);
        toro(ward, x, y, z);
      }
    }
}

// Each open belfry faces the line of approach. Keep the four stone shoes
// outside the bell rather than hiding the entire interior in a box collider.
function shoro(track, bell, ward, box) {
  const { center } = bell;
  const approach = track.sample(bell.start - 80).position.sub(center);
  const yaw = Math.atan2(approach.x, approach.z);
  const rotation = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 1, 0),
    yaw,
  );
  const land = landscape(track);
  const foot = (x, z) =>
    new T.Vector3(x, 0, z).applyQuaternion(rotation).add(center);
  let bottom = -8;
  for (const x of pillars)
    for (const z of pillars) {
      const p = foot(24 * x, 24 * z);
      bottom = Math.min(bottom, land.height(p.x, p.z) - center.y - 4);
    }
  ward?.place({ ...center, yaw });
  function block(id, x, y, z, w, h, d, tone, finish) {
    if (box) {
      const p = foot(x, z);
      p.y += y + h / 2;
      box('belfry-' + bell.id + '-' + id, p, rotation, w, h, d);
    }
    ward?.box(x, y, z, w, h, d, tone, finish);
  }
  garden(block, ward, bottom);
  block('terrace', 0, bottom, 0, 49, -bottom - 1.1, 49, 0x59515a, STONE);
  block('coping', 0, -1.1, 0, 50, 1.1, 50, 0x857771, STONE);
  for (const x of pillars)
    for (const z of pillars) {
      const u = x * 19,
        v = z * 17;
      block('shoe' + x + '-' + z, u, 0, v, 4.1, 2.8, 4.1, 0x736766, STONE);
      block('column' + x + '-' + z, u, 2.8, v, 2.6, 33, 2.6, red, LACQUER);
      if (!ward) continue;
      ward.box(u, 2.8, v, 3.3, 1.1, 3.3, dark);
      for (const y of [3.85, 4.4, 29.5, 32])
        ward.box(u, y, v, 2.84, 0.24, 2.84, gold, GOLD);
      for (const y of [33, 34.4, 35.8]) {
        const w = 4.7 + 1.9 * (y - 33);
        ward.box(u, y, v, w, 0.78, 2.7, dark);
        ward.box(u, y + 0.76, v, 2.86, 0.65, w, red, LACQUER);
      }
      ward.lantern(u, 26, v + z * 3.3, 1.21);
      ward.box(u, 28.9, v + z * 3.3, 0.13, 1.45, 0.13, dark);
    }
  block('ridge', 0, 37, 0, 51, 3.4, 46, dark);
  if (!ward) {
    // Inscribed octagonal drum and cast skirt, with a narrower crown.
    for (const [name, y, r, h] of [
      ['ring', 0, 15.75, 6.6],
      ['bell', 7.7, 12.5, 22],
      ['crown', 29.7, 8, 2],
    ]) {
      const d = r * Math.SQRT2;
      for (let i = 0; i < 2; i++) {
        const q = rotation
          .clone()
          .multiply(
            new T.Quaternion().setFromAxisAngle(
              new T.Vector3(0, 1, 0),
              (i * Math.PI) / 4,
            ),
          );
        box(
          'belfry-' + bell.id + '-' + name + i,
          center.clone().setY(center.y + y + h / 2),
          q,
          d,
          h,
          d,
        );
      }
    }
    return;
  }
  for (const side of pillars) {
    ward.box(0, 30.3, 17 * side, 48, 1.65, 1.73, red, LACQUER);
    ward.box(19 * side, 30.3, 0, 1.74, 1.62, 44, red, LACQUER);
    ward.box(0, 35.7, 17 * side, 50, 1.75, 2.18, red, LACQUER);
    ward.box(19 * side, 35.7, 0, 2.19, 1.71, 44, red, LACQUER);
    ward.box(0, 31.86, 17 * side, 48, 0.23, 1.79, gold, GOLD);
    ward.box(19 * side, 31.86, 0, 1.81, 0.23, 44, gold, GOLD);
  }
  ward.box(0, 31.18, 0, 4.11, 3.34, 3.46, dark);
  ward.box(0, 31.66, 0, 4.45, 0.61, 3.78, gold, GOLD);
  ward.box(0, 34.4, 0, 43, 2.8, 3, red, LACQUER);
  for (let i = -10; i <= 10; i++) {
    ward.box(i * 2.5, 39, 0, 0.67, 0.98, 49, red, LACQUER);
    ward.box(i * 2.5, 39, 24.4, 0.73, 1.02, 0.34, gold, GOLD);
    ward.box(i * 2.5, 39, -24.4, 0.73, 1.02, 0.34, gold, GOLD);
  }
  ward.roof(40.4, 56, 50, 11, 3.75, red, true);
  ward.roof(38.6, 51, 46, 6, 1.75, dark, false);
}

export function visitBellSolids(track, box) {
  for (const bell of track.bells) shoro(track, bell, null, box);
}

export function createBells({ track }) {
  const group = new T.Group();
  group.name = 'Momiji / the three bells';
  const timber = villageMaterial();
  const cast = castBell(),
    horizon = castBell(false),
    map = patina();
  const tether = createTether(group, track);
  const installations = track.bells.map((bell) => {
    const ward = createWard();
    shoro(track, bell, ward);
    const house = ward.mesh(timber, 'Shoro / ' + bell.id);
    const charge = { value: 0 };
    const drum = new T.Mesh(cast, bronzeMaterial(map, charge));
    drum.position.copy(bell.center);
    drum.name = 'Bonsho / ' + bell.id;
    drum.castShadow = drum.receiveShadow = true;
    group.add(house, drum);
    return { bell, charge, house, drum };
  });
  return {
    group,
    update(frame) {
      tether(frame);
      const { sling } = frame.motion ?? {};
      for (const { bell, charge, drum, house } of installations) {
        const d = frame.camera.position.distanceTo(bell.center);
        drum.castShadow = house.castShadow = d < 370;
        drum.geometry = d < 445 ? cast : horizon;
        drum.visible = d < 1750;
        charge.value = sling?.active && sling.id === bell.id ? 1 : 0;
      }
    },
    dispose() {
      for (const { drum } of installations) drum.geometry = cast;
      disposeGroup(group);
      horizon.dispose();
      group.clear();
      map.dispose();
    },
  };
}
