import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVesperTrack } from '../track/model.js';
import { createVesperEnvironment } from './index.js';
import { createForestRouteClearance } from './clearance.js';
import { allowWorldkitAssetReads } from './asset-test-utils.js';

test('the hanging forest and crown keep their wind envelope outside the whole racing line', async (t) => {
  allowWorldkitAssetReads(t);
  t.mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  const track = createVesperTrack();
  const environment = await createVesperEnvironment({ track });
  t.after(() => environment.dispose());
  environment.group.updateMatrixWorld(true);
  const oak = environment.group.getObjectByName('Vesper / ancient oak');
  const { hangingTrees, colonies } = oak.userData.metrics;
  assert.ok(hangingTrees >= 24, 'a second forest grows on the walls');
  assert.ok(colonies >= 12, 'foxfire grows along the climb');
  const wall = oak.getObjectByName('AncientOak_Heartwood');
  const { foxfire, position } = wall.geometry.attributes;
  assert.equal(foxfire.count, position.count);
  assert.ok(foxfire.array.some((value) => value > 0.2));
  const crown = new T.Box3();
  const wood = createForestRouteClearance(track, { step: 1.5 });
  const leaves = createForestRouteClearance(track, { step: 1.5, margin: 2.4 });
  const matrix = new T.Matrix4();
  let sprays = 0;
  for (const mesh of oak.children) {
    if (!mesh.isInstancedMesh) continue;
    const moving = mesh.name === 'AncientOak_Leaves';
    if (moving) {
      assert.ok(mesh.geometry.attributes.windAnchor);
      crown.union(mesh.boundingBox);
      sprays += mesh.count;
    }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrixWorld);
      const hit = (moving ? leaves : wood).intersectsGeometry(
        mesh.geometry,
        matrix,
      );
      assert.equal(
        hit,
        null,
        `${mesh.name} crosses the road at ${hit?.distance}`,
      );
    }
  }
  assert.ok(
    sprays >= hangingTrees + 20,
    'crown and interior both carry growth',
  );
  assert.ok(crown.max.y > 900, 'leaders rise well above the climbing spiral');
  assert.ok(
    crown.max.x - crown.min.x > 1400,
    'canopy spreads beyond the flared roots',
  );
});
