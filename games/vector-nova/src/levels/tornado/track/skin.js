import * as T from 'three';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';

export const railHeight = 2.04;

// The deck and jump lips use the same triangles for rendering and contact.
export function visitSkin(track, visit, { collision = false } = {}) {
  const h = track.width / 2;
  for (const { start, end, id } of track.sections) {
    if (track.isGap((start + end) / 2)) continue;
    const twist = ['inversion', 'turbine', 'spillway'].includes(id);
    const straight = ['cut', 'lee', 'floodway'].includes(id);
    const interval = track.supportedRanges.find(
      (r) => r.start <= start + 0.001 && r.end >= end - 0.001,
    );
    const range = {
      start,
      end,
      step: straight ? 9 : twist ? 1.6 : 3.8,
      uvScale: 16,
    };
    const sweep = (points, transverseStep) =>
      sweepGeometry(track, points, { ...range, transverseStep });
    visit(
      'deck-' + id,
      sweep(
        [
          [-h, 0],
          [h, 0],
        ],
        straight ? 12 : twist ? 2 : 4,
      ),
      { kind: 'deck', ...interval },
    );
    visit(
      'girder-' + id,
      sweep([
        [h, 0],
        [h + 1, -0.6],
        [h - 2, -3.8],
        [-h + 2, -3.8],
        [-h - 1, -0.6],
        [-h, 0],
      ]),
      { kind: 'structure' },
    );
    for (const side of [-1, 1]) {
      // The steel sits above the concrete curb. Sweep one uninterrupted
      // inside face so a banked hull cannot ride up onto the curb cap.
      const g = sweep(
        [
          [h, 0],
          [h, collision ? railHeight : 1.1],
          [h + 0.85, collision ? railHeight : 1.14],
          [h + 0.9, -0.64],
        ].map(([u, v]) => [side * u, v]),
      );
      if (side < 0) {
        const a = g.index.array;
        for (let i = 0; i < a.length; i += 3)
          [a[i], a[i + 1]] = [a[i + 1], a[i]];
        g.computeVertexNormals();
      }
      visit('curb-' + id + '-' + side, g, {
        kind: 'rail',
        roadBoundary: true,
        ...interval,
      });
    }
  }
  for (const jump of track.jumps) {
    for (const s of [jump.takeoff, jump.landingStart]) {
      const f = track.sample(s),
        q = f.quaternion.clone();
      if (s === jump.landingStart)
        q.multiply(
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI),
        );
      visit(
        'lip-' + jump.id + '-' + s,
        new T.PlaneGeometry(track.width, 3.8).applyMatrix4(
          new T.Matrix4().compose(
            framePoint(f, 0, -1.9),
            q,
            new T.Vector3(1, 1, 1),
          ),
        ),
        { kind: 'structure' },
      );
    }
  }
}
