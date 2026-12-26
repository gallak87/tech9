import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readModelFile } from '../../../tools/level-model-files.mjs';
import createLevel from './index.js';

test('Shatterline retains kit placements, sorted glass and single geometry ownership', async () => {
  // Direct Node imports can give Worldkit and Vertical Nova separate Three copies.
  const owned = new Map();
  const remember = ({ geometry, name }) => {
    if (!geometry || owned.has(geometry)) return;
    const entry = { name, releases: 0 };
    owned.set(geometry, entry);
    geometry.addEventListener('dispose', () => entry.releases++);
  };
  const level = createLevel();
  const track = level.createTrack();
  const road = level.createRoad({ track });
  const environment = await level.createEnvironment({
    track,
    loadTexture: async () => new T.Texture(),
    async loadAsset(url) {
      const bytes = await readModelFile(
        new URL(`../../../public${url}`, import.meta.url),
      );
      const model = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        '',
      );
      model.scene.traverse(remember);
      return model;
    },
  });
  const ids = new Set();
  for (const owner of [environment, road]) {
    owner.group.traverse(remember);
    assert.ok(owner.group.userData.spatialBatches.batches > 0);
    owner.group.traverse((o) => {
      if (o.material?.transparent) assert.ok(!o.isBatchedMesh);
      if (o.name === 'Shatterline / basin divide') {
        assert.ok(o.userData.aoExclude && !o.isBatchedMesh);
      }
      if (!o.userData.placementIds) return;
      assert.ok(o.isBatchedMesh && o.perObjectFrustumCulled);
      assert.equal(o.instanceCount, o.userData.placementIds.length);
      for (const id of o.userData.placementIds) {
        ids.add(id);
        assert.equal(
          o.userData.aoExclude,
          id.includes('geology-distant-range'),
        );
      }
    });
    owner.dispose();
    owner.dispose();
  }
  assert.deepEqual(ids, new Set(environment.placements.map((p) => p.id)));
  for (const { name, releases } of owned.values())
    assert.equal(releases, 1, name);
});
