import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLavaFlowMaterial } from '@worldkit/environment/volcanic';

test('lava flow borrows one controllable clock and supports independent currents', (t) => {
  const time = { value: 7 },
    pulse = { value: 0.85 };
  const materials = [
    createLavaFlowMaterial({ time, pulse, speed: 5 }),
    createLavaFlowMaterial({ time, speed: 2 }),
  ];
  t.after(() => materials.forEach((material) => material.dispose()));
  const [flow, front] = materials.map((material) => {
    assert.ok(material instanceof T.MeshStandardMaterial);
    assert.equal(material.transparent, false);
    assert.equal(material.side, T.DoubleSide);
    assert.equal(material.toneMapped, true);
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader);
    assert.notEqual(shader.vertexShader, T.ShaderLib.standard.vertexShader);
    assert.notEqual(shader.fragmentShader, T.ShaderLib.standard.fragmentShader);
    return shader;
  });
  assert.equal(flow.vertexShader, front.vertexShader);
  assert.equal(flow.fragmentShader, front.fragmentShader);
  assert.equal(flow.uniforms.cinderSpeed.value, 5);
  assert.equal(front.uniforms.cinderSpeed.value, 2);
  time.value = 0;
  pulse.value = 1.14;
  assert.equal(flow.uniforms.cinderFlowTime.value, 0);
  assert.equal(front.uniforms.cinderFlowTime.value, 0);
  assert.equal(flow.uniforms.cinderPulse.value, 1.14);
  assert.equal(front.uniforms.cinderPulse.value, 1);
});

test('lava flow rejects invalid clocks and missing surface hooks', (t) => {
  for (const options of [
    { time: 1 },
    { pulse: { value: Infinity } },
    { speed: NaN },
  ])
    assert.throws(() => createLavaFlowMaterial(options), TypeError);
  const material = createLavaFlowMaterial();
  t.after(() => material.dispose());
  assert.throws(() =>
    material.onBeforeCompile({
      ...T.ShaderLib.standard,
      uniforms: {},
      fragmentShader: '',
    }),
  );
});
