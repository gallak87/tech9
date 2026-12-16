import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTrackContract } from '../../../../tools/level-checks/track-contract.mjs';
import { VEHICLE_HULL } from '../../../physics/hull.js';
import { createDevices } from '../devices.js';
import { createJackpotTrack } from './model.js';

const track = createJackpotTrack();
const { sample, landmarks: m } = track;

test('the 40m boulevard wraps in metres and follows the roulette rim', () => {
  assertTrackContract(track, {
    arcTolerance: 0.001,
    maxFrameTurnPerMetre: 0.03,
  });
  assert.equal(track.width, 40);
  assert.ok(track.length > 8800 && track.length < 9400);
  const { center, radius } = track.roulette;
  for (let s = m.roulette; s < m.parade; s += 3) {
    const f = sample(s);
    const edge = f.position.addScaledVector(f.right, track.width / 2);
    const clearance = Math.hypot(edge.x - center.x, edge.z - center.z) - radius;
    assert.ok(clearance > 1 && clearance < 3, 'wheel clearance at ' + s);
  }
  assert.equal(track.bumpers.length, 12);
  assert.equal(new Set(track.bumpers.map((b) => b.id)).size, 12);
  for (const b of track.bumpers) {
    const reach = b.side * b.lateral - b.radius;
    assert.ok(reach > 10 + VEHICLE_HULL.halfWidth && reach < track.width / 2);
    assert.equal(track.isGap(b.distance), false);
  }
});

test('both shoulders advance through the full roll and overhung Vault wall', () => {
  assert.ok(
    Math.abs(sample(m.casino).roll - sample(m.barrel).roll - 2 * Math.PI) <
      0.01,
  );
  const middle = (m.barrel + m.casino) / 2;
  assert.ok(sample(middle).up.y < -0.98);
  let invertedWall = 0;
  const shoulder = (s, x) => {
    const f = sample(s);
    return f.position.addScaledVector(f.right, x);
  };
  for (let s = 1; s < track.length - 1; s += 2) {
    const f = sample(s);
    if (s >= m.vault && s < m.chute && f.up.y < -0.2) invertedWall += 2;
    const twisted =
      (s >= m.slalom && s < m.casino) || (s >= m.vault && s < m.chute);
    for (const x of [-20, 20]) {
      const travel = shoulder(s + 0.5, x).sub(shoulder(s - 0.5, x));
      assert.ok(travel.dot(f.tangent) > 0.7, 'shoulder folded at ' + s);
      if (!twisted) continue;
      // An offset ship follows a longer helix than the centre of the roll.
      const lane = track.sampleSurface(s, x);
      assert.ok(lane.position.distanceTo(shoulder(s, x)) < 1e-5);
      assert.ok(Math.abs(lane.longitudinalMetric - travel.length()) < 0.025);
      assert.ok(lane.tangent.dot(travel.normalize()) > 0.999);
      assert.ok(lane.tangent.cross(lane.right).distanceTo(lane.up) < 1e-5);
    }
  }
  assert.ok(invertedWall > 120);
});

test('two clear jump corridors align with the launch strips and receiver checkpoints', () => {
  const devices = createDevices(track);
  assert.deepEqual(
    track.jumps.map((j) => j.id),
    ['crown', 'chute'],
  );
  for (const j of track.jumps) {
    const a = sample(j.takeoff),
      b = sample(j.landingStart);
    const delta = b.position.clone().sub(a.position);
    assert.ok(Math.abs(delta.y + j.drop) < 0.01);
    assert.ok(Math.abs(Math.hypot(delta.x, delta.z) - j.gap) < 0.01);
    assert.ok(Math.abs(delta.dot(a.right)) < 0.01);
    assert.ok(a.tangent.y < -0.15 && a.tangent.dot(b.tangent) > 0.95);
    assert.equal(track.surfaceCoverage(j.takeoff), 1);
    assert.equal(track.surfaceCoverage((j.takeoff + j.landingStart) / 2), 0);
    assert.equal(track.surfaceCoverage(j.landingStart), 1);
    assert.ok(j.recovery > j.landingStart && j.recovery < j.landingEnd);
    assert.deepEqual(
      track.checkpoints
        .map((c) => c.distance)
        .filter((s) => s > j.takeoff && s <= j.landingEnd),
      [j.landingStart],
    );
    assert.ok(
      devices.some(
        (d) =>
          d.type === 'vector' &&
          d.distance > j.takeoff - 140 &&
          d.distance < j.takeoff - 60,
      ),
    );
    for (const d of devices) {
      assert.ok(
        d.distance + d.length / 2 < j.takeoff ||
          d.distance - d.length / 2 > j.landingEnd,
        d.id,
      );
    }
  }
  for (const { distance } of track.showcases)
    assert.equal(track.isGap(distance), false);
});
