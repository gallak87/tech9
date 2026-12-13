import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createResinClampGeometry,
  createResinMaterials,
} from '@worldkit/environment/living-forest';

function compile(material) {
  const shader = {
    ...T.ShaderLib[material.isMeshPhysicalMaterial ? 'physical' : 'standard'],
    uniforms: {},
  };
  material.onBeforeCompile(shader);
  return shader;
}

test('opaque resin, rails and sap share one controllable finish and borrow the reflection', () => {
  const kit = createResinMaterials({ halfWidth: 12, jointSpacing: 18 });
  const probe = new T.Texture();
  let releases = 0;
  probe.addEventListener('dispose', () => releases++);
  kit.setReflection(probe);
  const deck = compile(kit.amber);
  const sap = compile(kit.sap);
  assert.equal(deck.uniforms.resinHalfWidth.value, 12);
  assert.equal(deck.uniforms.resinSpan.value, 18);
  assert.match(deck.vertexShader, /resinAcross/);
  assert.match(deck.fragmentShader, /refract\(/);
  assert.match(sap.fragmentShader, /resinTime/);
  assert.equal(compile(kit.curb).uniforms.resinSpan, deck.uniforms.resinSpan);
  assert.match(compile(kit.core).vertexShader, /castHeight/);
  assert.match(compile(kit.clamp).vertexShader, /vClampP/);
  kit.update({ time: 12, quality: 'low' });
  assert.equal(sap.uniforms.resinTime.value, 12);
  assert.equal(deck.uniforms.resinLayers.value, 3);
  kit.update({ time: 34, quality: 'high', reducedMotion: true });
  assert.equal(sap.uniforms.resinTime.value, 0);
  assert.equal(deck.uniforms.resinLayers.value, 6);
  const materials = Object.values(kit).filter((item) => item.isMaterial);
  const disposed = [];
  for (const material of materials) {
    assert.equal(material.transparent, false);
    assert.equal(material.transmission ?? 0, 0);
    if (material.isMeshPhysicalMaterial) assert.equal(material.envMap, probe);
    material.addEventListener('dispose', () => disposed.push(material));
  }
  kit.dispose();
  kit.dispose();
  assert.equal(disposed.length, materials.length);
  assert.equal(new Set(disposed).size, materials.length);
  assert.equal(releases, 0);
  probe.dispose();
});

test('rail saddle has a closed shell with a return hook and outward-facing caps', (t) => {
  const geometry = createResinClampGeometry();
  t.after(() => geometry.dispose());
  const { position, normal } = geometry.attributes;
  const edges = new Map();
  const key = (i) =>
    new T.Vector3().fromBufferAttribute(position, i).toArray().join(',');
  for (let i = 0; i < position.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = key(i + j);
      const b = key(i + ((j + 1) % 3));
      const id = [a, b].sort().join('/');
      edges.set(id, (edges.get(id) ?? 0) + (a < b ? 1 : -1));
    }
    if (Math.abs(normal.getZ(i)) === 1)
      assert.ok(normal.getZ(i) * position.getZ(i) > 0);
  }
  assert.ok([...edges.values()].every((balance) => balance === 0));
  assert.ok(geometry.boundingBox.min.y < -1.4);
  assert.ok(geometry.boundingBox.min.x > 0);
});
