import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createKilnBeacon } from '@worldkit/environment/volcanic';

test('kiln beacon stands on its sole and exposes a lit front from the approach', (t) => {
  const { geometry, material } = createKilnBeacon();
  t.after(() => {
    geometry.dispose();
    material.dispose();
  });
  const { position, normal, color, kilnHeat } = geometry.attributes;
  for (const attribute of [position, normal, color, kilnHeat]) {
    assert.equal(attribute.count, position.count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  assert.equal(min.y, 0);
  assert.equal(max.y, 20);
  assert.ok(min.x >= -1.8 && max.x <= 1.8 && min.z >= -2.8 && max.z <= 2.8);
  for (let i = 0; i < normal.count; i++)
    assert.ok(new T.Vector3().fromBufferAttribute(normal, i).lengthSq() > 0.99);
  const mesh = new T.Mesh(geometry, material);
  const front = new T.Raycaster(
    new T.Vector3(0, 17, -20),
    new T.Vector3(0, 0, 1),
  );
  const hit = front.intersectObject(mesh)[0];
  assert.ok(kilnHeat.getX(hit.face.a) > 1);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  assert.notEqual(shader.fragmentShader, T.ShaderLib.standard.fragmentShader);
  assert.notEqual(shader.vertexShader, T.ShaderLib.standard.vertexShader);
});
