import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { createSnowRelease } from '@worldkit/environment/weather';

const options = {
  count: 12,
  powderDrop: 14,
  spallDrop: 23,
  particleScale: 0.1,
  sampleEmitter([u, v, w, t], index) {
    return {
      position: [index, v * 2, 4 - u],
      velocity: [-w, 0, -3],
      delay: t * 0.2,
    };
  },
};

test('snow and ice share a stable release through seeks and count changes', (t) => {
  const release = createSnowRelease(options);
  const subset = createSnowRelease({ ...options, count: 4 });
  t.after(() => {
    release.dispose();
    subset.dispose();
  });
  const { mesh, splinters } = release;
  assert.equal(splinters.parent, mesh);
  assert.equal(mesh.visible, false);
  for (const name of ['powderSeed', 'originDelay', 'velocity']) {
    const buffer = mesh.geometry.getAttribute(name);
    assert.equal(buffer, splinters.geometry.getAttribute(name));
    assert.deepEqual(
      buffer.array.slice(0, 4 * buffer.itemSize),
      subset.mesh.geometry.getAttribute(name).array,
    );
  }
  const { originDelay, velocity } = mesh.geometry.attributes;
  for (let i = 0; i < options.count; i++) {
    assert.equal(originDelay.getX(i), i);
    assert.ok(originDelay.getW(i) >= 0 && originDelay.getW(i) < 0.2);
    assert.equal(velocity.getZ(i), -3);
  }
  release.update(0.45);
  const alpha = mesh.material.uniforms.opacity.value;
  assert.ok(alpha > 0);
  release.update(1);
  assert.equal(mesh.visible, false);
  release.update(0.45, 4);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.material.uniforms.opacity.value, alpha);
  for (const draw of [mesh, splinters]) {
    assert.equal(draw.geometry.instanceCount, 4);
    assert.equal(draw.material.uniforms.separation.value, 0.45);
    assert.deepEqual(draw.material.uniforms.drop.value.toArray(), [14, 23]);
  }
  release.update(0.45, 0);
  assert.equal(mesh.visible, false);
  release.update(0.45);
  assert.equal(mesh.geometry.instanceCount, options.count);
  release.update(0);
  assert.equal(mesh.visible, false);
});

test('snow release rejects invalid data and releases both draws exactly once', () => {
  assert.throws(
    () => createSnowRelease({ ...options, powderDrop: NaN }),
    RangeError,
  );
  assert.throws(() => createSnowRelease({ ...options, count: 3.5 }), TypeError);
  for (const invalid of [
    { position: [1, 2] },
    { velocity: [1, 2, Infinity] },
    { delay: 1 },
    { delay: -0.1 },
  ]) {
    assert.throws(
      () =>
        createSnowRelease({
          ...options,
          sampleEmitter: (...args) => ({
            ...options.sampleEmitter(...args),
            ...invalid,
          }),
        }),
      TypeError,
    );
  }
  const release = createSnowRelease(options);
  const parent = new Group();
  parent.add(release.mesh);
  assert.throws(() => release.update(1.01), RangeError);
  assert.throws(() => release.update(0.2, 13), RangeError);
  const events = [];
  for (const draw of [release.mesh, release.splinters]) {
    for (const resource of [draw.geometry, draw.material])
      resource.addEventListener('dispose', () => events.push(resource));
  }
  release.dispose();
  release.dispose();
  assert.equal(events.length, 4);
  assert.equal(new Set(events).size, 4);
  assert.equal(parent.children.length, 0);
});
