import * as T from 'three';

const clamp = T.MathUtils.clamp;
const enterRotation = (t, ramp) =>
  (ramp * (t ** 3 - 0.5 * t ** 4)) / (1 - ramp);
// Smooth angular acceleration at each end, constant rotation in the middle.
export const rotationProgress = (value, ramp = 0.15) => {
  const u = clamp(value, 0, 1);
  return u < ramp
    ? enterRotation(u / ramp, ramp)
    : u > 1 - ramp
      ? 1 - enterRotation((1 - u) / ramp, ramp)
      : (u - ramp / 2) / (1 - ramp);
};
