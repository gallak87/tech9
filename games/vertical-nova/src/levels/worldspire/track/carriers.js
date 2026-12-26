import * as T from 'three';
import { framePoint } from '../../../track/frames.js';
import { beamTransform } from '../../../track/geometry.js';
import { carrierAnchor } from '../environment/mineral-layout.js';

// A rock socket takes the combined load of a pair of spreaders under the
// bridge. Project both shoes onto the rolled keel instead of hanging a
// horizontal crossbar through the magnetic surface on steeply banked turns.
export function carrierTransforms(track, runs) {
  const arms = [],
    shoes = [],
    collars = [],
    rims = [];
  const corridor = [];
  for (let s = 0; s < track.length; s += 20) {
    const p = track.sample(s).position;
    corridor.push(p);
    // Reserve the full shaft above the interpolated chord for powered craft.
    const j = track.jumps.find((j) => s > j.takeoff && s < j.landingEnd);
    if (!j) continue;
    const { position, tangent } = track.sample(j.takeoff);
    const run = Math.hypot(position.x - p.x, position.z - p.z);
    const high =
      position.y + (run * tangent.y) / Math.hypot(tangent.x, tangent.z);
    for (let y = p.y + 48; y < high + 42; y += 48) {
      corridor.push(new T.Vector3(p.x, y, p.z));
    }
  }
  const nearest = new T.Vector3();
  function clear(a, b) {
    const line = new T.Line3(a, b);
    return !corridor.some((c) => {
      line.closestPointToPoint(c, true, nearest);
      return nearest.distanceToSquared(c) < 64 * 64;
    });
  }

  function member(a, b, width, depth) {
    const { position, quaternion, scale } = beamTransform(a, b, width, depth);
    arms.push(new T.Matrix4().compose(position, quaternion, scale));
    const count = Math.ceil(scale.y / 58);
    for (let i = 1; i < count; i++) {
      const p = a.clone().lerp(b, i / count);
      const q = quaternion;
      collars.push(
        new T.Matrix4().compose(
          p,
          q,
          new T.Vector3(width + 0.85, 4, depth + 1),
        ),
      );
      for (const sign of [-1, 1]) {
        const lip = p
          .clone()
          .add(new T.Vector3(0, 2 * sign, 0).applyQuaternion(q));
        rims.push(
          new T.Matrix4().compose(
            lip,
            q,
            new T.Vector3(width + 1.2, 0.72, depth + 1.35),
          ),
        );
      }
    }
  }
  for (const { start, end } of runs) {
    for (let s = start + 78; s < end - 45; s += 168) {
      const frame = track.sample(s);
      const anchor = carrierAnchor(track, s, frame);
      if (!anchor) continue;
      const knuckle = framePoint(frame, 0, -71);
      if (!clear(anchor, knuckle)) continue;
      member(anchor, knuckle, 12, 17);
      shoes.push(
        new T.Matrix4().compose(
          knuckle,
          frame.quaternion,
          new T.Vector3(17, 16, 25),
        ),
      );
      for (const offset of [-33, 33]) {
        const f = track.sample(s + offset);
        const tip = framePoint(f, 0, -12);
        member(knuckle, tip, 8, 12);
        shoes.push(
          new T.Matrix4().compose(
            framePoint(f, 0, -10),
            f.quaternion,
            new T.Vector3(39, 8, 15),
          ),
        );
      }
    }
  }
  return { arms, shoes, collars, rims };
}
