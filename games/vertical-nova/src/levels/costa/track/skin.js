import { Float32BufferAttribute } from 'three';
import { sweepGeometry } from '../../../track/geometry.js';
import { span, split } from '../bridges.js';

// Split static triangles at each hinge. A contact with the moving leaf
// belongs to the analytic surface rather than a stale flat collision mesh.
export function visitSkin(track, visit) {
  function deck(start, end, a, b, name, bounds, moving = false) {
    const step = moving ? 8 : 2.65;
    const range = { start, end, step };
    const emit = (kind, profile, extra = {}) => {
      const geometry = sweepGeometry(track, profile, {
        ...range,
        ...(kind === 'deck' ? { transverseStep: 4 } : {}),
      });
      visit(
        kind + '-' + name,
        geometry,
        { kind, ...(kind === 'structure' ? {} : bounds), ...extra },
        moving,
      );
    };
    emit('deck', [
      [a, 0],
      [b, 0],
    ]);
    emit('structure', [
      [b, 0],
      [b + 0.9, -1.7],
      [b - 2, -3.6],
      [a + 2, -3.6],
      [a - 0.9, -1.7],
      [a, 0],
    ]);
    for (const [side, x] of [
      [-1, a],
      [1, b],
    ]) {
      const points = [
        [x, 0],
        [x, 1.22],
        [x + side * 0.26, 1.51],
        [x + side * 0.95, 1.51],
        [x + side * 0.95, -1.76],
      ];
      const geometry = sweepGeometry(
        track,
        side < 0 ? points.reverse() : points,
        range,
      );
      const heights = new Float32Array(geometry.attributes.position.count);
      const { rows } = geometry.userData.sweep;
      for (let k = 0; k < heights.length; k++)
        heights[k] = points[Math.floor(k / (2 * rows)) + (k % 2)][1];
      geometry.setAttribute(
        'railHeight',
        new Float32BufferAttribute(heights, 1),
      );
      visit(
        'rail-' + side + '-' + name,
        geometry,
        { kind: 'rail', roadBoundary: true, ...bounds },
        moving,
      );
    }
  }
  for (const support of track.supportedRanges) {
    const bridge = track.bridges.find((j) => j.takeoff === support.end);
    const stop = support.end - (bridge ? span : 0);
    for (const { id, start, end } of track.sections) {
      const a = Math.max(start, support.start),
        b = Math.min(end, stop);
      if (b > a + 0.01) deck(a, b, -22, 22, id, support);
    }
    if (bridge) {
      deck(stop, support.end, -22, split, 'leaf-' + bridge.id, support, bridge);
      deck(stop, bridge.landingStart, split, 22, 'quay-' + bridge.id, {
        start: stop,
        end: bridge.landingStart,
      });
    }
  }
}
