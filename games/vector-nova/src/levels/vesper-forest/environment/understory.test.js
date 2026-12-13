import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVesperEnvironment } from './index.js';
import { createVesperTrack } from '../track/model.js';
import { createForestRouteClearance } from './clearance.js';
import { createForestTerrain } from './terrain.js';
import { allowWorldkitAssetReads } from './asset-test-utils.js';

test('Vesper roots, slate beds and moving fronds stay planted outside the swept course', async (t) => {
  allowWorldkitAssetReads(t);
  t.mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  const track = createVesperTrack();
  const terrain = createForestTerrain(track);
  t.after(() => terrain.dispose());
  const world = await createVesperEnvironment({
    track,
    settings: { quality: 'low' },
  });
  t.after(() => world.dispose());
  const clear = createForestRouteClearance(track);
  const wind = createForestRouteClearance(track, {
    margin: world.group.userData.metrics.motion.maxOffset,
  });
  for (const name of [
    'Vesper / folded bark around the cut',
    'Vesper / heartwood colonies',
  ]) {
    const object = world.group.getObjectByName(name);
    assert.ok(object?.geometry.index.count > 900, name);
    assert.equal(clear.intersectsGeometry(object.geometry), null, name);
  }
  const field = world.group.getObjectByName('AncientOak_Heartwood').geometry
    .attributes.foxfire;
  assert.ok(
    field.array.some((value) => value > 0) &&
      field.array.every((value) => value >= 0 && value <= 1),
  );
  const roots = world.group.getObjectByName(
    'Living Forest / scalloped grove buttresses',
  );
  const fronds = world.group.getObjectByName(
    'Living Forest / curled bank fronds',
  );
  const rocks = world.group.children.filter(
    (mesh) => mesh.name === 'Living Forest / mossy slate outcrops',
  );
  assert.equal(clear.intersectsGeometry(roots.geometry), null);
  assert.ok(fronds.count > 0);
  assert.ok(
    (roots.geometry.index.count + fronds.geometry.index.count * fronds.count) /
      3 <=
      60000,
  );
  const matrix = new T.Matrix4(),
    point = new T.Vector3();
  for (let i = 0; i < fronds.count; i++) {
    fronds.getMatrixAt(i, matrix);
    point.setFromMatrixPosition(matrix);
    assert.ok(point.y < terrain.surfaceHeight(point.x, point.z));
    assert.equal(wind.intersectsGeometry(fronds.geometry, matrix), null);
  }
  assert.ok(rocks.length > 0);
  for (const mesh of rocks) {
    const { geometry } = mesh;
    const vertices = geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      assert.equal(clear.intersectsGeometry(geometry, matrix), null);
      let top = -Infinity;
      for (let j = 0; j < vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
        const height = point.y - terrain.surfaceHeight(point.x, point.z);
        if (vertices.getY(j) === geometry.boundingBox.min.y)
          assert.ok(height < 0, 'slate foot above soil');
        top = Math.max(top, height);
      }
      assert.ok(top > 0, 'buried outcrop');
    }
  }
  for (const quality of ['low', 'high']) {
    world.update({ dt: 0, settings: { quality } });
    assert.ok([roots, fronds, ...rocks].every((mesh) => mesh.visible));
  }
});
