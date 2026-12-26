import assert from 'node:assert/strict';
import test from 'node:test';
import { createCostaTrack } from './model.js';

const track = createCostaTrack();
const { sample, landmarks: m } = track;

test('both shoulders advance through the bends, rolls and grid seam', () => {
  for (let s = 0; s < track.length; s++) {
    const a = sample(s);
    const b = sample(s + 1);
    for (const edge of [-track.width / 2, track.width / 2]) {
      const step = b.position
        .clone()
        .addScaledVector(b.right, edge)
        .sub(a.position)
        .addScaledVector(a.right, -edge);
      assert.ok(step.dot(a.tangent) > 0.5, 'folded shoulder at ' + s);
    }
  }
});

test('the Cape Plunge pulls out before the sustained inverted climb', () => {
  const crest = sample(m.pines);
  const base = sample(m.spire);
  assert.equal(crest.position.y - base.position.y, 250);
  assert.ok(crest.up.y > 0.999 && base.up.y > 0.999);
  let steep = 0;
  for (let s = m.pines; s < m.spire; s++) {
    assert.equal(track.isGap(s), false);
    if (sample(s).tangent.y < -Math.sin(Math.PI / 4)) steep++;
  }
  assert.ok(steep > 150);
  const middle = (m.spire + m.limone) / 2;
  for (let s = middle - 160; s <= middle + 160; s++) {
    const f = sample(s);
    assert.ok(Math.abs(f.roll + Math.PI) < 1e-6);
    assert.ok(f.tangent.y > 0);
  }
  assert.ok(sample(m.limone).up.y > 0.999);
});

test('jump approaches face the receiving straights and credit one checkpoint', () => {
  assert.deepEqual(
    track.bridges.map((j) => j.id),
    ['porto', 'regina'],
  );
  for (const j of track.jumps) {
    const approach = track.scenarios[j.id + '-approach'];
    const arrival = sample(j.landingStart);
    const delta = arrival.position.clone().sub(sample(j.takeoff).position);
    assert.ok(Math.abs(Math.hypot(delta.x, delta.z) - j.gap) < 0.01);
    assert.ok(Math.abs(delta.y + j.drop) < 0.01);
    const axis = delta.setY(0).normalize();
    for (let s = approach.distance; s < j.landingEnd; s += 5)
      assert.ok(sample(s).tangent.setY(0).normalize().dot(axis) > 0.999);
    assert.deepEqual(
      track.checkpoints
        .filter((c) => c.distance > j.takeoff && c.distance <= j.landingEnd)
        .map((c) => c.distance),
      [j.landingStart],
    );
  }
});
