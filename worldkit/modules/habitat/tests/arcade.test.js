import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  createArcadeDetails,
  createArcadeGateTrim,
  finishArcadeGlazing,
} from '@worldkit/environment/habitat';

test('the carved gate relief stays within the civic bracket without cutting into the open span', (t) => {
  const gate = createArcadeGateTrim();
  t.after(() => gate.dispose());
  const envelope = new T.Box3(
    new T.Vector3(-24, 0, -7),
    new T.Vector3(24, 75.5, 7),
  );
  assert.ok(envelope.containsBox(gate.boundingBox));
  const { position, color, normal } = gate.attributes;
  assert.equal(position.count, color.count);
  // Check the chords too. Endpoints alone would miss an inward cut across
  // the top of the opening between two keystones.
  const radial = (i) =>
    new T.Vector2(position.getX(i), Math.max(0, position.getY(i) - 54.5));
  for (let i = 0; i < position.count; i++) {
    const a = radial(i);
    const edge = radial(i % 3 === 2 ? i - 2 : i + 1).sub(a);
    const t = T.MathUtils.clamp(-a.dot(edge) / (edge.lengthSq() || 1), 0, 1);
    assert.ok(a.addScaledVector(edge, t).length() >= 16);
    assert.ok(
      Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) <
        1e-6,
    );
  }
});

const bay = { origin: [0, 10, 0], width: 12, depth: 4 };
test('a row of fitted awnings stays inside its bay widths and reaches both mounting columns', (t) => {
  const other = {
    ...bay,
    origin: [30, 10, 0],
    yaw: Math.PI / 2,
    color: '#ba6b37',
  };
  const row = createArcadeDetails([bay, other]),
    first = createArcadeDetails([bay]);
  t.after(() => {
    row.dispose();
    first.dispose();
  });
  for (const [name, attribute] of Object.entries(row.attributes)) {
    assert.ok(attribute.array.every(Number.isFinite), name);
    const original = first.attributes[name].array;
    assert.equal(attribute.array.length, original.length * 2);
    assert.deepEqual(attribute.array.slice(0, original.length), original);
  }
  const { position, normal } = row.attributes;
  const point = new T.Vector3(),
    corners = new Set();
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = point.fromBufferAttribute(position, i);
    assert.ok(y <= 10 && y > 6.9);
    if (i < position.count / 2) {
      assert.ok(Math.abs(x) <= 6 && z >= 0 && z <= 4);
      if (z === 0 && y === 10 && Math.abs(x) === 6) corners.add(x);
    } else assert.ok(x >= 30 && x <= 34 && Math.abs(z) <= 6);
    assert.ok(
      Math.abs(point.fromBufferAttribute(normal, i).length() - 1) < 1e-6,
    );
  }
  assert.equal(corners.size, 2);
  assert.equal(row.boundingBox.max.x, 34);
  assert.ok(Number.isFinite(row.boundingSphere.radius));
});

test('a hanging standard reaches its sill fixings and stops above the doorway', (t) => {
  const banner = { kind: 'banner', origin: [0, 16, 0], height: 10, width: 3 };
  const geometry = createArcadeDetails([banner]);
  t.after(() => geometry.dispose());
  const { min, max } = geometry.boundingBox;
  assert.equal(min.y, 6);
  assert.ok(min.z < 0 && max.z > 0.8);
  assert.equal(max.x, 1.5);
  assert.equal(min.x, -1.5);
  assert.throws(
    () => createArcadeDetails([{ ...banner, height: 0 }]),
    TypeError,
  );
});

test('arcade geometry rejects missing bays and unplaceable dimensions', () => {
  assert.throws(() => createArcadeDetails([]), TypeError);
  for (const invalid of [
    { origin: [0, 0] },
    { origin: [NaN, 0, 0] },
    { width: 0 },
    { depth: -2 },
    { yaw: Infinity },
  ])
    assert.throws(
      () => createArcadeDetails([{ ...bay, ...invalid }]),
      TypeError,
    );
});

test('glazing filters subpixel mullions and preserves shared bright faces and preceding material hooks', (t) => {
  const keys = new Set();
  for (const usePaneUV of [true, false])
    for (const preserveBrightFaces of [true, false]) {
      const material = new T.MeshStandardMaterial();
      t.after(() => material.dispose());
      material.onBeforeCompile = (shader) => {
        shader.uniforms.previous = { value: 17 };
      };
      finishArcadeGlazing(material, { preserveBrightFaces, usePaneUV });
      keys.add(material.customProgramCacheKey());
      const shader = { ...T.ShaderLib.standard, uniforms: {} };
      material.onBeforeCompile(shader, null);
      assert.equal(shader.uniforms.previous.value, 17);
      assert.equal(shader.vertexShader.includes('vec3(uv,0.)'), usePaneUV);
      assert.match(shader.vertexShader, /#ifdef USE_INSTANCING/);
      assert.match(shader.fragmentShader, /fwidth\(paneP\)/);
      assert.equal(
        shader.fragmentShader.includes('step(.5,vColor.r)'),
        preserveBrightFaces,
      );
      assert.match(shader.fragmentShader, /#include <emissivemap_fragment>/);
    }
  assert.equal(keys.size, 4);
});
