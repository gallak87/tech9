import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The drums are viewed from both directions. Depth is always measured
// inward from the bulkhead, so the stepped returns face the cylinder.
export function createSolarWorks({ centerY, halfLength }) {
  const parts = [],
    tau = 2 * Math.PI,
    bay = tau / 12;
  const gold = '#dba264',
    enamel = '#faf0cc',
    rebate = '#1c3035',
    copper = '#a45b37',
    glass = '#366370';
  function paint(part, tint) {
    const rgb = new T.Color(tint),
      count = part.attributes.position.count;
    const values = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(values, i * 3);
    part.setAttribute('color', new T.BufferAttribute(values, 3));
    parts.push(part);
  }
  for (const sign of [-1, 1]) {
    const plane = sign * (halfLength - 10);
    function rib(angle, r0, r1, width, depth, thickness, tint) {
      const g = new T.BoxGeometry(r1 - r0, width, thickness);
      g.translate((r1 + r0) * 0.5, 0, 0).rotateZ(angle);
      g.translate(0, centerY, plane - sign * depth);
      paint(g, tint);
    }
    function frieze(inner, outer, depth, tint, start = 0, arc = tau) {
      const g = new T.RingGeometry(
        inner,
        outer,
        Math.max(4, Math.ceil((arc / tau) * 144)),
        1,
        start,
        arc,
      );
      if (sign > 0) g.rotateY(Math.PI);
      g.translate(0, centerY, plane - sign * depth);
      paint(g, tint);
    }
    for (const [radius, z, width] of [
      [73, 20, 9],
      [159, 19, 4],
      [267, 11, 6],
      [443, 26, 7],
      [473, 22, 5],
      [677, 55, 8],
      [847, 83, 6],
      [970, 92, 6],
    ]) {
      const rim = new T.TorusGeometry(radius, width, 6, 96);
      rim.translate(0, centerY, plane - sign * z);
      paint(rim, gold);
      frieze(radius - width * 1.7, radius + width * 2, z - width, rebate);
    }
    for (let i = 0; i < 12; i++) {
      const angle = i * bay;
      // Tapered spokes stand clear of the slatted collector leaves.
      rib(angle, 72, 464, 11, 13, 19, copper);
      rib(angle, 153, 447, 4, 23, 4, gold);
      rib(angle + bay / 2, 249, 485, 18, 14, 29, enamel);
      for (let side = 0; side < 2; side++) {
        const a = angle + (side * bay) / 2;
        frieze(395, 465, 10, glass, a + 0.024, bay / 2 - 0.048);
        frieze(383, 407, 12, gold, a + 0.048, bay / 2 - 0.096);
        frieze(108, 160, 7, copper, a + 0.025, bay / 2 - 0.05);
      }
      for (const [lo, hi, z] of [
        [481, 671, 17],
        [689, 836, 47],
        [858, 975, 80],
      ]) {
        rib(angle, lo - 10, hi + 6, 22, z + 6, 21, rebate);
        rib(angle, lo - 10, hi, 9, z + 17, 6, gold);
        rib(angle + bay / 2, lo, hi, 14, z + 6, 15, enamel);
        for (let side = 0; side < 2; side++) {
          const a = angle + (side * bay) / 2;
          frieze(
            lo + 9,
            hi - 9,
            z,
            side ? glass : '#48767a',
            a + 0.027,
            bay / 2 - 0.054,
          );
          for (let r = lo + 17; r < hi - 8; r += 29)
            frieze(r, r + 6, z + 3, rebate, a + 0.022, bay / 2 - 0.044);
          frieze(lo + 7, lo + 13, z + 4, gold, a + 0.019, bay / 2 - 0.038);
          frieze(hi - 15, hi - 8, z + 5, enamel, a + 0.036, bay / 2 - 0.072);
        }
      }
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}
