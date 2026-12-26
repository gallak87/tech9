import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { framePoint } from '../../../track/frames.js';
import { createNightweirTrack } from './model.js';
import { createNightweirRoad } from './road.js';

test('Nightweir wet decks reflect only their own seated lanterns, including on rolls', async (t) => {
  const track = createNightweirTrack();
  const road = createNightweirRoad({ track });
  t.after(() => road.dispose());
  await road.ready;

  const decks = road.group.children.filter((o) => o.userData.drivingSurface);
  assert.equal(decks.length, track.jumps.length + 1);
  const lenses = road.group.getObjectByName(
    'Nightweir / inspection lantern fixture',
  );
  const hood = road.group.getObjectByName('Nightweir / hoods');
  const lens = new Matrix4();
  const cap = new Matrix4();
  let instance = 0;
  for (const deck of decks) {
    const { postRange, roadCoord } = deck.geometry.attributes;
    assert.equal(postRange.count, roadCoord.count);
    const start = roadCoord.getX(0);
    const end = roadCoord.getX(roadCoord.count - 1);
    const first = postRange.getX(0);
    const last = postRange.getY(0);
    assert.ok(first <= last);
    if (start > 0) assert.ok(Math.abs(start - postRange.getZ(0)) < 0.001);
    if (end < track.length - 1)
      assert.ok(Math.abs(end - postRange.getW(0)) < 0.001);
    assert.ok(first === 0 || 78 + 84 * (first - 1) < start);
    assert.ok(78 + 84 * (last + 1) > end);
    for (let post = first; post <= last; post++) {
      const distance = 78 + 84 * post;
      assert.ok(distance >= start && distance <= end && !track.isGap(distance));
      const f = track.sample(distance);
      for (const side of [-1, 1]) {
        lenses.getMatrixAt(instance, lens);
        hood.getMatrixAt(instance, cap);
        const point = new Vector3().setFromMatrixPosition(lens);
        const expected = framePoint(f, side * (track.width / 2 + 3.8), 8.3);
        assert.ok(point.distanceTo(expected) < 0.001);
        assert.ok(point.equals(new Vector3().setFromMatrixPosition(cap)));
        assert.ok(
          new Vector3(0, 1, 0).transformDirection(lens).dot(f.up) > 0.99999,
        );
        instance++;
      }
    }
  }
  assert.equal(instance, lenses.count);
  assert.equal(instance, hood.count);

  for (const [i, jump] of track.jumps.entries()) {
    const s = jump.landingStart;
    const plate = road.group.getObjectByName(
      'Finite bridge end ' + (i + 1) + ' ' + s,
    );
    const normal = new Vector3().fromBufferAttribute(
      plate.geometry.attributes.normal,
      0,
    );
    assert.ok(normal.dot(track.sample(s).tangent) < -0.99, plate.name);
  }
  const up = track.sample(0).up;
  for (const side of [-1, 1]) {
    for (const name of ['Precast curb', 'Open storm gutter']) {
      const mesh = road.group.getObjectByName(name + ' 0 ' + side);
      const { normal } = mesh.geometry.attributes;
      const { rows } = mesh.geometry.userData.sweep;
      const top = new Vector3().fromBufferAttribute(normal, 2 * rows);
      assert.ok(top.dot(up) > 0.94, mesh.name);
    }
  }
});
