import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createCometFragments,
  createSolarWind,
} from '@worldkit/environment/comet';

test('fragment clearance bounds the spinning geometry through the full drift', () => {
  const material = new T.MeshBasicMaterial();
  const instances = [0, 1, 2, 0].map((batch, i) => ({
    batch,
    position: new T.Vector3(80 * i, 20, 30),
    scale: new T.Vector3(22, 11, 36),
    rotation: new T.Euler(0.65, 2.8, 0.32, 'YXZ'),
    drift: 27,
    phase: 2 + i,
    spin: 0.13,
  }));
  const radii = [];
  const field = createCometFragments({
    material,
    instances,
    accept(position, radius) {
      radii.push(radius);
      return position.x < 200;
    },
  });
  const meshes = field.group.children;
  assert.deepEqual(meshes.map((mesh) => mesh.count), [1, 1, 1]);
  const world = new T.Vector3();
  const pose = new T.Matrix4();
  for (let t = 0; t < 60; t += 0.5) {
    field.update(t);
    for (const [i, mesh] of meshes.entries()) {
      mesh.getMatrixAt(0, pose);
      const vertices = mesh.geometry.attributes.position;
      for (let j = 0; j < vertices.count; j++) {
        world.fromBufferAttribute(vertices, j).applyMatrix4(pose);
        assert.ok(world.distanceTo(instances[i].position) <= radii[i]);
      }
    }
  }

  const sample = (time) => {
    field.update(time);
    return meshes[0].instanceMatrix.array.slice();
  };
  const start = sample(0);
  assert.notDeepEqual(sample(16), start);
  assert.deepEqual(sample(0), start);

  const disposed = [];
  const owned = meshes.flatMap((mesh) => [mesh.geometry, mesh]);
  for (const resource of [...owned, material])
    resource.addEventListener('dispose', () => disposed.push(resource));
  field.dispose();
  field.dispose();
  assert.deepEqual(disposed, owned);
  material.dispose();
});

test('solar wind borrows a clock and seeds paired streaks inside the source plane', () => {
  const clock = { value: 7 };
  const wind = createSolarWind({
    clock,
    origin: [1800, 200, -10],
    length: 3000,
    width: 300,
    height: 100,
    count: 64,
  });
  const { geometry, material } = wind.flow;
  const { position, stream } = geometry.attributes;
  assert.equal(material.uniforms.clock, clock);
  assert.equal(material.uniforms.sourceX.value, 1800);
  assert.equal(material.uniforms.span.value, 3000);
  assert.equal(position.count, 128);
  for (let i = 0; i < position.count; i += 2) {
    assert.equal(position.getX(i), position.getX(i + 1));
    assert.ok(Math.abs(position.getY(i) - 200) <= 50);
    assert.ok(Math.abs(position.getZ(i) + 10) <= 150);
    assert.equal(stream.getZ(i), 0);
    assert.equal(stream.getZ(i + 1), 1);
  }
  let releases = 0;
  for (const resource of [material, geometry])
    resource.addEventListener('dispose', () => releases++);
  wind.dispose();
  wind.dispose();
  assert.equal(releases, 2);
});
