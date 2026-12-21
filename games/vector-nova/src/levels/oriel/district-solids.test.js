import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { extractOrielDistricts } from '../../../tools/bake-oriel-district-solids.mjs';
import { mockLevelModelFetch } from '../../../tools/level-model-files.mjs';
import { createCollisionWorld } from '../../physics/collision-world.js';
import { createOrielEnvironment } from './environment/index.js';
import { hubGateDistances } from './environment/habitat.js';
import { createOrielTrack } from './track/model.js';
import { orielDistrictSolids } from './district-solids.js';
import kit from './district-solids.json' with { type: 'json' };

test('Oriel transfer solids match the production civic kit and current district placements', async (t) => {
  mockLevelModelFetch(t);
  t.mock.method(
    T.TextureLoader.prototype,
    'loadAsync',
    async () => new T.Texture(),
  );
  const track = createOrielTrack();
  const scene = await createOrielEnvironment({ track });
  t.after(() => scene.dispose());
  const current = extractOrielDistricts(track, scene.group);
  assert.equal(
    current.fingerprint,
    kit.fingerprint,
    'Regenerate with node tools/bake-oriel-district-solids.mjs',
  );
  assert.deepEqual(current, kit);
  assert.throws(
    () => orielDistrictSolids({ geometryVersion: 'stale' }),
    /Rebuild/,
  );
});

test('Oriel missed landings hit the hillside court and both Sunline cheeks, leaving the centre open', (t) => {
  const track = createOrielTrack();
  const world = createCollisionWorld({
    id: 'oriel-civic-probe',
    version: 1,
    geometryId: kit.fingerprint,
    triangles: orielDistrictSolids(track),
  });
  t.after(() => world.dispose());
  const gate = hubGateDistances(track)[1];
  const pose = (offset, x) => {
    const f = track.sample(gate + offset);
    f.position.addScaledVector(f.up, 5).addScaledVector(f.right, x);
    return f;
  };
  for (const side of [-48, 48]) {
    const hit = world.sweepHull(pose(-25, side), pose(25, side));
    assert.equal(hit?.shape.id, 'oriel-sunline-gate');
    assert.equal(hit.shape.kind, 'structure');
  }
  assert.equal(world.sweepHull(pose(-25, 0), pose(25, 0)), null);
  // A full-boost Terrace miss deflects off the hillside toward this gallery.
  const quaternion = track.sample(track.jumps[0].landingStart).quaternion;
  const hit = world.sweepHull(
    { position: new T.Vector3(930, 1012, 816), quaternion },
    { position: new T.Vector3(931, 1005, 854), quaternion },
  );
  assert.equal(hit?.shape.id, 'oriel-garden-court');
  assert.equal(hit.shape.kind, 'structure');
});
