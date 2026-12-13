import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createSapMaterial,
  createSapCoatingMaterial,
  createSapPoolMaterial,
} from '@worldkit/environment/living-forest';

test('sap drops, coat and meniscus stay in the opaque and transparent passes without transmission', (t) => {
  const time = { value: 2.3 },
    inverse = { value: new T.Matrix4() },
    lower = { value: -0.14 },
    height = { value: 1.8 };
  const drops = createSapMaterial(),
    coat = createSapCoatingMaterial({ time, inverse, lower, height }),
    pool = createSapPoolMaterial({ time });
  t.after(() => [drops, coat, pool].forEach((m) => m.dispose()));
  assert.equal(drops.transparent, false);
  for (const m of [coat, pool]) {
    assert.equal(m.transparent, true);
    assert.equal(m.depthWrite, false);
  }
  for (const m of [drops, coat]) {
    assert.equal(m.transmission, 0);
    const shader = { ...T.ShaderLib.physical, uniforms: {} };
    m.onBeforeCompile(shader);
    for (const code of [shader.vertexShader, shader.fragmentShader]) {
      assert.doesNotMatch(code, /\S[^\n]*#(?:define|include)\b/);
    }
    if (m === coat) {
      assert.equal(shader.uniforms.sapInverse, inverse);
      assert.equal(shader.uniforms.sapLower, lower);
      assert.equal(shader.uniforms.sapHeight, height);
      assert.equal(shader.uniforms.sapFilmTime, pool.uniforms.sapTime);
      time.value = 0;
      assert.equal(shader.uniforms.sapFilmTime.value, 0);
    }
  }
});

test('sap coatings reject invalid space, span and time data', () => {
  for (const options of [
    { inverse: { value: 0 } },
    { lower: { value: NaN } },
    { height: { value: 0 } },
    { time: 2 },
  ]) {
    assert.throws(() => createSapCoatingMaterial(options), TypeError);
  }
  assert.throws(
    () => createSapPoolMaterial({ time: { value: Infinity } }),
    TypeError,
  );
});
