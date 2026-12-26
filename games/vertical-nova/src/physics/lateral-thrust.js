// Target two hull widths in 200 ms. Magnetic grip catches the road burst,
// while airborne momentum lasts until a counter-tap or a landing.
export const THRUST_RULES = Object.freeze({
  ground: 172,
  groundDamping: 8.4,
  air: 44,
  minimumDrift: 1.5,
  steerThreshold: 0.08,
});

// Only damp slip along the burst, never a rebound or a slide away from it.
export function thrustDamping(direction, slip) {
  return direction * slip > 0 ? THRUST_RULES.groundDamping : 0;
}

export function lateralImpulse(steer, drift, limit) {
  // Positive steering is right on screen. Local +X points to the pilot's left.
  if (Math.abs(steer) >= THRUST_RULES.steerThreshold)
    return -Math.sign(steer) * limit;
  if (Math.abs(drift) < THRUST_RULES.minimumDrift) return 0;
  return -Math.sign(drift) * Math.min(Math.abs(drift), limit);
}

// The sampled vehicle model stores road-axis speed instead of a world body.
export function sampledThrust(state, steer) {
  const drift = state.lateralSpeed - state.speed * Math.sin(state.heading);
  const impulse = lateralImpulse(steer, drift, THRUST_RULES.ground);
  state.lateralSpeed += impulse * Math.cos(state.heading);
  return impulse;
}
