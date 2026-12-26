import { visitCrossings } from './environment/crossings.js';
import { visitResortSolids } from './environment/resort.js';
import { BoxGeometry, Matrix4, Vector3 } from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { visitSkin } from './track/skin.js';
import { landscape } from './environment/land.js';

export function createAlpineCollisionWorld({ track }) {
  const triangles = [],
    targets = [];
  function include(id, geometry, info, matrix) {
    const { position, roadCoord } = geometry.attributes;
    for (const t of indexedTriangles(
      position.array,
      geometry.index.array,
      { id, ...info },
      matrix,
      roadCoord,
    ))
      triangles.push(t);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox.clone();
    if (matrix) box.applyMatrix4(matrix);
    targets.push({
      id,
      name: id,
      kind: info.kind,
      min: box.min.toArray(),
      max: box.max.toArray(),
    });
    if (!matrix) geometry.dispose();
  }
  visitSkin(track, include);
  const land = landscape(track);
  land.tiles((id, geo) => include(id, geo, { kind: 'terrain' }), true);
  const unit = new BoxGeometry(),
    scale = new Vector3(),
    matrix = new Matrix4();
  function box(id, position, rotation, w, h, d) {
    include(
      id,
      unit,
      { kind: 'structure' },
      matrix.compose(position, rotation, scale.set(w, h, d)),
    );
  }
  visitResortSolids({ track, ground: land.ground }, box);
  visitCrossings(track, land.ground, box);
  unit.dispose();
  return Object.freeze({
    ...createCollisionWorld({
      id: 'alpine-solids',
      geometryId: track.geometryVersion + '-resort-v1',
      version: 1,
      adoptTriangles: true,
      triangles,
    }),
    targets,
  });
}
