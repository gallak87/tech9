import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLevel2Track, buildLevel2Blockout } from './index.js';

const track = createLevel2Track();

test('orbital blockout is a closed metre-parameterized route with continuous complete frames', () => {
  let actualLength = 0;
  for (let distance = 0; distance < track.length - 0.001; distance += 1) {
    const frame = track.sample(distance);
    const next = track.sample(distance + 1);
    const chord = frame.position.distanceTo(next.position);
    actualLength += chord;
    assert.ok(Math.abs(chord - 1) < 0.0003, `Arc parameter at ${distance}`);
    assert.ok(
      frame.tangent.angleTo(next.tangent) < 0.016,
      `Curve radius at ${distance}`,
    );
    assert.ok(
      frame.quaternion.angleTo(next.quaternion) < 0.022,
      `Frame step at ${distance}`,
    );
    assert.ok(
      [...frame.position.toArray(), ...frame.quaternion.toArray()].every(
        Number.isFinite,
      ),
    );
    for (const axis of [frame.right, frame.up, frame.tangent])
      assert.ok(Math.abs(axis.length() - 1) < 1e-9);
    assert.ok(Math.abs(frame.right.dot(frame.up)) < 1e-9);
    assert.ok(Math.abs(frame.right.dot(frame.tangent)) < 1e-9);
    assert.ok(Math.abs(frame.up.dot(frame.tangent)) < 1e-9);
  }
  assert.ok(Math.abs(track.length - 8880) < 0.001);
  assert.ok(Math.abs(actualLength - 8880) < 0.035);
  const before = track.sample(-0.001);
  const after = track.sample(0.001);
  assert.ok(before.position.distanceTo(after.position) < 0.00201);
  assert.ok(before.quaternion.angleTo(after.quaternion) < 0.0001);
  assert.ok(
    track
      .sample(50)
      .position.distanceTo(track.sample(track.length + 50).position) < 1e-8,
  );
});

test('nonadjacent sections and overpasses leave a vehicle-and-camera envelope clear', () => {
  const count = 1100;
  const frames = Array.from({ length: count }, (_, index) =>
    track.sample((index * track.length) / count),
  );
  let crossings = 0;
  let minimumSeparation = Infinity;
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      if ((Math.min(j - i, count - j + i) * track.length) / count < 160)
        continue;
      const a = frames[i];
      const b = frames[j];
      const separation = a.position.distanceTo(b.position);
      minimumSeparation = Math.min(minimumSeparation, separation);
      if (
        Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) >=
        45
      )
        continue;
      crossings += 1;
      // Road half-width, local 12 m overhead camera/vehicle envelope, and slab.
      const verticalExtent = (frame) =>
        (Math.abs(frame.right.y) * track.width) / 2 + Math.abs(frame.up.y) * 15;
      const clearance =
        Math.abs(a.position.y - b.position.y) -
        verticalExtent(a) -
        verticalExtent(b);
      assert.ok(
        clearance > 25,
        `Overpass envelope clearance ${clearance} at ${i}/${j}`,
      );
    }
  }
  assert.ok(crossings > 0, 'The outbound transfer must cross the Horizon dive');
  assert.ok(
    minimumSeparation > 80,
    `Nonadjacent centreline separation ${minimumSeparation}`,
  );
});

test('both launch axes align with the full receiving straight and credit one gate', () => {
  assert.equal(track.jumps.length, 2);
  for (const {
    takeoff,
    landingStart,
    landingEnd,
    launchAlignment,
  } of track.jumps) {
    const lip = track.sample(takeoff);
    const offset = track.sample(landingStart).position.sub(lip.position);
    const gap = offset.dot(lip.tangent);
    assert.ok(offset.y < -35 && offset.y > -46);
    assert.ok(gap > 190 && gap < 215);
    assert.ok(landingEnd - landingStart >= 400);
    assert.ok(Math.abs(offset.dot(lip.right)) < 0.001);
    for (let s = takeoff - launchAlignment; s <= landingEnd; s += 5) {
      const frame = track.sample(s);
      assert.equal(frame.bank, 0);
      assert.ok(frame.right.angleTo(lip.right) < 0.001);
      assert.equal(
        track.surfaceCoverage(s),
        s > takeoff && s < landingStart ? 0 : 1,
      );
      assert.equal(
        track.supportedRuns.some(([a, b]) => s >= a && s <= b),
        !track.isGap(s),
      );
    }
    assert.deepEqual(
      track.checkpoints
        .map((c) => c.distance)
        .filter((s) => s >= takeoff && s <= landingEnd),
      [landingStart],
    );
  }
});

