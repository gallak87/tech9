import { Bone, Skeleton, Vector3 } from 'three';

const upperLength = 0.284;
const forearmLength = 0.27;
const palmLength = 0.078;

// All joints use the unrotated yoke's coordinate system. The two arms
// share one skin with three independent bones per side, ordered from
// the glove back to the shoulder.
export function createArmRig(yoke, palms, lifetime) {
  const bones = [];
  const wrists = [];
  const elbows = [];
  const shoulders = [];
  const reach = new Vector3();
  const bend = new Vector3();
  const direction = new Vector3();

  // The two fixed bone lengths intersect in a circle perpendicular to
  // the reach. Pick the point down and slightly out beside the seat.
  function solveElbow(shoulder, end, length, side, target) {
    reach.subVectors(end, shoulder);
    const distance = reach.length();
    reach.divideScalar(distance);
    const along =
      (upperLength ** 2 - length ** 2 + distance ** 2) / (2 * distance);
    const radius = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
    bend
      .set(side * 0.225, -1, 0)
      .projectOnPlane(reach)
      .normalize();
    return target
      .copy(shoulder)
      .addScaledVector(reach, along)
      .addScaledVector(bend, radius);
  }

  const arms = palms.map((palm, i) => {
    const side = i === 0 ? -1 : 1;
    const shoulder = new Vector3(side * 0.18, -0.18, 0.04).sub(yoke.position);
    // At rest, reach through the wrist to the palm in one straight line.
    // Steering then carries that wrist with the handle and flexes the elbow.
    const elbow = solveElbow(
      shoulder,
      palm,
      forearmLength + palmLength,
      side,
      new Vector3(),
    );
    const wrist = palm
      .clone()
      .lerp(elbow, palmLength / (forearmLength + palmLength));
    wrists.push(wrist);
    shoulders.push(shoulder);
    elbows.push(elbow);
    const forearmAxis = wrist.clone().sub(elbow).normalize();
    const upperAxis = elbow.clone().sub(shoulder).normalize();
    const hand = new Bone();
    const forearm = new Bone();
    const upper = new Bone();
    hand.position.copy(wrist);
    forearm.position.copy(elbow);
    upper.position.copy(shoulder);
    bones.push(hand, forearm, upper);

    return () => {
      // Glove and grip move as one. Resolve sleeve rotations from the
      // bind pose every time so a steering reversal cannot accumulate drift.
      hand.quaternion.copy(yoke.quaternion);
      hand.position.copy(wrist).applyQuaternion(hand.quaternion);
      solveElbow(
        shoulder,
        hand.position,
        forearmLength,
        side,
        forearm.position,
      );
      direction.subVectors(hand.position, forearm.position).normalize();
      forearm.quaternion.setFromUnitVectors(forearmAxis, direction);
      direction.subVectors(forearm.position, shoulder).normalize();
      upper.quaternion.setFromUnitVectors(upperAxis, direction);
    };
  });

  return {
    wrists,
    elbows,
    shoulders,
    bind(mesh) {
      mesh.position.copy(yoke.position);
      mesh.add(...bones);
      mesh.bind(lifetime.own(new Skeleton(bones)));
      // Include the full steering sweep in culling and ray tests without
      // skinning the jacket on the CPU every frame.
      mesh.geometry.computeBoundingBox();
      mesh.boundingBox = mesh.geometry.boundingBox.clone().expandByScalar(0.06);
      mesh.geometry.computeBoundingSphere();
      mesh.boundingSphere = mesh.geometry.boundingSphere.clone();
      mesh.boundingSphere.radius += 0.06;
    },
    update() {
      arms[0]();
      arms[1]();
    },
  };
}
