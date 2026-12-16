import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderLib } from 'three';
import { bindOrbitalHull } from '@worldkit/environment/industrial';

test('plate and solar cell programs use local metric UVs and separate cache entries', (t) => {
  const keys = new Set();
  for (const photovoltaic of [false, true]) {
    const finish = bindOrbitalHull(new MeshStandardMaterial(), { photovoltaic });
    t.after(() => finish.dispose());
    keys.add(finish.customProgramCacheKey());
    const shader = { ...ShaderLib.standard };
    finish.onBeforeCompile(shader, null);
    assert.match(shader.vertexShader, /hullMetres = uv \* 8\./);
    assert.match(shader.fragmentShader, /dFdx\(hullMetres\)/);
    assert.match(shader.fragmentShader, photovoltaic ? /vec3 cell/ : /float latch/);
    assert.equal(finish.map, null);
  }
  assert.equal(keys.size, 2);
});
