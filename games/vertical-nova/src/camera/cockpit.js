import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { speedCue } from '../presentation/speed.js';

// Eyes in the sloping canopy, in the same +Z-forward metres as the hull.
// Look through the windscreen along the interpolated ship axis. The road's
// world-up vector cannot describe banked surfaces, inverted tubes or flight.
const seats = {
  kestrel: [0, 0.844, 0.052],
  bastion: [0, 0.766, 0.049],
  shrike: [0, 0.743, 0.079],
  needle: [0, 0.866, 0.11],
};

const pitches = {
  kestrel: -0.171,
  shrike: -0.143,
  bastion: -0.039,
  needle: -0.163,
};

// Both the world lens and the near-field cabin look along the same axis.
export function pilotPitch(id) {
  return pitches[id];
}

// The instrument hood rises in the frame as the pilot lens widens.
export function portraitFraming(aspect) {
  return 1 - MathUtils.smoothstep(aspect, 0.57, 1);
}

export function createPilotView(camera, pilotOffset) {
  const forward = new Quaternion(0, 1, 0, 0);
  const tilt = new Euler();
  const adjustment = new Quaternion();
  const offset = new Vector3();
  return (subject, state, feedback, reducedMotion) => {
    const motion = reducedMotion ? null : feedback;
    const eye = seats[state.shipId];
    camera.position
      .fromArray(eye)
      .applyQuaternion(subject.quaternion)
      .add(subject.position);
    camera.quaternion.copy(subject.quaternion).multiply(forward);
    if (pilotOffset && !reducedMotion)
      camera.position.add(
        offset.copy(pilotOffset).applyQuaternion(camera.quaternion),
      );
    if (motion?.position) {
      camera.position.add(
        offset
          .fromArray(motion.position)
          .multiplyScalar(0.32)
          .applyQuaternion(camera.quaternion),
      );
    }
    const rotation = motion?.rotation;
    tilt.set(
      pilotPitch(state.shipId) + (rotation?.[0] ?? 0),
      rotation?.[1] ?? 0,
      rotation?.[2] ?? 0,
    );
    camera.quaternion.multiply(adjustment.setFromEuler(tilt));
    camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    camera.fov =
      66 +
      MathUtils.clamp(1.24 - camera.aspect, 0, 0.85) * 28 +
      (reducedMotion ? 0 : speedCue(state.speed) * 4 + (motion?.fov ?? 0));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
}
