import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createIndustrialFinish,
  createConvoyDeckMaterials,
  createConvoyGuardGeometry,
  createConvoyThresholdGeometry,
} from '@worldkit/environment/industrial';

test('deck finishes read carrier coordinates and the shared industrial maps, with no road emission', (t) => {
  const finish = createIndustrialFinish();
  const materials = createConvoyDeckMaterials({ finish });
  t.after(() => {
    for (const material of Object.values(materials)) material.dispose();
    finish.dispose();
  });
  const keys = new Set();
  for (const [role, material] of Object.entries(materials)) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader, null);
    assert.equal(material.transparent, false);
    assert.ok(!keys.has(material.customProgramCacheKey()));
    keys.add(material.customProgramCacheKey());
    if (role === 'fixture') {
      assert.match(shader.fragmentShader, /socketP/);
      continue;
    }
    assert.ok(shader.uniforms.industrialDetail);
    assert.match(shader.vertexShader, /attribute vec2 roadCoord/);
    assert.match(
      shader.fragmentShader,
      /texture2D\(industrialDetail,steelCoord/,
    );
    if (role === 'steel') {
      assert.match(shader.fragmentShader, /fwidth\(deckP\)/);
      assert.match(shader.fragmentShader, /dFdx\(deckHeight\)/);
      assert.doesNotMatch(shader.fragmentShader, /totalEmissiveRadiance\s*\+=/);
    }
  }
});

test('formed light housing wraps the guard crown with outward faces', (t) => {
  const box = createConvoyGuardGeometry();
  t.after(() => box.dispose());
  const center = box.boundingBox.getCenter(new T.Vector3());
  const { position, normal } = box.attributes;
  for (let i = 0; i < position.count; i++) {
    const point = new T.Vector3().fromBufferAttribute(position, i);
    const n = new T.Vector3().fromBufferAttribute(normal, i);
    assert.ok(n.dot(point.sub(center)) > 0);
  }
  assert.ok(box.boundingBox.min.y < 1.35 && box.boundingBox.max.y > 1.35);
});

test('each receiver beam stays under the lip and all braces touch its mounted structure', (t) => {
  for (const width of [50, 80, 100, 120]) {
    const beam = createConvoyThresholdGeometry({ width });
    t.after(() => beam.dispose());
    const keel = new T.Box3(
      new T.Vector3(-width / 2, -1.4, 0),
      new T.Vector3(width / 2, 0, 4),
    );
    const parts = [];
    const p = beam.attributes.position;
    const point = new T.Vector3();
    // Each member has six flat-shaded quads.
    for (let i = 0; i < p.count; i += 24) {
      const box = new T.Box3();
      for (let k = 0; k < 24; k++)
        box.expandByPoint(point.fromBufferAttribute(p, i + k));
      assert.ok(box.min.z > 0 && box.max.y < 0);
      assert.ok(box.min.x > -width / 2 && box.max.x < width / 2);
      parts.push(box);
    }
    const attached = [keel];
    for (const anchor of attached)
      for (let i = parts.length - 1; i >= 0; i--)
        if (anchor.intersectsBox(parts[i]))
          attached.push(...parts.splice(i, 1));
    assert.equal(parts.length, 0);
  }
});
