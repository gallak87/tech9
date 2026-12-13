import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createCascadeFoam,
  createCascadeSpray,
  createSilverCascade,
  createSilverCascadeMaterial,
} from '@worldkit/environment/basilica';

function stock(material) {
  const shader = {
    ...(material.isMeshPhysicalMaterial
      ? T.ShaderLib.physical
      : T.ShaderLib.standard),
    uniforms: {},
  };
  material.onBeforeCompile(shader, null);
  return shader;
}

function inspect({ geometry }) {
  const { position } = geometry.attributes;
  assert.ok(geometry.boundingSphere.radius > 0);
  assert.ok(geometry.index.array.every((i) => i < position.count));
  for (const attribute of Object.values(geometry.attributes)) {
    assert.equal(attribute.count, position.count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
}

test('unequal flows keep their lip pinned and the centre open, sharing the clock and normal texture', (t) => {
  const ripple = new T.Texture(),
    clock = { value: 1 };
  let disposals = 0;
  ripple.addEventListener('dispose', () => disposals++);
  t.after(() => ripple.dispose());
  const sheet = createSilverCascade({
    clock,
    ripple,
    width: 80,
    height: 200,
    streams: [
      [-0.36, 0.25, 1],
      [0.38, 0.19, 0.9],
    ],
    clearRadius: 10,
  });
  try {
    inspect(sheet);
    const { position, uv, strandEnd } = sheet.geometry.attributes;
    assert.deepEqual([...new Set(strandEnd.array)], [200, 180]);
    let lips = 0;
    for (let i = 0; i < position.count; i++) {
      assert.equal(-position.getY(i), uv.getY(i));
      assert.ok(Math.abs(position.getX(i)) > 10);
      if (uv.getY(i) === 0) {
        assert.equal(position.getX(i), uv.getX(i));
        lips++;
      }
    }
    assert.ok(lips > 8);
    const shader = stock(sheet.material);
    assert.equal(shader.uniforms.waterTime, clock);
    assert.equal(shader.uniforms.cascadeNormal.value, ripple);
    assert.equal(shader.uniforms.clearRadius.value, 10);
    assert.match(shader.fragmentShader, /inversesqrt\(max\(/);
    assert.match(shader.fragmentShader, /dFdx\(sheet\)/);
    assert.equal(sheet.material.depthWrite, false);
  } finally {
    sheet.material.dispose();
    sheet.geometry.dispose();
    assert.equal(disposals, 0);
  }
});

test('the cascade finish accepts pre-fitted outlet geometry attributes and validates its inputs', (t) => {
  const ripple = new T.Texture(),
    clock = { value: 8 };
  const material = createSilverCascadeMaterial({ clock, ripple, drift: 3 });
  t.after(() => {
    material.dispose();
    ripple.dispose();
  });
  const shader = stock(material);
  assert.equal(shader.uniforms.waterTime, clock);
  assert.equal(shader.uniforms.cascadeNormal.value, ripple);
  assert.equal(shader.uniforms.cascadeDrift.value, 3);
  assert.match(shader.vertexShader, /waterSheet=vec4\(uv,strandU,strandEnd\)/);
  for (const invalid of [
    { ripple: null },
    { clock: 0 },
    { drift: -1 },
    { clearRadius: NaN },
  ])
    assert.throws(
      () => createSilverCascadeMaterial({ clock, ripple, ...invalid }),
      TypeError,
    );
});

test('seeded falling mist and rolling receiver foam share time but use separate motion programs', () => {
  const clock = { value: 0 };
  const params = { clock, width: 54, height: 240, clearRadius: 13 };
  const spray = createCascadeSpray(params),
    repeat = createCascadeSpray(params),
    foam = createCascadeFoam({ clock, width: 15, length: 20 });
  try {
    for (const mesh of [spray, repeat, foam]) {
      inspect(mesh);
      const shader = stock(mesh.material);
      assert.equal(shader.uniforms.waterTime, clock);
      assert.match(shader.fragmentShader, /silverNoise/);
      assert.equal(mesh.material.depthWrite, false);
    }
    const p = spray.geometry.attributes.sprayOrigin;
    assert.deepEqual(p.array, repeat.geometry.attributes.sprayOrigin.array);
    for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getX(i)) >= 13);
    assert.notEqual(
      spray.material.customProgramCacheKey(),
      foam.material.customProgramCacheKey(),
    );
  } finally {
    for (const mesh of [spray, repeat, foam]) {
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
  }
});

test('cascade builders reject non-finite clocks, sizes and invalid streams', () => {
  const clock = { value: 0 },
    ripple = new T.Texture();
  try {
    for (const streams of [
      [],
      [[0, 1, 0]],
      [[0, -1, 1]],
      [[NaN, 1, 1]],
      [[0, 0.5, 1.2]],
    ]) {
      assert.throws(
        () =>
          createSilverCascade({
            clock,
            ripple,
            width: 64,
            height: 98,
            streams,
          }),
        TypeError,
      );
    }
    assert.throws(
      () => createCascadeFoam({ clock, width: 0, length: 10 }),
      TypeError,
    );
    assert.throws(
      () =>
        createCascadeSpray({ clock: { value: NaN }, width: 30, height: 90 }),
      TypeError,
    );
    assert.throws(
      () =>
        createCascadeSpray({ clock, width: 30, height: 90, clearRadius: 15 }),
      RangeError,
    );
  } finally {
    ripple.dispose();
  }
});
