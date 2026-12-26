import * as T from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { visitSkin } from './track/skin.js';
import { visitBellSolids } from './environment/bells.js';
import { visitVillageSolids } from './environment/village.js';
import { landscape, lakeBed } from './environment/land.js';

export function createMomijiCollisionWorld({ track }) {
  const triangles = [],
    targets = [];
  function include(id, geo, info, matrix) {
    for (const face of indexedTriangles(
      geo.attributes.position.array,
      geo.index.array,
      { id, ...info },
      matrix,
      geo.attributes.roadCoord,
    ))
      triangles.push(face);
    geo.computeBoundingBox();
    const box = geo.boundingBox.clone();
    if (matrix) box.applyMatrix4(matrix);
    targets.push({
      id,
      name: id,
      kind: info.kind,
      min: box.min.toArray(),
      max: box.max.toArray(),
    });
  }
  visitSkin(track, (id, geo, info) => {
    include(id, geo, info);
    geo.dispose();
  });
  const land = landscape(track);
  const ground = land.terrain();
  include('valley', ground, { kind: 'terrain' });
  ground.dispose();
  const lake = new T.PlaneGeometry(lakeBed.width, lakeBed.depth, 30, 26)
    .rotateX(-Math.PI / 2)
    .translate(lakeBed.x, land.water, lakeBed.z);
  include('lake', lake, { kind: 'terrain' });
  lake.dispose();
  const unit = new T.BoxGeometry(),
    size = new T.Vector3(),
    matrix = new T.Matrix4();
  function box(id, position, rotation, width, height, depth) {
    matrix.compose(position, rotation, size.set(width, height, depth));
    include(id, unit, { kind: 'structure' }, matrix);
  }
  visitBellSolids(track, box);
  visitVillageSolids(track, box);
  unit.dispose();
  const world = createCollisionWorld({
    id: 'momiji-solids',
    geometryId: track.geometryVersion + '-valley-v1',
    version: 1,
    adoptTriangles: true,
    triangles,
  });
  return Object.freeze({ ...world, targets });
}
