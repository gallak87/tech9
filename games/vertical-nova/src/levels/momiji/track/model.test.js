import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTrackContract } from '../../../../tools/level-checks/track-contract.mjs';
import { landscape, lakeBed } from '../environment/land.js';
import { createDevices } from '../devices.js';
import { createMomijiTrack } from './model.js';

const track = createMomijiTrack();

test('Momiji is a closed metre ribbon with both shoulders clear through the bell arcs', () => {
  assertTrackContract(track, {
    arcTolerance: 0.001,
    maxFrameTurnPerMetre: 0.025,
  });
  assert.deepEqual(
    track.jumps.map((j) => j.id),
    ['lake', 'ravine'],
  );
  assert.deepEqual(
    track.bells.map((b) => b.side),
    [-1, 1, -1],
  );
  for (const bell of track.bells) {
    const { start, end, radius, center, side } = bell;
    assert.ok(
      bell.captureStart < start &&
        start < bell.captureEnd &&
        bell.captureEnd < end,
    );
    assert.ok(
      track.sample(start).tangent.dot(track.sample(end).tangent) < -0.999,
    );
    for (let s = start; s < end; s += 2) {
      const frame = track.sample(s);
      const { x, z } = frame.position;
      assert.ok(
        Math.abs(Math.hypot(center.x - x, center.z - z) - radius) < 0.01,
      );
      assert.equal(Math.sign(frame.curvature), side);
      assert.ok(frame.curvature * frame.bank < 0, 'off-camber sling at ' + s);
    }
  }
  for (let s = 0; s < track.length; s += 2)
    for (const lateral of [-track.width / 2, track.width / 2]) {
      const f = track.sampleSurface(s, lateral);
      const travel = track
        .sampleSurface(s + 0.5, lateral)
        .position.sub(track.sampleSurface(s - 0.5, lateral).position);
      assert.ok(travel.dot(f.tangent) > 0.75, 'fold at ' + s);
      assert.ok(travel.normalize().dot(f.tangent) > 0.999);
    }
});

test('the lake flip reverses, the bamboo wall holds and the ridge rolls back through a full turn', () => {
  const m = track.landmarks;
  let straight = 0,
    inverted = 0,
    wall = 0,
    ridge = 0;
  const heading = (f) => Math.atan2(f.tangent.z, f.tangent.x);
  for (let s = 0; s < track.length; s++) {
    const a = track.sample(s),
      b = track.sample(s + 1);
    straight =
      track.isGap(s) || Math.abs(heading(a) - heading(b)) > 0.0001
        ? 0
        : straight + 1;
    assert.ok(straight <= 335, 'long straight at ' + s);
    if (s >= m.cascade && s < m.bridge) {
      if (a.up.y < -0.999) inverted++;
      assert.ok(Math.abs(a.curvature) < 0.009, 'steering spike at ' + s);
    }
    if (s >= m.ridge && a.up.y < -0.98) ridge++;
    if (s >= m.bamboo && s < m.wall && Math.abs(a.roll + 1.5 * Math.PI) < 0.001)
      wall++;
  }
  assert.ok(inverted >= 90 && wall >= 130);
  assert.ok(Math.abs(track.sample(m.bridge).roll) < 1e-6);
  assert.ok(Math.abs(track.sample(m.ridge).roll + 2 * Math.PI) < 0.001);
  assert.ok(ridge >= 20);
  assert.equal(track.sample(track.length - 1).roll, 0);
});

test('the terrain clears both shoulders through rolls and the water covers the flooded basin', () => {
  const land = landscape(track);
  for (let s = 0; s < track.length; s += 2) {
    if (track.isGap(s)) continue;
    const { position, right, up } = track.sample(s);
    for (const x of [-track.width / 2, 0, track.width / 2])
      for (const y of [0, 12]) {
        const p = position
          .clone()
          .addScaledVector(right, x)
          .addScaledVector(up, y);
        assert.ok(
          p.y > Math.max(land.water, land.height(p.x, p.z)) + 2,
          'terrain intrudes at ' + s,
        );
      }
  }
  const bed = land.terrain();
  try {
    const p = bed.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) <= land.water) {
        assert.ok(Math.abs(p.getX(i) - lakeBed.x) < lakeBed.width / 2);
        assert.ok(Math.abs(p.getZ(i) - lakeBed.z) < lakeBed.depth / 2);
      }
  } finally {
    bed.dispose();
  }
});

test('the opening crests once and settles before the torii without rocking between banks', () => {
  let peak = 0,
    climbing = true;
  const { torii } = track.landmarks;
  for (let s = 0; s < torii; s++) {
    const { bank, position, tangent } = track.sample(s);
    assert.ok(bank >= 0 && bank <= Math.PI / 36, 'opening bank at ' + s);
    if (tangent.y < 0) climbing = false;
    if (!climbing) assert.ok(tangent.y < 0.001, 'second crest at ' + s);
    peak = Math.max(peak, position.y);
  }
  assert.ok(peak - track.sample(0).position.y > 70);
  assert.ok(peak - track.sample(torii).position.y > 30);
});

for (const j of track.jumps)
  test(
    j.label +
      ' has a straight launch, a clear receiver and one landing checkpoint',
    () => {
      const { takeoff, landingStart, landingEnd } = j;
      const lip = track.sample(takeoff);
      const displacement = track
        .sample(landingStart)
        .position.sub(lip.position);
      assert.ok(Math.abs(displacement.y + j.drop) < 0.01);
      assert.ok(
        Math.abs(displacement.length() - Math.hypot(j.gap, j.drop)) < 0.01,
      );
      for (let s = takeoff - 150; s < landingEnd; s += 2) {
        const f = track.sample(s);
        assert.ok(f.right.dot(lip.right) > 0.9999);
        assert.equal(
          track.surfaceCoverage(s),
          s > takeoff && s < landingStart ? 0 : 1,
        );
      }
      assert.deepEqual(
        track.checkpoints
          .map((c) => c.distance)
          .filter((s) => s > takeoff && s <= landingEnd),
        [landingStart],
      );
      const devices = createDevices(track);
      assert.ok(
        devices.some(
          (d) =>
            d.type === 'vector' &&
            d.distance > takeoff - 150 &&
            d.distance < takeoff - 60,
        ),
      );
      for (const d of devices) {
        const from = d.distance - d.length / 2,
          to = d.distance + d.length / 2;
        assert.ok(to < takeoff || from > landingEnd);
        for (const b of track.bells)
          assert.ok(to < b.captureStart || from > b.end);
      }
    },
  );
