import { MathUtils, Vector3 } from 'three';

const GRAVITY = 9.81;

// The eye moves in cabin metres: +X right, +Y up, +Z back. The vehicle's
// positive lateral direction is the driver's left. The limits keep the eye
// inside the glass and the instruments readable even at full steering lock.
export function createPilotMotion() {
  const offset = new Vector3();
  const load = new Vector3();
  const target = new Vector3();
  const velocity = new Vector3();
  const previousVelocity = new Vector3();
  const acceleration = new Vector3();
  let lastTime = null;
  let lastReset, wasGrounded, lastThrust;
  let kick = 0;

  function reset() {
    lastTime = null;
    kick = 0;
    load.setScalar(0);
    offset.setScalar(0);
  }

  function update(state, road, worldPose, catapulting) {
    if (worldPose?.recovering || !Number.isFinite(state.time)) {
      reset();
      return;
    }
    const dt = lastTime === null ? 0 : state.time - lastTime;
    if (dt < 0 || dt > 0.15 || state.resetCount !== lastReset) reset();
    if (lastTime !== null && dt === 0) return;

    // Reconstruct velocity in the road frame before cosmetic hull movement.
    // A constant-speed bend still loads the seat, even on an inverted road.
    const grounded = worldPose?.grounded !== false && !!road;
    if (grounded)
      velocity
        .copy(road.tangent)
        .multiplyScalar(state.speed * Math.cos(state.heading ?? 0))
        .addScaledVector(road.right, state.lateralSpeed ?? 0);
    else velocity.set(0, 0, state.speed);
    const thrust = catapulting ? 2 : state.boosting ? 1 : 0;
    if (lastTime !== null) {
      // Launch and landing change velocity bases. Never difference across them.
      if (wasGrounded === grounded)
        acceleration
          .subVectors(velocity, previousVelocity)
          .divideScalar(dt * GRAVITY);
      else acceleration.setScalar(0);
      const lateral = grounded ? acceleration.dot(road.right) : 0;
      const vertical = grounded ? acceleration.dot(road.up) : 0;
      const forward = grounded
        ? acceleration.dot(road.tangent)
        : acceleration.z;

      // One short compression at ignition, then settle onto the sustained load.
      // A held boost never retriggers the kick. Braking releases it immediately.
      if (thrust > lastThrust) kick = 0.046;
      if (!thrust) kick = 0;
      target.set(
        MathUtils.clamp(lateral * 0.002, -0.018, 0.018),
        MathUtils.clamp(-vertical * 0.0007, -0.006, 0.003),
        MathUtils.clamp(forward * 0.0026 + kick, -0.02, 0.03),
      );
      kick *= Math.exp(-dt * 6);

      // Exact critically damped response to this sample. Both stages use
      // simulation seconds, so repeated draws cannot add drift or overshoot.
      const step = 24 * dt;
      const decay = Math.exp(-step);
      offset
        .multiplyScalar(decay)
        .addScaledVector(load, step * decay)
        .addScaledVector(target, 1 - (1 + step) * decay);
      load.lerp(target, 1 - decay);
    }
    previousVelocity.copy(velocity);
    lastTime = state.time;
    lastReset = state.resetCount;
    wasGrounded = grounded;
    lastThrust = thrust;
  }

  return { offset, reset, update };
}
