import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createHabitatRimGeometry,
  finishHabitatRaceway,
} from '@worldkit/environment/habitat';

test('the civic finishes compose with standard maps and preserve a previous material hook', (t) => {
  const stone = new T.MeshStandardMaterial();
  const rail = new T.MeshStandardMaterial();
  const inlay = new T.MeshStandardMaterial();
  const island = new T.MeshStandardMaterial();
  t.after(() => [stone, rail, inlay, island].forEach((m) => m.dispose()));
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.previous = { value: 42 };
  };
  finishHabitatRaceway({ stone, rail, inlay, island, guideCentre: 14.25 });
  const keys = new Set();
  for (const material of [stone, rail, inlay, island]) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader, null);
    keys.add(material.customProgramCacheKey());
    assert.match(shader.vertexShader, /attribute vec2 roadCoord/);
    assert.match(shader.fragmentShader, /fwidth\(civicCoord/);
    assert.match(shader.fragmentShader, /#include <map_fragment>/);
    assert.match(shader.fragmentShader, /#include <normal_fragment_maps>/);
    if (material === stone) {
      assert.equal(shader.uniforms.previous.value, 42);
      assert.match(shader.fragmentShader, /dFdx\(depth\)/);
      assert.doesNotMatch(shader.fragmentShader, /totalEmissiveRadiance\s*\+=/);
    }
    if (material === inlay) assert.match(shader.fragmentShader, /14\.25000/);
  }
  assert.equal(keys.size, 4);
});

test('the cast civic support wraps over the rail and reaches the load arm without entering the lane', (t) => {
  const support = createHabitatRimGeometry();
  t.after(() => support.dispose());
  support.computeBoundingBox();
  const { min, max } = support.boundingBox;
  assert.ok(min.x >= 0 && max.x > 1.14);
  assert.ok(min.y < -1.1 && max.y > 1.36);
  assert.ok(Math.abs(min.z + max.z) < 1e-6);
  const center = support.boundingBox.getCenter(new T.Vector3());
  const { position, normal } = support.attributes;
  for (let i = 0; i < position.count; i++) {
    const point = new T.Vector3().fromBufferAttribute(position, i);
    const n = new T.Vector3().fromBufferAttribute(normal, i);
    assert.ok(n.dot(point.sub(center)) > 0);
  }
});
