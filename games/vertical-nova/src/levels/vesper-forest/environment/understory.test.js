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
    'Vesper / fluted shoulders and forks',
    'Vesper / foxfire shelves',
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
  const camera = new T.PerspectiveCamera(64, 16 / 9, 0.2, 14000);
  const cover = ['grass_tall', 'fern_a', 'fern_b'].map((name) =>
    world.group.getObjectByName('Vesper / ' + name),
  );
  for (const { geometry, material } of cover) {
    assert.ok(material.map && material.normalMap);
    assert.equal(material.map.colorSpace, T.SRGBColorSpace);
    assert.equal(material.alphaToCoverage, false);
    assert.ok(material.alphaTest > 0);
    const { windWeight } = geometry.attributes;
    assert.ok(windWeight.array.includes(0) && windWeight.array.includes(1));
  }
  function inspect(distance, quality) {
    const { position, tangent, up } = track.sample(distance);
    camera.position.copy(position).addScaledVector(up, 5);
    camera.up.copy(up);
    camera.lookAt(position.addScaledVector(tangent, 35));
    world.update({ camera, dt: 0, settings: { quality } });
    return cover.reduce((sum, mesh) => sum + mesh.count, 0);
  }
  for (const distance of [755, 1870, 6600, 7680]) {
    const low = inspect(distance, 'low');
    assert.ok(low > 0 && inspect(distance, 'high') >= low);
    assert.ok([roots, fronds, ...rocks].every((mesh) => mesh.visible));
    for (const mesh of cover) {
      assert.ok(mesh.count <= mesh.instanceMatrix.count);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        assert.equal(wind.intersectsGeometry(mesh.geometry, matrix), null);
      }
    }
  }
  assert.equal(inspect(4200, 'high'), 0, 'river plants culled over the crown');
});
