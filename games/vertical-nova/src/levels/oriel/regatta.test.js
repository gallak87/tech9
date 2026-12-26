import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { regattaSites } from './environment/regatta.js';
import { terrainHeight, lakeAt } from './environment/habitat.js';
import { createOrielTrack } from './track/model.js';

test('each cutter sits on its reservoir and clears the entire track including both jumps', () => {
  const track = createOrielTrack(),
    sites = regattaSites(track);
  assert.ok(sites.length > 0);
  const poses = sites.map((m) => new Vector3().setFromMatrixPosition(m));
  for (const p of poses) {
    const a = Math.atan2(p.x, 1000 - p.y);
    assert.ok(lakeAt(a, p.z) <= 0.91);
    assert.ok(
      Math.abs(1000 - Math.hypot(p.x, 1000 - p.y) - terrainHeight(a, p.z)) <
        0.01,
    );
  }
  for (let d = 0; d < track.length; d += 4) {
    const { position } = track.sample(d);
    for (const p of poses) assert.ok(position.distanceTo(p) > 75);
  }
});
