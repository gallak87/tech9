import * as T from 'three';

// Anchor both ends to the actual running triangles. The material, posts and
// unlit outlines share this plane, even on a roll or a moving carrier.
export function createGateMount(track, device, projector, mountHeight) {
  const { distance, lateral, width } = device;
  const frame = projector.frame?.(distance, lateral) ?? track.sample(distance);
  const tangent = frame.tangent.clone();
  const left = projector.sample(distance, lateral - width / 2);
  const right = projector.sample(distance, lateral + width / 2);
  const centre = left
    .clone()
    .lerp(right, 0.5)
    .addScaledVector(frame.up, mountHeight);
  const basis = new T.Matrix4()
    .makeBasis(right.sub(left).normalize(), frame.up, tangent)
    .setPosition(centre);
  const offset = new T.Vector3();
  return {
    basis,
    // The field can touch the hull even as the solid arch fades. Clear the
    // glass before the cockpit or chase lens passes through the plane.
    visibility(camera, ship, translation) {
      if (!camera?.position) return 1;
      offset.subVectors(camera.position, centre);
      if (translation) offset.sub(translation);
      const d = offset.length();
      if (d >= 360) return 0;
      const eye = offset.dot(tangent);
      let occlusion = 0;
      if (ship) {
        offset.subVectors(ship, centre);
        if (translation) offset.sub(translation);
        const hull = offset.dot(tangent);
        if (eye * hull < 0)
          occlusion = T.MathUtils.smoothstep(Math.abs(hull), 0, 10);
      }
      return (
        (1 - occlusion) *
        T.MathUtils.smoothstep(Math.abs(eye), 1.5, 6) *
        (1 - T.MathUtils.smoothstep(d, 220, 360))
      );
    },
  };
}
