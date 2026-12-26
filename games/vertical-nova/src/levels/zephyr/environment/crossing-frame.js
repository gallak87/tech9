import { groundFrame } from '../../../environment/placement.js';

// During flight the station stays at the lip. Use the same horizontal datum as
// the water, so plinths and spillway openings never follow the imaginary road.
export function crossingFrame(track, index) {
  const f = groundFrame(track, track.jumps[index].takeoff);
  const yaw = Math.atan2(f.tangent.x, f.tangent.z);
  const point = (x, y, z) =>
    f.position
      .clone()
      .addScaledVector(f.right, x)
      .addScaledVector(f.up, y)
      .addScaledVector(f.tangent, z);
  return { ...f, yaw, point };
}

export function belfryFoot(track) {
  return crossingFrame(track, 0).point(-134, 6, 39);
}
