import { mineralGeometries } from './environment/root-crown.js';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { createWorldspireRoad } from './track/road.js';
const worlds = new WeakMap();
export function createWorldspireCollisionWorld({ track }) {
  if (worlds.has(track)) return worlds.get(track);
  const triangles = [],
    targets = [];
  function collectSolid({ name, geometry, matrix, ...info }) {
    const positions = geometry.attributes.position.array,
      indices =
        geometry.index?.array ??
        Array.from({ length: positions.length / 3 }, (_, i) => i);
    const id = 'worldspire-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    for (const triangle of indexedTriangles(
      positions,
      indices,
      { id, ...info },
      matrix,
      geometry.attributes.roadCoord,
    ))
      triangles.push(triangle);
    geometry.computeBoundingBox();
    const bounds = matrix
      ? geometry.boundingBox.clone().applyMatrix4(matrix)
      : geometry.boundingBox;
    targets.push({
      id,
      name,
      kind: info.kind,
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    });
  }
  const road = createWorldspireRoad({ track, collectSolid });
  road.dispose();
  mineralGeometries(track, (name, geometry) => {
    collectSolid({ name, geometry, kind: 'structure' });
    geometry.dispose();
  });
  const world = createCollisionWorld({
    id: 'worldspire-sprint-solids',
    version: 3,
    geometryId: track.geometryVersion + ':hollow-mountain-v1',
    triangles,
  });
  const owner = {
    ...world,
    targets,
    dispose() {
      worlds.delete(track);
      world.dispose();
    },
  };
  worlds.set(track, owner);
  return owner;
}
