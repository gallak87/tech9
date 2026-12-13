import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createWorksQuarryMaterial,
  quarryRidgeRelief,
} from '@worldkit/environment/industrial';

test('quarry erosion stays on the supplied low plain and breaks long mountain ridges continuously', () => {
  const samples = [];
  for (let i = -160; i <= 160; i++) {
    const x = 65 * i,
      z = 1170;
    for (const height of [-72, 0, 125])
      assert.equal(quarryRidgeRelief(x, z, height), 0);
    const relief = quarryRidgeRelief(x, z, 1500);
    assert.equal(quarryRidgeRelief(x, z, 1500), relief);
    assert.ok(Math.abs(quarryRidgeRelief(x + 0.0001, z, 1500) - relief) < 0.01);
    assert.ok(Math.abs(relief) < 330);
    samples.push(relief);
  }
  assert.ok(Math.max(...samples) - Math.min(...samples) > 200);
});

test('quarry stone projects through the borrowed map with one atmosphere and no UV dependency', () => {
  const material = createWorksQuarryMaterial();
  const shader = { ...T.ShaderLib.standard };
  material.onBeforeCompile(shader);
  assert.equal(material.fog, false);
  assert.match(shader.vertexShader, /quarryPoint=\(modelMatrix/);
  assert.doesNotMatch(shader.fragmentShader, /#include <map_fragment>/);
  assert.match(shader.fragmentShader, /texture2D\(map,/);
  assert.match(shader.fragmentShader, /dFdx\(relief\)/);
  assert.match(shader.fragmentShader, /float haze=/);
  material.dispose();
});
