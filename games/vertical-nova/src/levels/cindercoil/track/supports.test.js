import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { calderaKitURL } from '@worldkit/environment/volcanic';
import { mockLevelModelFetch } from '../../../../tools/level-model-files.mjs';
import { loadLevelModel } from '../../../assets/level-model.js';
import { createCindercoilEnvironment } from '../environment/index.js';
import { createCindercoilTrack } from './model.js';
import { createCindercoilRoad } from './production.js';

test('every pier and tower arm beds into its source and carries the rendered keel through a socket', async (t) => {
  mockLevelModelFetch(t, [calderaKitURL]);
  const track = createCindercoilTrack();
  const road = createCindercoilRoad({ track });
  t.after(() => road.dispose());
  const world = createCindercoilEnvironment({
    track,
    loadAsset: loadLevelModel,
  });
  t.after(() => world.dispose());
  await Promise.all([road.ready, world.ready]);
  world.group.updateMatrixWorld(true);
  road.group.updateMatrixWorld(true);
  const mesh = (name) => road.group.getObjectByName(name);
  const keel = mesh('Deep beveled ceramic box keel');
  const sockets = mesh('Ceramic keel bearing sockets');
  sockets.geometry.computeBoundingBox();
  const top = sockets.geometry.boundingBox.max.y;
  const matrix = new T.Matrix4();
  const used = new Set();
  for (const [arms, root] of [
    [
      mesh('Wide under-deck bracket arms'),
      mesh('Ceramic pier bearing capitals'),
    ],
    [
      mesh('Coil tower radial cantilevers / clearance filtered'),
      world.group.getObjectByName('hollow_tower'),
    ],
  ]) {
    for (let i = 0; i < arms.count; i++) {
      const label = `${arms.name} ${i}`;
      arms.getMatrixAt(i, matrix);
      const axis = new T.Vector3().setFromMatrixColumn(matrix, 1);
      const length = axis.length();
      // Cast along the rendered beam, requiring at least 25 cm of purchase.
      const ray = new T.Raycaster(
        new T.Vector3().setFromMatrixPosition(matrix),
        axis.normalize(),
        0,
        length / 2 - 0.25,
      );
      const hit = ray.intersectObject(sockets)[0];
      assert.ok(hit, label + ' misses its socket');
      ray.ray.direction.negate();
      assert.ok(ray.intersectObject(root).length, label + ' misses its anchor');
      assert.ok(!used.has(hit.instanceId), label + ' shares a socket');
      used.add(hit.instanceId);

      // Check the actual swept underside across the bearing, including the roll.
      sockets.getMatrixAt(hit.instanceId, matrix);
      const up = new T.Vector3(0, 1, 0).transformDirection(matrix);
      for (const x of [-0.6, 0.6])
        for (const z of [-0.6, 0.6]) {
          ray.set(new T.Vector3(x, 0, z).applyMatrix4(matrix), up);
          const contact = ray.intersectObject(keel)[0];
          assert.ok(contact && contact.distance < top, label + ' leaves a gap');
          assert.ok(
            top - contact.distance < 0.5,
            label + ' extends too far into the deck',
          );
        }
    }
  }
  assert.equal(used.size, sockets.count);
});
