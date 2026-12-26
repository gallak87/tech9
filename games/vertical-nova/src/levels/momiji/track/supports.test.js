import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Matrix4, Triangle, Vector3 } from 'three';
import { createMomijiTrack } from './model.js';
import { visitSkin } from './skin.js';

test('Momiji viaduct piers clear both shoulders and the chase camera through every roll', () => {
  const track = createMomijiTrack();
  const h = track.width / 2;
  const corridor = new Box3(new Vector3(-h, 0, -1), new Vector3(h, 18, 1));
  const frames = [];
  for (let s = 0; s < track.length; s += 2) {
    const { position, quaternion } = track.sample(s);
    const inverse = new Matrix4()
      .makeRotationFromQuaternion(quaternion)
      .setPosition(position)
      .invert();
    frames.push({ s, position, inverse });
  }
  // A shaft can pierce the inverted deck while both its ends lie
  // outside the driveable volume. Test faces, not just corners.
  const face = new Triangle();
  let checked = 0;
  visitSkin(track, (id, geo) => {
    if (id.startsWith('piers-')) {
      geo.computeBoundingBox();
      const bounds = geo.boundingBox.expandByScalar(corridor.max.length());
      const p = geo.attributes.position,
        index = geo.index.array;
      const points = Array.from({ length: p.count }, () => new Vector3());
      for (const { s, position, inverse } of frames) {
        if (!bounds.containsPoint(position)) continue;
        for (let i = 0; i < p.count; i++)
          points[i].fromBufferAttribute(p, i).applyMatrix4(inverse);
        for (let i = 0; i < index.length; i += 3) {
          face.setFromPointsAndIndices(
            points,
            index[i],
            index[i + 1],
            index[i + 2],
          );
          if (corridor.intersectsTriangle(face))
            assert.fail(id + ' enters the road at ' + s + ' m');
          checked++;
        }
      }
    }
    geo.dispose();
  });
  assert.ok(checked > 0);
});
