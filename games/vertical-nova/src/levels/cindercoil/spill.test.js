import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { framePoint } from '../../track/frames.js';
import { createCindercoilTrack } from './track/model.js';
import { createCalderaHeight } from './environment/geometry.js';
import { sampleSpill } from './mechanics.js';
import { createSpillGeometry } from './spill.js';

test('the spill follows both deck boundaries and turns off the shoulder at the zone ends', (t) => {
  const track = createCindercoilTrack();
  const zone = track.surgeZones.find((z) => z.kind === 'spill');
  const { flow, bed } = createSpillGeometry(
    track,
    zone,
    createCalderaHeight(track),
  );
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  t.after(() => {
    flow.dispose();
    bed.dispose();
    material.dispose();
  });
  const lava = new T.Mesh(flow, material);
  const apron = new T.Mesh(bed, material);
  const ray = new T.Raycaster();
  const halfDeck = track.width / 2;
  for (const [end, sign] of [
    [zone.start, 1],
    [zone.end, -1],
  ]) {
    for (const offset of [
      -14, -8, -5, -3, -1, -0.25, -0.02, 0, 0.1, 1, 3, 5, 8, 12, 22, 38, 54, 67,
    ]) {
      const s = end + sign * offset;
      const frame = track.sample(s);
      const { center, halfWidth } = sampleSpill(zone, s);
      const probes = [
        -halfDeck + 0.02,
        -13,
        -10,
        -8,
        0,
        8,
        10,
        13,
        halfDeck - 0.02,
      ];
      for (const edge of [center - halfWidth, center + halfWidth])
        probes.push(edge - 0.04, edge + 0.04);
      for (const lateral of probes) {
        if (Math.abs(lateral) > halfDeck) continue;
        ray.set(framePoint(frame, lateral, 6), frame.up.clone().negate());
        ray.far = 6;
        const expected = offset >= 0 && Math.abs(lateral - center) < halfWidth;
        assert.equal(
          ray.intersectObject(lava).length > 0,
          expected,
          `spill at ${s}, lateral ${lateral}`,
        );
        ray.set(framePoint(frame, lateral, 80), frame.up.clone().negate());
        ray.far = 90;
        assert.equal(
          ray.intersectObject(apron).length,
          0,
          `apron at ${s}, lateral ${lateral}`,
        );
      }
    }
  }
});
