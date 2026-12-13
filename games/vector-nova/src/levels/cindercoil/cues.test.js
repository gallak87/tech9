import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCindercoilCues } from './cues.js';
import { sampleSurge } from './mechanics.js';
import { createCindercoilTrack } from './track/model.js';

test('lava coordinates follow the two moving banks and run downhill through the diagonal crossing', (t) => {
  const track = createCindercoilTrack();
  const cues = createCindercoilCues(track);
  t.after(() => cues.dispose());
  const flows = cues.group.children.filter((mesh) =>
    mesh.geometry?.hasAttribute('cinderEdge'),
  );
  assert.equal(flows.length, track.surgeZones.length);
  for (const [i, zone] of track.surgeZones.entries()) {
    const mesh = flows[i];
    const { position, uv, cinderEdge } = mesh.geometry.attributes;
    assert.equal(uv.count, position.count);
    if (zone.kind === 'spill') {
      // Either side of the stream must sample a different portion of the
      // moving crust. One unbroken downstream coordinate spans both falls.
      let previous = -1;
      for (let j = 0; j < uv.count; j += 8) {
        assert.ok(uv.getY(j) > previous);
        previous = uv.getY(j);
        assert.ok(uv.getX(j) < 0 && uv.getX(j + 6) > 0);
        assert.equal(uv.getY(j + 6), previous);
      }
      continue;
    }
    const frame = track.sample(zone.start);
    for (const phase of [3.1, 3.3, 5, 7.65]) {
      const time = phase - zone.phaseOffset + 13;
      cues.update({ time, settings: { reducedMotion: true } });
      const { boundary } = sampleSurge(time, zone);
      const lip = new T.Vector3()
        .fromBufferAttribute(position, 2)
        .sub(frame.position);
      assert.ok(Math.abs(lip.dot(frame.right) - zone.side * boundary) < 0.001);
      assert.ok(Math.abs(uv.getY(2) - (15 - boundary)) < 0.001);
      assert.equal(cinderEdge.getX(1), -1);
      assert.equal(cinderEdge.getX(2), 1);
    }
  }
});
