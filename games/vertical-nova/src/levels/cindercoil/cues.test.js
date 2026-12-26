import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCindercoilCues } from './cues.js';
import { sampleSurge, warningStation } from './mechanics.js';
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
    let end = 0;
    while (end + 2 < uv.count && uv.getX(end + 2) === 0) end++;
    for (const phase of [3.1, 3.3, 5, 7.65]) {
      const time = phase - zone.phaseOffset + 13;
      cues.update({ time, settings: { reducedMotion: true } });
      const { boundary } = sampleSurge(time, zone);
      const lip = new T.Vector3()
        .fromBufferAttribute(position, end)
        .sub(frame.position);
      assert.ok(Math.abs(lip.dot(frame.right) - zone.side * boundary) < 0.001);
      assert.ok(Math.abs(uv.getY(end) - (track.width / 2 - boundary)) < 0.001);
      assert.equal(cinderEdge.getX(1), -1);
      assert.equal(cinderEdge.getX(end), 1);
      for (let i = 0; i < uv.count; i++) {
        assert.ok(
          uv.getY(i) >= 0 && uv.getY(i) <= track.width / 2 - boundary + 1e-5,
        );
      }
    }
  }
});

test('the marker, stack slots and exhaust count three breaths ahead of each surge', (t) => {
  const track = createCindercoilTrack();
  const cues = createCindercoilCues(track);
  t.after(() => cues.dispose());
  for (const zone of track.surgeZones.filter((z) => z.kind !== 'spill')) {
    const bank = cues.group.getObjectByName(
      'Cindercoil / ' + zone.id + ' pressure stacks',
    );
    const mark = bank.getObjectByName('Cindercoil / white decision mark');
    const frame = track.sample(warningStation(zone));
    const marker = new T.Box3().setFromObject(mark);
    assert.ok(
      marker.containsPoint(
        frame.position.clone().addScaledVector(frame.up, 0.05),
      ),
    );
    assert.ok((zone.end - warningStation(zone)) / 159 < 3);
    const slots = bank.children.filter((o) =>
      o.name.includes('pressure slots'),
    );
    const exhaust = bank.getObjectByName('Cindercoil / vent breaths');
    const streams = bank.getObjectByName('Cindercoil / pressure door outflow');
    assert.equal(slots.length, 3);
    for (const quality of ['low', 'high']) {
      const start = 13 - zone.phaseOffset;
      for (let i = 0; i < 3; i++) {
        const time = start + i + 0.35;
        cues.update({ time, settings: { quality } });
        assert.equal(sampleSurge(time, zone).breaths, i + 1);
        assert.equal(
          slots.filter((o) => o.material.color.g > 0.9).length,
          i + 1,
        );
        assert.equal(exhaust.visible, true);
        assert.ok(exhaust.count <= (quality === 'low' ? 6 : 12));
        assert.equal(streams.visible, false);
        const settings = { quality, reducedMotion: true };
        cues.update({ time, settings });
        const still = exhaust.instanceMatrix.array.slice();
        cues.update({ time: time + 0.3, settings });
        assert.deepEqual(exhaust.instanceMatrix.array, still);
      }
      cues.update({ time: start + 3.5, settings: { quality } });
      assert.equal(exhaust.visible, false);
      assert.ok(slots.every((o) => o.material.color.r > 2));
      assert.equal(streams.visible, true);
      const wet = sampleSurge(start + 3.5, zone);
      assert.equal(track.width / 2 + wet.boundary, 22);
      cues.update({ time: start + 8, settings: { quality } });
      assert.equal(streams.visible, false);
      assert.ok(slots.every((o) => o.material.color.r < 0.1));
    }
  }
});
