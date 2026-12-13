import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createGardenCluster,
  createGardenMaterial,
  finishGardenPaving,
} from '@worldkit/environment/habitat';

test('planted clusters keep their ground contact and silhouette at reduced cost', (t) => {
  for (const kind of ['cypress', 'wisteria', 'marigold', 'orchard']) {
    const near = createGardenCluster(kind, 47),
      far = createGardenCluster(kind, 47, { distant: true });
    t.after(() => {
      near.dispose();
      far.dispose();
    });
    for (const geometry of [near, far]) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      assert.ok(min.y < 0 && max.y > 1, kind);
      assert.ok(Number.isFinite(geometry.boundingSphere.radius));
      const { position, color, normal, gardenSprig } = geometry.attributes;
      for (const attribute of [position, color, normal, gardenSprig]) {
        assert.equal(attribute.count, position.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      assert.ok(geometry.index.array.every((i) => i < position.count));
    }
    assert.ok(
      Math.abs(near.boundingBox.max.y - far.boundingBox.max.y) < 0.25,
      kind,
    );
    assert.ok(far.index.count < near.index.count * 0.4, kind);
    const sprigs = near.attributes.gardenSprig;
    assert.ok(
      sprigs.array.some((v, i) => i % 3 === 2 && v === 1),
      kind,
    );
    if (kind === 'wisteria' || kind === 'marigold')
      assert.ok(
        sprigs.array.some((v, i) => i % 3 === 2 && v === 2),
        kind,
      );
  }
});

test('seeded garden rows reproduce the same leaf placement and tint', (t) => {
  const a = createGardenCluster('wisteria', 61),
    b = createGardenCluster('wisteria', 61);
  t.after(() => {
    a.dispose();
    b.dispose();
  });
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  assert.deepEqual(a.attributes.color.array, b.attributes.color.array);
});

test('garden shaders keep filtered leaf edges and separate paver coordinates from road space', (t) => {
  const plant = createGardenMaterial();
  const stone = new T.MeshStandardMaterial();
  t.after(() => {
    plant.dispose();
    stone.dispose();
  });
  const foliage = { ...T.ShaderLib.standard, uniforms: {} };
  plant.onBeforeCompile(foliage, null);
  assert.match(foliage.vertexShader, /attribute vec3 gardenSprig/);
  assert.match(foliage.fragmentShader, /fwidth\(stalk.xy\)/);
  assert.match(foliage.fragmentShader, /discard/);
  const oldKey = stone.customProgramCacheKey();
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.prior = { value: 13 };
  };
  finishGardenPaving(stone);
  const paving = { ...T.ShaderLib.standard, uniforms: {} };
  stone.onBeforeCompile(paving, null);
  assert.equal(paving.uniforms.prior.value, 13);
  assert.notEqual(stone.customProgramCacheKey(), oldKey);
  assert.match(paving.vertexShader, /attribute vec2 gardenCoord/);
  assert.doesNotMatch(paving.vertexShader, /roadCoord/);
  assert.match(paving.fragmentShader, /fwidth\(paver\)/);
});
