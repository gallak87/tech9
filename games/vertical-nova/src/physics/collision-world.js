import * as T from 'three';
import { VEHICLE_HULL, hullAxes } from './hull.js';
import {
  createSweepIndex,
  packSweepBounds,
  sweepCandidates,
} from './collision-sweep-index.js';

export const COLLISION_RULES = Object.freeze({
  version: 1,
  angularStep: 0.025,
  skin: 0.002,
  maxContacts: 6,
  railRestitution: 0.3,
  crashRestitution: 0.16,
  crashFriction: 0.28,
  crashEnergy: 14,
});
const EPS = 1e-8;

// Continuous separating-axis sweep of a whole oriented box against a finite
// triangle. Rotation is subdivided and conservatively bounded; translation has
// no speed-dependent sampling. Faces, corners and undersides use the same query.
function sweepTriangle(shape, before, after, hull, inflation) {
  const q = before.quaternion.clone().slerp(after.quaternion, 0.5);
  const axes = hullAxes(q),
    sizes = [hull.halfWidth, hull.hover, hull.halfLength];
  const delta = after.position.clone().sub(before.position);
  const separating = [shape.normal, ...axes];
  for (const edge of shape.edges)
    for (const axis of axes) {
      const cross = edge.clone().cross(axis);
      if (cross.lengthSq() > EPS) separating.push(cross.normalize());
    }
  let enter = -Infinity,
    leave = Infinity,
    normal = null;
  let depth = Infinity,
    overlapNormal = null;
  for (const axis of separating) {
    const projections = shape.points.map((point) => point.dot(axis));
    const minimum = Math.min(...projections),
      maximum = Math.max(...projections);
    const extent = axes.reduce(
      (sum, basis, i) => sum + Math.abs(basis.dot(axis)) * sizes[i],
      inflation,
    );
    const start = before.position.dot(axis),
      speed = delta.dot(axis);
    const lower = minimum - extent,
      upper = maximum + extent;
    if (Math.abs(speed) < EPS) {
      if (start < lower - EPS || start > upper + EPS) return null;
    } else {
      let a = (lower - start) / speed,
        b = (upper - start) / speed;
      const direction = axis.clone().multiplyScalar(speed > 0 ? -1 : 1);
      if (a > b) [a, b] = [b, a];
      if (a > enter) {
        enter = a;
        normal = direction;
      }
      leave = Math.min(leave, b);
      if (enter > leave + EPS) return null;
    }
    const lowDepth = start - lower,
      highDepth = upper - start;
    const candidate = Math.min(lowDepth, highDepth);
    if (candidate < depth) {
      depth = candidate;
      overlapNormal = axis
        .clone()
        .multiplyScalar(lowDepth < highDepth ? -1 : 1);
    }
  }
  if (leave < -EPS || enter > 1 + EPS) return null;
  const fraction = Math.max(0, enter);
  if (enter < -EPS) normal = overlapNormal;
  // Tangential/separating touching triangles must not trap a bouncing hull.
  // A genuine initial penetration still produces a deterministic separation.
  if (
    fraction === 0 &&
    delta.dot(normal) >= -EPS &&
    depth <= inflation + COLLISION_RULES.skin
  )
    return null;
  const position = before.position.clone().lerp(after.position, fraction);
  const quaternion = before.quaternion
    .clone()
    .slerp(after.quaternion, fraction);
  const point = new T.Triangle(...shape.points).closestPointToPoint(
    position,
    new T.Vector3(),
  );
  return {
    fraction,
    position,
    quaternion,
    point,
    normal,
    surfaceNormal: shape.normal.clone(),
    penetration: fraction === 0 ? Math.max(0, depth) : 0,
    shape: shape.info,
  };
}

function makeSweepShape(triangle) {
  const points = triangle.points.map((point) => new T.Vector3(...point));
  const edges = [
    points[1].clone().sub(points[0]),
    points[2].clone().sub(points[1]),
    points[0].clone().sub(points[2]),
  ];
  return {
    points,
    edges,
    normal: edges[0].clone().cross(edges[1]).normalize(),
    order: triangle.order,
    info: Object.freeze({ ...triangle, points: undefined }),
  };
}

