import { farmSolids } from './environment/farms.js';
import { highwaySolids } from './environment/works.js';
import * as T from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { visitSkin } from './track/skin.js';
import { fieldSolids, prairieLand } from './environment/land.js';

export function createTornadoCollisionWorld({ track }) {
  const triangles = [],
    targets = [];
  function include(id, g, info, matrix) {
    for (const face of indexedTriangles(
      g.attributes.position.array,
      g.index.array,
      { id, ...info },
      matrix,
      g.attributes.roadCoord,
    ))
      triangles.push(face);
    g.computeBoundingBox();
    const bounds = g.boundingBox.clone();
    if (matrix) bounds.applyMatrix4(matrix);
    targets.push({
      id,
      name: id,
      kind: info.kind,
      min: bounds.min.toArray(),
      max: bounds.max.toArray(),
    });
  }
  visitSkin(
    track,
    (id, g, info) => {
      include(id, g, info);
      g.dispose();
    },
    { collision: true },
  );
  const terrain = new Map();
  for (const face of fieldSolids(track)) {
    triangles.push(face);
    if (!terrain.has(face.id)) terrain.set(face.id, new T.Box3());
    for (const v of face.points)
      terrain.get(face.id).expandByPoint(new T.Vector3(...v));
  }
  for (const [id, box] of terrain)
    targets.push({
      id,
      name: id,
      kind: 'terrain',
      min: box.min.toArray(),
      max: box.max.toArray(),
    });
  const { heightAt } = prairieLand(track);
  const unit = new T.BoxGeometry();
  const solids = [
    ...farmSolids({ track, heightAt }),
    ...highwaySolids(track, heightAt),
  ];
  solids.forEach(({ center, size, quaternion = new T.Quaternion() }, i) => {
    include(
      'prairie-structure-' + i,
      unit,
      { kind: 'structure' },
      new T.Matrix4().compose(center, quaternion, size),
    );
  });
  unit.dispose();
  const world = createCollisionWorld({
    id: 'tornado-solids',
    geometryId: track.geometryVersion + '-prairie-v2',
    version: 1,
    adoptTriangles: true,
    triangles,
  });
  return Object.freeze({ ...world, targets });
}
