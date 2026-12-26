import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { FOREST_MATERIAL_ASSETS } from '@worldkit/environment/forest';
import { createVesperEnvironment } from './index.js';
import { createVesperTrack } from '../track/model.js';
import { allowWorldkitAssetReads } from './asset-test-utils.js';

function watch(resources) {
  const counts = new Map();
  for (const resource of new Set(resources)) {
    counts.set(resource, 0);
    resource.addEventListener('dispose', () =>
      counts.set(resource, counts.get(resource) + 1),
    );
  }
  return counts;
}
function sceneResources(group) {
  const resources = [];
  group.traverse((object) => {
    if (object.isInstancedMesh) resources.push(object);
    if (object.geometry) resources.push(object.geometry);
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of [
      ...materials,
      object.customDepthMaterial,
      object.customDistanceMaterial,
    ]) {
      if (!material) continue;
      resources.push(material);
      for (const key of ['map', 'bumpMap', 'normalMap', 'roughnessMap'])
        if (material[key]) resources.push(material[key]);
    }
  });
  return resources;
}
function assertReleasedOnce(counts) {
  assert.ok(counts.size > 0);
  for (const [resource, count] of counts)
    assert.equal(count, 1, resource.name || resource.type);
}

test('a failed foliage load releases the earlier bark texture and reports the real error', async (t) => {
  const bark = new T.Texture(),
    counts = watch([bark]);
  const cause = new Error('missing foliage');
  let calls = 0;
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => {
    if (++calls === 1) return bark;
    throw cause;
  });
  await assert.rejects(createVesperEnvironment(), (error) => {
    assert.match(error.message, /Living Forest art could not load/);
    assert.equal(error.cause, cause);
    return true;
  });
  assert.equal(calls, 2);
  assertReleasedOnce(counts);
});

test('a failed Sapling forest load releases the earlier caller-owned bark and foliage maps', async (t) => {
  const bark = new T.Texture(),
    foliage = new T.Texture(),
    counts = watch([bark, foliage]);
  const images = [bark, foliage];
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () =>
    images.shift(),
  );
  const cause = new Error('Sapling geometry unavailable');
  t.mock.method(globalThis, 'fetch', async () => {
    throw cause;
  });
  await assert.rejects(createVesperEnvironment(), (error) => error === cause);
  assertReleasedOnce(counts);
});

test('a failed giant bark height load releases its albedo and earlier grove resources', async (t) => {
  allowWorldkitAssetReads(t);
  const maps = Array.from({ length: 3 }, () => new T.Texture());
  const counts = watch(maps);
  const cause = new Error('Ancient bark height unavailable');
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => {
    if (maps.length) return maps.shift();
    throw cause;
  });
  await assert.rejects(
    createVesperEnvironment({ track: createVesperTrack() }),
    (error) => {
      assert.match(error.message, /Ancient oak bark could not load/);
      assert.equal(error.cause, cause);
      return true;
    },
  );
  assertReleasedOnce(counts);
});

test('a failed granite load releases all earlier grove and oak maps', async (t) => {
  allowWorldkitAssetReads(t);
  const cause = new Error('Granite unavailable');
  const counts = new Map();
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async (url) => {
    if (url === FOREST_MATERIAL_ASSETS.rockColor) throw cause;
    const texture = new T.Texture();
    counts.set(texture, 0);
    texture.addEventListener('dispose', () =>
      counts.set(texture, counts.get(texture) + 1),
    );
    return texture;
  });
  await assert.rejects(
    createVesperEnvironment({ track: createVesperTrack() }),
    (error) => error === cause,
  );
  assertReleasedOnce(counts);
});

test('a late construction failure releases loaded maps, partial instances and temporary root geometry', async (t) => {
  allowWorldkitAssetReads(t);
  t.mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  const geometries = new Map(),
    setAttribute = T.BufferGeometry.prototype.setAttribute;
  t.mock.method(T.BufferGeometry.prototype, 'setAttribute', function (...args) {
    if (!geometries.has(this)) {
      geometries.set(this, 0);
      this.addEventListener('dispose', () =>
        geometries.set(this, geometries.get(this) + 1),
      );
    }
    return setAttribute.apply(this, args);
  });
  const cause = new Error('attachment query failed');
  let resources, group;
  const add = T.Group.prototype.add;
  t.mock.method(T.Group.prototype, 'add', function (...objects) {
    if (objects[0].name !== 'Living Forest / rooted road foundations')
      return add.apply(this, objects);
    group = this;
    resources = watch(sceneResources(group));
    throw cause;
  });
  await assert.rejects(
    createVesperEnvironment({ track: createVesperTrack() }),
    (error) => error === cause,
  );
  assert.equal(group.children.length, 0);
  assertReleasedOnce(resources);
  assertReleasedOnce(geometries);
});