function validateTriangles(triangles, adoptTriangles) {
  const result = adoptTriangles ? triangles : [];
  const copiedPoints = new WeakMap();
  let kept = 0;
  function immutablePoint(point) {
    let copy = copiedPoints.get(point);
    if (!copy) {
      copy = Object.freeze(new T.Vector3(...point).toArray());
      if (!copy.every(Number.isFinite))
        throw new Error('Invalid collision triangle.');
      copiedPoints.set(point, copy);
    }
    return copy;
  }
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (const [order, triangle] of triangles.entries()) {
    const range =
      Number.isFinite(triangle.start) &&
      Number.isFinite(triangle.end) &&
      triangle.end > triangle.start;
    if (
      typeof triangle.id !== 'string' ||
      !triangle.id ||
      (triangle.motionGroup !== undefined &&
        (typeof triangle.motionGroup !== 'string' || !triangle.motionGroup)) ||
      !['deck', 'rail', 'terrain', 'structure'].includes(triangle.kind) ||
      (triangle.kind === 'deck' && !range) ||
      (triangle.kind === 'rail' &&
        !range &&
        !Number.isFinite(triangle.distance))
    )
      throw new Error('Invalid collision surface metadata.');
    if (
      triangle.roadCoordinates &&
      (!Array.isArray(triangle.roadCoordinates) ||
        triangle.roadCoordinates.length !== 3 ||
        triangle.roadCoordinates.some(
          (p) =>
            !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite),
        ))
    )
      throw new Error('Invalid collision road coordinates.');
    const points = adoptTriangles
      ? triangle.points
      : triangle.points.map(immutablePoint);
    if (
      points.length !== 3 ||
      (adoptTriangles &&
        points.some(
          (point) => point.length !== 3 || !point.every(Number.isFinite),
        ))
    )
      throw new Error('Invalid collision triangle.');
    a.fromArray(points[0]);
    b.fromArray(points[1]);
    c.fromArray(points[2]);
    c.sub(b);
    b.sub(a);
    if (b.cross(c).lengthSq() < EPS) continue;
    if (adoptTriangles) {
      for (const point of points) {
        if (!Object.isFrozen(point)) Object.freeze(point);
      }
      triangle.points = Object.freeze(points);
      triangle.order = order;
      result[kept++] = Object.freeze(triangle);
    } else {
      result.push(
        Object.freeze({ ...triangle, points: Object.freeze(points), order }),
      );
    }
  }
  if (adoptTriangles) result.length = kept;
  return Object.freeze(result);
}

function prepareInWorker(triangles) {
  // Smaller courses can build the index faster than starting another module.
  // Native and CPU-only verifiers retain the synchronous query interface.
  if (
    triangles.length < 50_000 ||
    typeof window === 'undefined' ||
    typeof Worker !== 'function'
  )
    return null;
  let worker;
  try {
    worker = new Worker(
      new URL('./collision-sweep-worker.js', import.meta.url),
      {
        type: 'module',
      },
    );
  } catch {
    return null;
  }
  let settle;
  const result = new Promise((resolve) => {
    settle = resolve;
  });
  function finish(index = null) {
    if (!worker) return;
    worker.terminate();
    worker = null;
    settle(index);
  }
  worker.addEventListener('message', ({ data }) => finish(data));
  worker.addEventListener('messageerror', () => finish());
  worker.addEventListener('error', (event) => {
    event.preventDefault();
    finish();
  });
  try {
    const bounds = packSweepBounds(triangles);
    worker.postMessage(bounds, [bounds.buffer]);
  } catch {
    finish();
  }
  return { result, dispose: () => finish() };
}

