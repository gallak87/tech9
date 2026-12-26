import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createVesperTrack } from './model.js';
import { createVesperRoad } from './road.js';
import { spill } from '../spill-phase.js';
import { createVesperCollisionWorld } from '../collision.js';
import { createRapierWorld } from '../../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../../physics/magnetic-boundaries.js';

test('Vesper keeps the entire 44 m ribbon through every runup, launch and receiver', async () => {
  const track = createVesperTrack();
  const road = createVesperRoad({ track });
  const collisionWorld = createVesperCollisionWorld({ track });
  const native = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  try {
    assert.equal(track.width, 44);
    const half = track.width / 2;
    const surfaces = road.group.children.filter(
      (mesh) => mesh.userData.drivingSurface,
    );
    let rows = 0;
    for (const mesh of surfaces) {
      const { start, end, rows: count, columns } = mesh.geometry.userData.sweep;
      const position = mesh.geometry.attributes.position;
      assert.equal(mesh.userData.rightEdge, half);
      for (let row = 0; row < count; row++) {
        const distance = start + ((end - start) * row) / (count - 1);
        const frame = track.sample(distance);
        const left = new Vector3().fromBufferAttribute(
          position,
          row * columns[0],
        );
        const right = new Vector3().fromBufferAttribute(
          position,
          (row + 1) * columns[0] - 1,
        );
        assert.ok(
          Math.abs(left.distanceTo(right) - track.width) < 0.001,
          `rendered width at ${distance} m`,
        );
        assert.ok(
          Math.abs(left.sub(frame.position).dot(frame.right) + half) < 0.001,
          `left edge at ${distance} m`,
        );
        assert.ok(
          Math.abs(right.sub(frame.position).dot(frame.right) - half) < 0.001,
          `right edge at ${distance} m`,
        );
        rows++;
      }
    }
    const supported = track.supportedRuns.reduce(
      (sum, [start, end]) => sum + end - start,
      0,
    );
    assert.ok(rows >= supported / 2, 'cross sections at most 2 m apart');
    const stations = [];
    for (let distance = 0.1; distance < track.length; distance += 27.3)
      if (!track.isGap(distance)) stations.push(distance);
    for (const jump of track.jumps)
      stations.push(
        jump.takeoff - 150,
        jump.takeoff - 75,
        jump.takeoff - 0.1,
        jump.landingStart + 0.1,
        jump.landingStart + 75,
        jump.landingEnd,
      );
    for (const distance of stations) {
      const frame = track.sample(distance);
      for (const lateral of [-half + 0.01, 0, half - 0.01])
        assert.ok(
          native.sampleRoadSurface(distance, lateral, frame),
          `native deck must reach ${lateral} m at ${distance} m`,
        );
      for (const lateral of [-half - 0.1, half + 0.1])
        assert.equal(
          native.sampleRoadSurface(distance, lateral, frame),
          null,
          `native deck ends at the visible edge at ${distance} m`,
        );
    }
    const guidance = road.group.getObjectByName(
      'Advance jump lane and landing guidance',
    );
    const uv = guidance.geometry.attributes.uv;
    for (const jump of track.jumps) {
      let left = Infinity,
        right = -Infinity;
      for (let vertex = 0; vertex < uv.count; vertex++) {
        const distance = uv.getY(vertex) * 16;
        if (distance < jump.takeoff - 150 || distance > jump.takeoff - 125)
          continue;
        const lateral = uv.getX(vertex) * track.width - half;
        left = Math.min(left, lateral);
        right = Math.max(right, lateral);
      }
      assert.ok(
        right - left > track.width * 0.85,
        `${jump.id} launch markings communicate the full apron width`,
      );
    }
  } finally {
    native.dispose();
    collisionWorld.dispose();
    road.dispose();
  }
});

test('Crown leap has a solid end face, two raised rails and water below the open gap', (t) => {
  const track = createVesperTrack();
  const world = createVesperCollisionWorld({ track });
  t.after(() => world.dispose());
  const { landingStart } = track.jumps[0];
  const frame = track.sample(landingStart);
  const pose = (x, y, z) => ({
    position: frame.position
      .clone()
      .addScaledVector(frame.right, x)
      .addScaledVector(frame.up, y)
      .addScaledVector(frame.tangent, z),
    quaternion: frame.quaternion,
  });
  const short = world.sweepHull(pose(0, -2, -11), pose(0, -2, 8));
  assert.equal(short.shape.kind, 'structure');
  assert.ok(short.surfaceNormal.dot(frame.tangent) < -0.99);
  for (const side of [-1, 1]) {
    const rail = world.sweepHull(pose(0, 1.2, 100), pose(side * 24, 1.2, 100));
    assert.equal(rail.shape.kind, 'rail');
    assert.equal(rail.shape.roadBoundary, true);
  }
  for (const side of [-1, 1]) {
    // Above the takeoff lip, the upper blade visible from the cockpit
    // must be included in the same physical corridor as the receiver.
    const lamp = world.sweepHull(
      pose(side * 36, 82, -12),
      pose(side * 36, 82, 19),
    );
    assert.equal(lamp.shape.kind, 'structure');
    assert.match(lamp.shape.id, /^crown-lantern-/);
  }
  const water = world.sweepHull(pose(0, 10, -100), pose(0, -90, -100));
  assert.equal(water.shape.kind, 'terrain');
  assert.equal(water.shape.id, 'crown-lake');
  assert.ok(Math.abs(water.point.y - spill.source[1]) < 1e-4);
  assert.ok(water.surfaceNormal.y > 0.99);
});
