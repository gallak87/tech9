import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createSolarLookout,
  createThermalFootprint,
} from '@worldkit/environment/industrial';

test('lookout height moves the foundation while retaining the radiator pivot and inhabited drum', (t) => {
  for (const mastHeight of [190, 420]) {
    const parts = createSolarLookout({ mastHeight });
    const bounds = {};
    let triangles = 0;
    for (const { kind, geometry } of parts) {
      t.after(() => geometry.dispose());
      assert.ok(!bounds[kind]);
      assert.equal(geometry.index, null);
      const { position, uv, normal } = geometry.attributes;
      for (const attribute of [position, normal, uv]) {
        assert.equal(attribute.count, position.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      const triangle = new T.Triangle();
      for (let i = 0; i < position.count; i += 3) {
        triangle.setFromAttributeAndIndices(position, i, i + 1, i + 2);
        assert.ok(triangle.getArea() > 0);
        triangles++;
      }
      geometry.computeBoundingBox();
      bounds[kind] = geometry.boundingBox;
    }
    assert.equal(Object.keys(bounds).length, 6);
    assert.ok(triangles < 5000);
    assert.equal(bounds.graphite.min.y, -mastHeight);
    assert.ok(bounds.copper.max.x > 110 && bounds.copper.max.y > 80);
    assert.ok(bounds.copper.min.x > -20);
    assert.ok(
      bounds.window.min.y > 0 && bounds.window.max.y < bounds.amber.max.y,
    );
  }
  assert.throws(() => createSolarLookout({ mastHeight: 0 }), RangeError);
});

test('adjacent thermal films retain independent contact and animation state', (t) => {
  const hot = createThermalFootprint({ span: 36, cooling: false });
  const cool = createThermalFootprint({ span: 48, cooling: true });
  t.after(() => {
    hot.dispose();
    cool.dispose();
  });
  for (const film of [hot, cool]) {
    assert.ok(film.transparent);
    assert.equal(film.depthWrite, false);
    assert.equal(film.forceSinglePass, true);
  }
  hot.uniforms.strength.value = 1;
  hot.uniforms.flow.value = 5;
  assert.equal(cool.uniforms.flow.value, 0);
  assert.equal(cool.uniforms.strength.value, 0);
  assert.equal(cool.uniforms.span.value, 48);
  assert.ok(cool.uniforms.cooling.value);
  assert.equal(hot.uniforms.cooling.value, false);
});
