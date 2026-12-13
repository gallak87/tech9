import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  bindWorksDeck,
  createIndustrialFinish,
} from '@worldkit/environment/industrial';

test('working beds and folded rims share the steel substrate with distinct vertex inputs', (t) => {
  const finish = createIndustrialFinish();
  t.after(() => finish.dispose());
  const keys = new Set();
  for (const [rim, haulLanes] of [
    [false, false],
    [true, false],
    [false, true],
  ]) {
    const material = new T.MeshStandardMaterial();
    t.after(() => material.dispose());
    bindWorksDeck(material, finish, { rim, haulLanes, halfWidth: 36 });
    keys.add(material.customProgramCacheKey());
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader, null);
    assert.equal(shader.uniforms.industrialDetail.value, null);
    assert.match(shader.vertexShader, /attribute vec2 roadCoord/);
    assert.equal(
      shader.vertexShader.includes('attribute vec4 processFinish'),
      !rim,
    );
    assert.equal(shader.uniforms.worksHalfWidth?.value, rim ? undefined : 36);
    const fragment = shader.fragmentShader;
    assert.equal(fragment.includes('float lining='), haulLanes);
    assert.match(fragment, /texture2D\(industrialDetail,steelCoord/);
    assert.match(fragment, /fwidth\(p\)/);
    assert.match(fragment, /dFdx\(relief\)/);
    assert.doesNotMatch(fragment, /totalEmissiveRadiance\s*\+=/);
  }
  assert.equal(keys.size, 3);
});
