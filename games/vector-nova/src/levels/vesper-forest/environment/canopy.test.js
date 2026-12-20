import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLivingForestKit } from '@worldkit/environment/living-forest';
import { loadSaplingForestKit } from '@worldkit/environment/living-forest/sapling';
import { allowWorldkitAssetReads } from './asset-test-utils.js';
import { seatVesperCanopy, finishVesperTrees } from './canopy.js';

function points(attribute) {
  const p = new T.Vector3();
  const result = new Set();
  for (let i = 0; i < attribute.count; i++)
    result.add(p.fromBufferAttribute(attribute, i).toArray().join(','));
  return result;
}

test('both Vesper grove details blend the forks and shade the same attached crowns', async (t) => {
  allowWorldkitAssetReads(t);
  const trees = await loadSaplingForestKit({ includeCrown: false });
  t.after(() => trees.dispose());
  const floor = createLivingForestKit({ includeTrees: false });
  t.after(() => floor.dispose());
  trees.prototypes.forEach(seatVesperCanopy);
  const oak = trees.materials.wood.clone();
  t.after(() => oak.dispose());
  finishVesperTrees(trees, floor, oak);
  const n = new T.Vector3();
  for (const form of trees.prototypes) {
    const retained = form.farParts.find((part) => part.kind === 'wood');
    const wood = points(retained.geometry.attributes.position);
    let bearings;
    for (const parts of [form.farParts, form.treeParts]) {
      const bark = parts.find((part) => part.kind === 'wood').geometry
        .attributes;
      const { vesperFork } = bark;
      assert.equal(vesperFork.count, bark.position.count);
      assert.ok(vesperFork.array.includes(255), 'joined branch bases');
      assert.ok(vesperFork.array.includes(0), 'grain follows the free limbs');
      for (let i = 0; i < bark.normal.count; i++)
        assert.ok(
          Math.abs(n.fromBufferAttribute(bark.normal, i).lengthSq() - 1) < 1e-5,
        );
      const { geometry } = parts.find((part) => part.kind === 'leaf');
      const { normal, windAnchor, color } = geometry.attributes;
      const roots = points(windAnchor);
      if (bearings) assert.deepEqual(roots, bearings);
      bearings = roots;
      for (const root of roots) assert.ok(wood.has(root), form.name);
      for (let i = 0; i < normal.count; i++) {
        assert.ok(
          Math.abs(n.fromBufferAttribute(normal, i).lengthSq() - 1) < 1e-5,
        );
        assert.equal(color.getW(i), 1, 'shading keeps opaque spray coverage');
      }
    }
  }
  for (const { materials } of [trees, floor]) {
    assert.equal(materials.leaf.alphaToCoverage, false);
    assert.equal(materials.leaf.depthWrite, true);
  }
});
