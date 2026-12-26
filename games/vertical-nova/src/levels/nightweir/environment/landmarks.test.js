import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../../../physics/collision-world.js';
import { createNightweirTrack } from '../track/model.js';
import { POWER } from '../stations.js';
import { createLandmarks, landmarkSolids } from './landmarks.js';

const track = createNightweirTrack();

test('train, berth and cargo doors follow the district supply and reset without drift', (t) => {
  const distance = { value: 0 };
  const assets = createLandmarks(track, { uniforms: { distance } });
  t.after(() => assets.dispose());
  const position = (name) => assets.group.getObjectByName(name).position;
  const train = position('Central Station / reservoir local');
  const ferry = position('Port / cross-channel ferry');
  const door = position('Port / loading doors 1');
  const initial = [train.x, ferry.x, door.y];
  const visit = (s, reducedMotion = false) => {
    distance.value = s;
    assets.update({ settings: { reducedMotion } });
    return [train.x, ferry.x, door.y];
  };
  assert.deepEqual(visit(POWER.train), initial);
  visit(POWER.station);
  const crossing = track.sample(POWER.station).position;
  assert.ok(train.x > crossing.x && train.x - crossing.x < 140);
  assert.equal(train.z, crossing.z);
  const harbor = visit(track.finishDistance);
  assert.ok(ferry.x > initial[1]);
  assert.ok(door.y > initial[2]);
  assert.deepEqual(visit(0), initial);
  assert.deepEqual(visit(track.finishDistance), harbor);
  assert.deepEqual(visit(0, true), visit(track.finishDistance, true));
});

test('station, pressure mains and quays clear the whole road and block deliberate misses', (t) => {
  const triangles = [];
  landmarkSolids(track, ({ name, kind, geometry }) => {
    assert.equal(kind, 'structure');
    triangles.push(
      ...indexedTriangles(
        geometry.attributes.position.array,
        geometry.index.array,
        { id: name, kind },
      ),
    );
  });
  const world = createCollisionWorld({
    id: 'landmarks',
    version: 1,
    geometryId: track.geometryVersion,
    triangles,
  });
  t.after(() => world.dispose());
  const envelope = { halfWidth: track.width / 2 + 1, hover: 11, halfLength: 4 };
  for (let s = 0; s < track.length; s += 20)
    assert.equal(
      world.sweepHull(track.sample(s), track.sample(s + 20), envelope),
      null,
      'at ' + s,
    );
  const a = track.sample(POWER.station),
    b = track.sample(POWER.station);
  b.position.y += 48;
  assert.equal(world.sweepHull(a, b).shape.id, 'Central Station / viaduct');
});
