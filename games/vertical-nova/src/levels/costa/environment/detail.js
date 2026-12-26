import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';

// A crown is dozens of little leaf clusters growing along separate branches.
// Use the same object space on all crowns so the shadow follows the branch.
function canopy() {
  const random = seededRandom(7623);
  const pos = [],
    normal = [];
  function triangle(a, b, c) {
    for (const v of [a, b, c]) {
      pos.push(v.x, v.y, v.z);
      const n = v.clone().normalize();
      normal.push(n.x, n.y, n.z);
    }
  }
  for (let i = 0; i < 38; i++) {
    const y = 1 - (i + 0.5) / 19,
      r = Math.sqrt(1 - y * y);
    const dir = new T.Vector3(
      r * Math.cos(i * 2.39996),
      y,
      r * Math.sin(i * 2.39996),
    );
    const u = new T.Vector3(dir.z, 0, -dir.x).setLength(0.33 + random() * 0.1);
    const v = dir.clone().cross(u).multiplyScalar(0.82);
    const top = dir.clone().multiplyScalar(0.95 + random() * 0.25);
    const center = dir.multiplyScalar(0.81);
    const ends = [
      center.clone().add(u),
      center.clone().add(v),
      center.clone().sub(u),
      center.clone().sub(v),
    ];
    for (let j = 0; j < 4; j++) triangle(ends[j], ends[(j + 1) % 4], top);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  return geo;
}

// Share the near-field detail buffer across the entire lap. Rebuild only
// after appreciable camera travel, without touching the distant silhouette.
export function canopyDetail(group, groves, material) {
  const max = 1250;
  const detail = new T.InstancedMesh(canopy(), material, max);
  detail.name = 'Costa / foreground leaves';
  detail.count = 0;
  detail.frustumCulled = false;
  detail.receiveShadow = true;
  detail.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(detail);
  const here = new T.Vector3(0, -5000, 0),
    p = new T.Vector3(),
    color = new T.Color(),
    matrix = new T.Matrix4();
  return (eye) => {
    if (here.distanceToSquared(eye) < 256) return;
    here.copy(eye);
    detail.count = 0;
    for (const grove of groves) {
      if (!grove.visible || grove.boundingBox.distanceToPoint(eye) > 195)
        continue;
      for (let i = 0; i < grove.count && detail.count < max; i++) {
        grove.getMatrixAt(i, matrix);
        const d = p.setFromMatrixPosition(matrix).distanceToSquared(eye);
        if (d > 195 ** 2) continue;
        const scale = 1 - 0.43 * T.MathUtils.smoothstep(d, 125 ** 2, 195 ** 2);
        matrix.scale(p.setScalar(scale));
        detail.setMatrixAt(detail.count, matrix);
        grove.getColorAt(i, color);
        detail.setColorAt(detail.count++, color);
      }
    }
    detail.instanceMatrix.needsUpdate = true;
    if (detail.instanceColor) detail.instanceColor.needsUpdate = true;
  };
}
