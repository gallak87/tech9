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
  for (let s = 10; s < track.length; s += 20) {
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
