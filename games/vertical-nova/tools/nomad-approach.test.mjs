import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createNomadTrack } from '../src/levels/nomad/track/model.js';

const track = createNomadTrack();
const degrees = 180 / Math.PI;

// The launch keys are hull-local. Repositioning the fleet can change the
// gaps, but easing the approach must never detach a lip from its carrier.
const launchKeys = [
  [13, 69, 380],
  [194, 229, 380],
  [182, 214, 380],
  [-18, 73, 380],
  [0, 72, 380],
  [338, 288, 268],
  [14, 161, 380],
  [-17, 73, 380],
  [12, 74, 380],
  [462, 335, 549],
];

test('Nomad takeoffs and receiving mouths meet the actual carrier decks', () => {
  assert.equal(track.jumps.length, launchKeys.length);
  for (const [index, jump] of track.jumps.entries()) {
    const departure = track.carriers[index];
    const receiver = track.carriers[index + 1];
    assert.equal(departure.id, jump.departureCarrierId);
    assert.equal(receiver.id, jump.receivingCarrierId);
    const height = ['roof', 'descent'].includes(receiver.mode)
      ? receiver.sourceLaneRoof
      : receiver.sourceFloor;
    for (const [distance, carrier, key] of [
      [jump.takeoff, departure, launchKeys[index]],
      [jump.landingStart, receiver, [0, height, -receiver.sourceLength / 2]],
    ]) {
      const expected = new Vector3(...key)
        .multiply(carrier.scale)
        .applyQuaternion(carrier.quaternion)
        .add(carrier.origin);
      assert.ok(
        track.positionAt(distance).distanceTo(expected) < 1e-7,
        `${jump.id}: physical transfer mouth detached from ${carrier.id}`,
      );
    }
  }
});

test('all ten Nomad takeoffs have a physical bank-free straight across the driving lanes', () => {
  for (const jump of track.jumps) {
    const { length, yawDegrees, pitchDegrees } = jump.launchStraight;
    assert.ok(length >= jump.launchAlignment && length >= 135);
    const yaw = yawDegrees / degrees;
    const pitch = pitchDegrees / degrees;
    const direction = new Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const right = track.sample(jump.takeoff - 60).right;
    // Stay one metre inside each join, beyond the sub-metre frame stencil.
    for (let beforeLip = length - 1; beforeLip >= 1; beforeLip -= 0.5) {
      const frame = track.sample(jump.takeoff - beforeLip);
      assert.ok(
        frame.tangent.angleTo(direction) < 0.001,
        `${jump.id}: launch angle changes ${beforeLip} m before its lip`,
      );
      assert.ok(
        Math.abs(frame.bank) < 1e-9,
        `${jump.id}: launch straight remains banked ${beforeLip} m before its lip`,
      );
      const expected = track
        .positionAt(jump.takeoff)
        .addScaledVector(direction, -beforeLip);
      assert.ok(
        frame.position.distanceTo(expected) < 0.01,
        `${jump.id}: the settled approach is not a physical straight`,
      );
      for (const lateral of [-24, 24]) {
        const surface = track.sampleSurface(jump.takeoff - beforeLip, lateral);
        assert.ok(
          surface.tangent.angleTo(direction) < 0.001,
          `${jump.id}: ${lateral} m lane changes its launch angle`,
        );
        assert.ok(
          surface.position.distanceTo(
            expected.clone().addScaledVector(right, lateral),
          ) < 0.01,
          `${jump.id}: ${lateral} m lane is not a parallel physical straight`,
        );
      }
    }
  }
});

function pitchAt(distance) {
  const chord = track
    .positionAt(distance + 2)
    .sub(track.positionAt(distance - 2));
  return Math.atan2(chord.y, Math.hypot(chord.x, chord.z)) * degrees;
}

test('all Nomad approaches bound vertical pitch changes before the lip', () => {
  // The four roof transfers flatten out after steep descents. Keep the
  // shorter transfers closer to the salt grade until their final straights.
  for (const jump of track.jumps) {
    const maximumChange = jump.bigAir ? 4 : 1.5;
    let worst = 0;
    for (let beforeLip = 295; beforeLip >= 7; beforeLip -= 0.5) {
      const distance = jump.takeoff - beforeLip;
      worst = Math.max(
        worst,
        Math.abs(pitchAt(distance + 5) - pitchAt(distance - 5)),
      );
    }
    assert.ok(
      worst <= maximumChange,
      `${jump.id}: ${worst.toFixed(3)} degrees per 10 m exceeds ${maximumChange}`,
    );
  }
});

test('the two largest Nomad transfers ease their steep approach humps', () => {
  for (const [index, maximumPitch] of [
    [5, 16],
    [9, 23],
  ]) {
    const jump = track.jumps[index];
    for (let beforeLip = 300; beforeLip >= 3; beforeLip -= 0.5) {
      assert.ok(
        pitchAt(jump.takeoff - beforeLip) <= maximumPitch,
        `${jump.id}: vertical hump exceeds ${maximumPitch} degrees`,
      );
    }
  }
});
