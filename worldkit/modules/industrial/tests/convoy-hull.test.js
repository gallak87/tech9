import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createIndustrialFinish,
  bindConvoyHull,
  bindConvoyWheel,
} from '@worldkit/environment/industrial';

function compile(material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader, null);
  return shader;
}

test('convoy surfaces use the industrial local substrate and independent program keys', () => {
  const owner = createIndustrialFinish();
  const keys = new Set();
  for (const [surface, kind] of [
    ['armour', 'shell'],
    ['freight', 'shell'],
    ['machinery', 'dark'],
    ['alloy', 'steel'],
  ]) {
    const material = new T.MeshStandardMaterial();
    owner.bind(material, kind, 'part');
    bindConvoyHull(material, surface);
    const key = material.customProgramCacheKey();
    const shader = compile(material);
    assert.equal(shader.uniforms.industrialDetail.value, null);
    assert.match(shader.vertexShader, /industrialLocal=industrialCoord/);
    assert.match(shader.fragmentShader, /dFdx\(industrialLocal\)/);
    assert.match(shader.fragmentShader, /dFdy\(plateRelief\)/);
    assert.ok(
      shader.fragmentShader.indexOf('float detailLuma=') <
        shader.fragmentShader.indexOf('float plateCloud='),
    );
    assert.equal(material.customProgramCacheKey(), key);
    keys.add(key);
    material.dispose();
  }
  assert.equal(keys.size, 4);
  assert.throws(() => bindConvoyHull(null, 'unknown'), /surface/);
  owner.dispose();
});

test('wheel wear is attached to wheel geometry and borrows the shutter program', () => {
  const keys = new Set();
  for (const rubber of [false, true]) {
    const material = new T.MeshStandardMaterial();
    const map = (material.map = new T.Texture());
    const exposure = { value: 0.7 };
    material.onBeforeCompile = (shader) => {
      shader.uniforms.shutter = exposure;
    };
    bindConvoyWheel(material, { radius: 29, rubber });
    const shader = compile(material);
    assert.equal(shader.uniforms.shutter, exposure);
    assert.equal(shader.uniforms.convoyWheelRadius.value, 29);
    assert.match(
      shader.vertexShader,
      /convoyWheelCoord=position\/convoyWheelRadius/,
    );
    assert.match(shader.fragmentShader, /length\(convoyWheelCoord.yz\)/);
    assert.equal(Boolean(material.defines.CONVOY_TYRE), rubber);
    assert.equal(material.map, map);
    keys.add(material.customProgramCacheKey());
    material.dispose();
    map.dispose();
  }
  assert.equal(keys.size, 2);
  for (const radius of [Infinity, -1, 0, undefined])
    assert.throws(() => bindConvoyWheel(null, { radius }), /radius/);
});
