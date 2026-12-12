import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createGlasswakeTrack } from './model.js';
import { buildGlasswakeRoad } from './production.js';

test('both ends of every navigation shoe reach the actual plinth through the roll', (t) => {
  const road = buildGlasswakeRoad(createGlasswakeTrack());
  t.after(() => road.dispose());
  const rails = road.group.getObjectsByProperty(
    'name',
    'Low cobalt blade plinth',
  );
  const blades = road.group.getObjectByName(
    'Tall blue blade fins with dark outer thickness',
  );
  const shoes = road.group.getObjectByName(
    'Amber-white low navigation fittings',
  );
  assert.equal(shoes.count, blades.count);
  const matrix = new T.Matrix4();
  const bladeMatrix = new T.Matrix4();
  const ray = new T.Raycaster();
  shoes.geometry.computeBoundingBox();
  const { min, max } = shoes.geometry.boundingBox;
  for (let i = 0; i < shoes.count; i++) {
    shoes.getMatrixAt(i, matrix);
    blades.getMatrixAt(i, bladeMatrix);
    assert.ok(matrix.equals(bladeMatrix));
    for (const z of [min.z, max.z]) {
      const foot = new T.Vector3(0, min.y, z).applyMatrix4(matrix);
      ray.ray.origin.set(0, max.y, z).applyMatrix4(matrix);
      ray.ray.direction.subVectors(foot, ray.ray.origin);
      ray.far = ray.ray.direction.length();
      ray.ray.direction.normalize();
      assert.ok(
        ray.intersectObjects(rails, false).length,
        `shoe ${i} end ${z} floats`,
      );
    }
  }
});
