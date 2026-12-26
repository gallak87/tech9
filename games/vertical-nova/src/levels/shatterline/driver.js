import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

export function inductionBanks(track) {
  return track.jumps.flatMap((jump, i) => {
    if (!jump.hero) return [];
    const last = track.jumps[i - 1];
    const clear = last ? Math.max(last.landingEnd, last.recovery) + 24 : 0;
    const start = Math.max(clear, jump.takeoff - 350);
    return [0, 1, 2, 3].map((index) => ({
      station: MathUtils.lerp(start, jump.takeoff - 35, index / 3),
      jumpId: jump.id,
      index,
    }));
  });
}

// The discharge peaks under the pilot. Finish the decay before reaching
// the lip, where road distance stays fixed throughout ballistic flight.
export function coilPower(bank, state) {
  const offset = state.distance - bank.station;
  return (
    MathUtils.smoothstep(offset, -14, 0) *
    (1 - MathUtils.smoothstep(offset, 0, 34))
  );
}

const hidden = Object.freeze({
  visible: false,
  pass: null,
  position: new Vector3(),
  quaternion: new Quaternion(),
  distance: 0,
  speed: 0,
});
const up = new Vector3(0, 1, 0);

function pose(pass, distance, position, velocity) {
  const speed = velocity.length();
  const forward = velocity.normalize();
  const right = new Vector3().crossVectors(up, forward).normalize();
  const above = new Vector3().crossVectors(forward, right);
  const quaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(right, above, forward),
  );
  return { pass, position, quaternion, distance, visible: true, speed };
}

// Shared by the live world and sound. No accumulated animation time or
// one-shot flags to lose on a retry, pause or practice start.
export function sledPose(track, state, motion) {
  if (motion?.mode === 'flight' && motion.flight?.id === 'severance') {
    const t = motion.flight.elapsed;
    if (t >= 3.65) return hidden;
    const jump = track.jumps.find((j) => j.id === 'severance');
    const lip = track.sample(jump.takeoff);
    const along = 343 + t * 205;
    // Cross downrange ahead of the pilot, then run through the
    // cloudbank to the right. The wake stays in the sightline.
    const position = lip.position
      .clone()
      .addScaledVector(lip.right, 465 - t * 310)
      .addScaledVector(lip.up, -48 - t * 71)
      .addScaledVector(lip.tangent, along);
    const velocity = lip.tangent
      .clone()
      .multiplyScalar(205)
      .addScaledVector(lip.right, -310)
      .addScaledVector(lip.up, -71);
    return pose('severance', jump.takeoff + along, position, velocity);
  }

  const first = track.jumps[0];
  const time = Math.max(0, state.time);
  const distance = 128 + 18 * time + 48 * time * time;
  const end = Math.min(first.takeoff, 1410);
  if (state.distance >= first.takeoff || distance >= end) return hidden;
  const grid = track.sample(0);
  const line = track.sample(distance);
  const u = distance / end;
  // The sled runs beside the road, peeling outward in the grid's frame
  // even as the racing surface rolls through the first bend.
  const position = line.position
    .clone()
    .addScaledVector(grid.right, 52 + 160 * u * u)
    .addScaledVector(grid.up, 35 + 100 * u * u);
  const velocity = line.tangent
    .clone()
    .addScaledVector(grid.right, (320 * u) / end)
    .addScaledVector(grid.up, (200 * u) / end)
    .multiplyScalar(18 + 96 * time);
  return pose('summit', distance, position, velocity);
}
