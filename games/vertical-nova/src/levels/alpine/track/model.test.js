import assert from 'node:assert/strict';
import test from 'node:test';
import { framePoint } from '../../../track/frames.js';
import { landscape } from '../environment/land.js';
import { createAlpineTrack } from './model.js';
import { visitSkin } from './skin.js';

const track = createAlpineTrack();
test('Alpine Rush measures the unsupported arcs and keeps its three ski hills separate', () => {
  assert.equal(track.closed, false);
  assert.equal(track.finishDistance, 18300);
  assert.equal(track.length - track.finishDistance, 650);
  const spans = [];
  visitSkin(track, (_id, geo, info) => {
    if (info.kind === 'deck') {
      const { start, end } = geo.userData.sweep;
      const last = spans.at(-1);
      if (last?.end === start) last.end = end;
      else spans.push({ start: Math.max(0, start), end });
    }
    geo.dispose();
  });
  assert.deepEqual(spans, track.supportedRanges);
  assert.equal(spans.length, 4);
  const expected = [
    [450, 300],
    [750, 550],
    [550, 400],
  ];
  track.jumps.forEach(({ takeoff, landingStart, landingEnd, recovery }, i) => {
    assert.equal(spans[i].end, takeoff);
    assert.equal(spans[i + 1].start, landingStart);
    const lip = track.sample(takeoff);
    const arrival = track.sample(landingStart);
    const delta = lip.position.sub(arrival.position);
    const [gap, drop] = expected[i];
    assert.ok(Math.abs(delta.y - drop) < 0.01);
    assert.ok(Math.abs(Math.hypot(delta.x, delta.z) - gap) < 0.01);
    assert.ok(lip.tangent.dot(arrival.tangent) > 0.999);
    assert.equal(track.surfaceCoverage((takeoff + landingStart) / 2), 0);
    assert.equal(track.surfaceCoverage(recovery), 1);
    assert.ok(landingStart < recovery && recovery < landingEnd);
  });
});

test('Both shoulders, the inverted chase view and the jump envelopes clear the terrain', () => {
  const { ground } = landscape(track);
  for (let s = 0; s < track.length; s += 3) {
    const f = track.sample(s);
    for (const x of [-22, 0, 22])
      for (const y of [-1, 8, 15]) {
        const p = framePoint(f, x, y);
        assert.ok(p.y - ground(p.x, p.z) > 3, 'terrain at ' + s + 'm');
      }
  }
});
