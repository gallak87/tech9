import * as T from 'three';
import { beamTransform } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { SAFFRON_SOLIDS } from './solids.js';

const UP = new T.Vector3(0, 1, 0);

// Follow the slope across the whole shoe, then sink the six-sided rim to
// its lowest terrain contact. A centre sample misses creases in steep banks.
function terrainFoot(survey, { x, z }) {
  const { heightAt } = survey;
  const normal = new T.Vector3(
    heightAt(x - 7, z) - heightAt(x + 7, z),
    14,
    heightAt(x, z - 7) - heightAt(x, z + 7),
  ).normalize();
  const orientation = new T.Quaternion().setFromUnitVectors(UP, normal);
  const rim = new T.Vector3();
  let y = heightAt(x, z) + 0.2;
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    rim
      .set(Math.sin(a) * 8.4, -1.7, Math.cos(a) * 9.1)
      .applyQuaternion(orientation);
    y = Math.min(y, heightAt(x + rim.x, z + rim.z) - rim.y - 0.15);
  }
  return { normal, position: new T.Vector3(x, y, z), orientation };
}

// Seat one fork directly over each vertebra. A regular 80 m spacing alone
// puts a support on the lip and misses the fossil by as much as 40 metres.
export function supportRecords(track, survey) {
  const records = [];
  const footings = track.jumps.flatMap((jump) => [
    jump.takeoff - 27,
    jump.landingStart + 40,
    jump.landingEnd - 26,
  ]);
  for (let station = 40; station < track.length; station += 80) {
    const s = footings.find((d) => Math.abs(d - station) < 40) ?? station;
    // The inverted climb hangs free above the grazer's dune. A ground
    // strut here would cross the driving face and cut through the creature.
    if (track.isGap(s) || (s > 8250 && s < 9120)) continue;
    const frame = track.sample(s);
    for (const side of [-1, 1]) {
      const from = framePoint(frame, side * 14, -3.45);
      // Offset the feet into the bank, keeping the legs behind the slab
      // even at the top of the turn around the jaw.
      const to = framePoint(frame, side * 6.5, -12);
      to.y = survey.heightAt(to.x, to.z) + 1.2;
      // A vertical leg can pass back through the yawed glass beyond a 90°
      // bank. Move its foot further behind the slab, including the collar.
      const reach = to.clone().sub(from).dot(frame.up);
      if (reach > -12) {
        to.addScaledVector(frame.up, -12 - reach);
        to.y = survey.heightAt(to.x, to.z) + 1.2;
      }
      records.push({ s, from, to, frame, bed: terrainFoot(survey, to) });
    }
  }
  return records;
}

export function supportMatrices({ from, bed }, hit) {
  const normal = hit?.normal ?? bed.normal;
  const shoePosition = hit
    ? hit.point.clone().addScaledVector(normal, 0.25)
    : bed.position;
  const endpoint = shoePosition.clone().addScaledVector(normal, 0.95);
  const beam = beamTransform(
    from,
    endpoint,
    SAFFRON_SOLIDS.supportWidth,
    SAFFRON_SOLIDS.supportDepth,
  );
  const leg = new T.Matrix4().compose(
    beam.position,
    beam.quaternion,
    beam.scale,
  );
  const orientation = hit
    ? new T.Quaternion().setFromUnitVectors(UP, normal)
    : bed.orientation;
  const shoe = new T.Matrix4().compose(
    shoePosition,
    orientation,
    new T.Vector3(12, 3.4, 13),
  );
  const collar = new T.Matrix4().compose(
    endpoint.clone().addScaledVector(normal, 1),
    orientation,
    new T.Vector3(4, 4, 4),
  );
  return { leg, shoe, collar };
}

// The reachable jump supports use the same CPU fossil floors as collision.
// Rendering borrows this plan rather than moving these solids after physics boot.
export function jumpSupportPlan(track, survey, fossilTriangles) {
  const targets = fossilTriangles
    .filter((triangle) => triangle.id.startsWith('vertebra'))
    .map((triangle) => {
      const points = triangle.points.map((point) => new T.Vector3(...point));
      return {
        points,
        bounds: new T.Box3().setFromPoints(points),
        normal: new T.Triangle(...points).getNormal(new T.Vector3()),
        id: triangle.id,
      };
    });
  const supports = new Map();
  for (const [index, record] of supportRecords(track, survey).entries()) {
    const { s, from, to, frame } = record;
    const jump = track.jumps.find(
      (jump) => s > jump.takeoff - 80 && s < jump.landingEnd + 60,
    );
    if (!jump) continue;
    let hit = null;
    for (const offset of [0, -8, 8, -16, 16]) {
      const candidate = to.clone().addScaledVector(frame.right, offset);
      const direction = candidate.clone().sub(from).normalize();
      const ray = new T.Ray(from, direction);
      let distance = from.distanceTo(candidate) + 1.2;
      for (const target of targets) {
        if (!ray.intersectsBox(target.bounds)) continue;
        const point = ray.intersectTriangle(
          ...target.points,
          false,
          new T.Vector3(),
        );
        if (!point || point.y >= from.y - 1.5) continue;
        const d = point.distanceTo(from);
        if (d < 1.5 || d >= distance || Math.abs(target.normal.y) < 0.5)
          continue;
        const normal = target.normal.clone();
        if (normal.dot(direction) > 0) normal.negate();
        hit = { point, normal, source: target.id };
        distance = d;
      }
      if (hit) break;
    }
    supports.set(index, {
      s,
      ...supportMatrices(record, hit),
      contact: hit
        ? {
            s,
            index,
            point: hit.point.toArray(),
            normal: hit.normal.toArray(),
            source: hit.source,
          }
        : null,
    });
  }
  return supports;
}
