import * as T from 'three';
import { createKilnBeacon } from '@worldkit/environment/volcanic';
import { framePoint } from '../../../track/frames.js';

export function addLandingBeacons({ track, instanced, materials }) {
  const mounts = [];
  for (const { landingStart } of track.jumps) {
    // Bolt just behind each first wall bracket, overlapping the cap by 12 cm.
    // The first pair must clear both the 20 m drop and the takeoff sightline.
    for (const [i, height] of [42, 23, 12].entries()) {
      const distance = landingStart + 8 + 18 * i + 3;
      const frame = track.sample(distance);
      for (const side of [-1, 1])
        mounts.push({
          position: framePoint(frame, 17.3 * side, 3.24),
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
