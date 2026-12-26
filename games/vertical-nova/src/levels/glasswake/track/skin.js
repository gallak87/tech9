import * as T from 'three';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';

export const railHeight = 1.2;

// Don't smooth across the bevel of the ivory return. Its inner face is
// precisely at the edge of the magnetic sheet even in the two half-rolls.
function parapet(track, side, range) {
  const h = track.width / 2;
  const cross = [
    [h, 0],
    [h, railHeight - 0.14],
    [h + 0.18, railHeight],
    [h + 1.4, railHeight],
    [h + 1.6, 0.91],
    [h + 1.6, 0],
  ].map(([x, y]) => [side * x, y]);
  if (side < 0) cross.reverse();
  const rail = sweepGeometry(track, cross, range);
  const { rows } = rail.userData.sweep;
  const rim = new Float32Array(rail.attributes.position.count);
  for (let i = 0; i < rim.length; i++)
    rim[i] = cross[Math.floor(i / (rows * 2)) + (i % 2)][1];
  rail.setAttribute('rim', new T.BufferAttribute(rim, 1));
  return rail;
}

// Derive specular normals across each offset lane. Averaging the triangles
// alone leaves a visible kink where the next culling section starts.
function glass(track, range, transverseStep) {
  const h = track.width / 2;
  const geo = sweepGeometry(
    track,
    [
      [-h, 0],
      [h, 0],
    ],
    {
      ...range,
      transverseStep,
    },
  );
  const {
    rows,
    columns: [stride],
  } = geo.userData.sweep;
  const { roadCoord, normal } = geo.attributes;
  const across = new T.BufferAttribute(new Float32Array(3 * normal.count), 3);
  for (let i = 0; i < rows; i++) {
    const s = roadCoord.getX(i * stride);
    const f = track.sample(s);
    const before = track.sample(s - 0.3);
    const after = track.sample(s + 0.3);
    for (let j = i * stride; j < (i + 1) * stride; j++) {
      const x = roadCoord.getY(j);
      const up = framePoint(after, x, 0)
        .sub(framePoint(before, x, 0))
        .cross(f.right)
        .normalize();
      normal.setXYZ(j, up.x, up.y, up.z);
      across.setXYZ(j, f.right.x, f.right.y, f.right.z);
    }
  }
  geo.setAttribute('across', across);
  return geo;
}

// The central overhead view stays open. Only the two outside chords of
// the bridge continue below the glass, with exposed transverse ties.
function chord(track, side, range) {
  const h = track.width / 2;
  const cross = [
    [h, 0],
    [h + 1.6, 0],
    [h + 1.6, -1.52],
    [h + 0.08, -3.7],
    [h - 2.1, -3.7],
    [h - 2.1, -0.35],
    [h, -0.35],
    [h, 0],
  ].map(([x, y]) => [side * x, y]);
  if (side < 0) cross.reverse();
  return sweepGeometry(track, cross, range);
}

export function visitSkin(track, visit) {
  for (const [a, b] of track.supportedRuns) {
    const cells = Math.ceil((b - a) / 460);
    for (let i = 0; i < cells; i++) {
      const start = a + ((b - a) * i) / cells;
      const end = i === cells - 1 ? b : a + ((b - a) * (i + 1)) / cells;
      const twist =
        track.landmarks &&
        end > track.landmarks.rollIn &&
        start < track.landmarks.upright;
      const apron = track.jumps.some(
        (j) => start >= j.landingStart && end <= j.landingEnd,
      );
      const range = { start, end, step: twist ? 1.65 : apron ? 5 : 2.6 };
      const id = Math.round(start);
      visit(
        'glass-' + id,
        glass(track, range, twist ? 2.6 : apron ? 6.5 : 4),
        'deck',
      );
      for (const side of [-1, 1]) {
        visit(
          'parapet-' + id + '-' + side,
          parapet(track, side, range),
          'rail',
        );
        visit(
          'chord-' + id + '-' + side,
          chord(track, side, range),
          'structure',
        );
      }
    }
  }
}
