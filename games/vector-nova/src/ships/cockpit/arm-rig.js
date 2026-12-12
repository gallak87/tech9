import { Bone, Skeleton, Vector3 } from 'three';

const upperLength = 0.284;
const forearmLength = 0.27;

// All joints use the unrotated yoke's coordinate system. The two arms
// share one skin with three independent bones per side, ordered from
// the glove back to the shoulder.
export function createArmRig(yoke, wrists, lifetime) {
  const bones = [];
  const elbows = [];
  const shoulders = [];
  const reach = new Vector3();
  const bend = new Vector3();
  const direction = new Vector3();

  // The two fixed bone lengths intersect in a circle perpendicular to
  // the reach. Pick the point down and slightly out beside the seat.
  function solveElbow(shoulder, wrist, side, target) {
    reach.subVectors(wrist, shoulder);
    const distance = reach.length();
    reach.divideScalar(distance);
    const along =
      (upperLength ** 2 - forearmLength ** 2 + distance ** 2) / (2 * distance);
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

  const arms = wrists.map((wrist, i) => {
    const side = i === 0 ? -1 : 1;
    const shoulder = new Vector3(side * 0.18, -0.18, 0.04).sub(yoke.position);
    const elbow = solveElbow(shoulder, wrist, side, new Vector3());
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
      solveElbow(shoulder, hand.position, side, forearm.position);
      direction.subVectors(hand.position, forearm.position).normalize();
      forearm.quaternion.setFromUnitVectors(forearmAxis, direction);
      direction.subVectors(forearm.position, shoulder).normalize();
      upper.quaternion.setFromUnitVectors(upperAxis, direction);
    };
  });

  return {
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
