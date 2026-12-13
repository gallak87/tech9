import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createVolcanicMaterials,
  createVolcanicHighlands,
  createBasaltField,
  createLavaPool,
  createLavaBank,
  createKilnMaterials,
} from '@worldkit/environment/volcanic';

test('a field of columnar basalt is deterministic, closed and planted on its foot', () => {
  function build(seed) {
    const field = createBasaltField(seed);
    field.column(1, -12, 3, 6, 44, 9, -2, 0.18);
    return field.geometry();
  }
  const geometry = build(73);
  const pos = geometry.attributes.position;
  assert.deepEqual(pos.array, build(73).attributes.position.array);
  assert.notDeepEqual(pos.array, build(74).attributes.position.array);
  assert.equal(geometry.boundingBox.min.y, -12);
  assert.ok(geometry.boundingBox.max.y <= 32);
  for (const attribute of Object.values(geometry.attributes))
    assert.ok(attribute.array.every(Number.isFinite));
  const keys = Array.from({ length: pos.count }, (_, i) =>
    [pos.getX(i), pos.getY(i), pos.getZ(i)].join(','),
  );
  const edges = new Set();
  for (let i = 0; i < pos.count; i++) {
    const a = keys[i],
      b = keys[i % 3 === 2 ? i - 2 : i + 1];
    assert.notEqual(a, b);
    if (!edges.delete(b + '>' + a)) edges.add(a + '>' + b);
  }
  assert.equal(edges.size, 0);
  assert.throws(
    () => createBasaltField(7).column(0, 0, 0, 2, -1, 4),
    RangeError,
  );
});

test('the cooling bank rises through the pool edge, then reaches the basin floor', () => {
  const { basalt, lava } = createVolcanicMaterials();
  const pool = createLavaPool(100, 69, lava);
  const bank = createLavaBank(pool.geometry, basalt, 84);
  bank.geometry.computeBoundingBox();
  const { min, max } = bank.geometry.boundingBox;
  assert.equal(min.y, -84);
  assert.ok(max.y > 0);
  assert.equal(bank.material, basalt);
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32;
    const ray = new T.Raycaster(
      new T.Vector3(100 * Math.cos(a), 10, 69 * Math.sin(a)),
      new T.Vector3(0, -1, 0),
    );
    assert.ok(ray.intersectObject(bank).length > 0);
  }
  bank.geometry.dispose();
  pool.geometry.dispose();
  lava.dispose();
  basalt.dispose();
});

test('volcanic highlands join across the wrap and borrow their rock texture', () => {
  const light = new T.Vector3(1, 1, 0);
  const rockTexture = { value: new T.Texture() };
  const { geometry, material } = createVolcanicHighlands({
    radius: 1250,
    height: 540,
    seed: 31,
    haze: '#847a91',
    sunDirection: light,
    rockTexture,
  });
  assert.equal(material.uniforms.basalt, rockTexture);
  const count = geometry.attributes.position.count;
  for (const attribute of Object.values(geometry.attributes))
    assert.ok(attribute.array.every(Number.isFinite));
  assert.ok(geometry.index.array.every((i) => i < count));
  assert.ok(geometry.index.array.slice(-6).some((i) => i < 50));
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox.min.y < 0 && geometry.boundingBox.max.y > 220);
  assert.equal(light.lengthSq(), 2);
  geometry.dispose();
  material.dispose();
  rockTexture.value.dispose();
});

test('ceramic cassettes bind changing heat sources without recompiling or affecting neutral builds', () => {
  const heat = [new T.Vector2(15, 0)];
  const fired = createKilnMaterials({ heat });
  const neutral = createKilnMaterials({ shape: true });
  for (const plate of fired.panels) {
    const shader = {
      ...T.ShaderLib[plate.isMeshPhysicalMaterial ? 'physical' : 'standard'],
      uniforms: {},
    };
    plate.onBeforeCompile(shader);
    assert.equal(shader.uniforms.kilnHeat.value, heat);
    heat[0].set(-3, 1);
    assert.equal(shader.uniforms.kilnHeat.value[0].x, -3);
  }
  for (const plate of neutral.panels)
    assert.equal(plate.onBeforeCompile, T.Material.prototype.onBeforeCompile);
  for (const finish of [fired, neutral])
    finish.materials.forEach((material) => material.dispose());
});