test('Horizon pitches steeply into an upright catch and two banked climbs', () => {
  assert.ok(track.sample(600).bank < -0.4);
  assert.ok(track.sample(1110).bank > 0.3);
  for (let s = 1480; s <= 1640; s += 5) {
    assert.ok(track.sample(s).tangent.y < -0.96);
    assert.equal(track.sample(s).bank, 0);
  }
  assert.ok(Math.abs(track.sample(1820).tangent.y) < 0.001);
  assert.ok(track.sample(2800).tangent.y > 0.64);
  for (let s = 5230; s <= 5370; s += 5) {
    assert.ok(
      Math.abs(track.sample(s).bank - THREE.MathUtils.degToRad(98)) < 1e-8,
    );
    assert.ok(track.sample(s).up.y < -0.1);
  }
  assert.ok(track.sample(8420).bank > 0.5);
  for (let start = 0; start < track.length - 400; start += 50) {
    // Only the launch runways can be straight and level for 400 metres.
    if (
      track.jumps.some(
        (j) =>
          start + 400 >= j.takeoff - j.launchAlignment && start < j.landingEnd,
      )
    )
      continue;
    assert.ok(
      Array.from({ length: 40 }, (_, i) => track.sample(start + i * 10)).some(
        (f) => Math.abs(f.curvature) > 0.0004 || Math.abs(f.tangent.y) > 0.15,
      ),
      'flat filler at ' + start,
    );
  }
});

test('review sections cover the circuit and every human jump starts parked', () => {
  assert.equal(track.sections[0].start, 0);
  assert.equal(track.sections.at(-1).end, track.length);
  assert.equal(track.review.kind, 'bare-track');
  assert.equal(track.checkpoints.length, 9);
  for (let i = 0; i < track.sections.length; i += 1) {
    const section = track.sections[i];
    if (i) assert.equal(track.sections[i - 1].end, section.start);
    assert.ok(
      section.showcase > section.start && section.showcase < section.end,
    );
    const scenario = track.scenarios[`${section.id}-showcase`];
    assert.equal(scenario.distance, section.showcase);
    assert.equal(scenario.speed, 0);
    assert.equal(scenario.heading, 0);
    assert.ok(
      track.bounds.containsPoint(track.sample(section.showcase).position),
    );
  }
});

test('bare mesh shares road frames, has finite surface geometry and stays above the planet', () => {
  const group = buildLevel2Blockout(track);
  const surface = group.children.find((child) => child.userData.drivingSurface);
  const position = surface.geometry.getAttribute('position');
  const stations = surface.geometry.getAttribute('roadCoord');
  const count = position.count / 9 - 1;
  for (let index = 0; index <= count; index += 1) {
    const station = stations.getX(index * 9);
    assert.ok(!track.isGap(station));
    const frame = track.sample(station);
    for (const side of [0, 1]) {
      const point = new THREE.Vector3().fromBufferAttribute(
        position,
        index * 9 + side * 8,
      );
      const expected = frame.position
        .clone()
        .addScaledVector(
          frame.right,
          side ? track.width / 2 : -track.width / 2,
        );
      assert.ok(point.distanceTo(expected) < 0.0003);
    }
  }
  const planetCenter = new THREE.Vector3().fromArray(
    track.review.planet.center,
  );
  for (let distance = 0; distance < track.length; distance += 5) {
    assert.ok(
      track.sample(distance).position.distanceTo(planetCenter) -
        track.review.planet.radius >
        135,
    );
  }
  let triangleCount = 0;
  group.traverse((object) => {
    if (!object.geometry) return;
    assert.ok(
      Array.from(object.geometry.getAttribute('position').array).every(
        Number.isFinite,
      ),
    );
    triangleCount +=
      (object.geometry.index?.count ??
        object.geometry.getAttribute('position').count) / 3;
  });
  assert.ok(
    triangleCount < 110000,
    'Bare review geometry stays intentionally lightweight',
  );
  assert.ok(group.children.length <= 12);
  group.userData.dispose();
});
