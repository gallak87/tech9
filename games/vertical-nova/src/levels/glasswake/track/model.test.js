import test from 'node:test';
import assert from 'node:assert/strict';
import { createGlasswakeTrack } from './model.js';
import { surfAt } from '../surface.js';
import { createDevices } from '../devices.js';

const track = createGlasswakeTrack();
const { sample, landmarks: m, length } = track;

test('Glasswake closes on a metric centreline and both shoulders clear the underpass', () => {
  assert.ok(length > 8750 && length < 8850);
  const grid = sample(170).position;
  const lower = sample(m.underpass).position;
  assert.ok(Math.hypot(grid.x - lower.x, grid.z - lower.z) < 1);
  assert.ok(grid.y - lower.y > 300);
  for (const lateral of [-26, 0, 26]) {
    const frame = (s) => track.sampleSurface(s, lateral);
    const seam = frame(0);
    assert.ok(seam.position.distanceTo(frame(length).position) < 1e-6);
    assert.ok(frame(-0.5).tangent.dot(frame(0.5).tangent) > 0.9999);
    for (let s = 0; s < length; s += 4) {
      const f = frame(s);
      const delta = frame(s + 0.5).position.sub(frame(s - 0.5).position);
      assert.ok(Math.abs(delta.length() - f.longitudinalMetric) < 0.003);
      assert.ok(delta.normalize().dot(f.tangent) > 0.99998);
      assert.ok(Math.abs(f.right.dot(f.tangent)) < 1e-6);
      assert.ok(Math.abs(f.up.length() - 1) < 1e-6);
    }
  }
});

test('Rift Dive stays upright and Terminator holds 180° through the entire plunge', () => {
  for (const [start, span, drop, peak, inverted] of [
    [m.dive, 440, 300, 68, false],
    [m.plunge, 650, 440, 75, true],
  ]) {
    const end = start + span;
    assert.ok(
      Math.abs(sample(start).position.y - sample(end).position.y - drop) < 0.01,
    );
    let deepest = 0;
    for (let s = start; s <= end; s += 5) {
      const f = sample(s);
      deepest = Math.max(deepest, -f.tangent.y);
      assert.equal(f.up.y < 0, inverted);
    }
    assert.ok(Math.abs((Math.asin(deepest) * 180) / Math.PI - peak) < 0.01);
  }
  assert.ok(Math.abs(m.inverted - m.rollIn - 400) < 1e-6);
  assert.ok(Math.abs(m.upright - m.rollOut - 400) < 1e-6);
  assert.ok(Math.abs(m.plunge - m.inverted - 100) < 1e-6);
  assert.ok(Math.abs(m.rollOut - m.pullout - 100) < 1e-6);
  for (const s of [m.rollIn, m.upright]) assert.ok(sample(s).up.y > 0.999);
  for (const s of [m.inverted, m.rollOut]) assert.ok(sample(s).up.y < -0.999);
});

test('one ordered checkpoint per leap, solid lips, open spans and clear receiving decks', () => {
  const devices = createDevices(track);
  assert.equal(track.jumps.length, 2);
  for (const [i, j] of track.jumps.entries()) {
    const lip = sample(j.takeoff);
    const offset = sample(j.landingStart).position.sub(lip.position);
    assert.ok(Math.abs(Math.hypot(offset.x, offset.z) - [600, 650][i]) < 0.01);
    assert.ok(Math.abs(-offset.y - [210, 320][i]) < 0.01);
    assert.ok(
      Math.abs((Math.asin(lip.tangent.y) * 180) / Math.PI - [6, 0][i]) < 0.1,
    );
    assert.equal(track.isGap(j.takeoff), false);
    assert.equal(track.isGap(j.landingStart), false);
    assert.equal(track.isGap(j.takeoff + length + 1), true);
    assert.equal(track.supportedRuns[i][1], j.takeoff);
    assert.equal(track.supportedRuns[i + 1][0], j.landingStart);
    assert.deepEqual(
      track.checkpoints
        .map((c) => c.distance)
        .filter((s) => s > j.takeoff && s <= j.landingEnd),
      [j.landingStart],
    );
    assert.ok(
      devices.every(
        (d) =>
          d.distance + d.length / 2 < j.takeoff ||
          d.distance - d.length / 2 > j.landingEnd,
      ),
    );
    assert.ok(
      devices.every(
        (d) =>
          d.distance < j.takeoff - 1000 ||
          d.distance > j.takeoff ||
          d.type === 'vector' ||
          d.type === 'aegis',
      ),
    );
    assert.ok(
      devices.some(
        (d) =>
          d.type === 'vector' &&
          j.takeoff > d.distance &&
          j.takeoff - d.distance < 160,
      ),
    );
  }
});

test('surf lanes occupy exactly the outside 45% of each half-road on every lap', () => {
  assert.equal(track.currents.length, 3);
  for (const c of track.currents) {
    const s = (c.start + c.end) / 2;
    const x = (track.width / 2) * c.side;
    assert.ok(sample(s).curvature * c.side < 0);
    assert.equal(surfAt(track, c.start, x * 0.8), c);
    assert.equal(surfAt(track, c.end, x * 0.8), null);
    assert.equal(surfAt(track, s, x * 0.549), null);
    assert.equal(surfAt(track, s, x * 0.55), c);
    assert.equal(surfAt(track, s + length, x), c);
    assert.equal(surfAt(track, s - length, x * 0.8), c);
    assert.equal(surfAt(track, s, x * 1.01), null);
    assert.equal(surfAt(track, s, -x * 0.8), null);
  }
});