test('the complete environment respects inherited reduced motion and owns shared resources once', async (t) => {
  allowWorldkitAssetReads(t);
  t.mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  const camera = new T.PerspectiveCamera();
  camera.position.set(-205, 58, 172);
  const environment = await createVesperEnvironment({
    track: createVesperTrack(),
    view: { camera },
    settings: { quality: 'low', reducedMotion: true },
  });
  const resources = watch(sceneResources(environment.group));
  try {
    const bed = environment.group.getObjectByName(
      'Living Forest / continuous river-cut terrain',
    ).material;
    const banks = environment.group.getObjectByName(
      'Vesper / moss and stepped slate banks',
    ).material;
    assert.equal(banks, bed);
    assert.equal(banks.map.colorSpace, T.SRGBColorSpace);
    assert.equal(banks.normalMap.colorSpace, T.NoColorSpace);
    assert.equal(banks.normalMap.minFilter, T.LinearMipmapLinearFilter);
    environment.group.traverse((mesh) => {
      if (mesh.isMesh && mesh.geometry.attributes.windAnchor)
        assert.equal(mesh.userData.aoExclude, true, mesh.name);
    });
    assert.equal(banks.map.wrapS, T.RepeatWrapping);
    assert.equal(banks.map.wrapT, T.RepeatWrapping);
    assert.equal(banks.map.minFilter, T.LinearMipmapLinearFilter);
    const ancientBark =
      environment.group.getObjectByName('AncientOak_Bark').material;
    const groveBark =
      environment.group.getObjectByName('AncientOak_Twigs').material;
    const heartwood = environment.group.getObjectByName(
      'AncientOak_Heartwood',
    ).material;
    assert.notEqual(ancientBark, groveBark);
    assert.notEqual(ancientBark.map, groveBark.map);
    assert.notEqual(ancientBark.map, heartwood.map);
    assert.equal(ancientBark.map.colorSpace, T.SRGBColorSpace);
    assert.equal(ancientBark.bumpMap.colorSpace, T.NoColorSpace);
    assert.deepEqual(ancientBark.map.repeat.toArray(), [0.125, 0.125]);
    assert.deepEqual(ancientBark.bumpMap.repeat.toArray(), [0.125, 0.125]);
    assert.deepEqual(groveBark.map.repeat.toArray(), [1, 1]);
    assert.deepEqual(heartwood.map.repeat.toArray(), [1, 1]);
    const water = environment.group.getObjectByName(
      'Living Forest / reflective floodplain',
    );
    const time = water.material.uniforms.time.value;
    environment.update({ dt: 1 });
    assert.equal(water.material.uniforms.time.value, time);
    environment.update({
      dt: 1,
      settings: { quality: 'high', reducedMotion: false },
    });
    assert.ok(water.material.uniforms.time.value > time);
    const motionTime = environment.group.userData.metrics.motion.time;
    assert.equal(water.material.uniforms.riverTime.value, motionTime);
    assert.ok(environment.group.userData.metrics.motion.windMeshes >= 11);
    for (const mode of ['paused', 'fly', 'inspection']) {
      environment.update({
        mode,
        dt: 1,
        settings: { quality: 'high', reducedMotion: false },
      });
      assert.equal(environment.group.userData.metrics.motion.time, motionTime);
      assert.equal(water.material.uniforms.riverTime.value, motionTime);
    }
    assert.equal(water.renderTarget.width, 768);
    environment.update({
      dt: 0,
      settings: { quality: 'low', reducedMotion: true },
    });
    assert.equal(water.renderTarget.width, 512);
    for (const mesh of environment.group.children.filter(
      (object) => object.isInstancedMesh,
    )) {
      assert.ok(mesh.count <= mesh.instanceMatrix.count);
      assert.ok(mesh.boundingSphere);
    }
  } finally {
    environment.dispose();
    environment.dispose();
  }
  environment.update({ dt: 1 });
  assert.equal(environment.group.children.length, 0);
  assertReleasedOnce(resources);
});
