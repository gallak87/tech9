import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLevel2Track, buildOrbitalTrack } from './index.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { createLatticeLayout, movingLatticeGaps } from './lattice.js';
import { deckStep } from './sweep.js';

const track = createLevel2Track();
const half = track.width / 2;
const [, middle, [outerStart, outerEnd]] = movingLatticeGaps(track.width);
const runner = (middle[1] + outerStart) / 2;
const slot = (outerStart + outerEnd) / 2;

test('opaque coverage follows runners, cross ribs and tapered apertures, including wrapped distances', () => {
  const layout = createLatticeLayout(track);
  assert.equal(layout.spans.length, 3);
  assert.equal(layout.surfaceCoverage(0, half + 0.01), 0);
  // Both tractor lanes need uninterrupted moving waves.
  for (const { start, end } of track.tows)
    for (let s = start; s <= end; s += 2)
      assert.equal(layout.spanAt(s), undefined);
  for (const span of layout.spans) {
    assert.ok(
      Math.abs(
        span.start / layout.step - Math.round(span.start / layout.step),
      ) < 1e-8,
    );
    assert.ok(
      Math.abs(span.end / layout.step - Math.round(span.end / layout.step)) <
        1e-8,
    );
    const open = span.start + 40;
    for (const x of [0, -slot, slot]) {
      assert.equal(layout.surfaceCoverage(open, x), 0);
      assert.equal(layout.surfaceCoverage(open + track.length, x), 0);
      assert.equal(layout.surfaceCoverage(open - track.length, x), 0);
    }
    for (const x of [1 - half, -runner, runner, half - 1])
      assert.equal(layout.surfaceCoverage(open, x), 1);
    for (const x of [1 - half, -slot, 0, slot, half - 1])
      assert.equal(layout.surfaceCoverage(span.start + 16, x), 1, 'cross rib');
    assert.equal(
      layout.surfaceCoverage(span.start + 8, middle[1] * 0.7),
      1,
      'solid taper beside the opening',
    );
    assert.equal(
      layout.surfaceCoverage(span.start + 8, 0),
      0,
      'opening widens from its tapered tip',
    );
    assert.equal(layout.surfaceCoverage(span.start, 0), 1);
    assert.equal(layout.surfaceCoverage(span.end, 0), 1);
    assert.ok(
      layout.surfaceCoverage(open, middle[1] - 0.07) > 0 &&
        layout.surfaceCoverage(open, middle[1] - 0.07) < 1,
      'contact alpha softens only at the physical edge',
    );
  }
  for (const distance of [
    0, 300, 1040, 2120, 2640, 3360, 4200, 5280, 6230, 7850,
  ])
    assert.equal(layout.surfaceCoverage(distance, 0), 1);
});

test('lattice holes are geometric through-apertures and opaque runners retain the original road triangle planes', () => {
  const group = buildOrbitalTrack(track);
  group.updateMatrixWorld(true);
  const surface = group.children.find((child) => child.userData.drivingSurface);
  const referenceGeometry = sweepGeometry(
    track,
    [
      [-half, 0],
      [half, 0],
    ],
    { step: 4, transverseStep: deckStep },
  );
  const referenceMaterial = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
  });
  const reference = new THREE.Mesh(referenceGeometry, referenceMaterial);
  reference.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  for (const span of group.userData.openSpans) {
    const distance = span.start + 40;
    const frame = track.sample(distance);
    for (const x of [0, -slot, slot, -runner, runner, 1 - half, half - 1]) {
      ray.set(framePoint(frame, x, 1), frame.up.clone().negate());
      ray.far = 2;
      const hits = ray.intersectObject(surface);
      const covered = group.userData.surfaceCoverage(distance, x) === 1;
      assert.equal(hits.length > 0, covered, `${span.name} lateral ${x}`);
      if (covered) {
        const oldHit = ray.intersectObject(reference)[0];
        assert.ok(
          hits[0].point.distanceTo(oldHit.point) < 0.0002,
          'unchanged contact triangle plane',
        );
      }
    }
    const walls = group.getObjectByName(
      'Open lattice aperture reveals / tapered mouths',
    );
    for (const x of [0, -slot, slot])
      for (const side of [-1, 1]) {
        ray.set(
          framePoint(frame, x, -1),
          frame.right.clone().multiplyScalar(side),
        );
        ray.far = runner;
        assert.ok(
          ray.intersectObject(walls).length,
          span.name + ' faces into the opening',
        );
      }
    ray.set(framePoint(frame, 0, 1), frame.up.clone().negate());
    ray.far = 13;
    assert.equal(
      ray.intersectObject(group, true).length,
      0,
      `${span.name} has no opaque keel beneath its aperture`,
    );
  }
  referenceGeometry.dispose();
  referenceMaterial.dispose();
  group.userData.dispose();
});