// Level factories provide asset-free triangle data. The immutable world owns
// only its acceleration index, never a racer state or presentation resources.
export function createCollisionWorld({
  id,
  version,
  geometryId,
  triangles,
  deferSweepIndex = false,
  adoptTriangles = false,
}) {
  if (
    !id ||
    !Number.isInteger(version) ||
    !geometryId ||
    !Array.isArray(triangles)
  )
    throw new Error(
      'Collision world requires identity and authored triangles.',
    );
  // Preserve triangle order so a Rapier subshape maps back to route metadata.
  const validated = validateTriangles(triangles, adoptTriangles);
  const job = deferSweepIndex ? null : prepareInWorker(validated);
  let index = null;
  function ensureIndex() {
    if (index) return;
    job?.dispose();
    index = createSweepIndex(packSweepBounds(validated));
  }
  // Only swept candidates need their local vectors, normals and edge axes.
  const shapes = new Map();
  let disposed = false;
  if (job)
    void job.result.then((built) => {
      if (!disposed && built) index ??= built;
    });
  else if (!deferSweepIndex) ensureIndex();
  return Object.freeze({
    id,
    version,
    rulesId: `${geometryId}:${JSON.stringify(COLLISION_RULES)}`,
    triangleCount: validated.length,
    triangles: validated,
    // Share the prepared tree with native contacts. A deferred world must
    // never build a course-wide index in the middle of a physics tick.
    queryAuthoredTriangles(bounds) {
      return index && sweepCandidates(index, bounds).map((i) => validated[i]);
    },
    ...(job && {
      async prepareSweepIndex(signal) {
        if (signal?.aborted) job.dispose();
        signal?.throwIfAborted();
        signal?.addEventListener('abort', job.dispose, { once: true });
        try {
          await job.result;
          signal?.throwIfAborted();
          if (!disposed) ensureIndex();
        } finally {
          signal?.removeEventListener('abort', job.dispose);
        }
      },
    }),
    sweepHull(before, after, hull = VEHICLE_HULL) {
      if (disposed) return null;
      ensureIndex();
      const radius = Math.hypot(hull.halfWidth, hull.hover, hull.halfLength);
      const bounds = new T.Box3()
        .setFromPoints([before.position, after.position])
        .expandByScalar(radius + COLLISION_RULES.skin);
      const nearby = sweepCandidates(index, bounds).map((face) => {
        let shape = shapes.get(face);
        if (!shape) {
          shape = makeSweepShape(validated[face]);
          shapes.set(face, shape);
        }
        return shape;
      });
      const angle = before.quaternion.angleTo(after.quaternion);
      const count = Math.max(1, Math.ceil(angle / COLLISION_RULES.angularStep));
      const inflation =
        2 * radius * Math.sin(angle / count / 4) + COLLISION_RULES.skin;
      for (let i = 0; i < count; i++) {
        const at = (t) => ({
          position: before.position.clone().lerp(after.position, t),
          quaternion: before.quaternion.clone().slerp(after.quaternion, t),
        });
        const a = at(i / count),
          b = at((i + 1) / count);
        let first = null;
        for (const shape of nearby) {
          const hit = sweepTriangle(shape, a, b, hull, inflation);
          if (
            hit &&
            (!first ||
              hit.fraction < first.fraction - EPS ||
              (Math.abs(hit.fraction - first.fraction) <= EPS &&
                shape.order < first.shape.order))
          )
            first = hit;
        }
        if (first) return { ...first, fraction: (i + first.fraction) / count };
      }
      return null;
    },
    dispose() {
      disposed = true;
      job?.dispose();
      index = null;
      shapes.clear();
    },
  });
}

export function indexedTriangles(
  positions,
  indices,
  info,
  matrix = null,
  roadCoord = null,
) {
  const points = [],
    coordinates = [];
  const point = new T.Vector3();
  for (let i = 0; i < positions.length; i += 3) {
    point.fromArray(positions, i);
    if (matrix) point.applyMatrix4(matrix);
    points.push(point.toArray());
    if (roadCoord)
      coordinates.push([roadCoord.getX(i / 3), roadCoord.getY(i / 3)]);
  }
  return Array.from({ length: indices.length / 3 }, (_, i) => {
    const a = indices[i * 3],
      b = indices[i * 3 + 1],
      c = indices[i * 3 + 2];
    return {
      ...info,
      ...(roadCoord
        ? {
            roadCoordinates: [coordinates[a], coordinates[b], coordinates[c]],
            distance:
              (coordinates[a][0] + coordinates[b][0] + coordinates[c][0]) / 3,
          }
        : {}),
      points: [points[a], points[b], points[c]],
    };
  });
}
