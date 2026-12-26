import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createAlpineTrack } from '../track/model.js';
import { landscape } from './land.js';
import { resortLots, visitResortSolids } from './resort.js';

test('Alpine foundations meet the snow, and physical sites leave both shoulders open', () => {
  const track = createAlpineTrack();
  const { ground } = landscape(track);
  const sites = resortLots(track, ground);
  // Sample edges too. On the steepest terraces, a foundation can meet
  // the terrain on all four corners and still bridge a hollow.
  for (const site of sites) {
    const { x, z, bottom, width, depth, yaw } = site;
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw);
    for (let k = -4; k <= 4; k++)
      for (let j = -4; j <= 4; j++) {
        const u = (width * k) / 8,
          v = (depth * j) / 8;
        assert.ok(
          bottom <= ground(x + u * cs + v * sn, z + v * cs - u * sn),
          site.kind + ' floats at ' + site.s,
        );
      }
  }
  const guide = [];
  for (let s = 0; s <= track.length; s += 4)
    guide.push(track.sample(s).position);
  const p = new Vector3();
  visitResortSolids({ track, ground }, (id, center, q, w, h, d) => {
    assert.ok(Math.min(w, h, d) > 0, id);
    const inverse = q.clone().invert();
    const margin = track.width / 2 + 1;
    const cutoff = Math.hypot(w, d) / 2 + margin;
    for (const point of guide) {
      if (
        Math.abs(point.z - center.z) > cutoff ||
        Math.abs(point.x - center.x) > cutoff
      )
        continue;
      p.subVectors(point, center).applyQuaternion(inverse);
      const dx = Math.max(0, Math.abs(p.x) - w / 2),
        dz = Math.max(0, Math.abs(p.z) - d / 2);
      if (Math.hypot(dx, dz) < margin) assert.fail(id + ' intrudes on course');
    }
  });
});
