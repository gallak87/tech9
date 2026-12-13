import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createForestBankMaterial,
  createForestUnderstory,
  createLivingForestKit,
  createSlateGeometry,
} from '@worldkit/environment/living-forest';

test('buttresses meet a sloped bank and wrap the bark without a lighting seam', (t) => {
  const ground = (x, z) => 0.2 * x - 0.13 * z;
  const tree = { position: new T.Vector3(), height: 190 };
  const a = createForestUnderstory({ seed: 52 }).createButtress(tree, ground);
  const b = createForestUnderstory({ seed: 52 }).createButtress(tree, ground);
  t.after(() => {
    a.dispose();
    b.dispose();
  });
  const { position, normal, uv } = a.attributes;
  assert.deepEqual(position.array, b.attributes.position.array);
  const reach = [];
  for (let i = 4; i < position.count; i += 5) {
    const x = position.getX(i),
      z = position.getZ(i);
    assert.ok(position.getY(i) < ground(x, z));
    reach.push(Math.hypot(x, z));
  }
  assert.ok(Math.max(...reach) > 1.8 * Math.min(...reach));
  for (const attribute of [position, normal]) {
    assert.deepEqual(attribute.array.slice(0, 15), attribute.array.slice(-15));
  }
  assert.ok(uv.getX(uv.count - 1) > uv.getX(0));
});

test('wind bends the forest floor from fixed stems and shore shading follows water level', (t) => {
  const fronds = createForestUnderstory().createFronds();
  const bank = createForestBankMaterial({ waterLevel: -12 });
  t.after(() => {
    fronds.dispose();
    bank.dispose();
  });
  const { windWeight, windAnchor, windGradient, position, uv } =
    fronds.attributes;
  const p = new T.Vector3(),
    gradient = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).sub(
      new T.Vector3().fromBufferAttribute(windAnchor, i),
    );
    gradient.fromBufferAttribute(windGradient, i);
    assert.equal(windWeight.getX(i), uv.getY(i));
    assert.ok(Math.abs(p.dot(gradient) - windWeight.getX(i)) < 1e-5);
  }
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  bank.onBeforeCompile(shader);
  assert.equal(shader.uniforms.bankWaterLevel.value, -12);
  assert.match(shader.vertexShader, /bankP=/);
  assert.match(shader.fragmentShader, /bankP.y-bankWaterLevel/);
});

test('each slate variant has closed, consistently wound strata and a kit-owned geometry', () => {
  for (const detail of ['low', 'high']) {
    const kit = createLivingForestKit({
      includeTrees: false,
      detail,
      rockGeometryFactory: createSlateGeometry,
    });
    const released = [];
    try {
      for (const { geometry } of kit.rockParts) {
        geometry.addEventListener('dispose', () => released.push(geometry));
        assert.ok(
          geometry.boundingBox.min.y < 0 && geometry.boundingBox.max.y > 0,
        );
        const edges = new Set();
        const indices = geometry.index.array;
        for (let i = 0; i < indices.length; i += 3) {
          for (let j = 0; j < 3; j++) {
            const a = indices[i + j],
              b = indices[i + ((j + 1) % 3)];
            assert.notEqual(a, b);
            if (!edges.delete(b + '/' + a)) edges.add(a + '/' + b);
          }
        }
        assert.equal(edges.size, 0);
      }
    } finally {
      kit.dispose();
      kit.dispose();
    }
    assert.equal(released.length, 3);
    assert.equal(new Set(released).size, 3);
  }
});
