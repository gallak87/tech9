import * as T from 'three';
import { createReferenceFrames } from '../../../track/frames.js';

const UP = new T.Vector3(0, 1, 0);
const RIGHT = new T.Vector3(1, 0, 0);
const FORWARD = new T.Vector3(0, 0, 1);
const wrap = (s, length) => T.MathUtils.euclideanModulo(s, length);
export const smooth = (value) => {
  const t = T.MathUtils.clamp(value, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const envelope = (s, a, b, c, d) =>
  smooth((s - a) / (b - a)) * (1 - smooth((s - c) / (d - c)));

function upright(position, tangent) {
  const right = new T.Vector3().crossVectors(UP, tangent).normalize();
  const up = new T.Vector3().crossVectors(tangent, right).normalize();
  return {
    position,
    tangent,
    right,
    up,
    quaternion: new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(right, up, tangent),
    ),
    bank: 0,
    roll: 0,
  };
}

// Mission-local supported road, not a ship/camera animation. The same swept
// frames feed the running skin, girder, rails, collision and magnetic body.
// Arc-length remapping keeps 300 km/h meaningful through the vertical reach.
export function createPursuitRoute({
  source,
  planLength,
  districts,
  checkpointCount,
  checkpointPrefix,
  approachSpeed,
  heightAt,
  rollAt,
  moments,
  markers,
}) {
  // Fit the plan once. The city follows its ground elevation, while the
  // running surface follows the full vertical profile below.
  let scale = 1,
    curve;
  for (let i = 0; i < 8; i++) {
    curve = new T.CatmullRomCurve3(
      source.map(([x, y, z]) => new T.Vector3(x * scale, y, z * scale)),
      true,
      'centripetal',
    );
    curve.arcLengthDivisions = 24000;
    curve.updateArcLengths();
    scale *= planLength / curve.getLength();
  }
  const planMetres = curve.getLength();
  const planPosition = (s) =>
    curve.getPointAt(wrap(s, planMetres) / planMetres);
  const planTangent = (s) =>
    planPosition(s + 0.7)
      .sub(planPosition(s - 0.7))
      .normalize();
  function groundSample(s) {
    const distance = wrap(s, planMetres),
      position = planPosition(distance),
      tangent = planTangent(distance);
    const horizontalRight = new T.Vector3(tangent.z, 0, -tangent.x).normalize();
    const curvature = planTangent(distance + 1)
      .sub(planTangent(distance - 1))
      .multiplyScalar(0.5)
      .dot(horizontalRight);
    return { ...upright(position, tangent), curvature };
  }
  const rawPoint = (distance) => {
    const s = wrap(distance, planMetres);
    const p = planPosition(s);
    p.y += heightAt(s / planMetres);
    return p;
  };
  const count = Math.ceil(planMetres * 2),
    step = planMetres / count,
    distances = [0];
  let previous = rawPoint(0);
  for (let index = 1; index <= count; index++) {
    const next = rawPoint(index * step);
    distances.push(distances.at(-1) + previous.distanceTo(next));
    previous = next;
  }
  const length = distances.at(-1);
  const routeDistance = (source) => {
    if (source === planMetres) return length;
    const f = wrap(source, planMetres) / step,
      i = Math.floor(f);
    return T.MathUtils.lerp(distances[i], distances[i + 1], f - i);
  };
  const sourceDistance = (distance) => {
    const d = wrap(distance, length);
    let lo = 0,
      hi = count;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (distances[mid] <= d) lo = mid;
      else hi = mid;
    }
    return (
      (lo + (d - distances[lo]) / (distances[lo + 1] - distances[lo])) * step
    );
  };
  const positionAt = (s) => rawPoint(sourceDistance(s));
  const tangentAt = (s) =>
    positionAt(s + 0.4)
      .sub(positionAt(s - 0.4))
      .normalize();
  const frameCount = Math.ceil(length),
    frameStep = length / frameCount,
    reference = createReferenceFrames(
      Array.from({ length: frameCount + 1 }, (_, i) =>
        tangentAt(i * frameStep),
      ),
      frameStep,
    );
  // A broad, periodic curvature window removes the little edge kicks caused by
  // using a ±1 m curvature estimate at Catmull control points and the seam.
  const bankAt = (s) => {
    const tangent = tangentAt(s),
      right = new T.Vector3().crossVectors(UP, tangent).normalize();
    const curvature =
      tangentAt(s + 24)
        .sub(tangentAt(s - 24))
        .dot(right) / 48;
    return T.MathUtils.clamp(-curvature * 82, -0.38, 0.38);
  };
  const banks = Array.from({ length: frameCount }, (_, i) => {
    const s = i * frameStep;
    let bank = 0;
    for (let offset = -24; offset <= 24; offset += 6)
      bank += bankAt(s + offset);
    return bank / 9;
  });
  banks.push(banks[0]);
  function sample(s) {
    const d = wrap(s, length),
      f = d / frameStep,
      i = Math.floor(f),
      tangent = tangentAt(d),
      bank =
        T.MathUtils.lerp(banks[i], banks[i + 1], f - i) +
        rollAt(sourceDistance(d) / planMetres);
    const rotation = reference[i]
      .clone()
      .slerp(reference[i + 1], f - i)
      .multiply(new T.Quaternion().setFromAxisAngle(FORWARD, bank));
    const right = RIGHT.clone().applyQuaternion(rotation);
    right.addScaledVector(tangent, -right.dot(tangent)).normalize();
    const up = new T.Vector3().crossVectors(tangent, right).normalize();
    return {
      position: positionAt(d),
      tangent,
      right,
      up,
      quaternion: new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(right, up, tangent),
      ),
      curvature:
        tangentAt(d + 1)
          .sub(tangentAt(d - 1))
          .dot(right) * 0.5,
      bank,
      roll: bank,
    };
  }
  const sections = districts.map(([id, name, start, end, showcase]) => ({
    id,
    name,
    label: name,
    start: routeDistance(start * planMetres),
    end: routeDistance(end * planMetres),
    showcase: routeDistance(showcase * planMetres),
    representative: true,
  }));
  const bounds = new T.Box3()
    .setFromPoints(
      Array.from({ length: frameCount }, (_, i) => positionAt(i * frameStep)),
    )
    .expandByVector(new T.Vector3(650, 320, 650));
  return {
    closed: true,
    jumps: [],
    length,
    finishDistance: length,
    sample,
    // Static buildings remain plumb through rolled districts. Ground retains
    // original biome water/earth elevations; neither sampler changes support.
    scenerySample: (s) => {
      const frame = upright(positionAt(s), tangentAt(s));
      return {
        ...frame,
        curvature:
          tangentAt(s + 1)
            .sub(tangentAt(s - 1))
            .dot(frame.right) * 0.5,
      };
    },
    groundSample: (s) => groundSample(sourceDistance(s)),
    routeMoments: moments.map(({ start, end, ...moment }) => ({
      ...moment,
      start: routeDistance(start * planMetres),
      end: routeDistance(end * planMetres),
    })),
    sections,
    checkpoints: Array.from({ length: checkpointCount }, (_, index) => ({
      id: checkpointPrefix + index,
      index,
      distance: routeDistance((index * planMetres) / checkpointCount),
    })),
    districtMarkers: markers.map((f) => routeDistance(f * planMetres)),
    scenarios: {
      staging: { distance: 0, speed: 0, lateral: 0, heading: 0 },
      ...Object.fromEntries(
        sections.map((section) => [
          section.id + '-approach',
          {
            distance: section.start,
            speed: approachSpeed,
            lateral: 0,
            heading: 0,
          },
        ]),
      ),
    },
    bounds,
  };
}
