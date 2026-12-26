import * as T from 'three';
import { WORLD_UP } from './layout.js';

// Stand on the two outer contours of the gorge. Skip river openings and
// gaps between neighbourhoods, keep every foundation on dry ground.
export function basinTerraces(layout) {
  const plots = [];
  const centre = layout.bounds.getCenter(new T.Vector3());
  for (const [ring, rx, rz, count] of [
    [0, 1140, 1060, 40],
    [1, 1370, 1240, 46],
  ]) {
    for (let i = 0; i < count; i++) {
      const theta = ((i + ring * 0.47) * Math.PI * 2) / count;
      if (Math.sin(theta * 8.3 + ring * 11) < -0.18) continue;
      const x = centre.x + rx * Math.cos(theta),
        z = centre.z + rz * Math.sin(theta);
      const p = new T.Vector3(x, 0, z);
      if (!layout.clear(p, 215) || layout.inRiver(x, z, 92)) continue;
      const facing = Math.atan2(x - centre.x, z - centre.z);
      const quaternion = new T.Quaternion().setFromAxisAngle(WORLD_UP, facing);
      const grades = [-70, 0, 70].map((dx) => {
        const v = new T.Vector3(dx, 0, 0).applyQuaternion(quaternion).add(p);
        return layout.terrainHeight(v.x, v.z);
      });
      p.y =
        T.MathUtils.lerp(Math.min(...grades), Math.max(...grades), 0.56) + 1;
      plots.push({ position: p, quaternion, variant: (i * 7 + ring) % 17 });
    }
  }
  return plots;
}
