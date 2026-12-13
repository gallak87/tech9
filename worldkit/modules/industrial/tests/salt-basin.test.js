import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createBasinRanges,
  createSaltWakes,
  finishSaltPlain,
  createSaltNoise,
  createConvoyPortalGeometry,
  createConvoyPortalMaterial,
  bakeConvoyWorkLights,
  createIndustrialFinish,
} from '@worldkit/environment/industrial';

function compile(material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader, null);
  return shader;
}

test('salt plain projects the live axle rows and isolates cliffs and bare floors in the program cache', () => {
  const travel = { value: 5 },
    fleet = [new T.Vector4(10, 20, 50, 180)];
  const keys = new Set();
  for (const options of [{ travel, fleet }, { cliff: true, grade: 0.16 }, {}]) {
    const material = finishSaltPlain(new T.MeshStandardMaterial(), options);
    const shader = compile(material);
    keys.add(material.customProgramCacheKey());
    assert.match(shader.fragmentShader, /shadowIntensity \* basinCoverage/);
    if (options.fleet) {
      assert.equal(shader.uniforms.saltTravel, travel);
      assert.equal(shader.uniforms.saltFleet.value, fleet);
      assert.match(shader.fragmentShader, /#define VEHICLES 1/);
    } else assert.ok(!shader.uniforms.saltFleet);
    if (options.cliff) assert.equal(shader.uniforms.saltGrade.value, 0.16);
    material.dispose();
  }
  assert.equal(keys.size, 3);
});

test('graded escarpments join over a full repeat, including across the moving tile boundary', () => {
  const grade = 0.18;
  const rim = createBasinRanges({
    edges: [
      { edge: -2100, side: -1, base: 320 },
      { edge: 3000, side: 1, base: -20 },
    ],
    grade,
  });
  const resources = new Set();
  for (const travel of [-1, 0, 17999.9, 18000, 10 ** 6]) {
    rim.update({ cameraZ: 0, travel });
    rim.group.updateMatrixWorld(true);
    const tiles = rim.group.children.filter((t) => t.visible);
    assert.ok(tiles.length >= 2);
    for (let i = 1; i < tiles.length; i++)
      for (const side of [0, 1]) {
        const a = tiles[i - 1].children[side],
          b = tiles[i].children[side];
        assert.equal(a.geometry, b.geometry);
        resources.add(a.geometry);
        resources.add(a.material);
        const p = a.geometry.attributes.position;
        const first = new T.Vector3(),
          last = new T.Vector3();
        const span = p.getZ(p.count - 1);
        let width = 1;
        while (p.getZ(width) === 0) width++;
        for (let j = 0; j < width; j++) {
          first.fromBufferAttribute(p, j).applyMatrix4(b.matrixWorld);
          const k = p.count - j - 1;
          assert.equal(p.getZ(k), span);
          last
            .fromBufferAttribute(p, p.count - width + j)
            .applyMatrix4(a.matrixWorld);
          assert.ok(first.distanceTo(last) < 0.001);
        }
      }
  }
  let released = 0;
  for (const resource of resources)
    resource.addEventListener('dispose', () => released++);
  rim.dispose();
  rim.dispose();
  assert.equal(released, 3);
});

test('both wheel rows follow body translation while turbulence can stop independently', () => {
  const texture = createSaltNoise();
  const fleet = [new T.Vector4(0, 0, 56, 280), new T.Vector4(25, 600, 70, 400)];
  const wakes = createSaltWakes({ fleet, texture, grade: 0.18 });
  const { mesh } = wakes;
  const p = [new T.Vector3(4, 6, 7), new T.Vector3(33, 19, 670)];
  wakes.update(p, 1.25);
  assert.equal(mesh.count, 8);
  assert.equal(mesh.material.uniforms.time.value, 1.25);
  p[1].z += 100;
  wakes.update(p, 0);
  assert.equal(mesh.material.uniforms.time.value, 0);
  const m = new T.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    const j = Math.floor(i / 4);
    mesh.getMatrixAt(i, m);
    assert.deepEqual(new T.Vector3().setFromMatrixPosition(m), p[j]);
    assert.equal(m.elements[0], fleet[j].z);
    assert.equal(m.elements[10], fleet[j].w);
  }
  let released = 0;
  let disposed = false;
  texture.addEventListener('dispose', () => {
    disposed = true;
  });
  for (const o of [mesh, mesh.geometry, mesh.material])
    o.addEventListener('dispose', () => released++);
  wakes.dispose();
  wakes.dispose();
  assert.equal(disposed, false);
  texture.dispose();
  assert.equal(released, 3);
});

test('every loading door stays entirely outside the open hold and below the roof running skin', () => {
  const finish = createIndustrialFinish();
  const m = createConvoyPortalMaterial({ finish });
  const shader = compile(m);
  assert.match(shader.fragmentShader, /vLamp\*vColor/);
  assert.match(shader.fragmentShader, /float plateRelief=/);
  for (const [index, role] of [
    'freight',
    'lift',
    'express',
    'gallery',
  ].entries()) {
    const g = createConvoyPortalGeometry({ bay: 8 + index, role });
    const { position, lamp } = g.attributes;
    assert.equal(lamp.count, position.count);
    for (let i = 0; i < g.index.count; i += 3) {
      const points = [0, 1, 2].map((j) =>
        new T.Vector3().fromBufferAttribute(position, g.index.getX(i + j)),
      );
      assert.ok(points.every((p) => p.y < 131));
      assert.ok(
        points.every((p) => p.x > 56) ||
          points.every((p) => p.x < -56) ||
          points.every((p) => p.y > 124.3),
      );
    }
    g.dispose();
  }
  m.dispose();
  finish.dispose();
});

test('work light is fixed to the ceiling station and excluded from roof and outboard lanes', () => {
  const matrix = new T.Matrix4()
    .makeRotationX(0.178)
    .setPosition(185, 400, 1700);
  const g = new T.BufferGeometry().setFromPoints(
    [
      [-43, 62, -302],
      [39, 134, -302],
      [100, 64, -302],
    ].map((p) => new T.Vector3(...p).applyMatrix4(matrix)),
  );
  bakeConvoyWorkLights(g, matrix, 'freight');
  const light = g.attributes.workLight;
  assert.ok(light.getX(0) > 0.41 && light.getX(0) > light.getZ(0));
  assert.equal(light.getX(1), 0);
  assert.equal(light.getX(2), 0);
  g.dispose();
});
