import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { orbitalSweep } from './sweep.js';
import { createSurfaceProjector } from '../../../pickups/surface-projector.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';

const DESIRED_SPANS = [
  { start: 700, end: 924, name: 'Cradle lattice' },
  { start: 1352, end: 1576, name: 'Horizon descent lattice' },
  { start: 5720, end: 5976, name: 'Return lattice' },
];
const GAPS = [
  [-11.75, -5.7],
  [-3.9, 3.9],
  [5.7, 11.75],
];
const RIB_SPACING = 32;
const RIB_WIDTH = 1.15;
const TRANSITION = 16;
const wrap = (s, length) => ((s % length) + length) % length;

export const LATTICE_REFERENCE_WIDTH = 28;

export {
  GAPS as LATTICE_GAPS,
  RIB_SPACING as LATTICE_RIB_SPACING,
  RIB_WIDTH as LATTICE_RIB_WIDTH,
};

export function movingLatticeGaps(width) {
  const scale = width / LATTICE_REFERENCE_WIDTH;
  return GAPS.map(([left, right]) => [left * scale, right * scale]);
}

export function movingLatticeRibPitch({ length, closed = true }) {
  return closed
    ? length / Math.max(1, Math.round(length / RIB_SPACING))
    : RIB_SPACING;
}

export function createLatticeLayout(track) {
  // Retain the exact existing global tessellation consumed by contact shadows.
  const step = track.length / Math.ceil(track.length / 4);
  const spans = DESIRED_SPANS.map(({ start, end, name }) => ({
    start: Math.round(start / step) * step,
    end: Math.round(end / step) * step,
    name,
  }));
  const spanAt = (distance) => {
    const s = wrap(distance, track.length);
    return spans.find(({ start, end }) => s >= start && s < end);
  };
  const ribs = spans.flatMap((span) => {
    const distances = [];
    for (
      let s = span.start + TRANSITION;
      s < span.end - TRANSITION + 0.01;
      s += RIB_SPACING
    )
      distances.push(s);
    return distances;
  });
  const aperture = (span, distance) =>
    Math.max(
      0,
      Math.min(
        1,
        (distance - span.start) / TRANSITION,
        (span.end - distance) / TRANSITION,
      ),
    );
  const slots = movingLatticeGaps(track.width);
  const gapsAt = (span, distance) =>
    slots.map(([left, right]) => {
      const center = (left + right) / 2;
      const half = ((right - left) / 2) * aperture(span, distance);
      return [center - half, center + half];
    });
  const surfaceCoverage = (distance, lateral) => {
    if (Math.abs(lateral) > track.width / 2) return 0;
    const s = wrap(distance, track.length);
    if (track.isGap(s)) return 0;
    const span = spanAt(s);
    if (!span) return 1;
    let hole = 0;
    for (const [left, right] of gapsAt(span, s)) {
      const inset = Math.min(lateral - left, right - lateral);
      hole = Math.max(hole, THREE.MathUtils.smoothstep(inset, 0, 0.14));
    }
    const nearestRib = ribs.reduce(
      (nearest, rib) => Math.min(nearest, Math.abs(rib - s)),
      Infinity,
    );
    const crossMember =
      1 -
      THREE.MathUtils.smoothstep(
        nearestRib,
        RIB_WIDTH / 2 - 0.1,
        RIB_WIDTH / 2,
      );
    return Math.max(1 - hole, crossMember);
  };
  return { step, spans, spanAt, ribs, gapsAt, surfaceCoverage };
}

