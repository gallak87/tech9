import * as T from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { visitSkin } from './track/skin.js';
import { foundations } from './environment/foundations.js';

export function createJackpotCollisionWorld({ track }) {
  const triangles = [],
    targets = [];
  function include(id, geo, info, matrix) {
    const faces = indexedTriangles(
      geo.attributes.position.array,
      geo.index.array,
      { id, ...info },
      matrix,
      geo.attributes.roadCoord,
    );
    for (const face of faces) triangles.push(face);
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
  const floor = new T.PlaneGeometry(3200, 3400, 40, 44)
    .rotateX(-Math.PI / 2)
    .translate(700, 0, -100);
  include('promenade', floor, { kind: 'terrain' });
  floor.dispose();
  const unit = new T.BoxGeometry();
  for (const { id, matrix } of foundations(track))
    include(id, unit, { kind: 'structure' }, matrix);
  unit.dispose();
  const world = createCollisionWorld({
    id: 'jackpot-solids',
    geometryId: track.geometryVersion + '-boulevard-v1',
    version: 1,
    adoptTriangles: true,
    triangles,
  });
  return Object.freeze({ ...world, targets });
}
