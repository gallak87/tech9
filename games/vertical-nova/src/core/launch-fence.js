import { COMBAT_RULES } from '../pickups/combat.js';

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Keep the whole opening in the overlap of the strip and the shield gate.
// Only the factory pilot gets a constraint. Rivals can use the other lanes.
export function launchFence(devices, usedJump) {
  const strip = devices.find((d) => d.id === 'departure-vector');
  const gate = devices.find((d) => d.id === 'rise-aegis');
  const pulse = devices.find((d) => d.id === 'rise-repulsor');
  if (!strip || !gate || !pulse) return null;
  const left =
    Math.max(strip.lateral - strip.width / 2, gate.lateral - gate.width / 2) +
    0.75;
  const right =
    Math.min(strip.lateral + strip.width / 2, gate.lateral + gate.width / 2) -
    0.75;
  const end = pulse.distance + COMBAT_RULES.pulseRadius;

  // Only the nearer edge is reachable in one 120 Hz step. The query solver
  // clips both movement and contact impulses without bouncing the ship.
  function limit(frame, lateral) {
    const side = lateral < (left + right) / 2 ? -1 : 1;
    const normal = frame.right.clone().multiplyScalar(side);
    const margin = side < 0 ? lateral - left : right - lateral;
    return { normal, offset: frame.position.dot(normal) + margin };
  }

  function safeSteer(steer, predicted) {
    const min = clamp((predicted - right + 0.75) * 0.6, -1, 1);
    const max = clamp((predicted - left - 0.75) * 0.6, -1, 1);
    return clamp(steer, min, max);
  }

  return {
    id: `factory-fence-v1:${left}:${right}:${end}`,
    ground(state, frame, steer) {
      if (
        state.distance >= end ||
        (state.distance >= gate.distance && usedJump())
      )
        return null;
      // Ease the nose parallel to the fence before holding steer can turn it
      // into the wall. Retain full steering authority back into the lane.
      const predicted =
        state.lateral +
        Math.sin(state.heading) * Math.max(45, state.speed) * 0.26 +
        state.lateralSpeed * 0.1;
      return {
        steer: safeSteer(steer, predicted),
        movementLimit: limit(frame, state.lateral),
      };
    },
    air(from, frame, lateral, lateralSpeed, steer) {
      // Bank and curvature move the boundary under a powered hop. Damp
      // outward drift in the road frame until the ship actually touches down.
      if (from >= end) return null;
      const predicted = lateral + lateralSpeed * 0.3;
      const target = clamp(predicted, left + 1, right - 1);
      return {
        steer: safeSteer(steer, predicted),
        acceleration: clamp((target - predicted) * 20, -120, 120),
        movementLimit: limit(frame, lateral),
      };
    },
  };
}
