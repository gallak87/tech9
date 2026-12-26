import * as T from 'three';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';

export function visitRoad(track, visit) {
  const h = track.width / 2;
  const beam = [
    [h, 0],
    [h + 1.3, -0.24],
    [h + 1.3, -1.75],
    [h - 2.25, -3.2],
    [-h + 2.25, -3.2],
    [-h - 1.3, -1.75],
    [-h - 1.3, -0.24],
    [-h, 0],
  ];
  for (const { id, start, end, upper } of track.decks) {
    const road = track.forSurface(upper ? 'ceiling' : null);
    const range = { start, end, step: 2.8 };
    const support = { start, end, upper };
    visit(
      id,
      sweepGeometry(
        road,
        [
          [-h, 0],
          [h, 0],
        ],
        { ...range, transverseStep: 5 },
      ),
      { ...support, kind: 'deck' },
    );
    visit(id + '-beam', sweepGeometry(road, beam, range), {
      ...support,
      kind: 'structure',
    });
    for (const side of [-1, 1]) {
      const profile = [
        [h, 0],
        [h, 1.52],
        [h + 0.31, 1.87],
        [h + 1.09, 1.87],
        [h + 1.3, 1.52],
        [h + 1.3, -0.24],
      ];
      if (side < 0) profile.reverse();
      visit(
        id + '-rail-' + side,
        sweepGeometry(
          road,
          profile.map(([x, y]) => [x * side, y]),
          range,
        ),
        { ...support, kind: 'rail', roadBoundary: true },
      );
    }
  }
  for (const [id, s, ceiling] of [
    ['lip', track.landmarks.leap],
    ['sill', track.landmarks.quay],
    ['portal', track.landmarks.train, true],
    ['exit', track.landmarks.spiral, true],
  ]) {
    const f = ceiling ? track.upper(s) : track.sample(s);
    const geo = new T.BufferGeometry().setFromPoints(
      beam.map(([x, y]) => framePoint(f, x, y)),
    );
    const indices = [];
    for (let i = 1; i < beam.length - 1; i++) indices.push(0, i, i + 1);
    geo.setIndex(indices);
    geo.computeVertexNormals();
    visit(id, geo, { kind: 'structure', distance: s });
  }
}

// Carried on paired steel shoes. Leave the space between the magnets and
// the lower turn of the spiral open, including the rising camera corridor.
export function supports(track) {
  const columns = [];
  for (let s = 44; s < track.length; s += 71) {
    if (track.isGap(s)) continue;
    // In the braid anchor whichever road faces up. Leave the near-vertical
    // spans and the inverted roof garden cantilevered between bearings.
    let f = track.sample(s);
    if (f.up.y < 0) f = track.upper(s) ?? f;
    if (f.up.y < 0.34) continue;
    if (s > track.landmarks.spiral + 990 && s < track.landmarks.roofs + 78)
      continue;
    const bearing = framePoint(f, 0, -7.6);
    const pier = (x, y, z, w, h, d, q = new T.Quaternion()) => {
      const matrix = new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        q,
        new T.Vector3(w, h, d),
      );
      columns.push({ id: 'support-' + columns.length, matrix });
    };
    const { x, y, z } = bearing;
    pier(x, y * 0.5, z, 6.2, y, 6.2);
    pier(x, y - 2.25, z, 8, 5, 8);
    pier(x, 1.6, z, 10, 3.2, 10);
    // Keep the upright shaft wholly below the bank, then seat
    // the bearing block in the inclined crosshead, normal to the deck.
    const seat = framePoint(f, 0, -6.2);
    pier(seat.x, seat.y, seat.z, 8, 4, 5.72, f.quaternion);
    const cross = framePoint(f, 0, -4.1);
    pier(cross.x, cross.y, cross.z, 32, 2.25, 5.85, f.quaternion);
  }
  return columns;
}
