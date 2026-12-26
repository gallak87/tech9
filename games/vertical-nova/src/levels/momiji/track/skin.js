import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { landscape } from '../environment/land.js';

export const guardHeight = 1.8;
export const guardWidth = 1.1;

// Deepen the continuous box girder as it leaves its last upright. Use
// the same section through the entire inversion, including the return.
const deckDepth = 2.9;
const girderDepth = (f) =>
  deckDepth + 2.8 * (1 - T.MathUtils.smoothstep(f.up.y, 0.16, 0.74));

function girder(track, profile, range) {
  const geo = sweepGeometry(track, profile, range);
  const { position, roadCoord } = geo.attributes;
  const { rows } = geo.userData.sweep;
  // The two bottom folds each belong to two independently shaded faces.
  // Move both copies along road-down, preserving every shoulder seam.
  for (let row = 0; row < rows; row++) {
    const frame = track.sample(roadCoord.getX(row * 2));
    const depth = girderDepth(frame);
    if (depth === deckDepth) continue;
    for (let face = 0; face < profile.length - 1; face++) {
      for (let side = 0; side < 2; side++) {
        const [x, y] = profile[face + side];
        if (y !== -deckDepth) continue;
        const p = framePoint(frame, x, -depth);
        position.setXYZ(2 * (face * rows + row) + side, p.x, p.y, p.z);
      }
    }
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// A rigid crosshead can separate from a twisting shoulder. Fit the
// leading edge, centre and trailing edge to their own road frames.
function crosshead(track, distance) {
  const beam = new T.BoxGeometry(track.width * 0.86, 2.1, 6.3, 3, 1, 2);
  const p = beam.attributes.position;
  const frames = [-3.15, 0, 3.15].map((z) => track.sample(distance + z));
  for (let i = 0; i < p.count; i++) {
    const f = frames[1 + Math.sign(p.getZ(i))];
    const v = framePoint(f, p.getX(i), p.getY(i) - girderDepth(f) - 0.8);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  beam.computeVertexNormals();
  return beam;
}

function trestles(track, start, end) {
  const boxes = [];
  const land = landscape(track);
  const count = Math.max(1, Math.ceil((end - start) / 51));
  for (let i = 0; i < count; i++) {
    const distance = start + ((end - start) * (i + 0.5)) / count;
    const f = track.sample(distance);
    boxes.push(crosshead(track, distance));
    // Beyond 55 degrees a ground column would run across the inside
    // of the roll. Carry that span on the reinforced girder alone.
    if (f.up.y < 0.57) continue;
    const yaw = Math.atan2(f.tangent.x, f.tangent.z);
    // Cut the head of the upright to the banked lintel. The heel goes
    // below the actual lake bed, so even high piers have no hanging ends.
    for (const side of [-1, 1]) {
      const crown = framePoint(
        f,
        side * track.width * 0.28,
        -girderDepth(f) - 1.35,
      );
      const base = land.height(crown.x, crown.z) - 6;
      const h = crown.y - base;
      if (h < 1) continue;
      const geo = new T.BoxGeometry(3.9, h, 4.7).rotateY(yaw);
      const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const u = p.getY(k) > 0;
        const inset = u ? 0.83 : 1;
        const dx = p.getX(k) * inset;
        const dz = p.getZ(k) * inset;
        const y = u ? crown.y - (dx * f.up.x + dz * f.up.z) / f.up.y : base;
        p.setXYZ(k, crown.x + dx, y, crown.z + dz);
      }
      geo.computeVertexNormals();
      boxes.push(geo);
    }
  }
  const piers = mergeGeometries(boxes);
  for (const geo of boxes) geo.dispose();
  return piers;
}

function cap(track, distance, profile, landing) {
  const frame = track.sample(distance);
  const points = profile.map(([x, y]) => framePoint(frame, x, y));
  const indices = [];
  for (let i = 1; i < points.length - 1; i++) {
    if (landing) indices.push(0, i, i + 1);
    else indices.push(0, i + 1, i);
  }
  const geo = new T.BufferGeometry().setFromPoints(points);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Keep the support ownership interval of a jump even when slicing a long
// approach into smaller meshes for culling. Collide with the whole guard
// envelope; the open bays between the two crossbars are below hull height.
export function visitSkin(track, visit) {
  const h = track.width / 2,
    w = h + guardWidth;
  const underside = [
    [h, 0],
    [w, 0],
    [w, -1.3],
    [w - deckDepth, -deckDepth],
    [deckDepth - w, -deckDepth],
    [-w, -1.3],
    [-w, 0],
    [-h, 0],
  ];
  for (const support of track.supportedRanges) {
    const n = Math.ceil((support.end - support.start) / 440);
    const ds = (support.end - support.start) / n;
    for (let i = 0; i < n; i++) {
      const start = support.start + i * ds;
      const end = i === n - 1 ? support.end : support.start + (i + 1) * ds;
      const range = { start, end, step: 2.4 };
      visit(
        'deck-' + start,
        sweepGeometry(
          track,
          [
            [-h, 0],
            [h, 0],
          ],
          { ...range, transverseStep: 4 },
        ),
        { kind: 'deck', ...support },
      );
      visit('girder-' + start, girder(track, underside, range), {
        kind: 'structure',
      });
      visit('piers-' + start, trestles(track, start, end), {
        kind: 'structure',
      });
      for (const side of [-1, 1]) {
        const a = side * h,
          b = side * w;
        const profile = [
          [a, 0],
          [a, guardHeight],
          [b, guardHeight],
          [b, 0],
        ];
        visit(
          'rail-' + start + '-' + side,
          sweepGeometry(track, side > 0 ? profile : profile.reverse(), range),
          { kind: 'rail', roadBoundary: true, ...support },
          { range, side },
        );
      }
    }
  }
  for (const jump of track.jumps) {
    const plate = underside.slice(1, -1);
    visit('lip-' + jump.id, cap(track, jump.takeoff, plate, false), {
      kind: 'structure',
    });
    visit('sill-' + jump.id, cap(track, jump.landingStart, plate, true), {
      kind: 'structure',
    });
  }
}
