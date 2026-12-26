import { basin, dockBlocks } from './environment/harbour.js';
import { listBuildings } from './environment/city/lots.js';
import { BoxGeometry, Matrix4 } from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { visitRoad, supports } from './track/structure.js';

export function createNarrowsCollisionWorld({ track }) {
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
  visitRoad(track, (id, geo, info) => {
    include(id, geo, info);
    geo.dispose();
  });
  const box = new BoxGeometry();
  for (const { id, matrix } of supports(track))
    include(id, box, { kind: 'structure' }, matrix);
  for (const [i, { matrix }] of dockBlocks().entries())
    include('quay-' + i, box, { kind: 'structure' }, matrix);
  // Wide misses can reach the buildings beyond the water before recovery.
  for (const { x, z, c, s, w, d, top, front } of listBuildings(track)) {
    if (x < -270 || x > 890 || Math.abs(z - basin.z) > 215) continue;
    const width = 2 * w - 0.9,
      depth = 2 * d - (front ? 11 : 0.9),
      inset = front ? -5 : 0;
    const matrix = new Matrix4().set(
      c * width,
      0,
      s * depth,
      x + s * inset,
      0,
      top,
      0,
      top / 2,
      -s * width,
      0,
      c * depth,
      z + c * inset,
      0,
      0,
      0,
      1,
    );
    include('quay-block-' + targets.length, box, { kind: 'structure' }, matrix);
  }
  box.dispose();
  const ground = new BoxGeometry(1600, 2, 540).translate(360, -1, basin.z);
  include('street', ground, { kind: 'terrain' });
  ground.dispose();
  const harbour = new BoxGeometry(basin.width, 6, basin.depth).translate(
    basin.x,
    basin.height - 3,
    basin.z,
  );
  include('harbour', harbour, { kind: 'terrain' });
  harbour.dispose();
  return {
    ...createCollisionWorld({
      id: 'narrows-solids',
      geometryId: track.geometryVersion + '-harbour-v2',
      version: 1,
      adoptTriangles: true,
      triangles,
    }),
    targets,
  };
}
