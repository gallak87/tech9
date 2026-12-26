import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { framePoint } from '../../../track/frames.js';
import { createCindercoilTrack } from './model.js';
import { createCindercoilRoad } from './production.js';

function instanceBox(mesh, index, basis) {
  const matrix = new T.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return mesh.geometry.boundingBox
    .clone()
    .applyMatrix4(matrix.premultiply(basis));
}

test('each landing beacon overlaps one rail cap and the first lights clear the launch lip', (t) => {
  const track = createCindercoilTrack();
  const road = createCindercoilRoad({ track });
  t.after(() => road.dispose());
  const lights = road.group.getObjectByName(
    'Vent receiving shelf / paired kiln beacons',
  );
  const caps = road.group.getObjectByName('Overhanging kiln-shelf wall caps');
  lights.geometry.computeBoundingBox();
  caps.geometry.computeBoundingBox();
  const { takeoff, landingStart } = track.jumps[0];
  const lip = track.sample(takeoff);
  const landing = track.sample(landingStart);
  // Measure sole overlap in the level receiver's own coordinates.
  const basis = new T.Matrix4()
    .makeRotationFromQuaternion(landing.quaternion)
    .setPosition(landing.position)
    .invert();
  const shelves = Array.from({ length: caps.count }, (_, i) =>
    instanceBox(caps, i, basis),
  );
  const eye = framePoint(track.sample(takeoff - 20), 0, 1);
  const atLip = new T.Plane().setFromNormalAndCoplanarPoint(
    lip.tangent.clone().setY(0).normalize(),
    lip.position,
  );
  assert.equal(lights.count, 6);
  for (let i = 0; i < lights.count; i++) {
    const box = instanceBox(lights, i, basis);
    const supports = shelves.filter((shelf) => shelf.intersectsBox(box));
    assert.equal(supports.length, 1);
    const foot = box.clone().intersect(supports[0]);
    assert.ok(foot.max.y - foot.min.y > 0.05);
    for (const p of [box.min, box.max]) {
      assert.ok(foot.containsPoint(p.clone().setY(foot.min.y)));
      // The full shaft clears a hull drifting past the receiving curb.
      assert.ok(Math.abs(p.x) > track.width / 2 + 4);
      assert.ok(p.z > 0);
    }
    if (i >= 2) continue;
    const matrix = new T.Matrix4();
    lights.getMatrixAt(i, matrix);
    const lamp = new T.Vector3(0, 16, -1.7).applyMatrix4(matrix);
    const crossing = atLip.intersectLine(
      new T.Line3(eye, lamp),
      new T.Vector3(),
    );
    assert.ok(crossing.y > lip.position.y);
  }
});
