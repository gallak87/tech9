import { citySolids } from './environment/city.js';
import { landmarkSolids } from './environment/landmarks.js';
import { createWorksSolids } from './environment/works.js';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { createNightweirRoad } from './track/road.js';

const worlds = new WeakMap();
export function createNightweirCollisionWorld({ track }) {
  if (worlds.has(track)) return worlds.get(track);
  const triangles = [],
    targets = [];
  function collectSolid({ name, geometry, matrix, ...info }) {
    const positions = geometry.attributes.position.array,
      indices =
        geometry.index?.array ??
        Array.from({ length: positions.length / 3 }, (_, i) => i);
    const id = 'nightweir-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    for (const triangle of indexedTriangles(
      positions,
      indices,
      { id, ...info },
      matrix,
      geometry.attributes.roadCoord,
    ))
      triangles.push(triangle);
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox.clone();
    if (matrix) bounds.applyMatrix4(matrix);
    targets.push({
      id,
      name,
      kind: info.kind,
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    });
  }
  const road = createNightweirRoad({ track, collectSolid });
  road.dispose();
  citySolids(track, collectSolid);
  landmarkSolids(track, collectSolid);
  for (const t of createWorksSolids(track, targets)) triangles.push(t);
  const world = createCollisionWorld({
    id: 'nightweir-sprint-solids',
    version: 5,
    geometryId: track.geometryVersion + ':power-v1',
    triangles,
    adoptTriangles: true,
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
