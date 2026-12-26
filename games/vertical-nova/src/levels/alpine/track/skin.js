import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { landscape } from '../environment/land.js';

// Vertical twin columns and a raked cap beam beneath each span. Inversions
// carry themselves on the continuous folded box section.
function supports(track, start, end) {
  const { ground } = landscape(track);
  const parts = [];
  const count = Math.ceil((end - start) / 48);
  for (const roll of track.inversions) {
    for (let s = roll.start; s <= roll.end; s += 16) {
      if (s < start || s >= end) continue;
      const f = track.sample(s);
      for (const [width, depth, thickness, y] of [
        [39, 1.6, 1.35, -4.38],
        [31, 1.1, 0.93, -5.33],
      ]) {
        parts.push(
          new T.BoxGeometry(width, thickness, depth)
            .applyQuaternion(f.quaternion)
            .translate(...framePoint(f, 0, y).toArray()),
        );
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const s = start + ((end - start) * (i + 0.5)) / count;
    const f = track.sample(s);
    if (f.up.y < 0.49) continue;
    parts.push(
      new T.BoxGeometry(38.4, 2.75, 6.3)
        .applyQuaternion(f.quaternion)
        .translate(...framePoint(f, 0, -4.6).toArray()),
    );
    for (const side of [-1, 1]) {
      const p = framePoint(f, side * 12, -5.1);
      const base = ground(p.x, p.z) - 8;
      const h = p.y - base;
      if (h < 1) continue;
      const pier = new T.BoxGeometry(3.6, h, 4.2).rotateY(
        Math.atan2(f.tangent.x, f.tangent.z),
      );
      const pos = pier.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const dx = pos.getX(k),
          dz = pos.getZ(k);
        const top = p.y - (f.up.x * dx + f.up.z * dz) / f.up.y;
        pos.setXYZ(k, p.x + dx, pos.getY(k) > 0 ? top : base, p.z + dz);
      }
      pier.computeVertexNormals();
      parts.push(pier);
      if (h > 14)
        parts.push(
          new T.BoxGeometry(7.4, 2.85, 6.5)
            .applyQuaternion(f.quaternion)
            .translate(...framePoint(f, side * 12, -6.3).toArray()),
        );
    }
  }
  if (!parts.length) return null;
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return geo;
}

export function visitSkin(track, visit) {
  const w = track.width / 2,
    outer = w + 1;
  const girder = [
    [-outer, 0],
    [-outer, -1.4],
    [3 - outer, -4],
    [outer - 3, -4],
    [outer, -1.4],
    [outer, 0],
  ];
  for (const [index, support] of track.supportedRanges.entries()) {
    const from = index === 0 ? -100 : support.start;
    const n = Math.ceil((support.end - from) / 420);
    for (let i = 0; i < n; i++) {
      const boundary = (k) => from + ((support.end - from) * k) / n;
      const range = {
        start: boundary(i),
        end: i + 1 === n ? support.end : boundary(i + 1),
        step: 2.8,
      };
      const id = index + '-' + i;
      visit(
        'road-' + id,
        sweepGeometry(
          track,
          [
            [-w, 0],
            [w, 0],
          ],
          { ...range, transverseStep: 5 },
        ),
        { kind: 'deck', ...support },
      );
      visit('spine-' + id, sweepGeometry(track, [...girder].reverse(), range), {
        kind: 'structure',
      });
      const pillars = supports(track, range.start, range.end);
      if (pillars) visit('piers-' + id, pillars, { kind: 'structure' });
      for (const side of [-1, 1]) {
        const a = side * w,
          b = side * outer;
        const profile = [
          [a, 0],
          [a, 0.38],
          [a + 0.18 * side, 0.67],
          [a + 0.18 * side, 1.35],
          [a, 1.41],
          [a, 1.79],
          [b, 1.79],
          [b, 0],
        ];
        if (side < 0) profile.reverse();
        const geo = sweepGeometry(track, profile, range);
        const levels = new Float32Array(geo.attributes.position.count);
        for (let k = 0; k < levels.length; k++)
          levels[k] =
            profile[Math.floor(k / (2 * geo.userData.sweep.rows)) + (k % 2)][1];
        geo.setAttribute('railHeight', new T.BufferAttribute(levels, 1));
        visit('guard-' + id + '-' + side, geo, {
          kind: 'rail',
          roadBoundary: true,
          ...support,
        });
      }
    }
  }
  for (const j of track.jumps)
    for (const s of [j.takeoff, j.landingStart]) {
      const f = track.sample(s);
      const g = new T.BufferGeometry().setFromPoints(
        girder.map(([x, y]) => framePoint(f, x, y)),
      );
      g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
      g.computeVertexNormals();
      visit('end-' + s, g, { kind: 'structure' });
    }
}
