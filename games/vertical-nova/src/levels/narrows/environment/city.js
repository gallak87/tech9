import * as T from 'three';
import { disposeGroup } from '../../../pickups/geometry.js';
import { listBuildings } from './city/lots.js';
import { facadeMaterial } from './city/facade.js';
import { createStreets } from './city/streets.js';
import { buildBlocks } from './city/blocks.js';

export function createCity(track, signs, grain) {
  const group = new T.Group(),
    clock = { value: 0 };
  group.name = 'Narrows / Kowloon city blocks';
  let seed = 87263;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function dispose() {
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    disposeGroup(group);
    group.clear();
  }
  try {
    const lots = listBuildings(track);
    const batches = buildBlocks(
      group,
      lots,
      facadeMaterial(signs, clock),
      random,
    );
    group.add(createStreets(clock, grain));
    return {
      group,
      dispose,
      update(seconds, frame) {
        clock.value = seconds;
        const eye = frame.camera?.position;
        if (!eye) return;
        for (const { mesh, limit } of batches) {
          const { center, radius } = mesh.boundingSphere;
          mesh.visible = eye.distanceToSquared(center) < (radius + limit) ** 2;
        }
      },
    };
  } catch (e) {
    dispose();
    throw e;
  }
}
