import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createSolarWorks,
  createCylindricalLandscape,
  createReservoirCutter,
} from '@worldkit/environment/habitat';

test('cylinder relief uses local radius while lighting and tint follow each instance', (t) => {
  const materials = [1, 2].map((n) =>
    createCylindricalLandscape({
      radius: 1000,
      centerY: 1000,
      halfLength: 2400,
      basins: Array.from({ length: n }, () => [0, 0, 0.5, 700]),
    }),
  );
  t.after(() => materials.forEach((m) => m.dispose()));
  assert.notEqual(
    materials[0].customProgramCacheKey(),
    materials[1].customProgramCacheKey(),
  );
  for (const [i, m] of materials.entries()) {
    const s = { ...T.ShaderLib.standard, uniforms: {} };
    m.onBeforeCompile(s, null);
    assert.equal(s.uniforms.reservoirs.value.length, i + 1);
    assert.equal(s.uniforms.plantingPlan, m.userData.plantingPlan);
    assert.equal(s.uniforms.landscapeTint, m.userData.landscapeTint);
    assert.match(s.vertexShader, /length\(position.xy/);
    assert.match(s.fragmentShader, /radialSun/);
  }
});
test('the two solar drums keep the central sightline and habitat clear', (t) => {
  const g = createSolarWorks({ centerY: 1000, halfLength: 2400 });
  t.after(() => g.dispose());
  const p = g.attributes.position;
  assert.ok(g.index.count > 0 && g.index.count < 240000);
  const ends = new Set();
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    ends.add(Math.sign(z));
    assert.ok(Math.abs(z) > 2280 && Math.abs(z) < 2400);
    assert.ok(Math.hypot(p.getX(i), p.getY(i) - 1000) > 40);
  }
  assert.equal(ends.size, 2);
});
test('reservoir cutter carries vertex colour and straddles its local waterline', (t) => {
  const g = createReservoirCutter();
  t.after(() => g.dispose());
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y < 0 && g.boundingBox.max.y >= 30);
  assert.equal(g.attributes.position.count, g.attributes.color.count);
});
