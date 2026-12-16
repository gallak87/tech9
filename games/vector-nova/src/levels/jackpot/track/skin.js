import * as T from 'three';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';

// Dip the parapet to the wheel rim and tuck it under the bumper sockets.
// Use the same cut on the collision wall, the lacquer and its reflections.
export function railHeight(track, side, s) {
  const ease = T.MathUtils.smootherstep;
  let height = 2;
  if (side > 0) height -= 1.28 * ease(s, 138, 185) * (1 - ease(s, 545, 588));
  for (const b of track.bumpers) {
    if (side * b.lateral <= 0) continue;
    const dz = Math.abs(b.distance - s);
    height = Math.min(
      height,
      0.36 + 1.64 * ease(dz, b.radius + 1.5, b.radius + 13),
    );
  }
  return height;
}

function railProfile(track, side) {
  const h = track.width / 2;
  // The upper edge is chamfered on the inside and flared on the outside.
  const profile = [
    [h, 0],
    [h, 0.9],
    [h + 0.15, 1],
    [h + 0.99, 1],
    [h + 1.15, 0.82],
    [h + 1.15, -0.55],
  ];
  if (side < 0) profile.reverse();
  return profile.map(([x, y]) => [x * side, y]);
}

function curb(track, range, side) {
  const profile = railProfile(track, side);
  const geo = sweepGeometry(track, profile, range);
  const { position, roadCoord } = geo.attributes;
  const { rows } = geo.userData.sweep;
  const bevel = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
  const p = new T.Vector3();
  for (let row = 0; row < rows; row++) {
    const s = roadCoord.getX(row * 2);
    const height = railHeight(track, side, s);
    const { up } = track.sample(s);
    for (let i = row * 2; i < position.count; i += rows * 2) {
      for (const k of [i, i + 1]) {
        p.fromBufferAttribute(position, k);
        const top = profile[Math.floor(k / (rows * 2)) + (k % 2)][1];
        if (top > 0) {
          p.addScaledVector(up, top * (height - 1));
          position.setXYZ(k, p.x, p.y, p.z);
        }
        bevel.setXY(k, top, height);
      }
    }
  }
  geo.setAttribute('bevel', bevel);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function cap(track, distance, profile, landing) {
  const f = track.sample(distance);
  const points = [],
    indices = [];
  function close(polygon, height) {
    const base = points.length;
    for (const [x, y] of polygon) {
      points.push(framePoint(f, x, y > 0 ? y * height : y));
    }
    for (let i = base + 1; i < points.length - 1; i++) {
      if (landing) indices.push(base, i, i + 1);
      else indices.push(base, i + 1, i);
    }
  }
  close(profile, 1);
  for (const side of [-1, 1]) {
    close(railProfile(track, side), railHeight(track, side, distance));
  }
  const geo = new T.BufferGeometry().setFromPoints(points);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Split at sector boundaries for culling. The entire continuous deck on
// either side of a gap retains its ownership interval for contact queries.
export function visitSkin(track, visit) {
  const h = track.width / 2;
  const girder = [
    [h, 0],
    [h + 1.15, -0.55],
    [h + 1.15, -1.75],
    [h - 2.5, -3.8],
    [2.5 - h, -3.8],
    [-h - 1.15, -1.75],
    [-h - 1.15, -0.55],
    [-h, 0],
  ];
  for (const support of track.supportedRanges) {
    for (const section of track.sections) {
      const start = Math.max(section.start, support.start);
      const end = Math.min(section.end, support.end);
      if (end - start < 0.001) continue;
      const twist = ['barrel', 'vault', 'slalom'].includes(section.id);
      const straight = ['neon', 'terrace'].includes(section.id);
      const range = { start, end, step: twist ? 1.6 : straight ? 6 : 2.85 };
      const run = section.id + '-' + start;
      visit(
        'deck-' + run,
        sweepGeometry(
          track,
          [
            [-h, 0],
            [h, 0],
          ],
          {
            ...range,
            transverseStep: twist ? 2 : straight ? 8 : 4,
          },
        ),
        { kind: 'deck', ...support },
      );
      visit('girder-' + run, sweepGeometry(track, girder, range), {
        kind: 'structure',
      });
      for (const side of [-1, 1]) {
        visit('rail-' + run + '-' + side, curb(track, range, side), {
          kind: 'rail',
          roadBoundary: true,
          ...support,
        });
      }
    }
  }
  for (const j of track.jumps) {
    visit('lip-' + j.id, cap(track, j.takeoff, girder, false), {
      kind: 'structure',
    });
    visit('sill-' + j.id, cap(track, j.landingStart, girder, true), {
      kind: 'structure',
    });
  }
}
