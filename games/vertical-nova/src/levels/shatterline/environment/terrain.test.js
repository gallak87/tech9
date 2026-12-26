import { createCollisionWorld } from '../../../physics/collision-world.js';
import { createShatterlineSceneryTriangles } from './placements.js';
import { bankTriangles } from './banks.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry } from 'three';
import { createShatterlineTrack } from '../track/model.js';
import {
  createShatterlineTerrainGeometry,
  createShatterlineTerrainTriangles,
} from './terrain.js';

test('the reservoir has a continuous shoreline on the packed racing mesh', (t) => {
  const water = new BufferGeometry();
  const land = createShatterlineTerrainGeometry(createShatterlineTrack(), {
    water,
  });
  t.after(() => {
    land.dispose();
    water.dispose();
  });
  const wet = water.attributes.position;
  const dry = land.attributes.position;
  const height = wet.getY(0);
  const boundary = new Set();
  const key = (p, i) => [p.getX(i), p.getY(i), p.getZ(i)].join(',');
  function edge(p, a, b) {
    return [key(p, a), key(p, b)].sort().join('|');
  }
  // Interior edges occur twice. Each exposed edge must also bound a rock
  // triangle or the far view through the tube shows a crack in the valley.
  for (let i = 0; i < wet.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      assert.equal(wet.getY(i + j), height);
      const id = edge(wet, i + j, i + ((j + 1) % 3));
      if (!boundary.delete(id)) boundary.add(id);
    }
  }
  assert.ok(boundary.size > 0);
  for (let i = 0; i < land.index.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = land.index.getX(i + j),
        b = land.index.getX(i + ((j + 1) % 3));
      if (dry.getY(a) === height && dry.getY(b) === height)
        boundary.delete(edge(dry, a, b));
    }
  }
  assert.equal(boundary.size, 0);
});

test('mountain spurs and machinery clear the racing deck and the exposed roll exits', (t) => {
  const track = createShatterlineTrack();
  const scenery = createCollisionWorld({
    id: 'shatterline-cross-section',
    geometryId: track.geometryVersion,
    version: 1,
    triangles: [
      ...createShatterlineTerrainTriangles(track),
      ...createShatterlineSceneryTriangles(track),
      ...bankTriangles(track),
    ],
  });
  t.after(() => scenery.dispose());
  const section = (s) => {
    const f = track.sample(s);
    f.position.addScaledVector(f.up, 8);
    return f;
  };
  const volume = { halfWidth: track.width / 2 - 0.2, halfLength: 2, hover: 8 };
  let pose = section(0);
  for (let s = 4; s < track.length; s += 4) {
    const next = section(s);
    const hit = scenery.sweepHull(pose, next, volume);
    assert.ok(!hit, `Scenery intrudes at ${s}m: ${hit?.shape.id}`);
    pose = next;
  }
});
