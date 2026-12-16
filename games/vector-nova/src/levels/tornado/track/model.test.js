import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTrackContract } from '../../../../tools/level-checks/track-contract.mjs';
import { createTornadoTrack } from './model.js';
import { createDevices } from '../devices.js';

const track = createTornadoTrack();
const { sample, landmarks: m } = track;
const degrees = (s) => (sample(s).roll * 180) / Math.PI;

test('Tornado Alley closes in metres with advancing 48 m shoulders', () => {
  assertTrackContract(track, {
    arcTolerance: 0.002,
    maxFrameTurnPerMetre: 0.04,
  });
  assert.equal(track.width, 48);
  assert.ok(Math.abs(track.length - 15650) < 5);
  assert.deepEqual(sample(0).position.toArray(), [840, 85, 1400]);
  let a = sample(0);
  for (let s = 1; s < track.length; s++) {
    const b = sample(s);
    assert.ok(b.position.y >= 0 && b.position.y <= 300);
    if (!track.isGap(s)) {
      for (const edge of [-24, 24]) {
        const step = b.position
          .clone()
          .addScaledVector(b.right, edge)
          .sub(a.position)
          .addScaledVector(a.right, -edge);
        assert.ok(step.dot(a.tangent) > 0.5, 'folded shoulder at ' + s);
      }
    }
    a = b;
  }
});

test('the switch levels before the silo, the gantry reverses, and the sling exits on its wall', () => {
  assert.ok(Math.abs(degrees(m.turbine + 284) - 115) < 0.1);
  assert.ok(Math.abs(degrees(m.turbine + 560)) < 0.1);
  assert.ok(Math.abs(degrees(m.silo) + 65) < 0.1);
  // Integrate the signed angle around the silo centre to distinguish
  // the full 540° climb from a hairpin with the same entry and exit.
  let angle = 0;
  let previous;
  for (let s = m.silo; s < m.highline - 180; s++) {
    const { x, z } = sample(s).position;
    const theta = Math.atan2(z - 336, x - 3229.5);
    if (previous !== undefined) {
      const diff = theta - previous;
      angle += Math.atan2(Math.sin(diff), Math.cos(diff));
    }
    previous = theta;
  }
  assert.ok(Math.abs(angle + 3 * Math.PI) < 0.01);
  let inverted = 0,
    vertical = 0;
  for (let s = m.inversion; s < m.wall; s++)
    if (sample(s).up.y < -0.99999) inverted++;
  assert.ok(inverted >= 168 && inverted <= 174);
  assert.ok(Math.abs(degrees(m.wall)) < 0.01);
  assert.ok(Math.abs(degrees(m.wall + 388) + 85) < 0.1);
  for (let s = m.spillway; s < m.underpass; s++)
    if (Math.abs(degrees(s) - 270) < 0.01) vertical++;
  assert.ok(vertical >= 390 && vertical <= 410);
  assert.ok(Math.abs(degrees(m.underpass) - 360) < 0.01);
});

test('three open gaps retain the V2 span, drop, clear receiver and checkpoint', () => {
  assert.equal(track.jumps.length, 3);
  const spans = [
    [150, 65, 470],
    [350, 200, 700],
    [440, 300, 940],
  ];
  for (const [index, jump] of track.jumps.entries()) {
    const [gap, drop, receiver] = spans[index];
    const a = sample(jump.takeoff),
      b = sample(jump.landingStart);
    const delta = b.position.clone().sub(a.position);
    assert.ok(Math.abs(Math.hypot(delta.x, delta.z) - gap) < 0.01);
    assert.ok(Math.abs(delta.y + drop) < 0.01);
    assert.ok(Math.abs(jump.landingEnd - jump.landingStart - receiver) < 0.01);
    assert.equal(track.surfaceCoverage(jump.takeoff + 1), 0);
    assert.equal(track.surfaceCoverage(jump.landingStart), 1);
    assert.deepEqual(
      track.checkpoints
        .filter(
          (c) => c.distance > jump.takeoff && c.distance <= jump.landingEnd,
        )
        .map((c) => c.distance),
      [jump.landingStart],
    );
    for (let s = jump.takeoff - 120; s < jump.landingEnd; s += 4) {
      assert.equal(track.windAt(s), 0);
      if (!track.isGap(s)) assert.ok(sample(s).tangent.dot(a.tangent) > 0.999);
    }
  }
});

test('the three launch strips and paired pickups leave gust warnings and receivers clear', () => {
  const devices = createDevices(track);
  for (const j of track.jumps) {
    assert.ok(
      devices.some(
        (d) =>
          d.type === 'vector' &&
          d.distance > j.takeoff - 135 &&
          d.distance < j.takeoff - 60,
      ),
    );
    for (const d of devices)
      assert.ok(
        d.distance + d.length / 2 < j.takeoff ||
          d.distance - d.length / 2 > j.landingEnd,
      );
  }
  for (const d of devices) {
    for (const g of track.gusts)
      assert.ok(
        d.distance + d.length / 2 < g.warning ||
          d.distance - d.length / 2 > g.end,
      );
    if (!['arc', 'ion', 'repulsor'].includes(d.type)) continue;
    assert.ok(
      devices.some(
        (a) =>
          a.type === 'aegis' &&
          a.lateral * d.lateral < 0 &&
          d.distance - a.distance > 0 &&
          d.distance - a.distance < 110,
      ),
    );
  }
});
