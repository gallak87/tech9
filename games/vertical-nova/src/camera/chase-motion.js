import { Quaternion, Vector3 } from 'three';

// Residual between a linearly moving signal and its exponential follower.
// Integrating the change over the interval keeps lag in seconds at any fps.
function lag(value, change, dt, seconds) {
  const fraction = -Math.expm1(-dt / seconds);
  return value + ((change * seconds) / dt - value) * fraction;
}

export function createChaseMotion() {
  const prior = new Quaternion(),
    turn = new Quaternion(),
    up = new Vector3();
  let time, resets, surface, speed, lateral;
  let slip = 0,
    surge = 0,
    bank = 0;

  function reset() {
    time = undefined;
    slip = surge = bank = 0;
  }

  function update(state, frame, surfaceId) {
    const dt = state.time - time;
    if (
      !Number.isFinite(dt) ||
      dt < 0 ||
      dt > 0.15 ||
      resets !== state.resetCount ||
      surface !== surfaceId
    ) {
      reset();
    } else if (dt > 0) {
      // Twist about the road's forward axis, including through vertical
      // bends and the quaternion sign change on a complete roll.
      turn.copy(prior).invert().multiply(frame.quaternion);
      const roll = 2 * Math.atan2(turn.z * Math.sign(turn.w), Math.abs(turn.w));
      bank = lag(bank, roll, dt, 0.075);
      slip = lag(slip, state.lateral - lateral, dt, 0.085);
      surge = lag(surge, state.speed - speed, dt, 0.14);
    }
    prior.copy(frame.quaternion);
    time = state.time;
    resets = state.resetCount;
    surface = surfaceId;
    speed = state.speed;
    lateral = state.lateral;
  }

  // The underlying rig damps these goals and fits the actual hull. Bound
  // each displacement so violent impacts can't throw the eye off the road.
  return {
    reset,
    update,
    get setback() {
      return 1.65 * Math.tanh(surge / 15);
    },
    get sideways() {
      return -1.55 * Math.tanh(slip / 1.85);
    },
    up(frame) {
      return up
        .copy(frame.up)
        .applyAxisAngle(frame.tangent, -0.065 * Math.tanh(bank / 0.065));
    },
  };
}
