import * as T from 'three';
import { costaLand } from './land.js';

// A shared triangulation keeps the stepped cliff cuts solid in both presets.
export function coastGeometry(track) {
  const land = costaLand(track);
  const geo = new T.PlaneGeometry(1950, 6075, 130, 405)
    .rotateX(-Math.PI / 2)
    .translate(585, 0, 1850);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(i, land.heightAt(x, z));
  }
  geo.computeVertexNormals();
  return geo;
}

export function piers(track) {
  const result = [],
    basis = new T.Matrix4(),
    v = new T.Vector3(),
    q = new T.Quaternion();
  for (const { start, end } of track.supportedRanges) {
    const count = Math.ceil((end - start) / 72);
    for (let i = 0; i < count; i++) {
      const s = start + ((i + 0.5) * (end - start)) / count;
      const f = track.sample(s);
      if (
        f.up.y < 0.45 ||
        track.jumps.some((j) => j.takeoff - s > 0 && j.takeoff - s < 100)
      )
        continue;
      q.setFromAxisAngle(
        new T.Vector3(0, 1, 0),
        Math.atan2(f.tangent.x, f.tangent.z),
      );
      // A horizontal pier footprint cuts an inclined plane. Seat the shaft
      // below its lowest corner and tilt the capital to follow the bank.
      const normal = f.up.clone().applyQuaternion(q.clone().invert());
      const inset =
        (3.1 + Math.abs(normal.x) * 2.75 + Math.abs(normal.z) * 3.5) / normal.y;
      for (const sign of [-1, 1]) {
        v.set(7.5 * sign, 0, 0)
          .applyQuaternion(q)
          .add(f.position);
        const surface = f.position.y - (sign * 7.5 * normal.x) / normal.y;
        const y = surface - inset;
        const capital = v.clone().setY(surface - 5.25 / normal.y);
        v.y = (y - 10) * 0.5;
        const matrix = basis
          .compose(v, q, new T.Vector3(5.5, y + 10, 7))
          .clone();
        result.push({
          matrix,
          capital,
          rotation: f.quaternion,
          id: 'pier-' + i + '-' + start + '-' + sign,
          position: v.clone().setY(y),
          q: q.clone(),
          bank: f.bank,
          s,
        });
      }
    }
  }
  return result;
}
