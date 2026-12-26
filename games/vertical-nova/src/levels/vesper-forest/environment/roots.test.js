import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVesperTrack } from '../track/model.js';
import { createVesperEnvironment } from './index.js';
import { allowWorldkitAssetReads } from './asset-test-utils.js';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../../physics/collision-world.js';

test('the complete fixed oak and both sets of root supports leave room for a full-width chase-camera sweep', async (t) => {
  allowWorldkitAssetReads(t);
  t.mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  const track = createVesperTrack();
  const environment = await createVesperEnvironment({ track });
  t.after(() => environment.dispose());
  const roots = environment.group.getObjectByName(
    'Living Forest / rooted road foundations',
  );
  assert.ok(roots.userData.attachments.length > 30);
  environment.group.updateMatrixWorld(true);
  const oak = environment.group.getObjectByName('Vesper / ancient oak');
  assert.ok(oak.userData.metrics.attachments.length >= 18);
  const { entry, exit } = track.landmarks.hollow;
  for (const s of oak.userData.metrics.attachments)
    assert.ok(s >= entry && s < exit);
  const triangles = [
    roots,
    ...oak.children.filter((mesh) => !mesh.isInstancedMesh),
  ].flatMap((mesh) =>
    indexedTriangles(
      mesh.geometry.attributes.position.array,
      mesh.geometry.index.array,
      { id: mesh.name, kind: 'structure' },
      mesh.matrixWorld,
    ),
  );
  const world = createCollisionWorld({
    id: 'forest-structural-clearance',
    version: 1,
    geometryId: 'actual-rendered-roots-and-hollow',
    triangles,
    adoptTriangles: true,
  });
  t.after(() => world.dispose());
  const pose = (s) => {
    const f = track.sample(s);
    return {
      position: f.position.clone().addScaledVector(f.up, 12.5),
      quaternion: f.quaternion,
    };
  };
  const hull = { halfWidth: track.width / 2 + 4, hover: 13.5, halfLength: 2 };
  for (let s = 0; s < track.length; s += 4) {
    const hit = world.sweepHull(pose(s), pose(s + 4), hull);
    assert.equal(
      hit,
      null,
      `support/hollow crosses driving/camera space at ${s}m: ${hit?.shape.id}`,
    );
  }
});
