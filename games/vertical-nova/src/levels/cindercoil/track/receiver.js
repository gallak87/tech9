import * as T from 'three';
import { createKilnBeacon } from '@worldkit/environment/volcanic';
import { framePoint } from '../../../track/frames.js';

// Carry the lights outboard so a drifting hull reaches the forgiving rail
// before it can hit a beacon shaft on the longer descent.
export const BEACON_REACH = 4;
export const WALL_SPACING = 24;
export const RECEIVER_INSET = 8;
export const BEACON_HEIGHTS = [54, 38, 22];

export function addLandingBeacons({ track, instanced, materials }) {
  const mounts = [];
  const offset = track.width / 2 + 2.3 + BEACON_REACH;
  for (const { landingStart } of track.jumps) {
    // Bolt just behind each first wall bracket, overlapping the cap by 12 cm.
    // The first pair must clear both the 32 m drop and the takeoff sightline.
    for (const [i, height] of BEACON_HEIGHTS.entries()) {
      const distance = landingStart + RECEIVER_INSET + WALL_SPACING * i + 3;
      const frame = track.sample(distance);
      for (const side of [-1, 1])
        mounts.push({
          position: framePoint(frame, offset * side, 3.24),
          distance,
          quaternion: frame.quaternion,
          scale: new T.Vector3(1, height / 20, 1),
        });
    }
  }
  if (!mounts.length) return;
  const { geometry, material } = createKilnBeacon();
  materials.add(material);
  instanced(
    'Vent receiving shelf / paired kiln beacons',
    geometry,
    material,
    mounts,
  );
}
