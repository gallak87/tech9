import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  applyForestPatina,
  bakeFoxfire,
  createBracketGeometry,
  createBracketMaterial,
  createHeartwoodMaterial,
} from '@worldkit/environment/living-forest';

test('shelf geometry embeds its foot behind the anchor and the wall catches only nearby light', () => {
  const point = new T.Vector3(45, 10, -20);
  const normal = new T.Vector3(1, 0, 0);
  const radius = 4;
  const shelf = createBracketGeometry({ point, normal, radius });
  shelf.computeBoundingBox();
  assert.ok(
    shelf.boundingBox.min.x < point.x && shelf.boundingBox.max.x > point.x,
  );
  assert.equal(shelf.attributes.color.count, shelf.attributes.position.count);
  assert.ok(
    shelf.index.array.every((i) => i < shelf.attributes.position.count),
  );
  const bracket = createBracketMaterial();
  assert.ok(bracket.vertexColors);
  const wall = new T.BufferGeometry();
  wall.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, 0, 0, 0, 5, 0, 0, 40], 3),
  );
  const wood = new T.MeshStandardMaterial();
  const relief = new T.Texture();
  const inner = createHeartwoodMaterial({ wood, relief });
  const mesh = new T.Mesh(wall, inner);
  mesh.position.copy(point);
  mesh.updateMatrixWorld();
  bakeFoxfire(mesh, [{ point, radius }]);
  const [atFoot, near, far] = wall.attributes.foxfire.array;
  assert.ok(near > atFoot && near <= 1);
  assert.equal(far, 0);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  inner.onBeforeCompile(shader);
  assert.equal(shader.uniforms.plates.value, relief);
  assert.match(shader.vertexShader, /attribute float foxfire/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance=timber/);
  for (const resource of [wall, wood, inner, relief, shelf, bracket])
    resource.dispose();
});

test('joined bark, ordinary bark and leaf cards use distinct cached programs', () => {
  const variants = new Set();
  for (const options of [{}, { trunk: true }, { foliage: true }]) {
    const mat = new T.MeshStandardMaterial();
    applyForestPatina(mat, options);
    variants.add(mat.customProgramCacheKey());
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    mat.onBeforeCompile(shader);
    assert.ok(shader.vertexShader.includes('groveP='));
    assert.equal(
      shader.fragmentShader.includes('vec3 plates='),
      Boolean(options.trunk),
    );
    assert.equal(
      shader.fragmentShader.includes('reflectedLight.directSpecular*='),
      Boolean(options.foliage),
    );
    mat.dispose();
  }
  assert.equal(variants.size, 3);
});
