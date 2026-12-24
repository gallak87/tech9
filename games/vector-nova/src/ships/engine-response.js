import { MathUtils } from 'three';

export const ION_COLOR = 0x2376ff;
export const SLIPSTREAM_COLOR = 0x00f5ff;

// Rivals provide compact readiness. The player and snapshots carry full slots.
export function slipstreamActive(equipment) {
  return (
    (equipment?.slipstreamRemaining ??
      equipment?.slots?.find((slot) => slot?.id === 'slipstream')?.active) > 0
  );
}

// Presentation follows simulation time: pause holds still, a reset or explicit
// seek snaps to its new state, and boost pressure decays after the command ends.
export function createEngineResponse() {
  let previousTime = null;
  let pressure = 0;
  let previousBoost = false;
  let flowTime = 0;
  return ({ time, boosting, reducedMotion = false }) => {
    const dt = previousTime === null ? 0 : time - previousTime;
    if (
      previousTime === null ||
      dt < 0 ||
      dt > 0.5 ||
      (dt === 0 && boosting !== previousBoost)
    ) {
      pressure = boosting ? 1 : 0;
    } else {
      pressure = MathUtils.lerp(
        pressure,
        boosting ? 1 : 0,
        1 - Math.exp(-dt * (boosting ? 24 : 9)),
      );
    }
    if (!reducedMotion) flowTime = time;
    previousTime = time;
    previousBoost = boosting;
    return { pressure, flowTime };
  };
}
