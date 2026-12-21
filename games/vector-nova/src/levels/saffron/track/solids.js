import * as T from 'three';
import { boxProfile } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';

// Only the amber bevel, baffle foundation and fixtures extend beyond the
// magnetic edges. The darker travel ribbon runs under both shoulder lenses.
export const EDGE = 26;
export const SHOULDER_START = EDGE - 3.2;
export const VANE_OFFSET = EDGE + 1.35;
export const SAFFRON_SOLIDS = Object.freeze({
  version: 'saffron-solids-v7-receiving-rails',
  step: 3.2,
  supportWidth: 3.2,
  supportDepth: 4.4,
  top: [
    [-EDGE, 0],
    [EDGE, 0],
  ],
  underside: [
    [EDGE, 0],
    [EDGE + 1.5, -0.75],
    [EDGE + 1.1, -3.2],
    [EDGE - 2.8, -3.6],
    [-EDGE + 2.8, -3.6],
    [-EDGE - 1.1, -3.2],
    [-EDGE - 1.5, -0.75],
    [-EDGE, 0],
  ],
  vane: [
    [-6.3, 0],
    [-4.6, 0.85],
    [4.9, 0.65],
    [6.3, 0.12],
    [4.7, -0.15],
    [-4.8, -0.2],
  ],
});
export function roadRuns(track) {
  const runs = [];
  let start = 0;
  for (const jump of track.jumps) {
    runs.push([start, jump.takeoff]);
    start = jump.landingStart;
  }
  runs.push([start, track.length]);
  return runs;
}
// A wide twisting quad lifts hull corners at its diagonal on the jaw bank.
// Split the full running surface into narrow bands for both physics and glass.
export function roadSweepOptions(start, end, runningSurface = false) {
  return {
    start,
    end,
    step: SAFFRON_SOLIDS.step,
    ...(runningSurface ? { transverseStep: 2 } : {}),
  };
}
export const toeProfile = (side) =>
  boxProfile(side * (EDGE + 0.52), 0.18, 1.06, 0.75);
// The receiver glass overlaps the toe and runs just inside the beacon posts.
// This gives a glancing hull one continuous face instead of catching each
// individual bracket as it settles back onto the driving surface.
export const receiverProfile = (side) =>
  boxProfile(side * (EDGE + 0.18), 1.56, 0.26, 2.16);
export function createBaffleGeometry() {
  const shape = new T.Shape();
  for (const [i, [x, y]] of SAFFRON_SOLIDS.vane.entries())
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: 0.75,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.08,
    bevelSegments: 1,
    curveSegments: 1,
  })
    .rotateY(Math.PI / 2)
    .translate(-0.375, 0, 0);
}

// A rigid vane follows the chord between its two seats. Using the centre
// tangent through a roll leaves a gap as the outer shoulder climbs away.
function vaneMatrix(start, end, side, y) {
  const a = framePoint(start, side * VANE_OFFSET, y);
  const b = framePoint(end, side * VANE_OFFSET, y);
  const forward = b.clone().sub(a);
  const stretch = forward.length() / 7.6;
  forward.normalize();
  const up = forward
    .clone()
    .cross(start.right.clone().add(end.right))
    .normalize();
  const right = up.clone().cross(forward);
  return new T.Matrix4()
    .makeBasis(right, up, forward.multiplyScalar(stretch))
    .setPosition(a.lerp(b, 0.5));
}

export function bafflePlacements(track) {
  const vanes = [],
    clamps = [],
    saddles = [],
    stations = [];
  for (let s = 5; s < track.length; s += 16) {
    if (
      track.isGap(s) ||
      track.jumps.some(
        (j) => Math.abs(s - j.takeoff) < 8 || Math.abs(s - j.landingStart) < 8,
      )
    )
      continue;
    stations.push(s);
    const start = track.sample(s - 3.8);
    const end = track.sample(s + 3.8);
    for (const side of [-1, 1]) {
      for (const y of [0.96, 2.1])
        vanes.push({ s, side, y, matrix: vaneMatrix(start, end, side, y) });
      for (const seat of [s - 3.8, s + 3.8]) {
        const x = side * (EDGE + 1.12);
        clamps.push({ s: seat, x, y: 1.21, scale: [0.58, 1.95, 0.9] });
        saddles.push({ s: seat, x, y: 0.3, scale: [0.96, 0.45, 1.65] });
      }
    }
  }
  return { vanes, clamps, saddles, stations };
}
export function receivingBeacons(track) {
  return track.jumps.flatMap((j) =>
    [
      j.takeoff - 35,
      j.takeoff - 18,
      j.takeoff - 3,
      j.landingStart + 4,
      j.landingStart + 22,
      j.landingStart + 40,
    ].flatMap((s) =>
      [-1, 1].map((side) => ({
        s,
        x: side * (EDGE + 0.7),
        y: 2.3,
        scale: [0.75, 4.6, 0.75],
      })),
    ),
  );
}
export function fixtureMatrix(track, item) {
  if (item.matrix) return item.matrix;
  const frame = track.sample(item.s);
  return new T.Matrix4().compose(
    framePoint(frame, item.x, item.y),
    frame.quaternion,
    new T.Vector3(...item.scale),
  );
}
// Close the real thick ribbon at structural breaks. Both views use these faces.
export function deckEndGeometry(track) {
  const positions = [];
  const profile = SAFFRON_SOLIDS.underside;
  const faces = T.ShapeUtils.triangulateShape(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    [],
  );
  for (const jump of track.jumps)
    for (const s of [jump.takeoff, jump.landingStart]) {
      const frame = track.sample(s);
      for (const indices of faces)
        for (const index of indices) {
          const [x, y] = profile[index];
          positions.push(...framePoint(frame, x, y).toArray());
        }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
