import { MathUtils } from 'three';
import { vehicleHandling } from '../../ships/catalog.js';

export const slingRules = Object.freeze({
  minimum: 32,
  latest: 33,
  releaseLead: 8,
  releaseLate: 18,
  kick: 22,
  turnRate: 1.9,
  trim: 5,
  hoverHeight: 7,
});

// Driver-left has positive lateral. The bell is on the inside, so an
// outside entry buys a longer radius and permits a faster pass.
function forces(bell, sling, state, input, s) {
  const { speed, lateral } = state;
  const { turn } = vehicleHandling(state);
  const radius = bell.radius - bell.side * lateral;
  const capacity = radius * turn * slingRules.turnRate;
  const brake = Math.max(0, (speed - capacity) * 6);
  const overrun = MathUtils.smoothstep(
    s,
    bell.end,
    bell.end + slingRules.latest,
  );
  const trim = -(input.steer ?? 0) * slingRules.trim;
  const offset = MathUtils.clamp(sling.lane + trim, -12, 12) - lateral;
  return {
    forward: 7 - brake,
    inward: (overrun * bell.side) / radius,
    offset,
    turn,
  };
}

export function swing(track, bell, sling, state, input, dt) {
  const { speed, lateral, heading } = state;
  const s = state.distance % track.length;
  const f = track.sampleSurface(s, lateral);
  const { forward, inward, offset, turn } = forces(
    bell,
    sling,
    state,
    input,
    s,
  );
  const k = f.curvature + inward;
  // Let the magnet supply the missing 75% of centripetal acceleration.
  // A damped radial spring holds the chosen line, while an over-held
  // tether keeps pulling towards the bell past the straight exit.
  const pull = 0.75 * k * speed * speed + 12 * offset - 3 * state.lateralSpeed;
  const impulse = f.right
    .clone()
    .multiplyScalar(pull * dt)
    .addScaledVector(f.tangent, forward * dt);
  // Use ordinary airbrake yaw authority to face the tangent. All contact,
  // traction and available chassis steering remain the shared solver's.
  const unwind = MathUtils.smoothstep(s, bell.end - 45, bell.end);
  const error = heading - state.steeringHeading * unwind;
  const steer = MathUtils.clamp((-k * speed + error * 9) / (2.1 * turn), -1, 1);
  return { impulse, steer };
}

// Powered hops already follow the road curvature. Add radial trim, exit
// overrun and thrust without doubling the turn force or snapping the pose.
export function airSwing(track, bell, sling, state, input) {
  const { forward, inward, offset } = forces(
    bell,
    sling,
    state,
    input,
    state.distance % track.length,
  );
  return {
    height: slingRules.hoverHeight,
    forward,
    side: inward * state.speed ** 2 + 16 * offset - 8 * state.lateralSpeed,
  };
}
