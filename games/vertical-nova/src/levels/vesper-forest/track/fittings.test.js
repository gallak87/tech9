import { createSurfaceProjector } from '../../../pickups/surface-projector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVesperTrack } from './model.js';
import { createVesperRoad } from './road.js';

test('Vesper bronze saddles grip the rolled rails without narrowing the apron or entering flight gaps', (t) => {
  const track = createVesperTrack();
  const road = createVesperRoad({ track });
  t.after(() => road.dispose());
  road.group.updateMatrixWorld(true);
  const rails = road.group.children.filter(
    (mesh) => mesh.userData.collisionSolid?.kind === 'rail',
  );
  const sockets = road.group.getObjectByName('Bronze rail saddles');
  assert.equal(sockets.userData.collisionSolid, false);
  const matrix = new T.Matrix4();
  const ray = new T.Raycaster();
  const position = sockets.geometry.attributes.position;
  const point = new T.Vector3();
  let index = 0;
  // The joint spacing and offset match the inlaid splines on the running surface.
  for (let s = 20; s < track.length; s += 40) {
    if (track.isGap(s - 3) || track.isGap(s + 3)) continue;
    for (const side of [-1, 1]) {
      sockets.getMatrixAt(index++, matrix);
      ray.set(
        new T.Vector3(0.68, 1.86, 0).applyMatrix4(matrix),
        new T.Vector3(0, -1, 0).transformDirection(matrix),
      );
      const hit = ray.intersectObjects(rails, false)[0];
      assert.ok(hit && hit.distance < 0.8, `missing rail at ${s}m`);
      const frames = new Map();
      for (let i = 0; i < position.count; i++) {
        const distance = s + side * position.getZ(i);
        if (!frames.has(distance)) {
          assert.ok(!track.isGap(distance));
          frames.set(distance, track.sample(distance));
        }
        const frame = frames.get(distance);
        point.fromBufferAttribute(position, i).applyMatrix4(matrix);
        const lateral = point.sub(frame.position).dot(frame.right) * side;
        assert.ok(lateral >= track.width / 2, `intruding saddle at ${s}m`);
      }
    }
  }
  assert.equal(index, sockets.count);
});

test('eight Crown lanterns taper down the receiver and keep the full apron clear', (t) => {
  const track = createVesperTrack();
  const road = createVesperRoad({ track });
  t.after(() => road.dispose());
  const { landingStart } = track.jumps[0];
  const frame = track.sample(landingStart + 10);
  const matrix = new T.Matrix4();
  const point = new T.Vector3();
  for (const role of ['heartwood', 'seed', 'gold']) {
    const mesh = road.group.getObjectByName('Crown lantern ' + role);
    assert.equal(mesh.count, 8);
    assert.equal(mesh.userData.collisionSolid.kind, 'structure');
    const attribute = mesh.geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      let high = 0;
      for (let k = 0; k < attribute.count; k++) {
        point
          .fromBufferAttribute(attribute, k)
          .applyMatrix4(matrix)
          .sub(frame.position);
        const y = point.dot(frame.up);
        if (y >= -0.01)
          assert.ok(Math.abs(point.dot(frame.right)) >= track.width / 2 + 0.1);
        assert.ok(point.dot(frame.tangent) > -10);
        high = Math.max(high, y);
      }
      if (role === 'seed')
        assert.ok(Math.abs(high - [96, 65, 33, 16][Math.floor(i / 2)]) < 0.01);
    }
  }
});

test('the raised Vector strip stays welded across the rolling crown triangles', (t) => {
  const track = createVesperTrack();
  const road = createVesperRoad({ track });
  t.after(() => road.dispose());
  road.group.updateMatrixWorld(true);
  const strip = createSurfaceProjector(
    track,
    road.group.children.filter((mesh) => mesh.userData.drivingSurface),
  ).geometry(
    [
      [
        [-9, 5706],
        [9, 5706],
        [9, 5774],
        [-9, 5774],
      ],
    ],
    0.07,
  );
  t.after(() => strip.dispose());
  const { position, roadCoord } = strip.attributes;
  const locations = new Map();
  let joins = 0;
  for (let i = 0; i < position.count; i++) {
    const id = [roadCoord.getX(i), roadCoord.getY(i)].join(',');
    const p = new T.Vector3().fromBufferAttribute(position, i);
    if (locations.has(id)) {
      assert.ok(p.distanceTo(locations.get(id)) < 1e-5, 'separated at ' + id);
      joins++;
    }
    locations.set(id, p);
  }
  assert.ok(joins > 100);
});
