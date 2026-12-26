import * as T from 'three';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../physics/collision-world.js';
import { visitSkin } from './track/skin.js';
import { span } from './bridges.js';
import {
  visitBridgeMasonry,
  hingeHousing,
} from './environment/bridge-solids.js';
import { coastGeometry, piers } from './environment/terrain.js';
import { townLots } from './environment/town/lots.js';
import { costaLand } from './environment/land.js';

export function createCostaCollisionWorld({ track }) {
  const triangles = [],
    targets = [];
  function add(id, geo, info, matrix) {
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
  visitSkin(track, (id, geo, info, moving) => {
    if (!moving) add(id, geo, info);
    geo.dispose();
  });
  const cliffs = coastGeometry(track);
  add('headland', cliffs, { kind: 'terrain' });
  cliffs.dispose();
  const sea = new T.PlaneGeometry(1850, 5370, 25, 65)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, 1840);
  add('sea', sea, { kind: 'terrain' });
  sea.dispose();
  const unit = new T.BoxGeometry();
  for (const { id, matrix } of piers(track))
    add(id, unit, { kind: 'structure' }, matrix);
  const scale = new T.Vector3(),
    matrix = new T.Matrix4(),
    identity = new T.Quaternion();
  function structuralBox(id, position, rotation, width, height, depth) {
    matrix.compose(position, rotation, scale.set(width, height, depth));
    add(id, unit, { kind: 'structure' }, matrix);
  }
  visitBridgeMasonry(track, structuralBox);
  for (const j of track.bridges) {
    const origin = track.sample(j.takeoff - span).position;
    for (const side of [-1, 1]) {
      const { x, boxes } = hingeHousing(side);
      for (const [index, [y, z, w, h, d]] of boxes.entries()) {
        structuralBox(
          'hinge-' + j.id + '-' + side + '-' + index,
          new T.Vector3(x, y, z).add(origin),
          identity,
          w,
          h,
          d,
        );
      }
    }
  }
  const lots = townLots(track, costaLand(track));
  for (const [index, p] of lots.entries()) {
    const top = p.y + p.height;
    const m = new T.Matrix4()
      .makeRotationY(p.yaw)
      .scale(new T.Vector3(p.width, top - p.bottom, p.depth));
    m.setPosition(p.x, (top + p.bottom) / 2, p.z);
    add('terrace-' + index, unit, { kind: 'structure' }, m);
  }
  unit.dispose();
  const world = createCollisionWorld({
    id: 'costa-solids',
    geometryId: track.geometryVersion + '-riviera-v3',
    version: 1,
    adoptTriangles: true,
    triangles,
  });
  return Object.freeze({ ...world, targets });
}