// Clip in the original road triangle's (u,v) coordinates. This preserves its
// exact rendered plane through bank transitions, including the tapered mouths
// of each aperture; a separately swept runner would subtly intersect it.
function clip(polygon, boundary) {
  let result = polygon;
  for (let edge = 0; edge < boundary.length; edge += 1) {
    const a = boundary[edge],
      b = boundary[(edge + 1) % boundary.length];
    const distance = (p) =>
      (b.u - a.u) * (p.v - a.v) - (b.v - a.v) * (p.u - a.u);
    const input = result;
    result = [];
    for (let i = 0; i < input.length; i += 1) {
      const p = input[i],
        q = input[(i + 1) % input.length];
      const dp = distance(p),
        dq = distance(q);
      if (dp >= -1e-9) result.push(p);
      if (dp >= 0 !== dq >= 0) {
        const t = dp / (dp - dq);
        result.push({
          u: THREE.MathUtils.lerp(p.u, q.u, t),
          v: THREE.MathUtils.lerp(p.v, q.v, t),
          point: p.point.clone().lerp(q.point, t),
          normal: p.normal.clone().lerp(q.normal, t).normalize(),
        });
      }
    }
    if (!result.length) break;
  }
  return result;
}

export function latticeRunningGeometry(track, base, layout) {
  const positions = [],
    normals = [],
    uv = [],
    roadCoord = [];
  const position = base.getAttribute('position'),
    normal = base.getAttribute('normal');
  const half = track.width / 2;
  const coordinates = base.getAttribute('roadCoord');
  const emit = (polygon, start, length) => {
    for (let i = 1; i < polygon.length - 1; i += 1)
      for (const vertex of [polygon[0], polygon[i], polygon[i + 1]]) {
        positions.push(...vertex.point.toArray());
        normals.push(...vertex.normal.toArray());
        const distance = start + vertex.v * length;
        // Retain the physical cassette size on the broader flight deck.
        const x = (vertex.u - 0.5) * track.width;
        uv.push(x / LATTICE_REFERENCE_WIDTH + 0.5, distance / 12);
        roadCoord.push(distance, x);
      }
  };
  // Each sweep quad is two indexed triangles. Clip the actual triangles
  // within each strip rather than bridging the whole deck with one plane.
  for (let face = 0; face < base.index.count; face += 6) {
    const [a, b, c, d, e, f] = base.index.array.subarray(face, face + 6);
    const s = coordinates.getX(a);
    const interval = coordinates.getX(b) - s;
    const span = layout.spanAt(s + interval / 2);
    const triangles = [
      [a, b, c],
      [d, e, f],
    ].map((indices) =>
      indices.map((index) => ({
        u: coordinates.getY(index) / track.width + 0.5,
        v: coordinates.getX(index) === s ? 0 : 1,
        point: new THREE.Vector3().fromBufferAttribute(position, index),
        normal: new THREE.Vector3().fromBufferAttribute(normal, index),
      })),
    );
    if (!span) {
      for (const triangle of triangles) emit(triangle, s, interval);
      continue;
    }
    const cuts = [0, 1];
    for (const rib of layout.ribs)
      for (const edge of [-RIB_WIDTH / 2, RIB_WIDTH / 2]) {
        const v = (rib + edge - s) / interval;
        if (v > 0 && v < 1) cuts.push(v);
      }
    cuts.sort((a, b) => a - b);
    for (let band = 0; band < cuts.length - 1; band += 1) {
      const v0 = cuts[band],
        v1 = cuts[band + 1];
      const center = s + ((v0 + v1) / 2) * interval;
      const onRib = layout.ribs.some(
        (rib) => Math.abs(rib - center) <= RIB_WIDTH / 2,
      );
      const bandsAt = (v) => {
        if (onRib) return [[-half, half]];
        const gaps = layout.gapsAt(span, s + v * interval);
        return [
          [-half, gaps[0][0]],
          [gaps[0][1], gaps[1][0]],
          [gaps[1][1], gaps[2][0]],
          [gaps[2][1], half],
        ];
      };
      const begin = bandsAt(v0),
        end = bandsAt(v1);
      for (let strip = 0; strip < begin.length; strip += 1) {
        const u = (x) => (x + half) / track.width;
        const boundary = [
          { u: u(begin[strip][0]), v: v0 },
          { u: u(begin[strip][1]), v: v0 },
          { u: u(end[strip][1]), v: v1 },
          { u: u(end[strip][0]), v: v1 },
        ];
        for (const triangle of triangles)
          emit(clip(triangle, boundary), s, interval);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    'roadCoord',
    new THREE.Float32BufferAttribute(roadCoord, 2),
  );
  geometry.computeBoundingSphere();
  return geometry;
}

export function maskedSweepGeometry(
  track,
  profile,
  layout,
  open,
  options = {},
) {
  return orbitalSweep(
    track,
    profile,
    options,
    (s) => Boolean(layout.spanAt(s)) === open,
  );
}

export function solidRoadSeals(track, base, layout) {
  const projector = createSurfaceProjector(track, [
    { geometry: base, matrixWorld: new THREE.Matrix4() },
  ]);
  const footprints = [];
  const x = track.width / 2 - 0.02;
  for (let s = 0; s < track.length; s += 30) {
    if (
      layout.spanAt(s) ||
      layout.spanAt(s - 16) ||
      layout.spanAt(s + 16) ||
      track.isGap(s)
    )
      continue;
    footprints.push([
      [-x, s - 0.034],
      [x, s - 0.034],
      [x, s + 0.034],
      [-x, s + 0.034],
    ]);
  }
  try {
    const geometry = projector.geometry(footprints, 0.008);
    // The projector emits [lateral, station], the lattice uses [station, lateral].
    const coord = geometry.attributes.roadCoord;
    for (let i = 0; i < coord.count; i++)
      coord.setXY(i, coord.getY(i), coord.getX(i));
    return geometry;
  } finally {
    projector.dispose();
  }
}

export function latticeApertureWalls(track, layout, depth) {
  const positions = [],
    uv = [];
  for (const span of layout.spans) {
    const count = Math.round((span.end - span.start) / layout.step);
    for (let row = 0; row < count; row += 1) {
      const a = span.start + row * layout.step;
      const b = a + layout.step;
      const gapsA = layout.gapsAt(span, a),
        gapsB = layout.gapsAt(span, b);
      for (let gap = 0; gap < gapsA.length; gap += 1)
        for (let side = 0; side < 2; side += 1) {
          const points = [
            framePoint(track.sample(a), gapsA[gap][side], -0.035),
            framePoint(track.sample(a), gapsA[gap][side], -depth),
            framePoint(track.sample(b), gapsB[gap][side], -0.035),
            framePoint(track.sample(b), gapsB[gap][side], -depth),
          ];
          const order = side ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3];
          for (const index of order) {
            positions.push(...points[index].toArray());
            uv.push(index % 2, (index < 2 ? a : b) / 16);
          }
        }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function movingLatticeWalls(track, runs, depth, permanentLayout) {
  const positions = [];
  const uv = [];
  const roadCoord = [];
  const shifts = [];
  const indices = [];
  const gaps = movingLatticeGaps(track.width);
  const wallCount = gaps.length * 2;
  const appendRow = (station) => {
    const first = positions.length / 3;
    const frame = track.sample(station);
    for (const [left, right] of gaps) {
      const centre = (left + right) / 2;
      for (const edge of [left, right]) {
        const shift = frame.right.clone().multiplyScalar(edge - centre);
        for (const [u, height] of [
          [0, -0.03],
          [1, -depth],
        ]) {
          positions.push(...framePoint(frame, edge, height).toArray());
          uv.push(u, station / 16);
          roadCoord.push(station, centre);
          shifts.push(...shift.toArray());
        }
      }
    }
    return first;
  };

  for (const run of runs) {
    let previous = null;
    for (let row = 0; row < run.count; row++) {
      const start = run.start + row * run.interval;
      const end = start + run.interval;
      if (permanentLayout?.spanAt((start + end) / 2)) {
        previous = null;
        continue;
      }
      const first = previous ?? appendRow(start);
      const next = appendRow(end);
      for (let wall = 0; wall < wallCount; wall++) {
        const a = first + wall * 2;
        const b = next + wall * 2;
        // Face into the opening on both sides so the reveal reads from above.
        if (wall % 2 === 0) indices.push(a, b, a + 1, a + 1, b, b + 1);
        else indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
      previous = next;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    'roadCoord',
    new THREE.Float32BufferAttribute(roadCoord, 2),
  );
  geometry.setAttribute(
    'latticeWallShift',
    new THREE.Float32BufferAttribute(shifts, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Bound the inward travel that the vertex shader applies to the wall edges.
  const maxShift = Math.max(...gaps.map(([left, right]) => (right - left) / 2));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += maxShift;
  return geometry;
}

function movingLatticeRibWalls(track, runs, depth, permanentLayout) {
  const positions = [];
  const uv = [];
  const roadCoord = [];
  const indices = [];
  const pitch = movingLatticeRibPitch(track);
  const halfWidth = track.width / 2;
  const halfRib = RIB_WIDTH / 2;

  const heights = [-0.035, -depth];
  for (const run of runs) {
    const firstRib = Math.floor((run.start - halfRib) / pitch);
    const lastRib = Math.ceil((run.end + halfRib) / pitch);
    const strips = run.transverseStep
      ? Math.ceil(track.width / run.transverseStep)
      : 1;
    const stripWidth = track.width / strips;
    const pointsAt = (s) => {
      const frame = track.sample(s);
      return Array.from({ length: strips + 1 }, (_, column) =>
        heights.map((height) =>
          framePoint(frame, -halfWidth + column * stripWidth, height),
        ),
      );
    };
    for (let rib = firstRib; rib <= lastRib; rib++) {
      const centre = rib * pitch;
      if (
        permanentLayout?.spans.some(
          ({ start, end }) =>
            centre - halfRib <= end && centre + halfRib >= start,
        )
      )
        continue;
      for (const side of [-1, 1]) {
        const station = centre + side * halfRib;
        if (station < run.start || station >= run.end) continue;
        const row = Math.floor((station - run.start) / run.interval);
        const rowStart = run.start + row * run.interval;
        const t = (station - rowStart) / run.interval;
        const before = pointsAt(rowStart);
        const after = pointsAt(rowStart + run.interval);
        const first = positions.length / 3;
        const appendColumn = (lateral, from, to) => {
          for (let i = 0; i < heights.length; i++) {
            positions.push(...from[i].clone().lerp(to[i], t).toArray());
            uv.push(lateral / track.width + 0.5, station / 16);
            roadCoord.push(station, lateral);
          }
        };
        // Follow both deck triangles in each strip so the top edge meets the cut.
        for (let column = 0; column <= strips; column++) {
          const lateral = -halfWidth + column * stripWidth;
          appendColumn(lateral, before[column], after[column]);
          if (column < strips && t > 0 && t < 1)
            appendColumn(
              lateral + stripWidth * (1 - t),
              before[column + 1],
              after[column],
            );
        }
        for (let a = first; a < positions.length / 3 - 2; a += 2) {
          const b = a + 2;
          if (side > 0) indices.push(a, a + 1, b, a + 1, b + 1, b);
          else indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute(
    'roadCoord',
    new THREE.Float32BufferAttribute(roadCoord, 2),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createMovingLatticeSurfaces(
  track,
  {
    runs = [{ start: 0, end: track.length, step: 4 }],
    depth = 0.7,
    permanentLayout,
  } = {},
) {
  const geometryRuns = runs.map((run) => {
    const count = Math.ceil((run.end - run.start) / (run.step ?? 4));
    return { ...run, count, interval: (run.end - run.start) / count };
  });
  const half = track.width / 2;
  const profile = [
    [half, -depth],
    [-half, -depth],
  ];
  const underdecks = permanentLayout
    ? [maskedSweepGeometry(track, profile, permanentLayout, false)]
    : geometryRuns.map(({ start, end, step }) =>
        sweepGeometry(track, profile, { start, end, step: step ?? 4 }),
      );
  const bottom =
    underdecks.length === 1 ? underdecks[0] : mergeGeometries(underdecks);
  if (underdecks.length > 1)
    for (const geometry of underdecks) geometry.dispose();
  return {
    walls: movingLatticeWalls(track, geometryRuns, depth, permanentLayout),
    bottom,
    ribs: movingLatticeRibWalls(track, geometryRuns, depth, permanentLayout),
  };
}
