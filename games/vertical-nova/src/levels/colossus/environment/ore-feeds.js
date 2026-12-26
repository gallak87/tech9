import * as T from 'three';
import { createBucket } from './excavator-bucket.js';
import { fabricate } from './works-fabrication.js';
import { ROCKFALLS, ROCK_PERIOD } from '../rockfall.js';

export function deckPoint(f, x, y, z = 0) {
  return f.position
    .clone()
    .addScaledVector(f.right, x)
    .addScaledVector(f.up, y)
    .addScaledVector(f.tangent, z);
}

// The upper conveyor terminates inside the open flared hopper. Pairs of
// cheeks take the load through the two trunnions down to the casing.
function feeder(materials, area) {
  const [x, y] = area.feed;
  const gravel = area.id === 'gravel',
    slide = area.id === 'rockslide';
  const span = slide ? 30 : 23;
  return fabricate(
    materials,
    area.id + ' / intake hopper',
    ({ box, beam, pin, plate }) => {
      for (const side of [-1, 1]) {
        const z = side * span;
        beam('shell', [x, -24, z], [x, y - 9, z], 9, 10);
        box('cast', [31, 15, 17], [x, -15, z], 1.3);
        box('steel', [25, 4, 13], [x, -7, z], 0.5);
        beam('dark', [x + 10, -12, z], [x + 22, y - 6, z], 6, 7);
        beam('cast', [x, -12, z], [x + 22, y - 6, z], 3.8, 8);
        plate(
          'shell',
          [
            [x - 31, y],
            [x + 31, y],
            [x + 19, y - 21],
            [x - 15, y - 21],
          ],
          3.5,
          [0, 0, z],
        );
        box('amber', [65, 3, 6], [x, y, z], 0.4);
        for (let i = -1; i <= 1; i++)
          beam(
            'steel',
            [x + i * 13, y - 20, z + side * 2],
            [x + i * 20, y, z + side * 2],
            1.3,
            3,
          );
        const stop = gravel ? [-4, 24, z] : slide ? [32, 28, z] : [24, 30, z];
        beam('cast', [x, gravel ? 23 : 8, z], stop, 5, 6);
        beam('steel', [x, y - 14, z], stop, 3, 6);
        if (!gravel && !slide) {
          pin('dark', 8, 8, [48, 77, z]);
          pin('amber', 4, 10, [48, 77, z]);
          beam('steel', [x + 4, 47, z], [48, 77, z], 6, 5);
          beam('cast', stop, [x, 26, z], 4, 6);
        }
      }
      box('dark', [2, 18, span * 2], [x + 22, y - 9, 0], 0, -0.51);
      box('steel', [3, 18, span * 2], [x - 22, y - 9, 0], 0, 0.65);
      box('cast', [31, 14, span * 2 + 13], [x, -13, 0], 1);
      if (gravel || slide) {
        const lip = gravel ? -4 : 32,
          low = gravel ? 23 : 28;
        beam('dark', [x + 14, y - 18, 0], [lip, low, 0], 3, span * 2);
        for (const s of [-1, 1]) {
          const z = s * span;
          beam('shell', [x + 8, y - 17, z], [lip, low + 6, z], 12, 4);
          beam('amber', [x + 3, y - 18, z], [lip - 4, low + 8, z], 1.3, 5);
        }
        for (let j = 0; j < 5; j++) {
          const t = j / 5;
          const cx = T.MathUtils.lerp(lip, x + 14, t);
          const cy = T.MathUtils.lerp(low, y - 18, t);
          pin('steel', 2.5, span * 2 + 8, [cx, cy, 0]);
          pin('cast', 1.8, span * 2 + 10, [cx, cy, 0]);
        }
      } else {
        pin('steel', 3, 2 * span + 7, [48, 77, 0]);
        for (const s of [-1, 1]) {
          box('dark', [27, 5, 6], [24, 32, s * 20], 0.7);
          box('amber', [29, 2, 6], [24, 34, s * 20], 0.4);
          pin('steel', 3, 43, [24 + s * 13, 32, 0]);
        }
      }
    },
  );
}

export function oreFeeds(track, kit, ore, stone, seed) {
  const group = new T.Group(),
    bins = [];
  for (const area of ROCKFALLS) {
    const f = track.sample(area.distance);
    const bin = feeder(kit.materials, area);
    bin.position.copy(f.position);
    bin.quaternion.copy(f.quaternion);
    bins.push(bin);
    group.add(bin);
  }

  // Fractured blocks spill from a cut face above the sorting chute. The
  // back wall and scree are one batch, with an open channel between cheeks.
  const shelf = new T.InstancedMesh(stone, ore, 90);
  shelf.name = 'Colossus / fractured limestone bench';
  const transform = new T.Object3D();
  for (let i = 0; i < shelf.count; i++) {
    const lip = i < 42;
    const x = lip ? 45 + seed() * 21 : 98 + seed() * 35;
    const y = lip ? 44 + (x - 45) * 1.14 + seed() * 7 : -95 + seed() * 178;
    const z = (seed() - 0.5) * (lip ? 49 : 112);
    transform.position.set(x, y, z);
    transform.scale
      .set(1.3, 0.9, 1.45)
      .multiplyScalar(lip ? 4 + seed() * 5 : 24 + seed() * 12);
    transform.rotation.set(seed(), seed(), seed());
    transform.updateMatrix();
    shelf.setMatrixAt(i, transform.matrix);
  }
  shelf.castShadow = shelf.receiveShadow = true;
  bins[1].add(shelf);

  // Hold the skip tipped and the breaker jaws open throughout the pour.
  const bucket = createBucket(kit),
    axle = new T.Group(),
    tip = new T.Group();
  axle.position.set(48, 77, 0);
  axle.rotation.y = -Math.PI / 2;
  tip.add(bucket);
  bucket.scale.setScalar(0.285);
  bucket.position.z = 24 * 0.285;
  axle.add(tip);
  bins[2].add(axle);
  const jaws = [-1, 1].map((side) => {
    const arm = fabricate(kit.materials, 'grizzly bars', ({ box }) => {
      for (let j = -3; j <= 3; j++)
        box('steel', [13, 2.6, 2.9], [-side * 6.5, 0, 5 * j], 0.28);
    });
    arm.position.set(24 + side * 13, 32, 0);
    bins[2].add(arm);
    return arm;
  });
  return {
    group,
    update(active, time) {
      const feed = Math.sin((time / ROCK_PERIOD) * Math.PI * 2);
      tip.rotation.x = active ? 0.59 + 0.09 * feed : -0.42;
      jaws.forEach((arm, i) => {
        arm.rotation.z = active ? (i ? 1 : -1) * 1.32 : 0;
      });
    },
  };
}
