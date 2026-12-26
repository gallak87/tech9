import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { SamplingCache } from './sampling-cache.js';
import { createTubeSurface } from './tube-surface.js';
import { createShatterlineTrack } from './model.js';
import {
  magneticFrame,
  projectMagneticBody,
} from '../../../physics/magnetic-body.js';

test('the surveyed descent preserves metric distance and its monotonic scenery spine across the fold', () => {
  const t = createShatterlineTrack();
  let z = -Infinity;
  for (let s = 0; s < t.length - 1; s += 3.71) {
    const h = t.sourceAt(s),
      spine = t.spineZAt(h);
    assert.ok(spine > z);
    assert.ok(Math.abs(t.sourceAtSpineZ(spine) - h) < 1e-7);
    assert.ok(Math.abs(t.distanceAt(h) - s) < 1e-8);
    const a = t.sample(s),
      b = t.sample(s + 1);
    assert.ok(Math.abs(b.position.distanceTo(a.position) - 1) < 0.0001);
    assert.ok(a.quaternion.angleTo(b.quaternion) < 0.012);
    assert.ok(b.position.sub(a.position).normalize().dot(a.tangent) > 0.9999);
    z = spine;
  }
});
test('all three accelerators feed progressively longer straight flight corridors', () => {
  const t = createShatterlineTrack();
  let reach = 0,
    fall = 0;
  for (const j of t.jumps.filter((j) => j.hero)) {
    const a = t.sample(j.takeoff),
      b = t.sample(j.landingStart);
    const offset = b.position.sub(a.position);
    assert.ok(Math.abs(offset.dot(a.right)) < 0.01);
    assert.ok(Math.hypot(offset.x, offset.z) > reach);
    assert.ok(-offset.y > fall);
    reach = Math.hypot(offset.x, offset.z);
    fall = -offset.y;
  }
  assert.ok(reach > 850 && fall > 600);
});

test('query sharing stays bounded and overwriting a key does not evict a neighbor', () => {
  const cache = new SamplingCache(3);
  cache.set(1, 'one');
  cache.set(2, 'two');
  cache.set(3, 'three');
  cache.set(2, 'updated');
  cache.set(4, 'four');
  assert.equal(cache.get(1), undefined);
  assert.equal(cache.get(2), 'updated');
  assert.equal(cache.get(3), 'three');
  for (let i = 5; i < 10000; i++) cache.set(i, i);
  assert.equal(cache.values.size, 3);
  assert.equal(cache.keys.length, 3);
});

function flatFrame(distance) {
  return {
    position: new T.Vector3(0, 0, distance),
    tangent: new T.Vector3(0, 0, 1),
    right: new T.Vector3(1, 0, 0),
    up: new T.Vector3(0, 1, 0),
    quaternion: new T.Quaternion(),
    bank: 0,
    roll: 0,
    curvature: 0,
  };
}

test('surface sharing reuses exact queries while public samples remain independent', () => {
  let samples = 0;
  const tube = createTubeSurface({
    sample(distance) {
      samples++;
      return flatFrame(distance);
    },
    start: 100,
    end: 3000,
  });
  const distance = 1200,
    lateral = 3,
    footprint = { heading: 0.13, halfWidth: 2.7, halfLength: 4.2 };
  const expected = tube.sampleSurface(distance, lateral);
  const clearance = expected.hullClearance(footprint);
  const firstSupport = expected.hullSupport(footprint);
  const calls = samples;
  const mutated = tube.sampleSurface(distance, lateral);
  mutated.position.set(900, 800, 700);
  mutated.tangent.set(1, 2, 3);
  mutated.right.set(4, 5, 6);
  mutated.up.set(7, 8, 9);
  mutated.quaternion.set(1, 1, 1, 1);
  mutated.bounds.min = 1234;
  const support = mutated.hullSupport(footprint);
  support.sheet = 999;
  const actual = tube.sampleSurface(distance, lateral);
  assert.equal(samples, calls);
  for (const field of ['position', 'tangent', 'right', 'up', 'quaternion'])
    assert.deepEqual(actual[field], expected[field]);
  assert.deepEqual(actual.bounds, expected.bounds);
  assert.equal(actual.hullClearance(footprint), clearance);
  assert.deepEqual(actual.hullSupport(footprint), firstSupport);
});

test('optional geometry queries retain exact basis and hull support without force derivatives', () => {
  let samples = 0;
  const tube = createTubeSurface({
    sample(distance) {
      samples++;
      return flatFrame(distance);
    },
    start: 100,
    end: 3000,
  });
  const geometry = tube.sampleSurface(1200, 3, { geometryOnly: true });
  assert.equal(geometry.curvature, undefined);
  const geometrySamples = samples;
  const full = tube.sampleSurface(1200, 3);
  assert.ok(
    samples > geometrySamples,
    'ordinary force queries still evaluate curvature',
  );
  assert.equal(typeof full.curvature, 'number');
  const footprint = { heading: -0.17, halfWidth: 2.7, halfLength: 4.2 };
  for (const key of [
    'position',
    'tangent',
    'right',
    'up',
    'quaternion',
    'bounds',
    'longitudinalMetric',
    'longitudinalShear',
    'period',
  ])
    assert.deepEqual(geometry[key], full[key]);
  assert.deepEqual(
    geometry.hullSupport(footprint),
    full.hullSupport(footprint),
  );
  assert.equal(
    geometry.hullClearance(footprint),
    full.hullClearance(footprint),
  );
});

test('Newton geometry queries preserve the solved coordinates and final complete force frame', () => {
  const tube = createTubeSurface({ sample: flatFrame, start: 100, end: 3000 });
  const track = {
    sample: flatFrame,
    sampleSurface: tube.sampleSurface,
    width: 50,
    length: 4000,
    closed: false,
  };
  const fullOnly = {
    ...track,
    sampleSurface: (s, l) => tube.sampleSurface(s, l),
  };
  for (const distance of [150, 480, 1200, 2690, 2950]) {
    for (const lateral of [-15, 0, 13]) {
      const original = tube.sampleSurface(distance, lateral);
      const position = original.position
        .clone()
        .addScaledVector(original.up, 0.6);
      const expected = projectMagneticBody(
        fullOnly,
        position,
        distance + 2,
        lateral - 1,
      );
      const actual = projectMagneticBody(
        track,
        position,
        distance + 2,
        lateral - 1,
      );
      assert.equal(actual.distance, expected.distance);
      assert.equal(actual.lateral, expected.lateral);
      for (const key of [
        'position',
        'tangent',
        'right',
        'up',
        'quaternion',
        'curvature',
        'longitudinalMetric',
        'longitudinalShear',
        'period',
      ])
        assert.deepEqual(actual.frame[key], expected.frame[key]);
      const forceFrame = magneticFrame(track, distance, lateral);
      assert.equal(forceFrame.curvature, original.curvature);
    }
  }
});
